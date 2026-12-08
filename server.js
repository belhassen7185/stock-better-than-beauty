// server.ts
import "dotenv/config";
import express2 from "express";
import fs2 from "fs";
import path2 from "path";

// src/server/apiApp.ts
import crypto from "crypto";
import express from "express";

// src/server/sqliteStore.ts
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

// src/data/seedCatalog.ts
var SEED_PRODUCTS = [
  {
    id: "btb-ecran-invisible",
    sku: "BTB-SOL-001",
    name: "\xC9cran Invisible SPF 50+",
    category: "Solaires",
    format: "50 ml \xB7 Acide hyaluronique",
    priceDt: 77,
    stock: 4,
    minStock: 10,
    targetStock: 35,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-A",
    warehouseZone: "Rayon A1 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_ecran_invisible_1796130238540.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-12-01T09:15:00.000Z"
  },
  {
    id: "btb-ecran-teinte-light",
    sku: "BTB-SOL-002",
    name: "\xC9cran Teint\xE9 Light SPF 50+",
    category: "Solaires",
    format: "50 ml \xB7 Teinte claire",
    priceDt: 78,
    stock: 18,
    minStock: 10,
    targetStock: 30,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-B",
    warehouseZone: "Rayon A1 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_ecran_invisible_1796130238540.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-30T16:40:00.000Z"
  },
  {
    id: "btb-ecran-teinte-medium",
    sku: "BTB-SOL-003",
    name: "\xC9cran Teint\xE9 Medium SPF 50+",
    category: "Solaires",
    format: "50 ml \xB7 Teinte m\xE9dium",
    priceDt: 78,
    stock: 0,
    minStock: 10,
    targetStock: 30,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2610-C",
    warehouseZone: "Rayon A1 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-12-01T08:05:00.000Z"
  },
  {
    id: "btb-peeling-abricot",
    sku: "BTB-VIS-004",
    name: "Peeling Abricot 100 % Naturel",
    category: "Visage",
    format: "50 ml \xB7 Exfoliant doux",
    priceDt: 53,
    stock: 6,
    minStock: 8,
    targetStock: 25,
    supplier: "Atelier Cap Bon",
    batchCode: "LOT-2611-D",
    warehouseZone: "Rayon B2 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_peeling_abricot_1796130241446.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-30T14:20:00.000Z"
  },
  {
    id: "btb-babyboop",
    sku: "BTB-CHV-005",
    name: "Babyboop \u2014 Stick Capillaire",
    category: "Cheveux",
    format: "15 g \xB7 Fixant & hydratant",
    priceDt: 45,
    stock: 34,
    minStock: 12,
    targetStock: 40,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-E",
    warehouseZone: "Rayon C1 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_babyboop_1796130240650.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-29T11:10:00.000Z"
  },
  {
    id: "btb-sunhair",
    sku: "BTB-CHV-006",
    name: "Sunhair \u2014 Cr\xE8me Solaire Capillaire",
    category: "Cheveux",
    format: "150 ml \xB7 Protection UV & sel",
    priceDt: 65,
    stock: 5,
    minStock: 8,
    targetStock: 24,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2610-F",
    warehouseZone: "Rayon C1 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-30T18:00:00.000Z"
  },
  {
    id: "btb-hair-up-ampoules",
    sku: "BTB-CHV-007",
    name: "Hair Up \u2014 Ampoules Anti-Chute",
    category: "Cheveux",
    format: "12 \xD7 10 ml \xB7 Densit\xE9 & repousse",
    priceDt: 98,
    stock: 3,
    minStock: 8,
    targetStock: 25,
    supplier: "Biocosm\xE9tique Carthage",
    batchCode: "LOT-2611-G",
    warehouseZone: "Rayon C2 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_hair_up_1796130240106.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-12-01T07:45:00.000Z"
  },
  {
    id: "btb-hair-up-cure",
    sku: "BTB-CHV-008",
    name: "Hair Up \u2014 Cure Intensive 3 Mois",
    category: "Cheveux",
    format: "Coffret 36 ampoules",
    priceDt: 332,
    stock: 9,
    minStock: 4,
    targetStock: 12,
    supplier: "Biocosm\xE9tique Carthage",
    batchCode: "LOT-2611-H",
    warehouseZone: "Rayon C2 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_hair_up_1796130240106.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-28T15:30:00.000Z"
  },
  {
    id: "btb-oil-miracle",
    sku: "BTB-CHV-009",
    name: "Oil Miracle \u2014 Bain d\u2019Huiles",
    category: "Cheveux",
    format: "150 ml \xB7 Huiles pr\xE9cieuses",
    priceDt: 79,
    stock: 22,
    minStock: 10,
    targetStock: 30,
    supplier: "Atelier Cap Bon",
    batchCode: "LOT-2611-J",
    warehouseZone: "Rayon C3 \xB7 L\u2019Aouina",
    imageUrl: "/src/assets/images/btb_oil_miracle_1796130239787.jpg",
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-29T17:50:00.000Z"
  },
  {
    id: "btb-masque-reparateur",
    sku: "BTB-CHV-010",
    name: "Masque Capillaire R\xE9parateur",
    category: "Cheveux",
    format: "250 ml \xB7 Cheveux secs",
    priceDt: 68,
    stock: 2,
    minStock: 6,
    targetStock: 20,
    supplier: "Atelier Cap Bon",
    batchCode: "LOT-2610-K",
    warehouseZone: "Rayon C3 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-12-01T06:55:00.000Z"
  },
  {
    id: "btb-spray-fleur-coton",
    sku: "BTB-CRP-011",
    name: "Spray Intime Fleur de Coton",
    category: "Corps & Hygi\xE8ne",
    format: "100 ml \xB7 Fra\xEEcheur douce",
    priceDt: 30,
    stock: 27,
    minStock: 10,
    targetStock: 35,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-L",
    warehouseZone: "Rayon D1 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-29T10:15:00.000Z"
  },
  {
    id: "btb-spray-rose-intime",
    sku: "BTB-CRP-012",
    name: "Spray Intime Rose Intime",
    category: "Corps & Hygi\xE8ne",
    format: "100 ml \xB7 Extrait de rose",
    priceDt: 30,
    stock: 0,
    minStock: 10,
    targetStock: 35,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2610-M",
    warehouseZone: "Rayon D1 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-12-01T08:40:00.000Z"
  },
  {
    id: "btb-mousse-intime",
    sku: "BTB-CRP-013",
    name: "Mousse Nettoyante Intime",
    category: "Corps & Hygi\xE8ne",
    format: "150 ml \xB7 Musc & vitamines B3/B5",
    priceDt: 32,
    stock: 14,
    minStock: 10,
    targetStock: 30,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-N",
    warehouseZone: "Rayon D2 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-30T12:00:00.000Z"
  },
  {
    id: "btb-lait-solaire-corps",
    sku: "BTB-SOL-014",
    name: "Lait Solaire Corps Hydratant",
    category: "Solaires",
    format: "200 ml \xB7 SPF 50",
    priceDt: 72,
    stock: 7,
    minStock: 8,
    targetStock: 24,
    supplier: "Labo Botanique Tunis",
    batchCode: "LOT-2611-P",
    warehouseZone: "Rayon A2 \xB7 L\u2019Aouina",
    imageUrl: null,
    productUrl: "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: "2026-11-30T19:10:00.000Z"
  }
];
var SEED_MOVEMENTS = [
  {
    id: "mov-101",
    productId: "btb-ecran-invisible",
    productName: "\xC9cran Invisible SPF 50+",
    sku: "BTB-SOL-001",
    type: "out",
    delta: -6,
    previousStock: 10,
    newStock: 4,
    reason: "Exp\xE9ditions e-commerce \xB7 Grand Tunis & Sousse",
    createdAt: "2026-12-01T09:15:00.000Z"
  },
  {
    id: "mov-102",
    productId: "btb-spray-rose-intime",
    productName: "Spray Intime Rose Intime",
    sku: "BTB-CRP-012",
    type: "out",
    delta: -5,
    previousStock: 5,
    newStock: 0,
    reason: "Commandes boutique en ligne",
    createdAt: "2026-12-01T08:40:00.000Z"
  },
  {
    id: "mov-103",
    productId: "btb-ecran-teinte-medium",
    productName: "\xC9cran Teint\xE9 Medium SPF 50+",
    sku: "BTB-SOL-003",
    type: "out",
    delta: -4,
    previousStock: 4,
    newStock: 0,
    reason: "Commandes boutique en ligne",
    createdAt: "2026-12-01T08:05:00.000Z"
  },
  {
    id: "mov-104",
    productId: "btb-hair-up-ampoules",
    productName: "Hair Up \u2014 Ampoules Anti-Chute",
    sku: "BTB-CHV-007",
    type: "out",
    delta: -3,
    previousStock: 6,
    newStock: 3,
    reason: "Ventes pack densit\xE9",
    createdAt: "2026-12-01T07:45:00.000Z"
  },
  {
    id: "mov-105",
    productId: "btb-babyboop",
    productName: "Babyboop \u2014 Stick Capillaire",
    sku: "BTB-CHV-005",
    type: "in",
    delta: 20,
    previousStock: 14,
    newStock: 34,
    reason: "R\xE9ception fournisseur \xB7 Lot LOT-2611-E",
    createdAt: "2026-11-29T11:10:00.000Z"
  },
  {
    id: "mov-106",
    productId: "btb-oil-miracle",
    productName: "Oil Miracle \u2014 Bain d\u2019Huiles",
    sku: "BTB-CHV-009",
    type: "in",
    delta: 15,
    previousStock: 7,
    newStock: 22,
    reason: "R\xE9ception Atelier Cap Bon",
    createdAt: "2026-11-29T17:50:00.000Z"
  }
];

// src/server/sqliteStore.ts
var VALID_CATEGORIES = [
  "Cheveux",
  "Visage",
  "Solaires",
  "Corps & Hygi\xE8ne"
];
var IS_VERCEL = Boolean(process.env.VERCEL);
var cachedDb = null;
var cachedDbPath = "";
var StoreError = class extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = "StoreError";
    this.statusCode = statusCode;
  }
};
function getDataDir() {
  if (IS_VERCEL) return "/tmp";
  const custom = (process.env.DATA_DIR || "").trim();
  return custom ? path.resolve(custom) : path.resolve(process.cwd(), "data");
}
function getDbPath() {
  return path.join(getDataDir(), IS_VERCEL ? "btb-inventory.db" : "inventory.db");
}
function sanitizeCategory(value) {
  if (typeof value === "string" && VALID_CATEGORIES.includes(value)) {
    return value;
  }
  return "Visage";
}
function toNonNegativeInt(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}
function toPositiveNumber(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n * 100) / 100;
}
function mapRowToProduct(row) {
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
    lastUpdatedBy: row.last_updated_by || void 0
  };
}
function mapRowToMovement(row) {
  const rawType = row.type;
  const type = rawType === "in" || rawType === "out" || rawType === "adjustment" ? rawType : "adjustment";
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
    userName: row.user_name || void 0,
    createdAt: row.created_at
  };
}
function insertProductStmt(db) {
  return db.prepare(`
    INSERT OR REPLACE INTO products (
      id, sku, name, category, format, price_dt, stock, min_stock, target_stock,
      supplier, batch_code, warehouse_zone, image_url, product_url, updated_at, last_updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
}
function insertMovementStmt(db) {
  return db.prepare(`
    INSERT OR REPLACE INTO movements (
      id, product_id, product_name, sku, type, delta, previous_stock, new_stock,
      reason, user_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
}
function seedRows(db, products, movements) {
  const prodStmt = insertProductStmt(db);
  const movStmt = insertMovementStmt(db);
  db.exec("BEGIN IMMEDIATE");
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
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
function loadLegacyJsonIfPresent() {
  const legacyPath = path.join(getDataDir(), "inventory.json");
  try {
    if (!fs.existsSync(legacyPath)) return null;
    const raw = fs.readFileSync(legacyPath, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.movements)) {
      return null;
    }
    if (parsed.products.length === 0) return null;
    return {
      products: parsed.products,
      movements: parsed.movements
    };
  } catch {
    return null;
  }
}
function getDb() {
  const dbPath = getDbPath();
  if (cachedDb && cachedDbPath === dbPath) {
    return cachedDb;
  }
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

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
      warehouse_zone TEXT NOT NULL DEFAULT 'Zone A \xB7 L\u2019Aouina',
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
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM products").get();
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
}
function readInventoryFromDb() {
  const db = getDb();
  const productRows = db.prepare("SELECT * FROM products ORDER BY updated_at DESC").all();
  const movementRows = db.prepare("SELECT * FROM movements ORDER BY created_at DESC LIMIT 250").all();
  return {
    products: productRows.map(mapRowToProduct),
    movements: movementRows.map(mapRowToMovement)
  };
}
function createProductInDb(body, operatorName) {
  const db = getDb();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    throw new StoreError("Le nom du produit est obligatoire.", 400);
  }
  const existingSkus = db.prepare("SELECT sku FROM products").all().map((r) => r.sku.toLowerCase());
  let sku = typeof body.sku === "string" ? body.sku.trim().toUpperCase() : "";
  if (!sku) {
    let seq = existingSkus.length + 1;
    do {
      sku = `BTB-${String(seq).padStart(3, "0")}`;
      seq += 1;
    } while (existingSkus.includes(sku.toLowerCase()));
  } else if (existingSkus.includes(sku.toLowerCase())) {
    throw new StoreError(`La r\xE9f\xE9rence SKU ${sku} existe d\xE9j\xE0.`, 409);
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const initialStock = toNonNegativeInt(body.stock, 0);
  const minStock = toNonNegativeInt(body.minStock, 8);
  const targetStock = Math.max(minStock + 5, toNonNegativeInt(body.targetStock, 25));
  const userName = typeof body.userName === "string" && body.userName.trim() ? body.userName.trim() : operatorName || "Utilisateur";
  const newProduct = {
    id: `btb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    sku,
    name,
    category: sanitizeCategory(body.category),
    format: typeof body.format === "string" && body.format.trim() ? body.format.trim() : "Format standard",
    priceDt: toPositiveNumber(body.priceDt, 49),
    stock: initialStock,
    minStock,
    targetStock,
    supplier: typeof body.supplier === "string" && body.supplier.trim() ? body.supplier.trim() : "Labo Botanique Tunis",
    batchCode: typeof body.batchCode === "string" && body.batchCode.trim() ? body.batchCode.trim() : `LOT-${(/* @__PURE__ */ new Date()).getFullYear().toString().slice(2)}12`,
    warehouseZone: typeof body.warehouseZone === "string" && body.warehouseZone.trim() ? body.warehouseZone.trim() : "Zone A \xB7 L\u2019Aouina",
    imageUrl: typeof body.imageUrl === "string" && body.imageUrl.trim() ? body.imageUrl.trim() : null,
    productUrl: typeof body.productUrl === "string" && body.productUrl.trim() ? body.productUrl.trim() : "https://better-than-beauty.com/tous-nos-produits/",
    updatedAt: now,
    lastUpdatedBy: userName
  };
  db.exec("BEGIN IMMEDIATE");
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
        "in",
        initialStock,
        0,
        initialStock,
        "Cr\xE9ation produit \xB7 Stock initial",
        userName,
        now
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { product: newProduct, inventory: readInventoryFromDb() };
}
function updateProductInDb(id, body, operatorName) {
  const db = getDb();
  const existingRow = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!existingRow) {
    throw new StoreError("Produit introuvable.", 404);
  }
  const existing = mapRowToProduct(existingRow);
  const nextSku = typeof body.sku === "string" && body.sku.trim() ? body.sku.trim().toUpperCase() : existing.sku;
  if (nextSku.toLowerCase() !== existing.sku.toLowerCase()) {
    const others = db.prepare("SELECT sku FROM products WHERE id != ?").all(id);
    if (others.some((r) => r.sku.toLowerCase() === nextSku.toLowerCase())) {
      throw new StoreError(`La r\xE9f\xE9rence SKU ${nextSku} est d\xE9j\xE0 utilis\xE9e.`, 409);
    }
  }
  const nextMinStock = body.minStock !== void 0 ? toNonNegativeInt(body.minStock, existing.minStock) : existing.minStock;
  const nextTargetStock = body.targetStock !== void 0 ? Math.max(nextMinStock, toNonNegativeInt(body.targetStock, existing.targetStock)) : Math.max(nextMinStock, existing.targetStock);
  const nextStock = body.stock !== void 0 ? toNonNegativeInt(body.stock, existing.stock) : existing.stock;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const userName = typeof body.userName === "string" && body.userName.trim() ? body.userName.trim() : operatorName || "Admin";
  const updated = {
    ...existing,
    sku: nextSku,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : existing.name,
    category: body.category !== void 0 ? sanitizeCategory(body.category) : existing.category,
    format: typeof body.format === "string" ? body.format.trim() || existing.format : existing.format,
    priceDt: body.priceDt !== void 0 ? toPositiveNumber(body.priceDt, existing.priceDt) : existing.priceDt,
    stock: nextStock,
    minStock: nextMinStock,
    targetStock: nextTargetStock,
    supplier: typeof body.supplier === "string" ? body.supplier.trim() || existing.supplier : existing.supplier,
    batchCode: typeof body.batchCode === "string" ? body.batchCode.trim() || existing.batchCode : existing.batchCode,
    warehouseZone: typeof body.warehouseZone === "string" ? body.warehouseZone.trim() || existing.warehouseZone : existing.warehouseZone,
    imageUrl: body.imageUrl === null ? null : typeof body.imageUrl === "string" ? body.imageUrl.trim() || null : existing.imageUrl,
    productUrl: typeof body.productUrl === "string" && body.productUrl.trim() ? body.productUrl.trim() : existing.productUrl,
    updatedAt: now,
    lastUpdatedBy: userName
  };
  db.exec("BEGIN IMMEDIATE");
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
    if (nextStock !== existing.stock) {
      insertMovementStmt(db).run(
        `mov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        updated.id,
        updated.name,
        updated.sku,
        "adjustment",
        nextStock - existing.stock,
        existing.stock,
        nextStock,
        "Modification admin du stock",
        userName,
        now
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { product: updated, inventory: readInventoryFromDb() };
}
function adjustStockInDb(id, body, operatorName) {
  const db = getDb();
  const existingRow = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!existingRow) {
    throw new StoreError("Produit introuvable.", 404);
  }
  const product = mapRowToProduct(existingRow);
  const previousStock = product.stock;
  let newStock = previousStock;
  if (typeof body.setStock === "number" && Number.isFinite(body.setStock)) {
    newStock = Math.max(0, Math.round(body.setStock));
  } else if (typeof body.delta === "number" && Number.isFinite(body.delta)) {
    newStock = Math.max(0, previousStock + Math.round(body.delta));
  } else {
    throw new StoreError("Variation de stock invalide.", 400);
  }
  const delta = newStock - previousStock;
  if (delta === 0) {
    return { product, inventory: readInventoryFromDb() };
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const userName = typeof body.userName === "string" && body.userName.trim() ? body.userName.trim() : operatorName || "Utilisateur";
  const updatedProduct = {
    ...product,
    stock: newStock,
    updatedAt: now,
    lastUpdatedBy: userName
  };
  let movementType = delta > 0 ? "in" : "out";
  if (body.type === "adjustment") {
    movementType = "adjustment";
  }
  const defaultReason = delta > 0 ? "Entr\xE9e de stock manuelle" : "En vente \xB7 Sortie de stock";
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : defaultReason;
  const movement = {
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
    createdAt: now
  };
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "UPDATE products SET stock = ?, updated_at = ?, last_updated_by = ? WHERE id = ?"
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
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { product: updatedProduct, movement, inventory: readInventoryFromDb() };
}
function restockBatchInDb(productIds, reason, operatorName) {
  const db = getDb();
  const products = db.prepare("SELECT * FROM products").all().map(mapRowToProduct);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const userName = operatorName || "Utilisateur";
  let updatedCount = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    const updStmt = db.prepare(
      "UPDATE products SET stock = ?, updated_at = ?, last_updated_by = ? WHERE id = ?"
    );
    const movStmt = insertMovementStmt(db);
    for (const product of products) {
      const shouldRestock = productIds.length > 0 ? productIds.includes(product.id) : product.stock <= product.minStock;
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
        "in",
        delta,
        previousStock,
        newStock,
        reason,
        userName,
        now
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { updatedCount, inventory: readInventoryFromDb() };
}
function deleteProductInDb(id) {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM products WHERE id = ?").get(id);
  if (!existing) {
    throw new StoreError("Produit introuvable.", 404);
  }
  db.prepare("DELETE FROM products WHERE id = ?").run(id);
  return { inventory: readInventoryFromDb() };
}
function resetCatalogInDb() {
  const db = getDb();
  db.exec("DELETE FROM movements; DELETE FROM products;");
  seedRows(db, SEED_PRODUCTS, SEED_MOVEMENTS);
  return readInventoryFromDb();
}

// src/server/apiApp.ts
var ADMIN_PASSWORD = (process.env.BTB_ADMIN_PASSWORD || "").trim() || "Better2027";
var APP_ACCESS_LOGIN = (process.env.BTB_ACCESS_LOGIN || "").trim() || "BETTER";
var SESSION_SECRET = (process.env.SESSION_SECRET || "").trim() || crypto.createHash("sha256").update(`${ADMIN_PASSWORD}|${APP_ACCESS_LOGIN}|btb-session`).digest("hex");
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
function constantTimeMatch(a, b) {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function signSessionToken(userName) {
  const payload = {
    userName,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  if (!constantTimeMatch(signature, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    );
    if (typeof parsed.userName !== "string" || !parsed.userName.trim() || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return { userName: parsed.userName.trim(), exp: parsed.exp };
  } catch {
    return null;
  }
}
function requireAuth(req, res, next) {
  const header = req.header("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: "Authentification requise." });
    return;
  }
  const claims = verifySessionToken(match[1].trim());
  if (!claims) {
    res.status(401).json({ error: "Session expir\xE9e. Veuillez vous reconnecter." });
    return;
  }
  req.userName = claims.userName;
  next();
}
function isAdminAuthorized(req) {
  const provided = req.header("x-admin-password") || "";
  return constantTimeMatch(provided, ADMIN_PASSWORD);
}
function sendRouteError(res, err, fallback) {
  if (err instanceof StoreError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: message });
}
function createApiApp() {
  const app = express();
  app.set("etag", false);
  app.use(express.json({ limit: "5mb" }));
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });
  app.post("/api/auth/login", (req, res) => {
    const body = req.body;
    const rawName = typeof body.userName === "string" ? body.userName.trim() : "";
    const rawLogin = typeof body.login === "string" ? body.login.trim() : "";
    if (!rawName) {
      res.status(400).json({ error: "Veuillez saisir votre nom." });
      return;
    }
    if (rawName.length > 60) {
      res.status(400).json({ error: "Le nom ne doit pas d\xE9passer 60 caract\xE8res." });
      return;
    }
    if (!rawLogin) {
      res.status(400).json({ error: "Veuillez saisir le login d\u2019acc\xE8s." });
      return;
    }
    if (!constantTimeMatch(rawLogin.toUpperCase(), APP_ACCESS_LOGIN.toUpperCase())) {
      res.status(401).json({ error: "Login d\u2019acc\xE8s incorrect." });
      return;
    }
    const token = signSessionToken(rawName);
    res.json({ token, userName: rawName });
  });
  app.get("/api/inventory", requireAuth, (_req, res) => {
    try {
      const data = readInventoryFromDb();
      res.json(data);
    } catch (err) {
      sendRouteError(res, err, "Impossible de lire la base de donn\xE9es.");
    }
  });
  app.post("/api/admin/verify", requireAuth, (req, res) => {
    const body = req.body;
    const provided = typeof body.password === "string" ? body.password : "";
    if (!constantTimeMatch(provided, ADMIN_PASSWORD)) {
      res.status(401).json({ error: "Mot de passe administrateur incorrect." });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/products", requireAuth, (req, res) => {
    try {
      const body = req.body;
      const result = createProductInDb(body, req.userName || "Utilisateur");
      res.status(201).json(result);
    } catch (err) {
      sendRouteError(res, err, "Erreur lors de la cr\xE9ation du produit.");
    }
  });
  app.patch("/api/products/:id", requireAuth, (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: "Mot de passe administrateur requis pour modifier un produit."
      });
      return;
    }
    try {
      const id = String(req.params.id || "");
      const body = req.body;
      const result = updateProductInDb(id, body, req.userName || "Admin");
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, "Erreur lors de la modification du produit.");
    }
  });
  app.post("/api/products/:id/adjust", requireAuth, (req, res) => {
    try {
      const id = String(req.params.id || "");
      const body = req.body;
      const result = adjustStockInDb(id, body, req.userName || "Utilisateur");
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, "Erreur lors de la mise \xE0 jour du stock.");
    }
  });
  app.post("/api/restock-batch", requireAuth, (req, res) => {
    try {
      const body = req.body;
      const ids = Array.isArray(body.productIds) ? body.productIds.filter((v) => typeof v === "string") : [];
      const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "R\xE9approvisionnement au stock cible";
      const result = restockBatchInDb(ids, reason, req.userName || "Utilisateur");
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, "Erreur lors du r\xE9approvisionnement group\xE9.");
    }
  });
  app.delete("/api/products/:id", requireAuth, (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: "Mot de passe administrateur requis pour supprimer un produit."
      });
      return;
    }
    try {
      const id = String(req.params.id || "");
      const result = deleteProductInDb(id);
      res.json(result);
    } catch (err) {
      sendRouteError(res, err, "Erreur lors de la suppression du produit.");
    }
  });
  app.post("/api/reset-catalog", requireAuth, (req, res) => {
    if (!isAdminAuthorized(req)) {
      res.status(403).json({
        error: "Mot de passe administrateur requis pour r\xE9initialiser le catalogue."
      });
      return;
    }
    try {
      const fresh = resetCatalogInDb();
      res.json(fresh);
    } catch (err) {
      sendRouteError(res, err, "Impossible de r\xE9initialiser le catalogue.");
    }
  });
  return app;
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
async function startServer() {
  const app = createApiApp();
  const distDir = path2.resolve(process.cwd(), "dist");
  const hasBuiltDist = fs2.existsSync(path2.join(distDir, "index.html"));
  const isProd = process.env.NODE_ENV === "production" || process.env.npm_lifecycle_event === "start" && hasBuiltDist;
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    if (!hasBuiltDist) {
      const { build } = await import("vite");
      await build();
    }
    app.use("/api", (_req, res) => {
      res.status(404).json({ error: "Route API introuvable." });
    });
    app.use(express2.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Better Than Beauty Stock Server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
