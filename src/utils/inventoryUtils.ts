import type { Product, StockStatus } from '../types/inventory.ts';

export function getStockStatus(product: Pick<Product, 'stock' | 'minStock'>): StockStatus {
  if (product.stock <= 0) return 'out';
  if (product.stock <= product.minStock) return 'low';
  return 'ok';
}

export function getRecommendedOrderQty(product: Pick<Product, 'stock' | 'minStock' | 'targetStock'>): number {
  if (product.stock > product.minStock) return 0;
  return Math.max(1, product.targetStock - product.stock);
}

export function formatDt(value: number): string {
  return `${new Intl.NumberFormat('fr-TN', {
    maximumFractionDigits: 2,
  }).format(value)} DT`;
}

export function formatDateTimeFr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function exportInventoryCsv(products: Product[]): void {
  const now = new Date();
  const exportDate = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(now);

  const headers = ['Date du jour', 'Produit', 'Stock actuel', 'Statut'];

  const statusLabels: Record<StockStatus, string> = {
    out: 'Rupture',
    low: 'Stock bas',
    ok: 'En stock',
  };

  const escapeCsvCell = (cell: string) => `"${cell.replace(/"/g, '""')}"`;

  const rows = products.map((p) => {
    const status = statusLabels[getStockStatus(p)];
    return [exportDate, p.name, p.stock.toString(), status]
      .map(escapeCsvCell)
      .join(';');
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = now.toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `better-than-beauty-stock-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildSupplierOrderText(alertProducts: Product[]): string {
  const lines = [
    'BON DE RÉAPPROVISIONNEMENT — BETTER THAN BEAUTY',
    `Date : ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date())}`,
    '',
    ...alertProducts.map((p) => {
      const qty = getRecommendedOrderQty(p);
      const state = p.stock === 0 ? 'RUPTURE' : 'STOCK BAS';
      return `- [${state}] ${p.name} (${p.sku}) : commander ${qty} u. (stock actuel : ${p.stock} / cible : ${p.targetStock})`;
    }),
  ];
  return lines.join('\n');
}
