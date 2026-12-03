import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { SEED_MOVEMENTS, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import { db } from '../firebase.ts';
import type {
  MovementType,
  Product,
  ProductCategory,
  ProductInput,
  StockMovement,
} from '../types/inventory.ts';
import { OperationType, handleFirestoreError } from './firestoreErrors.ts';

const VALID_CATEGORIES: ProductCategory[] = [
  'Cheveux',
  'Visage',
  'Solaires',
  'Corps & Hygiène',
];

function clampStr(value: unknown, fallback: string, maxLen: number): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const safe = raw || fallback;
  return safe.slice(0, maxLen);
}

function sanitizeId(value: string, fallbackPrefix = 'item'): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned.length > 0) return cleaned;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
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

function clampInt(value: unknown, fallback: number, min = 0, max = 1_000_000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampPrice(value: unknown, fallback: number): number {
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

function buildSeedBatchOps(
  uid: string,
  displayName: string,
  batch: ReturnType<typeof writeBatch>
): void {
  const safeOwnerId = sanitizeId(uid, 'user');
  const safeUser = clampStr(displayName, 'Belhassen', 60);

  for (const seed of SEED_PRODUCTS) {
    const prodId = sanitizeId(seed.id, 'btb');
    const prodRef = doc(db, 'products', prodId);
    batch.set(prodRef, {
      id: prodId,
      ownerId: safeOwnerId,
      sku: sanitizeSku(seed.sku, 'BTB-001'),
      name: clampStr(seed.name, 'Produit', 140),
      category: sanitizeCategory(seed.category),
      format: clampStr(seed.format, 'Format standard', 80),
      priceDt: clampPrice(seed.priceDt, 49),
      stock: clampInt(seed.stock, 0),
      minStock: clampInt(seed.minStock, 8),
      targetStock: clampInt(seed.targetStock, 25),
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const mov of SEED_MOVEMENTS) {
    const movId = sanitizeId(mov.id, 'mov');
    const movRef = doc(db, 'movements', movId);
    const prevStock = clampInt(mov.previousStock, 0);
    const delta = clampInt(mov.delta, 1, -1_000_000, 1_000_000) || 1;
    const nextStock = clampInt(prevStock + delta, 0);
    batch.set(movRef, {
      id: movId,
      ownerId: safeOwnerId,
      productId: sanitizeId(mov.productId, 'btb'),
      productName: clampStr(mov.productName, 'Produit', 140),
      sku: sanitizeSku(mov.sku, 'BTB-001'),
      type: mov.type,
      delta,
      previousStock: prevStock,
      newStock: nextStock,
      reason: clampStr(mov.reason, 'Mouvement initial', 200),
      userName: clampStr(mov.userName || safeUser, safeUser, 60),
      createdAt: serverTimestamp(),
    });
  }

  const wsRef = doc(db, 'workspaces', safeOwnerId);
  batch.set(wsRef, {
    ownerId: safeOwnerId,
    displayName: safeUser,
    seeded: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function ensureWorkspaceSeeded(
  uid: string,
  displayName: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const wsPath = `workspaces/${safeUid}`;
  const wsRef = doc(db, 'workspaces', safeUid);

  try {
    const snap = await getDoc(wsRef);
    if (snap.exists() && snap.data()?.seeded === true) {
      return;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }

  try {
    const batch = writeBatch(db);
    buildSeedBatchOps(safeUid, displayName, batch);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export function subscribeInventory(
  uid: string,
  onProducts: (products: Product[]) => void,
  onMovements: (movements: StockMovement[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid, 'user');
  const productsQuery = query(
    collection(db, 'products'),
    where('ownerId', '==', safeUid)
  );
  const movementsQuery = query(
    collection(db, 'movements'),
    where('ownerId', '==', safeUid)
  );

  const unsubProducts = onSnapshot(
    productsQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapDocToProduct(d.data() as Record<string, unknown>, d.id)
      );
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onProducts(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubMovements = onSnapshot(
    movementsQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) =>
        mapDocToMovement(d.data() as Record<string, unknown>, d.id)
      );
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onMovements(items.slice(0, 250));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'movements');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubProducts();
    unsubMovements();
  };
}

export async function createProductInDb(
  uid: string,
  input: ProductInput,
  existingProducts: Product[],
  currentUserName: string
): Promise<Product> {
  const safeUid = sanitizeId(uid, 'user');
  const name = clampStr(input.name, '', 140);
  if (!name) {
    throw new Error('Le nom du produit est obligatoire.');
  }

  let sku = sanitizeSku(input.sku, '');
  if (!sku) {
    let seq = existingProducts.length + 1;
    do {
      sku = `BTB-${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (existingProducts.some((p) => p.sku.toLowerCase() === sku.toLowerCase()));
  } else if (existingProducts.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
    throw new Error(`La référence SKU ${sku} existe déjà.`);
  }

  const productId = sanitizeId(
    `btb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    'btb'
  );
  const initialStock = clampInt(input.stock, 0);
  const minStock = clampInt(input.minStock, 8);
  const targetStock = Math.max(minStock + 5, clampInt(input.targetStock, 25));
  const userName = clampStr(input.userName || currentUserName, 'Utilisateur', 60);
  const category = sanitizeCategory(input.category);
  const format = clampStr(input.format, 'Format standard', 80);
  const priceDt = clampPrice(input.priceDt, 49);
  const supplier = clampStr(input.supplier, 'Labo Botanique Tunis', 100);
  const batchCode = clampStr(
    input.batchCode,
    `LOT-${new Date().getFullYear().toString().slice(2)}12`,
    60
  );
  const warehouseZone = clampStr(input.warehouseZone, 'Zone A · L’Aouina', 80);
  const imageUrl = sanitizeImageUrl(input.imageUrl);
  const productUrl = clampStr(
    input.productUrl,
    'https://better-than-beauty.com/tous-nos-produits/',
    500
  );

  const batch = writeBatch(db);
  const prodRef = doc(db, 'products', productId);

  batch.set(prodRef, {
    id: productId,
    ownerId: safeUid,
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (initialStock > 0) {
    const movId = sanitizeId(`mov-${Date.now().toString(36)}`, 'mov');
    const movRef = doc(db, 'movements', movId);
    batch.set(movRef, {
      id: movId,
      ownerId: safeUid,
      productId,
      productName: name,
      sku,
      type: 'in',
      delta: initialStock,
      previousStock: 0,
      newStock: initialStock,
      reason: 'Création produit · Stock initial',
      userName,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}`);
  }

  return {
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
}

export async function updateProductInDb(
  uid: string,
  existingProduct: Product,
  patch: Partial<Product>,
  existingProducts: Product[],
  currentUserName: string
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const productId = sanitizeId(existingProduct.id, 'btb');

  const nextSku =
    patch.sku !== undefined
      ? sanitizeSku(patch.sku, existingProduct.sku)
      : existingProduct.sku;

  if (
    existingProducts.some(
      (p) => p.id !== existingProduct.id && p.sku.toLowerCase() === nextSku.toLowerCase()
    )
  ) {
    throw new Error(`La référence SKU ${nextSku} est déjà utilisée.`);
  }

  const nextMinStock =
    patch.minStock !== undefined
      ? clampInt(patch.minStock, existingProduct.minStock)
      : existingProduct.minStock;
  const nextTargetStock =
    patch.targetStock !== undefined
      ? Math.max(nextMinStock, clampInt(patch.targetStock, existingProduct.targetStock))
      : Math.max(nextMinStock, existingProduct.targetStock);
  const nextStock =
    patch.stock !== undefined
      ? clampInt(patch.stock, existingProduct.stock)
      : existingProduct.stock;
  const nextName =
    patch.name !== undefined
      ? clampStr(patch.name, existingProduct.name, 140)
      : existingProduct.name;
  const userName = clampStr(currentUserName, 'Admin', 60);

  const batch = writeBatch(db);
  const prodRef = doc(db, 'products', productId);

  batch.update(prodRef, {
    sku: nextSku,
    name: nextName,
    category:
      patch.category !== undefined
        ? sanitizeCategory(patch.category)
        : existingProduct.category,
    format:
      patch.format !== undefined
        ? clampStr(patch.format, existingProduct.format, 80)
        : existingProduct.format,
    priceDt:
      patch.priceDt !== undefined
        ? clampPrice(patch.priceDt, existingProduct.priceDt)
        : existingProduct.priceDt,
    stock: nextStock,
    minStock: nextMinStock,
    targetStock: nextTargetStock,
    supplier:
      patch.supplier !== undefined
        ? clampStr(patch.supplier, existingProduct.supplier, 100)
        : existingProduct.supplier,
    batchCode:
      patch.batchCode !== undefined
        ? clampStr(patch.batchCode, existingProduct.batchCode, 60)
        : existingProduct.batchCode,
    warehouseZone:
      patch.warehouseZone !== undefined
        ? clampStr(patch.warehouseZone, existingProduct.warehouseZone, 80)
        : existingProduct.warehouseZone,
    imageUrl:
      patch.imageUrl !== undefined
        ? sanitizeImageUrl(patch.imageUrl)
        : sanitizeImageUrl(existingProduct.imageUrl),
    productUrl:
      patch.productUrl !== undefined
        ? clampStr(patch.productUrl, existingProduct.productUrl, 500)
        : existingProduct.productUrl,
    lastUpdatedBy: userName,
    updatedAt: serverTimestamp(),
  });

  if (nextStock !== existingProduct.stock) {
    const movId = sanitizeId(
      `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      'mov'
    );
    const movRef = doc(db, 'movements', movId);
    batch.set(movRef, {
      id: movId,
      ownerId: safeUid,
      productId,
      productName: nextName,
      sku: nextSku,
      type: 'adjustment',
      delta: nextStock - existingProduct.stock,
      previousStock: existingProduct.stock,
      newStock: nextStock,
      reason: 'Modification admin du stock',
      userName,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function adjustProductStockInDb(
  uid: string,
  product: Product,
  delta: number,
  reason?: string,
  type?: MovementType,
  userName?: string
): Promise<number> {
  const safeUid = sanitizeId(uid, 'user');
  const productId = sanitizeId(product.id, 'btb');
  const previousStock = product.stock;
  const newStock = Math.max(0, Math.round(previousStock + delta));
  const actualDelta = newStock - previousStock;

  if (actualDelta === 0) return newStock;

  const cleanUser = clampStr(userName, 'Utilisateur', 60);
  const movementType: MovementType =
    type === 'adjustment' ? 'adjustment' : actualDelta > 0 ? 'in' : 'out';
  const defaultReason =
    actualDelta > 0 ? 'Entrée de stock manuelle' : 'En vente · Sortie de stock';
  const cleanReason = clampStr(reason, defaultReason, 200);

  const batch = writeBatch(db);
  const prodRef = doc(db, 'products', productId);
  batch.update(prodRef, {
    stock: newStock,
    lastUpdatedBy: cleanUser,
    updatedAt: serverTimestamp(),
  });

  const movId = sanitizeId(
    `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    'mov'
  );
  const movRef = doc(db, 'movements', movId);
  batch.set(movRef, {
    id: movId,
    ownerId: safeUid,
    productId,
    productName: clampStr(product.name, 'Produit', 140),
    sku: sanitizeSku(product.sku, 'BTB-001'),
    type: movementType,
    delta: actualDelta,
    previousStock,
    newStock,
    reason: cleanReason,
    userName: cleanUser,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }

  return newStock;
}

export async function restockBatchInDb(
  uid: string,
  productsToRestock: Product[],
  reason: string,
  userName: string
): Promise<number> {
  const safeUid = sanitizeId(uid, 'user');
  const cleanUser = clampStr(userName, 'Utilisateur', 60);
  const cleanReason = clampStr(reason, 'Réapprovisionnement au stock cible', 200);

  const eligible = productsToRestock.filter((p) => p.stock < p.targetStock);
  if (eligible.length === 0) return 0;

  const batch = writeBatch(db);
  let count = 0;

  for (const product of eligible) {
    const productId = sanitizeId(product.id, 'btb');
    const previousStock = product.stock;
    const newStock = product.targetStock;
    const delta = newStock - previousStock;
    if (delta <= 0) continue;

    count += 1;
    const prodRef = doc(db, 'products', productId);
    batch.update(prodRef, {
      stock: newStock,
      lastUpdatedBy: cleanUser,
      updatedAt: serverTimestamp(),
    });

    const movId = sanitizeId(`mov-${Date.now().toString(36)}-${count}`, 'mov');
    const movRef = doc(db, 'movements', movId);
    batch.set(movRef, {
      id: movId,
      ownerId: safeUid,
      productId,
      productName: clampStr(product.name, 'Produit', 140),
      sku: sanitizeSku(product.sku, 'BTB-001'),
      type: 'in',
      delta,
      previousStock,
      newStock,
      reason: cleanReason,
      userName: cleanUser,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }

  return count;
}

export async function deleteProductInDb(productId: string): Promise<void> {
  const safeId = sanitizeId(productId, 'btb');
  try {
    await deleteDoc(doc(db, 'products', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${safeId}`);
  }
}

export async function resetCatalogInDb(
  uid: string,
  displayName: string,
  currentProducts: Product[],
  currentMovements: StockMovement[]
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const refsToDelete = [
    ...currentMovements.map((m) => doc(db, 'movements', sanitizeId(m.id, 'mov'))),
    ...currentProducts.map((p) => doc(db, 'products', sanitizeId(p.id, 'btb'))),
  ];

  try {
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const chunk = refsToDelete.slice(i, i + 400);
      const delBatch = writeBatch(db);
      for (const ref of chunk) {
        delBatch.delete(ref);
      }
      await delBatch.commit();
    }

    const seedBatch = writeBatch(db);
    buildSeedBatchOps(safeUid, displayName, seedBatch);
    await seedBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}
