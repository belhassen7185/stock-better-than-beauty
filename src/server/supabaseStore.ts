import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SEED_MOVEMENTS, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import type {
  InventoryPayload,
  MovementType,
  Product,
  ProductCategory,
  StockMovement,
} from '../types/inventory.ts';

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  format: string;
  price_dt: number | string;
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

let cachedClient: SupabaseClient | null = null;
let cachedEnvSignature = '';

export class SupabaseStoreError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'SupabaseStoreError';
    this.statusCode = statusCode;
  }
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeSupabaseUrl(raw: string | undefined): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall through to return cleaned string so validation error surfaces clearly
  }
  return cleaned.replace(/\/+$/, '');
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = cleanEnvValue(
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY
  );
  return Boolean(url && key);
}

function getClient(): SupabaseClient {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = cleanEnvValue(
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY
  );

  if (!url || !key) {
    throw new SupabaseStoreError(
      'Variables SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY manquantes.',
      500
    );
  }

  const signature = `${url}|${key}`;
  if (!cachedClient || cachedEnvSignature !== signature) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedEnvSignature = signature;
  }
  return cachedClient;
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

function formatSupabaseError(error: { message?: string; code?: string }, fallback: string): never {
  const msg = error.message || '';
  if (
    error.code === '42P01' ||
    msg.includes('relation') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  ) {
    throw new SupabaseStoreError(
      'Tables Supabase introuvables. Exécutez le script SQL (supabase/schema.sql) dans Supabase SQL Editor.',
      503
    );
  }
  throw new SupabaseStoreError(msg || fallback, 500);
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

function mapProductToRow(product: Product): ProductRow {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    category: product.category,
    format: product.format,
    price_dt: product.priceDt,
    stock: product.stock,
    min_stock: product.minStock,
    target_stock: product.targetStock,
    supplier: product.supplier,
    batch_code: product.batchCode,
    warehouse_zone: product.warehouseZone,
    image_url: product.imageUrl ?? null,
    product_url: product.productUrl,
    updated_at: product.updatedAt,
    last_updated_by: product.lastUpdatedBy ?? null,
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

function mapMovementToRow(movement: StockMovement): MovementRow {
  return {
    id: movement.id,
    product_id: movement.productId,
    product_name: movement.productName,
    sku: movement.sku,
    type: movement.type,
    delta: movement.delta,
    previous_stock: movement.previousStock,
    new_stock: movement.newStock,
    reason: movement.reason,
    user_name: movement.userName ?? null,
    created_at: movement.createdAt,
  };
}

async function ensureSeeded(supabase: SupabaseClient): Promise<void> {
  const { count, error } = await supabase
    .from('btb_products')
    .select('id', { count: 'exact', head: true });

  if (error) {
    formatSupabaseError(error, 'Impossible de vérifier la table Supabase btb_products.');
  }

  if ((count ?? 0) > 0) return;

  const productRows = SEED_PRODUCTS.map(mapProductToRow);
  const { error: prodErr } = await supabase
    .from('btb_products')
    .upsert(productRows, { onConflict: 'id' });

  if (prodErr) {
    formatSupabaseError(prodErr, 'Erreur lors de l’initialisation des produits Supabase.');
  }

  const movementRows = SEED_MOVEMENTS.map(mapMovementToRow);
  if (movementRows.length > 0) {
    const { error: movErr } = await supabase
      .from('btb_movements')
      .upsert(movementRows, { onConflict: 'id' });
    if (movErr) {
      formatSupabaseError(
        movErr,
        'Erreur lors de l’initialisation des mouvements Supabase.'
      );
    }
  }
}

export async function readInventoryFromSupabase(): Promise<InventoryPayload> {
  const supabase = getClient();
  await ensureSeeded(supabase);

  const [prodRes, movRes] = await Promise.all([
    supabase
      .from('btb_products')
      .select('*')
      .order('updated_at', { ascending: false }),
    supabase
      .from('btb_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250),
  ]);

  if (prodRes.error) {
    formatSupabaseError(prodRes.error, 'Impossible de lire les produits Supabase.');
  }
  if (movRes.error) {
    formatSupabaseError(movRes.error, 'Impossible de lire les mouvements Supabase.');
  }

  return {
    products: ((prodRes.data || []) as ProductRow[]).map(mapRowToProduct),
    movements: ((movRes.data || []) as MovementRow[]).map(mapRowToMovement),
  };
}

export async function createProductInSupabase(
  body: Record<string, unknown>,
  operatorName: string
): Promise<{ product: Product; inventory: InventoryPayload }> {
  const supabase = getClient();
  await ensureSeeded(supabase);

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    throw new SupabaseStoreError('Le nom du produit est obligatoire.', 400);
  }

  const { data: existingRows, error: listErr } = await supabase
    .from('btb_products')
    .select('sku');
  if (listErr) {
    formatSupabaseError(listErr, 'Impossible de vérifier la référence SKU.');
  }

  const existingSkus = ((existingRows || []) as Array<{ sku: string }>).map((r) =>
    r.sku.toLowerCase()
  );

  let sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  if (!sku) {
    let seq = existingSkus.length + 1;
    do {
      sku = `BTB-${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (existingSkus.includes(sku.toLowerCase()));
  } else if (existingSkus.includes(sku.toLowerCase())) {
    throw new SupabaseStoreError(`La référence SKU ${sku} existe déjà.`, 409);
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

  const { error: insertProdErr } = await supabase
    .from('btb_products')
    .insert(mapProductToRow(newProduct));
  if (insertProdErr) {
    formatSupabaseError(insertProdErr, 'Impossible d’enregistrer le produit.');
  }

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
    const { error: insertMovErr } = await supabase
      .from('btb_movements')
      .insert(mapMovementToRow(movement));
    if (insertMovErr) {
      formatSupabaseError(insertMovErr, 'Impossible d’enregistrer le mouvement.');
    }
  }

  const inventory = await readInventoryFromSupabase();
  return { product: newProduct, inventory };
}

export async function updateProductInSupabase(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): Promise<{ product: Product; inventory: InventoryPayload }> {
  const supabase = getClient();

  const { data: existingData, error: findErr } = await supabase
    .from('btb_products')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (findErr) {
    formatSupabaseError(findErr, 'Erreur lors de la recherche du produit.');
  }
  if (!existingData) {
    throw new SupabaseStoreError('Produit introuvable.', 404);
  }

  const existing = mapRowToProduct(existingData as ProductRow);
  const nextSku =
    typeof body.sku === 'string' && body.sku.trim() ? body.sku.trim().toUpperCase() : existing.sku;

  if (nextSku.toLowerCase() !== existing.sku.toLowerCase()) {
    const { data: dupRows, error: dupErr } = await supabase
      .from('btb_products')
      .select('id, sku')
      .neq('id', id);
    if (dupErr) {
      formatSupabaseError(dupErr, 'Impossible de vérifier l’unicité SKU.');
    }
    const duplicate = ((dupRows || []) as Array<{ id: string; sku: string }>).some(
      (r) => r.sku.toLowerCase() === nextSku.toLowerCase()
    );
    if (duplicate) {
      throw new SupabaseStoreError(`La référence SKU ${nextSku} est déjà utilisée.`, 409);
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
    body.stock !== undefined ? toNonNegativeInt(body.stock, existing.stock) : existing.stock;
  const now = new Date().toISOString();
  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim()
      : operatorName || 'Admin';

  const updated: Product = {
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

  const { error: updErr } = await supabase
    .from('btb_products')
    .update(mapProductToRow(updated))
    .eq('id', id);

  if (updErr) {
    formatSupabaseError(updErr, 'Impossible de modifier le produit.');
  }

  if (nextStock !== existing.stock) {
    const mov: StockMovement = {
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
    };
    const { error: movErr } = await supabase
      .from('btb_movements')
      .insert(mapMovementToRow(mov));
    if (movErr) {
      formatSupabaseError(movErr, 'Impossible d’enregistrer le mouvement.');
    }
  }

  const inventory = await readInventoryFromSupabase();
  return { product: updated, inventory };
}

export async function adjustStockInSupabase(
  id: string,
  body: Record<string, unknown>,
  operatorName: string
): Promise<{
  product: Product;
  movement?: StockMovement;
  inventory: InventoryPayload;
}> {
  const supabase = getClient();

  const { data: existingData, error: findErr } = await supabase
    .from('btb_products')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (findErr) {
    formatSupabaseError(findErr, 'Erreur lors de la recherche du produit.');
  }
  if (!existingData) {
    throw new SupabaseStoreError('Produit introuvable.', 404);
  }

  const product = mapRowToProduct(existingData as ProductRow);
  const previousStock = product.stock;
  let newStock = previousStock;

  if (typeof body.setStock === 'number' && Number.isFinite(body.setStock)) {
    newStock = Math.max(0, Math.round(body.setStock));
  } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
    newStock = Math.max(0, previousStock + Math.round(body.delta));
  } else {
    throw new SupabaseStoreError('Variation de stock invalide.', 400);
  }

  const delta = newStock - previousStock;
  if (delta === 0) {
    const inventory = await readInventoryFromSupabase();
    return { product, inventory };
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

  const { error: updErr } = await supabase
    .from('btb_products')
    .update({
      stock: newStock,
      updated_at: now,
      last_updated_by: userName,
    })
    .eq('id', id);

  if (updErr) {
    formatSupabaseError(updErr, 'Impossible de mettre à jour le stock.');
  }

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

  const { error: movErr } = await supabase
    .from('btb_movements')
    .insert(mapMovementToRow(movement));
  if (movErr) {
    formatSupabaseError(movErr, 'Impossible d’enregistrer le mouvement.');
  }

  const inventory = await readInventoryFromSupabase();
  return { product: updatedProduct, movement, inventory };
}

export async function restockBatchInSupabase(
  productIds: string[],
  reason: string,
  operatorName: string
): Promise<{ updatedCount: number; inventory: InventoryPayload }> {
  const supabase = getClient();
  const { data: prodRows, error: listErr } = await supabase
    .from('btb_products')
    .select('*');

  if (listErr) {
    formatSupabaseError(listErr, 'Impossible de lire les produits.');
  }

  const products = ((prodRows || []) as ProductRow[]).map(mapRowToProduct);
  const now = new Date().toISOString();
  const userName = operatorName || 'Utilisateur';
  const newMovements: StockMovement[] = [];
  let updatedCount = 0;

  for (const product of products) {
    const shouldRestock =
      productIds.length > 0 ? productIds.includes(product.id) : product.stock <= product.minStock;
    if (!shouldRestock || product.stock >= product.targetStock) continue;

    const previousStock = product.stock;
    const newStock = product.targetStock;
    const delta = newStock - previousStock;
    updatedCount += 1;

    const { error: updErr } = await supabase
      .from('btb_products')
      .update({
        stock: newStock,
        updated_at: now,
        last_updated_by: userName,
      })
      .eq('id', product.id);

    if (updErr) {
      formatSupabaseError(updErr, 'Erreur lors du réapprovisionnement.');
    }

    newMovements.push({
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
  }

  if (newMovements.length > 0) {
    const { error: movErr } = await supabase
      .from('btb_movements')
      .insert(newMovements.map(mapMovementToRow));
    if (movErr) {
      formatSupabaseError(movErr, 'Impossible d’enregistrer les mouvements.');
    }
  }

  const inventory = await readInventoryFromSupabase();
  return { updatedCount, inventory };
}

export async function deleteProductInSupabase(
  id: string
): Promise<{ inventory: InventoryPayload }> {
  const supabase = getClient();

  const { data: existingData, error: findErr } = await supabase
    .from('btb_products')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (findErr) {
    formatSupabaseError(findErr, 'Erreur lors de la recherche du produit.');
  }
  if (!existingData) {
    throw new SupabaseStoreError('Produit introuvable.', 404);
  }

  const { error: delErr } = await supabase
    .from('btb_products')
    .delete()
    .eq('id', id);
  if (delErr) {
    formatSupabaseError(delErr, 'Impossible de supprimer le produit.');
  }

  const inventory = await readInventoryFromSupabase();
  return { inventory };
}

export async function resetCatalogInSupabase(): Promise<InventoryPayload> {
  const supabase = getClient();

  const { error: delMovErr } = await supabase
    .from('btb_movements')
    .delete()
    .neq('id', '');
  if (delMovErr) {
    formatSupabaseError(delMovErr, 'Impossible de réinitialiser les mouvements.');
  }

  const { error: delProdErr } = await supabase
    .from('btb_products')
    .delete()
    .neq('id', '');
  if (delProdErr) {
    formatSupabaseError(delProdErr, 'Impossible de réinitialiser les produits.');
  }

  return await readInventoryFromSupabase();
}
