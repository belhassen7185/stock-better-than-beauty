import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { SEED_MOVEMENTS, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import type {
  InventoryPayload,
  MovementType,
  Product,
  ProductCategory,
  StockMovement,
} from '../types/inventory.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const SHARED_OWNER_ID = 'btb-shared';
const VALID_CATEGORIES: ProductCategory[] = [
  'Cheveux',
  'Visage',
  'Solaires',
  'Corps & Hygiène',
];

let cachedDb: Firestore | null = null;

export class FirestoreAccessError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'FirestoreAccessError';
    this.statusCode = statusCode;
  }
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new FirestoreAccessError(
      'Configuration Firebase manquante (firebase-applet-config.json).',
      500
    );
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (
    !parsed.projectId ||
    parsed.projectId === 'remixed-project-id' ||
    parsed.firestoreDatabaseId === 'remixed-firestore-database-id'
  ) {
    throw new FirestoreAccessError(
      'Le projet Firebase n’est pas encore provisionné.',
      500
    );
  }
  return parsed;
}

function getDb(): Firestore {
  if (cachedDb) return cachedDb;
  const config = loadFirebaseConfig();
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: config.projectId });
  const dbId = config.firestoreDatabaseId?.trim();
  cachedDb = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
  return cachedDb;
}

function wrapFirestoreError(err: unknown, fallbackMessage: string): never {
  if (err instanceof FirestoreAccessError) {
    throw err;
  }
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? (err as { code?: unknown }).code
      : undefined;
  const message = err instanceof Error ? err.message : String(err);

  if (
    code === 7 ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('Could not load the default credentials')
  ) {
    throw new FirestoreAccessError(
      'Accès serveur à Firestore refusé (PERMISSION_DENIED). Vérifiez les droits IAM du compte de service sur le projet Firebase.',
      403
    );
  }

  throw new FirestoreAccessError(fallbackMessage, 500);
}

function clampStr(value: unknown, fallback: string, maxLen: number): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  return (raw || fallback).slice(0, maxLen);
}

function sanitizeId(value: string, fallbackPrefix = 'item'): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function sanitizeSku(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' ? value.trim().toUpperCase() : '';
  const cleaned = raw.replace(/[^A-Z0-9_-]/g, '-').slice(0, 40);
  return cleaned || fallback;
}

function sanitizeCategory(value: unknown): ProductCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.includes(value as ProductCategory)) {
    return value as ProductCategory;
  }
  return 'Visage';
}

function toNonNegativeInt(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1_000_000, Math.max(0, Math.round(n)));
}

function toPositiveNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(100_000, Math.round(n * 100) / 100);
}

function sanitizeImageUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 200_000) return '';
  return trimmed;
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function mapDocToProduct(data: Record<string, unknown>, docId: string): Product {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    sku: typeof data.sku === 'string' ? data.sku : 'BTB-000',
    name: typeof data.name === 'string' ? data.name : 'Produit',
    category: sanitizeCategory(data.category),
    format: typeof data.format === 'string' ? data.format : 'Format standard',
    priceDt: typeof data.priceDt === 'number' ? data.priceDt : 0,
    stock: typeof data.stock === 'number' ? data.stock : 0,
    minStock: typeof data.minStock === 'number' ? data.minStock : 5,
    targetStock: typeof data.targetStock === 'number' ? data.targetStock : 25,
    supplier: typeof data.supplier === 'string' ? data.supplier : 'Labo Botanique Tunis',
    batchCode: typeof data.batchCode === 'string' ? data.batchCode : 'LOT-2612',
    warehouseZone:
      typeof data.warehouseZone === 'string' ? data.warehouseZone : 'Zone A · L’Aouina',
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : null,
    productUrl:
      typeof data.productUrl === 'string'
        ? data.productUrl
        : 'https://better-than-beauty.com/tous-nos-produits/',
    updatedAt: toIsoString(data.updatedAt),
    lastUpdatedBy:
      typeof data.lastUpdatedBy === 'string' ? data.lastUpdatedBy : undefined,
  };
}

function mapDocToMovement(data: Record<string, unknown>, docId: string): StockMovement {
  const rawType = data.type;
  const type: MovementType =
    rawType === 'in' || rawType === 'out' || rawType === 'adjustment'
      ? rawType
      : 'adjustment';
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    productId: typeof data.productId === 'string' ? data.productId : '',
    productName: typeof data.productName === 'string' ? data.productName : 'Produit',
    sku: typeof data.sku === 'string' ? data.sku : 'BTB-000',
    type,
    delta: typeof data.delta === 'number' ? data.delta : 0,
    previousStock: typeof data.previousStock === 'number' ? data.previousStock : 0,
    newStock: typeof data.newStock === 'number' ? data.newStock : 0,
    reason: typeof data.reason === 'string' ? data.reason : 'Mouvement de stock',
    userName: typeof data.userName === 'string' ? data.userName : undefined,
    createdAt: toIsoString(data.createdAt),
  };
}

function enqueueSeedCatalog(
  db: Firestore,
  batch: ReturnType<Firestore['batch']>,
  displayName: string
): void {
  const safeUser = clampStr(displayName, 'Belhassen', 60);

  for (const seed of SEED_PRODUCTS) {
    const prodId = sanitizeId(seed.id, 'btb');
    const prodRef = db.collection('products').doc(prodId);
    batch.set(prodRef, {
      id: prodId,
      ownerId: SHARED_OWNER_ID,
      sku: sanitizeSku(seed.sku, 'BTB-001'),
      name: clampStr(seed.name, 'Produit', 140),
      category: sanitizeCategory(seed.category),
      format: clampStr(seed.format, 'Format standard', 80),
      priceDt: toPositiveNumber(seed.priceDt, 49),
      stock: toNonNegativeInt(seed.stock, 0),
      minStock: toNonNegativeInt(seed.minStock, 8),
      targetStock: toNonNegativeInt(seed.targetStock, 25),
      supplier: clampStr(seed.supplier, 'Labo Botanique Tunis', 100),
      batchCode: clampStr(seed.batchCode, 'LOT-2612', 60),
      warehouseZone: clampStr(seed.warehouseZone, 'Zone A · L’Aouina', 80),
      imageUrl: sanitizeImageUrl(seed.imageUrl),
      productUrl: clampStr(
        seed.productUrl,
        'https://better-than-beauty.com/tous-nos-produits/',
        500
      ),
      lastUpdatedBy: clampStr(seed.lastUpdatedBy || safeUser, safeUser, 60),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  for (const mov of SEED_MOVEMENTS) {
    const movId = sanitizeId(mov.id, 'mov');
    const movRef = db.collection('movements').doc(movId);
    const prevStock = toNonNegativeInt(mov.previousStock, 0);
    const delta = Math.round(Number(mov.delta) || 1) || 1;
    const nextStock = Math.max(0, prevStock + delta);
    batch.set(movRef, {
      id: movId,
      ownerId: SHARED_OWNER_ID,
      productId: sanitizeId(mov.productId, 'btb'),
      productName: clampStr(mov.productName, 'Produit', 140),
      sku: sanitizeSku(mov.sku, 'BTB-001'),
      type: mov.type,
      delta,
      previousStock: prevStock,
      newStock: nextStock,
      reason: clampStr(mov.reason, 'Mouvement initial', 200),
      userName: clampStr(mov.userName || safeUser, safeUser, 60),
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  batch.set(db.collection('workspaces').doc(SHARED_OWNER_ID), {
    ownerId: SHARED_OWNER_ID,
    displayName: safeUser,
    seeded: true,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

async function ensureSeeded(db: Firestore, displayName: string): Promise<void> {
  const wsRef = db.collection('workspaces').doc(SHARED_OWNER_ID);
  const wsSnap = await wsRef.get();
  if (wsSnap.exists && wsSnap.data()?.seeded === true) {
    return;
  }

  const existingAny = await db.collection('products').limit(1).get();
  if (!existingAny.empty) {
    await wsRef.set({
      ownerId: SHARED_OWNER_ID,
      displayName: clampStr(displayName, 'Belhassen', 60),
      seeded: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return;
  }

  const batch = db.batch();
  enqueueSeedCatalog(db, batch, displayName);
  await batch.commit();
}

export async function readInventoryFromFirestore(
  userName = 'Belhassen'
): Promise<InventoryPayload> {
  try {
    const db = getDb();
    await ensureSeeded(db, userName);

    const [productsSnap, movementsSnap] = await Promise.all([
      db.collection('products').get(),
      db.collection('movements').get(),
    ]);

    const products = productsSnap.docs.map((d) =>
      mapDocToProduct(d.data() as Record<string, unknown>, d.id)
    );
    products.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const movements = movementsSnap.docs.map((d) =>
      mapDocToMovement(d.data() as Record<string, unknown>, d.id)
    );
    movements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      products,
      movements: movements.slice(0, 250),
    };
  } catch (err) {
    wrapFirestoreError(err, 'Impossible de lire l’inventaire depuis Firestore.');
  }
}

export async function createProductInFirestore(
  body: Record<string, unknown>,
  operatorName: string
): Promise<{ product: Product; inventory: InventoryPayload }> {
  try {
    const db = getDb();
    await ensureSeeded(db, operatorName);

    const name = clampStr(body.name, '', 140);
    if (!name) {
      throw new FirestoreAccessError('Le nom du produit est obligatoire.', 400);
    }

    const existingSnap = await db.collection('products').get();
    const existingProducts = existingSnap.docs.map((d) =>
      mapDocToProduct(d.data() as Record<string, unknown>, d.id)
    );

    let sku = sanitizeSku(body.sku, '');
    if (!sku) {
      let seq = existingProducts.length + 1;
      do {
        sku = `BTB-${String(seq).padStart(3, '0')}`;
        seq += 1;
      } while (existingProducts.some((p) => p.sku.toLowerCase() === sku.toLowerCase()));
    } else if (existingProducts.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      throw new FirestoreAccessError(`La référence SKU ${sku} existe déjà.`, 409);
    }

    const productId = sanitizeId(
      `btb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      'btb'
    );
    const initialStock = toNonNegativeInt(body.stock, 0);
    const minStock = toNonNegativeInt(body.minStock, 8);
    const targetStock = Math.max(minStock + 5, toNonNegativeInt(body.targetStock, 25));
    const userName = clampStr(body.userName || operatorName, 'Utilisateur', 60);
    const category = sanitizeCategory(body.category);
    const format = clampStr(body.format, 'Format standard', 80);
    const priceDt = toPositiveNumber(body.priceDt, 49);
    const supplier = clampStr(body.supplier, 'Labo Botanique Tunis', 100);
    const batchCode = clampStr(
      body.batchCode,
      `LOT-${new Date().getFullYear().toString().slice(2)}12`,
      60
    );
    const warehouseZone = clampStr(body.warehouseZone, 'Zone A · L’Aouina', 80);
    const imageUrl = sanitizeImageUrl(body.imageUrl);
    const productUrl = clampStr(
      body.productUrl,
      'https://better-than-beauty.com/tous-nos-produits/',
      500
    );

    const batch = db.batch();
    batch.set(db.collection('products').doc(productId), {
      id: productId,
      ownerId: SHARED_OWNER_ID,
      sku,
      name,
      category,
      format,
      priceDt,
      stock: initialStock,
      minStock,
      targetStock,
      supplier,
      batchCode,
      warehouseZone,
      imageUrl,
      productUrl,
      lastUpdatedBy: userName,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (initialStock > 0) {
      const movId = sanitizeId(`mov-${Date.now().toString(36)}`, 'mov');
      batch.set(db.collection('movements').doc(movId), {
        id: movId,
        ownerId: SHARED_OWNER_ID,
        productId,
        productName: name,
        sku,
        type: 'in',
        delta: initialStock,
        previousStock: 0,
        newStock: initialStock,
        reason: 'Création produit · Stock initial',
        userName,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();

    const inventory = await readInventoryFromFirestore(userName);
    const product =
      inventory.products.find((p) => p.id === productId) ?? {
        id: productId,
        sku,
        name,
        category,
        format,
        priceDt,
        stock: initialStock,
        minStock,
        targetStock,
        supplier,
        batchCode,
        warehouseZone,
        imageUrl: imageUrl || null,
        productUrl,
        updatedAt: new Date().toISOString(),
        lastUpdatedBy: userName,
      };

    return { product, inventory };
  } catch (err) {
    wrapFirestoreError(err, 'Erreur lors de la création du produit.');
  }
}

export async function updateProductInFirestore(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): Promise<{ product: Product; inventory: InventoryPayload }> {
  try {
    const db = getDb();
    const safeId = sanitizeId(id, 'btb');
    const prodRef = db.collection('products').doc(safeId);
    const existingSnap = await prodRef.get();

    if (!existingSnap.exists) {
      throw new FirestoreAccessError('Produit introuvable.', 404);
    }

    const existing = mapDocToProduct(
      existingSnap.data() as Record<string, unknown>,
      existingSnap.id
    );

    const nextSku =
      typeof body.sku === 'string' && body.sku.trim()
        ? sanitizeSku(body.sku, existing.sku)
        : existing.sku;

    if (nextSku.toLowerCase() !== existing.sku.toLowerCase()) {
      const allSnap = await db.collection('products').get();
      const duplicate = allSnap.docs.some((d) => {
        if (d.id === safeId) return false;
        const skuVal = String(d.data()?.sku ?? '').toLowerCase();
        return skuVal === nextSku.toLowerCase();
      });
      if (duplicate) {
        throw new FirestoreAccessError(
          `La référence SKU ${nextSku} est déjà utilisée.`,
          409
        );
      }
    }

    const nextMinStock =
      body.minStock !== undefined
        ? toNonNegativeInt(body.minStock, existing.minStock)
        : existing.minStock;
    const nextTargetStock =
      body.targetStock !== undefined
        ? Math.max(nextMinStock, toNonNegativeInt(body.targetStock, existing.targetStock))
        : Math.max(nextMinStock, existing.targetStock);
    const nextStock =
      body.stock !== undefined
        ? toNonNegativeInt(body.stock, existing.stock)
        : existing.stock;
    const nextName =
      typeof body.name === 'string' && body.name.trim()
        ? clampStr(body.name, existing.name, 140)
        : existing.name;
    const userName = clampStr(body.userName || operatorName, 'Admin', 60);
    const nextImageUrl =
      body.imageUrl === null
        ? ''
        : typeof body.imageUrl === 'string'
          ? sanitizeImageUrl(body.imageUrl)
          : sanitizeImageUrl(existing.imageUrl);

    const batch = db.batch();
    batch.update(prodRef, {
      sku: nextSku,
      name: nextName,
      category:
        body.category !== undefined
          ? sanitizeCategory(body.category)
          : existing.category,
      format:
        typeof body.format === 'string'
          ? clampStr(body.format, existing.format, 80)
          : existing.format,
      priceDt:
        body.priceDt !== undefined
          ? toPositiveNumber(body.priceDt, existing.priceDt)
          : existing.priceDt,
      stock: nextStock,
      minStock: nextMinStock,
      targetStock: nextTargetStock,
      supplier:
        typeof body.supplier === 'string'
          ? clampStr(body.supplier, existing.supplier, 100)
          : existing.supplier,
      batchCode:
        typeof body.batchCode === 'string'
          ? clampStr(body.batchCode, existing.batchCode, 60)
          : existing.batchCode,
      warehouseZone:
        typeof body.warehouseZone === 'string'
          ? clampStr(body.warehouseZone, existing.warehouseZone, 80)
          : existing.warehouseZone,
      imageUrl: nextImageUrl,
      productUrl:
        typeof body.productUrl === 'string' && body.productUrl.trim()
          ? clampStr(body.productUrl, existing.productUrl, 500)
          : existing.productUrl,
      lastUpdatedBy: userName,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (nextStock !== existing.stock) {
      const movId = sanitizeId(
        `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        'mov'
      );
      batch.set(db.collection('movements').doc(movId), {
        id: movId,
        ownerId: SHARED_OWNER_ID,
        productId: safeId,
        productName: nextName,
        sku: nextSku,
        type: 'adjustment',
        delta: nextStock - existing.stock,
        previousStock: existing.stock,
        newStock: nextStock,
        reason: 'Modification admin du stock',
        userName,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();

    const inventory = await readInventoryFromFirestore(userName);
    const product = inventory.products.find((p) => p.id === safeId) ?? existing;
    return { product, inventory };
  } catch (err) {
    wrapFirestoreError(err, 'Erreur lors de la mise à jour du produit.');
  }
}

export async function adjustStockInFirestore(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): Promise<{
  product: Product;
  movement?: StockMovement;
  inventory: InventoryPayload;
}> {
  try {
    const db = getDb();
    const safeId = sanitizeId(id, 'btb');
    const prodRef = db.collection('products').doc(safeId);
    const userName = clampStr(body.userName || operatorName, 'Utilisateur', 60);

    let createdMovementId: string | null = null;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(prodRef);
      if (!snap.exists) {
        throw new FirestoreAccessError('Produit introuvable.', 404);
      }

      const product = mapDocToProduct(snap.data() as Record<string, unknown>, snap.id);
      const previousStock = product.stock;
      let newStock = previousStock;

      if (typeof body.setStock === 'number' && Number.isFinite(body.setStock)) {
        newStock = Math.min(1_000_000, Math.max(0, Math.round(body.setStock)));
      } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
        newStock = Math.min(
          1_000_000,
          Math.max(0, previousStock + Math.round(body.delta))
        );
      } else {
        throw new FirestoreAccessError('Variation de stock invalide.', 400);
      }

      const delta = newStock - previousStock;
      if (delta === 0) return;

      const movementType: MovementType =
        body.type === 'adjustment' ? 'adjustment' : delta > 0 ? 'in' : 'out';
      const defaultReason =
        delta > 0 ? 'Entrée de stock manuelle' : 'En vente · Sortie de stock';
      const reason = clampStr(body.reason, defaultReason, 200);

      tx.update(prodRef, {
        stock: newStock,
        lastUpdatedBy: userName,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const movId = sanitizeId(
        `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        'mov'
      );
      createdMovementId = movId;
      tx.set(db.collection('movements').doc(movId), {
        id: movId,
        ownerId: SHARED_OWNER_ID,
        productId: product.id,
        productName: clampStr(product.name, 'Produit', 140),
        sku: sanitizeSku(product.sku, 'BTB-001'),
        type: movementType,
        delta,
        previousStock,
        newStock,
        reason,
        userName,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    const inventory = await readInventoryFromFirestore(userName);
    const product = inventory.products.find((p) => p.id === safeId);
    if (!product) {
      throw new FirestoreAccessError('Produit introuvable.', 404);
    }
    const movement = createdMovementId
      ? inventory.movements.find((m) => m.id === createdMovementId)
      : undefined;

    return { product, movement, inventory };
  } catch (err) {
    wrapFirestoreError(err, 'Erreur lors de la mise à jour du stock.');
  }
}

export async function restockBatchInFirestore(
  productIds: string[],
  reason: string,
  operatorName: string
): Promise<{ updatedCount: number; inventory: InventoryPayload }> {
  try {
    const db = getDb();
    const userName = clampStr(operatorName, 'Utilisateur', 60);
    const cleanReason = clampStr(
      reason,
      'Réapprovisionnement au stock cible',
      200
    );

    const snap = await db.collection('products').get();
    const allProducts = snap.docs.map((d) =>
      mapDocToProduct(d.data() as Record<string, unknown>, d.id)
    );

    const batch = db.batch();
    let updatedCount = 0;

    for (const product of allProducts) {
      const shouldRestock =
        productIds.length > 0
          ? productIds.includes(product.id)
          : product.stock <= product.minStock;
      if (!shouldRestock || product.stock >= product.targetStock) continue;

      const previousStock = product.stock;
      const newStock = product.targetStock;
      const delta = newStock - previousStock;
      if (delta <= 0) continue;

      updatedCount += 1;
      batch.update(db.collection('products').doc(product.id), {
        stock: newStock,
        lastUpdatedBy: userName,
        updatedAt: FieldValue.serverTimestamp(),
      });

      const movId = sanitizeId(
        `mov-${Date.now().toString(36)}-${updatedCount}`,
        'mov'
      );
      batch.set(db.collection('movements').doc(movId), {
        id: movId,
        ownerId: SHARED_OWNER_ID,
        productId: product.id,
        productName: clampStr(product.name, 'Produit', 140),
        sku: sanitizeSku(product.sku, 'BTB-001'),
        type: 'in',
        delta,
        previousStock,
        newStock,
        reason: cleanReason,
        userName,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    if (updatedCount > 0) {
      await batch.commit();
    }

    const inventory = await readInventoryFromFirestore(userName);
    return { updatedCount, inventory };
  } catch (err) {
    wrapFirestoreError(err, 'Erreur lors du réapprovisionnement groupé.');
  }
}

export async function deleteProductInFirestore(
  id: string,
  operatorName: string
): Promise<{ inventory: InventoryPayload }> {
  try {
    const db = getDb();
    const safeId = sanitizeId(id, 'btb');
    const prodRef = db.collection('products').doc(safeId);
    const snap = await prodRef.get();
    if (!snap.exists) {
      throw new FirestoreAccessError('Produit introuvable.', 404);
    }

    await prodRef.delete();
    const inventory = await readInventoryFromFirestore(operatorName);
    return { inventory };
  } catch (err) {
    wrapFirestoreError(err, 'Erreur lors de la suppression du produit.');
  }
}

export async function resetCatalogInFirestore(
  operatorName: string
): Promise<InventoryPayload> {
  try {
    const db = getDb();
    const [productsSnap, movementsSnap] = await Promise.all([
      db.collection('products').get(),
      db.collection('movements').get(),
    ]);

    const refs = [
      ...movementsSnap.docs.map((d) => d.ref),
      ...productsSnap.docs.map((d) => d.ref),
    ];

    for (let i = 0; i < refs.length; i += 400) {
      const chunk = refs.slice(i, i + 400);
      const delBatch = db.batch();
      for (const ref of chunk) {
        delBatch.delete(ref);
      }
      await delBatch.commit();
    }

    const seedBatch = db.batch();
    enqueueSeedCatalog(db, seedBatch, operatorName);
    await seedBatch.commit();

    return await readInventoryFromFirestore(operatorName);
  } catch (err) {
    wrapFirestoreError(err, 'Impossible de réinitialiser le catalogue.');
  }
}
