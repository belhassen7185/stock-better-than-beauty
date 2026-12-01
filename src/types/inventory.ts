export type ProductCategory =
  | 'Cheveux'
  | 'Visage'
  | 'Solaires'
  | 'Corps & Hygiène';

export type StockStatus = 'out' | 'low' | 'ok';

export type MovementType = 'in' | 'out' | 'adjustment';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  format: string;
  priceDt: number;
  stock: number;
  minStock: number;
  targetStock: number;
  supplier: string;
  batchCode: string;
  warehouseZone: string;
  imageUrl: string | null;
  productUrl: string;
  updatedAt: string;
  lastUpdatedBy?: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: MovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  userName?: string;
  createdAt: string;
}

export interface InventoryPayload {
  products: Product[];
  movements: StockMovement[];
}

export interface ProductInput {
  name: string;
  stock: number;
  imageUrl?: string | null;
  userName?: string;
  sku?: string;
  category?: ProductCategory;
  format?: string;
  priceDt?: number;
  minStock?: number;
  targetStock?: number;
  supplier?: string;
  batchCode?: string;
  warehouseZone?: string;
  productUrl?: string;
}
