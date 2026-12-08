import fs from 'fs';
import { createRequire } from 'node:module';
import os from 'os';
import path from 'path';
import { SEED_MOVEMENTS, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import type {
  InventoryPayload,
  MovementType,
  Product,
  ProductCategory,
  StockMovement,
} from '../types/inventory.ts';

type DatabaseSyncInstance = import('node:sqlite').DatabaseSync;
type DatabaseSyncConstructor = typeof import('node:sqlite').DatabaseSync;

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  format: string;
  price_dt: number;
  stock: number;
  min_stock: number;
  target_stock: number;
  supplier: string;
  batch_code: string;
  warehouse_zone: string;
  image_url: string | null;
  product_url: string;
  updated_at: string;
  last_updated_by: string | null;
}

interface MovementRow {
  id: string;
  product_id: string;
  product_name: string;
  sku: string;
  type: string;
  delta: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  user_name: string | null;
  created_at: string;
}

const VALID_CATEGORIES: ProductCategory[] = [
  'Cheveux',
  'Visage',
  'Solaires',
  'Corps & Hygiène',
];

const IS_VERCEL = Boolean(process.env.VERCEL);

function loadNodeSqlite(): DatabaseSyncConstructor | null {
  try {
    const req =
      typeof require === 'function'
        ? require
        : typeof import.meta?.url === 'string' && import.meta.url
          ? createRequire(import.meta.url)
          : null;
    if (!req) return null;
    const sqliteMod = req('node:sqlite') as { DatabaseSync?: DatabaseSyncConstructor };
    return typeof sqliteMod?.DatabaseSync === 'function' ? sqliteMod.DatabaseSync : null;
  } catch {
    return null;
  }
}

const DatabaseSyncCtor: DatabaseSyncConstructor | null = loadNodeSqlite();

let cachedDb: DatabaseSyncInstance | null = null;
let cachedDbPath = '';
let sqliteUnavailable = DatabaseSyncCtor === null;

export class StoreError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'StoreError';
    this.statusCode = statusCode;
  }
}

function resolveWritableDataDir(): string {
  if (IS_VERCEL) return '/tmp';

  const candidates: string[] = [];
  const custom = (process.env.DATA_DIR || '').trim();
  if (custom) {
    candidates.push(path.resolve(custom));
  }
  candidates.push(path.resolve(process.cwd(), 'data'));
  candidates.push(path.join(os.tmpdir(), 'btb-stock-data'));

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK | fs.constants.R_OK);
      return dir;
    } catch {
      // Try next writable directory candidate
    }
  }

  return os.tmpdir();
}

function getDbPath(): string {
  return path.join(resolveWritableDataDir(), IS_VERCEL ? 'btb-inventory.db' : 'inventory.db');
}

function getJsonPath(): string {
  return path.join(resolveWritableDataDir(), IS_VERCEL ? 'btb-inventory.json' : 'inventory.json');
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

function mapRowToProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: sanitizeCategory(row.category),
    format: row.format,
    priceDt: Number(row.price_dt) || 0,
    stock: Number(row.stock) || 0,
    minStock: Number(row.min_stock) || 0,
    targetStock: Number(row.target_stock) || 25,
    supplier: row.supplier,
    batchCode: row.batch_code,
    warehouseZone: row.warehouse_zone,
    imageUrl: row.image_url || null,
    productUrl: row.product_url,
    updatedAt: row.updated_at,
    lastUpdatedBy: row.last_updated_by || undefined,
  };
}

function mapRowToMovement(row: MovementRow): StockMovement {
  const rawType = row.type;
  const type: MovementType =
    rawType === 'in' || rawType === 'out' || rawType === 'adjustment'
      ? rawType
      : 'adjustment';
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    sku: row.sku,
    type,
    delta: Number(row.delta) || 0,
    previousStock: Number(row.previous_stock) || 0,
    newStock: Number(row.new_stock) || 0,
    reason: row.reason,
    userName: row.user_name || undefined,
    createdAt: row.created_at,
  };
}

function loadLegacyJsonIfPresent(customPath?: string): InventoryPayload | null {
  const legacyPath = customPath || getJsonPath();
  try {
    if (!fs.existsSync(legacyPath)) return null;
    const raw = fs.readFileSync(legacyPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<InventoryPayload>;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.movements)) {
      return null;
    }
    if (parsed.products.length === 0) return null;
    return {
      products: parsed.products,
      movements: parsed.movements.slice(0, 250),
    };
  } catch {
    return null;
  }
}

function readJsonStore(): InventoryPayload {
  const jsonPath = getJsonPath();
  const existing = loadLegacyJsonIfPresent(jsonPath);
  if (existing) {
    return existing;
  }
  const seeded: InventoryPayload = {
    products: SEED_PRODUCTS.map((p) => ({ ...p })),
    movements: SEED_MOVEMENTS.map((m) => ({ ...m })),
  };
  writeJsonStore(seeded);
  return seeded;
}

function writeJsonStore(payload: InventoryPayload): void {
  const jsonPath = getJsonPath();
  const dir = path.dirname(jsonPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const normalized: InventoryPayload = {
    products: payload.products,
    movements: payload.movements.slice(0, 250),
  };
  const tmpPath = `${jsonPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(normalized, null, 2), 'utf-8');
  fs.renameSync(tmpPath, jsonPath);
}

function insertProductStmt(db: DatabaseSyncInstance) {
  return db.prepare(`
    INSERT OR REPLACE INTO products (
      id, sku, name, category, format, price_dt, stock, min_stock, target_stock,
      supplier, batch_code, warehouse_zone, image_url, product_url, updated_at, last_updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
}

function insertMovementStmt(db: DatabaseSyncInstance) {
  return db.prepare(`
    INSERT OR REPLACE INTO movements (
      id, product_id, product_name, sku, type, delta, previous_stock, new_stock,
      reason, user_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
}

function seedRows(db: DatabaseSyncInstance, products: Product[], movements: StockMovement[]): void {
  const prodStmt = insertProductStmt(db);
  const movStmt = insertMovementStmt(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const p of products) {
      prodStmt.run(
        p.id,
        p.sku,
        p.name,
        sanitizeCategory(p.category),
        p.format,
        p.priceDt,
        toNonNegativeInt(p.stock, 0),
        toNonNegativeInt(p.minStock, 8),
        toNonNegativeInt(p.targetStock, 25),
        p.supplier,
        p.batchCode,
        p.warehouseZone,
        p.imageUrl ?? null,
        p.productUrl,
        p.updatedAt,
        p.lastUpdatedBy ?? null
      );
    }

    for (const m of movements.slice(0, 250)) {
      movStmt.run(
        m.id,
        m.productId,
        m.productName,
        m.sku,
        m.type,
        Math.round(m.delta),
        toNonNegativeInt(m.previousStock, 0),
        toNonNegativeInt(m.newStock, 0),
        m.reason,
        m.userName ?? null,
        m.createdAt
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getDb(): DatabaseSyncInstance | null {
  if (sqliteUnavailable || !DatabaseSyncCtor) {
    return null;
  }

  const dbPath = getDbPath();
  if (cachedDb && cachedDbPath === dbPath) {
    return cachedDb;
  }

  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const db = new DatabaseSyncCtor(dbPath);
    try {
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    } catch {
      db.exec('PRAGMA journal_mode = DELETE;');
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        sku TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        format TEXT NOT NULL DEFAULT 'Format standard',
        price_dt REAL NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
        min_stock INTEGER NOT NULL DEFAULT 8 CHECK (min_stock >= 0),
        target_stock INTEGER NOT NULL DEFAULT 25 CHECK (target_stock >= 0),
        supplier TEXT NOT NULL DEFAULT 'Labo Botanique Tunis',
        batch_code TEXT NOT NULL DEFAULT 'LOT-2612',
        warehouse_zone TEXT NOT NULL DEFAULT 'Zone A · L’Aouina',
        image_url TEXT,
        product_url TEXT NOT NULL DEFAULT 'https://better-than-beauty.com/tous-nos-produits/',
        updated_at TEXT NOT NULL,
        last_updated_by TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_products_updated_at ON products (updated_at DESC);

      CREATE TABLE IF NOT EXISTS movements (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        sku TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('in', 'out', 'adjustment')),
        delta INTEGER NOT NULL,
        previous_stock INTEGER NOT NULL CHECK (previous_stock >= 0),
        new_stock INTEGER NOT NULL CHECK (new_stock >= 0),
        reason TEXT NOT NULL,
        user_name TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_movements_created_at ON movements (created_at DESC);
    `);

    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM products').get() as
      | { cnt: number }
      | undefined;
    if (!countRow || Number(countRow.cnt) === 0) {
      const legacy = loadLegacyJsonIfPresent();
      if (legacy) {
        seedRows(db, legacy.products, legacy.movements);
      } else {
        seedRows(db, SEED_PRODUCTS, SEED_MOVEMENTS);
      }
    }

    cachedDb = db;
    cachedDbPath = dbPath;
    return db;
  } catch (err) {
    console.warn('SQLite unavailable, falling back to JSON file store:', err);
    sqliteUnavailable = true;
    cachedDb = null;
    cachedDbPath = '';
    return null;
  }
}

export function getStorageMode(): 'sqlite' | 'json' {
  return getDb() ? 'sqlite' : 'json';
}

export function readInventoryFromDb(): InventoryPayload {
  const db = getDb();
  if (!db) {
    return readJsonStore();
  }

  const productRows = db
    .prepare('SELECT * FROM products ORDER BY updated_at DESC')
    .all() as unknown as ProductRow[];
  const movementRows = db
    .prepare('SELECT * FROM movements ORDER BY created_at DESC LIMIT 250')
    .all() as unknown as MovementRow[];

  return {
    products: productRows.map(mapRowToProduct),
    movements: movementRows.map(mapRowToMovement),
  };
}

export function createProductInDb(
  body: Record<string, unknown>,
  operatorName: string
): { product: Product; inventory: InventoryPayload } {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    throw new StoreError('Le nom du produit est obligatoire.', 400);
  }

  const db = getDb();
  const existingSkus = db
    ? (db.prepare('SELECT sku FROM products').all() as unknown as Array<{ sku: string }>).map((r) =>
        r.sku.toLowerCase()
      )
    : readJsonStore().products.map((p) => p.sku.toLowerCase());

  let sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  if (!sku) {
    let seq = existingSkus.length + 1;
    do {
      sku = `BTB-${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (existingSkus.includes(sku.toLowerCase()));
  } else if (existingSkus.includes(sku.toLowerCase())) {
    throw new StoreError(`La référence SKU ${sku} existe déjà.`, 409);
  }

  const now = new Date().toISOString();
  const initialStock = toNonNegativeInt(body.stock, 0);
  const minStock = toNonNegativeInt(body.minStock, 8);
  const targetStock = Math.max(minStock + 5, toNonNegativeInt(body.targetStock, 25));
  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim()
      : operatorName || 'Utilisateur';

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

  if (!db) {
    const store = readJsonStore();
    store.products = [newProduct, ...store.products];
    if (initialStock > 0) {
      store.movements = [
        {
          id: `mov-${Date.now().toString(36)}`,
          productId: newProduct.id,
          productName: newProduct.name,
          sku: newProduct.sku,
          type: 'in' as MovementType,
          delta: initialStock,
          previousStock: 0,
          newStock: initialStock,
          reason: 'Création produit · Stock initial',
          userName,
          createdAt: now,
        },
        ...store.movements,
      ].slice(0, 250);
    }
    writeJsonStore(store);
    return { product: newProduct, inventory: store };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    insertProductStmt(db).run(
      newProduct.id,
      newProduct.sku,
      newProduct.name,
      newProduct.category,
      newProduct.format,
      newProduct.priceDt,
      newProduct.stock,
      newProduct.minStock,
      newProduct.targetStock,
      newProduct.supplier,
      newProduct.batchCode,
      newProduct.warehouseZone,
      newProduct.imageUrl,
      newProduct.productUrl,
      newProduct.updatedAt,
      newProduct.lastUpdatedBy ?? null
    );

    if (initialStock > 0) {
      insertMovementStmt(db).run(
        `mov-${Date.now().toString(36)}`,
        newProduct.id,
        newProduct.name,
        newProduct.sku,
        'in',
        initialStock,
        0,
        initialStock,
        'Création produit · Stock initial',
        userName,
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { product: newProduct, inventory: readInventoryFromDb() };
}

function buildUpdatedProduct(
  existing: Product,
  body: Record<string, unknown>,
  operatorName: string,
  otherSkus: string[]
): Product {
  const nextSku =
    typeof body.sku === 'string' && body.sku.trim() ? body.sku.trim().toUpperCase() : existing.sku;

  if (
    nextSku.toLowerCase() !== existing.sku.toLowerCase() &&
    otherSkus.some((s) => s.toLowerCase() === nextSku.toLowerCase())
  ) {
    throw new StoreError(`La référence SKU ${nextSku} est déjà utilisée.`, 409);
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
    body.stock !== undefined ? toNonNegativeInt(body.stock, existing.stock) : existing.stock;
  const now = new Date().toISOString();
  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim()
      : operatorName || 'Admin';

  return {
    ...existing,
    sku: nextSku,
    name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
    category: body.category !== undefined ? sanitizeCategory(body.category) : existing.category,
    format:
      typeof body.format === 'string' ? body.format.trim() || existing.format : existing.format,
    priceDt:
      body.priceDt !== undefined
        ? toPositiveNumber(body.priceDt, existing.priceDt)
        : existing.priceDt,
    stock: nextStock,
    minStock: nextMinStock,
    targetStock: nextTargetStock,
    supplier:
      typeof body.supplier === 'string'
        ? body.supplier.trim() || existing.supplier
        : existing.supplier,
    batchCode:
      typeof body.batchCode === 'string'
        ? body.batchCode.trim() || existing.batchCode
        : existing.batchCode,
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
}

export function updateProductInDb(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): { product: Product; inventory: InventoryPayload } {
  const db = getDb();

  if (!db) {
    const store = readJsonStore();
    const index = store.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new StoreError('Produit introuvable.', 404);
    }
    const existing = store.products[index];
    const otherSkus = store.products.filter((p) => p.id !== id).map((p) => p.sku);
    const updated = buildUpdatedProduct(existing, body, operatorName, otherSkus);
    store.products[index] = updated;
    if (updated.stock !== existing.stock) {
      store.movements = [
        {
          id: `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          productId: updated.id,
          productName: updated.name,
          sku: updated.sku,
          type: 'adjustment' as MovementType,
          delta: updated.stock - existing.stock,
          previousStock: existing.stock,
          newStock: updated.stock,
          reason: 'Modification admin du stock',
          userName: updated.lastUpdatedBy,
          createdAt: updated.updatedAt,
        },
        ...store.movements,
      ].slice(0, 250);
    }
    writeJsonStore(store);
    return { product: updated, inventory: store };
  }

  const existingRow = db
    .prepare('SELECT * FROM products WHERE id = ?')
    .get(id) as unknown as ProductRow | undefined;

  if (!existingRow) {
    throw new StoreError('Produit introuvable.', 404);
  }

  const existing = mapRowToProduct(existingRow);
  const others = (
    db.prepare('SELECT sku FROM products WHERE id != ?').all(id) as unknown as Array<{ sku: string }>
  ).map((r) => r.sku);
  const updated = buildUpdatedProduct(existing, body, operatorName, others);

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE products SET
        sku = ?, name = ?, category = ?, format = ?, price_dt = ?,
        stock = ?, min_stock = ?, target_stock = ?, supplier = ?,
        batch_code = ?, warehouse_zone = ?, image_url = ?, product_url = ?,
        updated_at = ?, last_updated_by = ?
      WHERE id = ?
    `).run(
      updated.sku,
      updated.name,
      updated.category,
      updated.format,
      updated.priceDt,
      updated.stock,
      updated.minStock,
      updated.targetStock,
      updated.supplier,
      updated.batchCode,
      updated.warehouseZone,
      updated.imageUrl,
      updated.productUrl,
      updated.updatedAt,
      updated.lastUpdatedBy ?? null,
      id
    );

    if (updated.stock !== existing.stock) {
      insertMovementStmt(db).run(
        `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        updated.id,
        updated.name,
        updated.sku,
        'adjustment',
        updated.stock - existing.stock,
        existing.stock,
        updated.stock,
        'Modification admin du stock',
        updated.lastUpdatedBy ?? null,
        updated.updatedAt
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { product: updated, inventory: readInventoryFromDb() };
}

export function adjustStockInDb(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): {
  product: Product;
  movement?: StockMovement;
  inventory: InventoryPayload;
} {
  const db = getDb();

  if (!db) {
    const store = readJsonStore();
    const index = store.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new StoreError('Produit introuvable.', 404);
    }
    const product = store.products[index];
    const previousStock = product.stock;
    let newStock = previousStock;

    if (typeof body.setStock === 'number' && Number.isFinite(body.setStock)) {
      newStock = Math.max(0, Math.round(body.setStock));
    } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
      newStock = Math.max(0, previousStock + Math.round(body.delta));
    } else {
      throw new StoreError('Variation de stock invalide.', 400);
    }

    const delta = newStock - previousStock;
    if (delta === 0) {
      return { product, inventory: store };
    }

    const now = new Date().toISOString();
    const userName =
      typeof body.userName === 'string' && body.userName.trim()
        ? body.userName.trim()
        : operatorName || 'Utilisateur';

    const updatedProduct: Product = {
      ...product,
      stock: newStock,
      updatedAt: now,
      lastUpdatedBy: userName,
    };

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

    store.products[index] = updatedProduct;
    store.movements = [movement, ...store.movements].slice(0, 250);
    writeJsonStore(store);
    return { product: updatedProduct, movement, inventory: store };
  }

  const existingRow = db
    .prepare('SELECT * FROM products WHERE id = ?')
    .get(id) as unknown as ProductRow | undefined;

  if (!existingRow) {
    throw new StoreError('Produit introuvable.', 404);
  }

  const product = mapRowToProduct(existingRow);
  const previousStock = product.stock;
  let newStock = previousStock;

  if (typeof body.setStock === 'number' && Number.isFinite(body.setStock)) {
    newStock = Math.max(0, Math.round(body.setStock));
  } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
    newStock = Math.max(0, previousStock + Math.round(body.delta));
  } else {
    throw new StoreError('Variation de stock invalide.', 400);
  }

  const delta = newStock - previousStock;
  if (delta === 0) {
    return { product, inventory: readInventoryFromDb() };
  }

  const now = new Date().toISOString();
  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim()
      : operatorName || 'Utilisateur';

  const updatedProduct: Product = {
    ...product,
    stock: newStock,
    updatedAt: now,
    lastUpdatedBy: userName,
  };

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

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      'UPDATE products SET stock = ?, updated_at = ?, last_updated_by = ? WHERE id = ?'
    ).run(newStock, now, userName, id);

    insertMovementStmt(db).run(
      movement.id,
      movement.productId,
      movement.productName,
      movement.sku,
      movement.type,
      movement.delta,
      movement.previousStock,
      movement.newStock,
      movement.reason,
      movement.userName ?? null,
      movement.createdAt
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { product: updatedProduct, movement, inventory: readInventoryFromDb() };
}

export function restockBatchInDb(
  productIds: string[],
  reason: string,
  operatorName: string
): { updatedCount: number; inventory: InventoryPayload } {
  const db = getDb();
  const now = new Date().toISOString();
  const userName = operatorName || 'Utilisateur';
  let updatedCount = 0;

  if (!db) {
    const store = readJsonStore();
    const newMovements: StockMovement[] = [];
    store.products = store.products.map((product) => {
      const shouldRestock =
        productIds.length > 0 ? productIds.includes(product.id) : product.stock <= product.minStock;
      if (!shouldRestock || product.stock >= product.targetStock) return product;
      const previousStock = product.stock;
      const newStock = product.targetStock;
      updatedCount += 1;
      newMovements.push({
        id: `mov-${Date.now().toString(36)}-${updatedCount}`,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        type: 'in',
        delta: newStock - previousStock,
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
    if (updatedCount > 0) {
      store.movements = [...newMovements, ...store.movements].slice(0, 250);
      writeJsonStore(store);
    }
    return { updatedCount, inventory: store };
  }

  const products = (
    db.prepare('SELECT * FROM products').all() as unknown as ProductRow[]
  ).map(mapRowToProduct);

  db.exec('BEGIN IMMEDIATE');
  try {
    const updStmt = db.prepare(
      'UPDATE products SET stock = ?, updated_at = ?, last_updated_by = ? WHERE id = ?'
    );
    const movStmt = insertMovementStmt(db);

    for (const product of products) {
      const shouldRestock =
        productIds.length > 0 ? productIds.includes(product.id) : product.stock <= product.minStock;
      if (!shouldRestock || product.stock >= product.targetStock) continue;

      const previousStock = product.stock;
      const newStock = product.targetStock;
      const delta = newStock - previousStock;
      updatedCount += 1;

      updStmt.run(newStock, now, userName, product.id);
      movStmt.run(
        `mov-${Date.now().toString(36)}-${updatedCount}`,
        product.id,
        product.name,
        product.sku,
        'in',
        delta,
        previousStock,
        newStock,
        reason,
        userName,
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { updatedCount, inventory: readInventoryFromDb() };
}

export function deleteProductInDb(id: string): { inventory: InventoryPayload } {
  const db = getDb();
  if (!db) {
    const store = readJsonStore();
    const exists = store.products.some((p) => p.id === id);
    if (!exists) {
      throw new StoreError('Produit introuvable.', 404);
    }
    store.products = store.products.filter((p) => p.id !== id);
    writeJsonStore(store);
    return { inventory: store };
  }

  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
  if (!existing) {
    throw new StoreError('Produit introuvable.', 404);
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  return { inventory: readInventoryFromDb() };
}

export function resetCatalogInDb(): InventoryPayload {
  const db = getDb();
  if (!db) {
    const seeded: InventoryPayload = {
      products: SEED_PRODUCTS.map((p) => ({ ...p })),
      movements: SEED_MOVEMENTS.map((m) => ({ ...m })),
    };
    writeJsonStore(seeded);
    return seeded;
  }

  db.exec('DELETE FROM movements; DELETE FROM products;');
  seedRows(db, SEED_PRODUCTS, SEED_MOVEMENTS);
  return readInventoryFromDb();
}
