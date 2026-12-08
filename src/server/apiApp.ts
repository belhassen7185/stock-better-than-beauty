import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { SEED_MOVEMENTS, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import type {
  InventoryPayload,
  MovementType,
  Product,
  ProductCategory,
  StockMovement,
} from '../types/inventory.ts';
import {
  SupabaseStoreError,
  adjustStockInSupabase,
  createProductInSupabase,
  deleteProductInSupabase,
  isSupabaseConfigured,
  readInventoryFromSupabase,
  resetCatalogInSupabase,
  restockBatchInSupabase,
  updateProductInSupabase,
} from './supabaseStore.ts';

const IS_VERCEL = Boolean(process.env.VERCEL);
const LOCAL_DATA_DIR = (process.env.DATA_DIR || '').trim()
  ? path.resolve(process.env.DATA_DIR!.trim())
  : path.resolve(process.cwd(), 'data');
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, 'inventory.json');
const VERCEL_DATA_FILE = path.join('/tmp', 'btb-inventory.json');

const ADMIN_PASSWORD = (process.env.BTB_ADMIN_PASSWORD || '').trim() || 'Better2027';
const APP_ACCESS_LOGIN = (process.env.BTB_ACCESS_LOGIN || '').trim() || 'BETTER';
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto
    .createHash('sha256')
    .update(
      `${(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()}|${ADMIN_PASSWORD}|${APP_ACCESS_LOGIN}|btb-session`
    )
    .digest('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface SessionClaims {
  userName: string;
  exp: number;
}

interface AuthenticatedRequest extends express.Request {
  userName?: string;
}

let memoryStore: InventoryPayload | null = null;

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(userName: string): string {
  const payload: SessionClaims = {
    userName,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  if (!constantTimeMatch(signature, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as Partial<SessionClaims>;
    if (
      typeof parsed.userName !== 'string' ||
      !parsed.userName.trim() ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { userName: parsed.userName.trim(), exp: parsed.exp };
  } catch {
    return null;
  }
}

function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  const header = req.header('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const claims = verifySessionToken(match[1].trim());
  if (!claims) {
    res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    return;
  }
  req.userName = claims.userName;
  next();
}

function isAdminAuthorized(req: express.Request): boolean {
  const provided = req.header('x-admin-password') || '';
  return constantTimeMatch(provided, ADMIN_PASSWORD);
}

function sendRouteError(res: express.Response, err: unknown, fallback: string): void {
  if (err instanceof SupabaseStoreError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: message });
}

const VALID_CATEGORIES: ProductCategory[] = [
  'Cheveux',
  'Visage',
  'Solaires',
  'Corps & Hygiène',
];

function createInitialData(): InventoryPayload {
  return {
    products: structuredClone(SEED_PRODUCTS),
    movements: structuredClone(SEED_MOVEMENTS),
  };
}

function parseInventoryFile(filePath: string): InventoryPayload | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<InventoryPayload>;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.movements)) {
      return null;
    }
    return {
      products: parsed.products,
      movements: parsed.movements,
    };
  } catch {
    return null;
  }
}

function readInventory(): InventoryPayload {
  const primaryFile = IS_VERCEL ? VERCEL_DATA_FILE : LOCAL_DATA_FILE;
  const fromPrimary = parseInventoryFile(primaryFile);
  if (fromPrimary) {
    memoryStore = fromPrimary;
    return fromPrimary;
  }

  if (memoryStore) {
    return memoryStore;
  }

  const seedFromRepo = IS_VERCEL ? parseInventoryFile(LOCAL_DATA_FILE) : null;
  const initial = seedFromRepo ?? createInitialData();
  writeInventory(initial);
  return initial;
}

function writeInventory(payload: InventoryPayload): void {
  const trimmed: InventoryPayload = {
    products: payload.products,
    movements: payload.movements.slice(0, 250),
  };
  memoryStore = trimmed;

  const targetFile = IS_VERCEL ? VERCEL_DATA_FILE : LOCAL_DATA_FILE;
  const targetDir = path.dirname(targetFile);

  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    fs.writeFileSync(targetFile, JSON.stringify(trimmed, null, 2), 'utf-8');
  } catch {
    try {
      fs.writeFileSync(VERCEL_DATA_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
    } catch {
      // Keep in-memory state if filesystem is unavailable
    }
  }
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
  return Math.max(0, Math.round(n));
}

function toPositiveNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 100) / 100;
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('etag', false);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as { login?: unknown; userName?: unknown };
    const rawName = typeof body.userName === 'string' ? body.userName.trim() : '';
    const rawLogin = typeof body.login === 'string' ? body.login.trim() : '';

    if (!rawName) {
      res.status(400).json({ error: 'Veuillez saisir votre nom.' });
      return;
    }
    if (rawName.length > 60) {
      res.status(400).json({ error: 'Le nom ne doit pas dépasser 60 caractères.' });
      return;
    }
    if (!rawLogin) {
      res.status(400).json({ error: 'Veuillez saisir le login d’accès.' });
      return;
    }
    if (!constantTimeMatch(rawLogin.toUpperCase(), APP_ACCESS_LOGIN.toUpperCase())) {
      res.status(401).json({ error: 'Login d’accès incorrect.' });
      return;
    }

    const token = signSessionToken(rawName);
    res.json({ token, userName: rawName });
  });

  app.get('/api/inventory', requireAuth, async (_req, res) => {
    if (isSupabaseConfigured()) {
      try {
        const data = await readInventoryFromSupabase();
        res.json(data);
      } catch (err) {
        sendRouteError(res, err, 'Impossible de lire l’inventaire Supabase.');
      }
      return;
    }

    const data = readInventory();
    res.json(data);
  });

  app.post('/api/admin/verify', requireAuth, (req, res) => {
    const body = req.body as { password?: unknown };
    const provided = typeof body.password === 'string' ? body.password : '';
    if (!constantTimeMatch(provided, ADMIN_PASSWORD)) {
      res.status(401).json({ error: 'Mot de passe administrateur incorrect.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/products', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;

    if (isSupabaseConfigured()) {
      try {
        const result = await createProductInSupabase(
          body,
          req.userName || 'Utilisateur'
        );
        res.status(201).json(result);
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors de la création du produit.');
      }
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Le nom du produit est obligatoire.' });
      return;
    }

    const data = readInventory();
    let sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
    if (!sku) {
      let seq = data.products.length + 1;
      do {
        sku = `BTB-${String(seq).padStart(3, '0')}`;
        seq += 1;
      } while (data.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase()));
    } else if (data.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      res.status(409).json({ error: `La référence SKU ${sku} existe déjà.` });
      return;
    }

    const now = new Date().toISOString();
    const initialStock = toNonNegativeInt(body.stock, 0);
    const minStock = toNonNegativeInt(body.minStock, 8);
    const targetStock = Math.max(minStock + 5, toNonNegativeInt(body.targetStock, 25));
    const userName =
      typeof body.userName === 'string' && body.userName.trim()
        ? body.userName.trim()
        : req.userName || 'Utilisateur';

    const newProduct: Product = {
      id: `btb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sku,
      name,
      category: sanitizeCategory(body.category),
      format:
        typeof body.format === 'string' && body.format.trim()
          ? body.format.trim()
          : 'Format standard',
      priceDt: toPositiveNumber(body.priceDt, 49),
      stock: initialStock,
      minStock,
      targetStock,
      supplier:
        typeof body.supplier === 'string' && body.supplier.trim()
          ? body.supplier.trim()
          : 'Labo Botanique Tunis',
      batchCode:
        typeof body.batchCode === 'string' && body.batchCode.trim()
          ? body.batchCode.trim()
          : `LOT-${new Date().getFullYear().toString().slice(2)}12`,
      warehouseZone:
        typeof body.warehouseZone === 'string' && body.warehouseZone.trim()
          ? body.warehouseZone.trim()
          : 'Zone A · L’Aouina',
      imageUrl:
        typeof body.imageUrl === 'string' && body.imageUrl.trim() ? body.imageUrl.trim() : null,
      productUrl:
        typeof body.productUrl === 'string' && body.productUrl.trim()
          ? body.productUrl.trim()
          : 'https://better-than-beauty.com/tous-nos-produits/',
      updatedAt: now,
      lastUpdatedBy: userName,
    };

    data.products.unshift(newProduct);

    if (initialStock > 0) {
      const movement: StockMovement = {
        id: `mov-${Date.now().toString(36)}`,
        productId: newProduct.id,
        productName: newProduct.name,
        sku: newProduct.sku,
        type: 'in',
        delta: initialStock,
        previousStock: 0,
        newStock: initialStock,
        reason: 'Création produit · Stock initial',
        userName,
        createdAt: now,
      };
      data.movements.unshift(movement);
    }

    writeInventory(data);
    res.status(201).json({ product: newProduct, inventory: data });
  });

  app.patch('/api/products/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({ error: 'Mot de passe administrateur requis pour modifier un produit.' });
      return;
    }

    const id = String(req.params.id || '');
    const body = req.body as Record<string, unknown>;

    if (isSupabaseConfigured()) {
      try {
        const result = await updateProductInSupabase(
          id,
          body,
          req.userName || 'Admin'
        );
        res.json(result);
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors de la modification du produit.');
      }
      return;
    }

    const data = readInventory();
    const index = data.products.findIndex((p) => p.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }

    const existing = data.products[index];
    const nextSku =
      typeof body.sku === 'string' && body.sku.trim() ? body.sku.trim().toUpperCase() : existing.sku;
    const duplicate = data.products.some(
      (p) => p.id !== id && p.sku.toLowerCase() === nextSku.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({ error: `La référence SKU ${nextSku} est déjà utilisée.` });
      return;
    }

    const nextMinStock =
      body.minStock !== undefined ? toNonNegativeInt(body.minStock, existing.minStock) : existing.minStock;
    const nextTargetStock =
      body.targetStock !== undefined
        ? Math.max(nextMinStock, toNonNegativeInt(body.targetStock, existing.targetStock))
        : Math.max(nextMinStock, existing.targetStock);
    const nextStock =
      body.stock !== undefined ? toNonNegativeInt(body.stock, existing.stock) : existing.stock;
    const now = new Date().toISOString();
    const userName =
      typeof body.userName === 'string' && body.userName.trim()
        ? body.userName.trim()
        : req.userName || 'Admin';

    const updated: Product = {
      ...existing,
      sku: nextSku,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      category: body.category !== undefined ? sanitizeCategory(body.category) : existing.category,
      format: typeof body.format === 'string' ? body.format.trim() || existing.format : existing.format,
      priceDt: body.priceDt !== undefined ? toPositiveNumber(body.priceDt, existing.priceDt) : existing.priceDt,
      stock: nextStock,
      minStock: nextMinStock,
      targetStock: nextTargetStock,
      supplier:
        typeof body.supplier === 'string' ? body.supplier.trim() || existing.supplier : existing.supplier,
      batchCode:
        typeof body.batchCode === 'string' ? body.batchCode.trim() || existing.batchCode : existing.batchCode,
      warehouseZone:
        typeof body.warehouseZone === 'string'
          ? body.warehouseZone.trim() || existing.warehouseZone
          : existing.warehouseZone,
      imageUrl:
        body.imageUrl === null
          ? null
          : typeof body.imageUrl === 'string'
            ? body.imageUrl.trim() || null
            : existing.imageUrl,
      productUrl:
        typeof body.productUrl === 'string' && body.productUrl.trim()
          ? body.productUrl.trim()
          : existing.productUrl,
      updatedAt: now,
      lastUpdatedBy: userName,
    };

    if (nextStock !== existing.stock) {
      data.movements.unshift({
        id: `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        productId: updated.id,
        productName: updated.name,
        sku: updated.sku,
        type: 'adjustment',
        delta: nextStock - existing.stock,
        previousStock: existing.stock,
        newStock: nextStock,
        reason: 'Modification admin du stock',
        userName,
        createdAt: now,
      });
    }

    data.products[index] = updated;
    writeInventory(data);
    res.json({ product: updated, inventory: data });
  });

  app.post('/api/products/:id/adjust', requireAuth, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const body = req.body as Record<string, unknown>;

    if (isSupabaseConfigured()) {
      try {
        const result = await adjustStockInSupabase(
          id,
          body,
          req.userName || 'Utilisateur'
        );
        res.json(result);
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors de la mise à jour du stock.');
      }
      return;
    }

    const data = readInventory();
    const index = data.products.findIndex((p) => p.id === id);

    if (index === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }

    const product = data.products[index];
    const previousStock = product.stock;
    let newStock = previousStock;

    if (typeof body.setStock === 'number' && Number.isFinite(body.setStock)) {
      newStock = Math.max(0, Math.round(body.setStock));
    } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
      newStock = Math.max(0, previousStock + Math.round(body.delta));
    } else {
      res.status(400).json({ error: 'Variation de stock invalide.' });
      return;
    }

    const delta = newStock - previousStock;
    if (delta === 0) {
      res.json({ product, inventory: data });
      return;
    }

    const now = new Date().toISOString();
    const userName =
      typeof body.userName === 'string' && body.userName.trim()
        ? body.userName.trim()
        : req.userName || 'Utilisateur';

    const updatedProduct: Product = {
      ...product,
      stock: newStock,
      updatedAt: now,
      lastUpdatedBy: userName,
    };
    data.products[index] = updatedProduct;

    let movementType: MovementType = delta > 0 ? 'in' : 'out';
    if (body.type === 'adjustment') {
      movementType = 'adjustment';
    }

    const defaultReason =
      delta > 0 ? 'Entrée de stock manuelle' : 'En vente · Sortie de stock';
    const reason =
      typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : defaultReason;

    const movement: StockMovement = {
      id: `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      productId: updatedProduct.id,
      productName: updatedProduct.name,
      sku: updatedProduct.sku,
      type: movementType,
      delta,
      previousStock,
      newStock,
      reason,
      userName,
      createdAt: now,
    };

    data.movements.unshift(movement);
    writeInventory(data);
    res.json({ product: updatedProduct, movement, inventory: data });
  });

  app.post('/api/restock-batch', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as { productIds?: unknown; reason?: unknown };
    const ids = Array.isArray(body.productIds)
      ? body.productIds.filter((v): v is string => typeof v === 'string')
      : [];
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim()
        : 'Réapprovisionnement au stock cible';
    const userName = req.userName || 'Utilisateur';

    if (isSupabaseConfigured()) {
      try {
        const result = await restockBatchInSupabase(ids, reason, userName);
        res.json(result);
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors du réapprovisionnement groupé.');
      }
      return;
    }

    const data = readInventory();
    const now = new Date().toISOString();

    let updatedCount = 0;

    data.products = data.products.map((product) => {
      const shouldRestock =
        ids.length > 0 ? ids.includes(product.id) : product.stock <= product.minStock;
      if (!shouldRestock || product.stock >= product.targetStock) {
        return product;
      }
      const previousStock = product.stock;
      const newStock = product.targetStock;
      const delta = newStock - previousStock;
      updatedCount += 1;

      data.movements.unshift({
        id: `mov-${Date.now().toString(36)}-${updatedCount}`,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        type: 'in',
        delta,
        previousStock,
        newStock,
        reason,
        userName,
        createdAt: now,
      });

      return {
        ...product,
        stock: newStock,
        updatedAt: now,
        lastUpdatedBy: userName,
      };
    });

    writeInventory(data);
    res.json({ updatedCount, inventory: data });
  });

  app.delete('/api/products/:id', requireAuth, async (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({ error: 'Mot de passe administrateur requis pour supprimer un produit.' });
      return;
    }

    const id = String(req.params.id || '');

    if (isSupabaseConfigured()) {
      try {
        const result = await deleteProductInSupabase(id);
        res.json(result);
      } catch (err) {
        sendRouteError(res, err, 'Erreur lors de la suppression du produit.');
      }
      return;
    }

    const data = readInventory();
    const exists = data.products.some((p) => p.id === id);
    if (!exists) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }

    data.products = data.products.filter((p) => p.id !== id);
    writeInventory(data);
    res.json({ inventory: data });
  });

  app.post('/api/reset-catalog', requireAuth, async (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({ error: 'Mot de passe administrateur requis pour réinitialiser le catalogue.' });
      return;
    }

    if (isSupabaseConfigured()) {
      try {
        const fresh = await resetCatalogInSupabase();
        res.json(fresh);
      } catch (err) {
        sendRouteError(res, err, 'Impossible de réinitialiser le catalogue.');
      }
      return;
    }

    const fresh = createInitialData();
    writeInventory(fresh);
    res.json(fresh);
  });

  return app;
}
