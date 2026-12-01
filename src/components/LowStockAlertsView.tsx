import { useState } from 'react';
import { Check, ClipboardCopy, PackageCheck, RefreshCw } from 'lucide-react';
import type { Product } from '../types/inventory.ts';
import {
  buildSupplierOrderText,
  formatDt,
  getRecommendedOrderQty,
  getStockStatus,
} from '../utils/inventoryUtils.ts';
import { ProductThumbnail } from './ProductThumbnail.tsx';
import { StockStatusIndicator } from './StockStatusIndicator.tsx';

interface LowStockAlertsViewProps {
  products: Product[];
  busyProductId: string | null;
  isBatchBusy: boolean;
  onRestockProduct: (product: Product) => Promise<void>;
  onRestockAllAlerts: (productIds: string[]) => Promise<void>;
  onUpdateThreshold: (productId: string, minStock: number) => Promise<void>;
  onSelectProduct: (product: Product) => void;
}

export function LowStockAlertsView({
  products,
  busyProductId,
  isBatchBusy,
  onRestockProduct,
  onRestockAllAlerts,
  onUpdateThreshold,
  onSelectProduct,
}: LowStockAlertsViewProps) {
  const [copiedOrder, setCopiedOrder] = useState(false);

  const alertProducts = products
    .filter((p) => getStockStatus(p) !== 'ok')
    .sort((a, b) => {
      if (a.stock === 0 && b.stock > 0) return -1;
      if (b.stock === 0 && a.stock > 0) return 1;
      const ratioA = a.minStock > 0 ? a.stock / a.minStock : 1;
      const ratioB = b.minStock > 0 ? b.stock / b.minStock : 1;
      return ratioA - ratioB;
    });

  const outCount = alertProducts.filter((p) => p.stock === 0).length;
  const lowCount = alertProducts.length - outCount;
  const totalRecommendedUnits = alertProducts.reduce(
    (sum, p) => sum + getRecommendedOrderQty(p),
    0
  );
  const totalEstimatedCost = alertProducts.reduce(
    (sum, p) => sum + getRecommendedOrderQty(p) * p.priceDt,
    0
  );

  async function handleCopyOrder() {
    if (alertProducts.length === 0) return;
    const text = buildSupplierOrderText(alertProducts);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOrder(true);
      setTimeout(() => setCopiedOrder(false), 2500);
    } catch {
      setCopiedOrder(false);
    }
  }

  if (alertProducts.length === 0) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
          <PackageCheck className="w-6 h-6" strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-zinc-900">
          Tous les niveaux de stock sont sains
        </h2>
        <p className="mt-1.5 text-sm text-zinc-500 max-w-md mx-auto">
          Aucun produit de votre catalogue Better Than Beauty n’est actuellement en rupture ou sous son seuil d’alerte minimum.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-zinc-900">
            Plan de réapprovisionnement actif
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 font-mono tabular-nums">
            <span className="text-red-600 font-semibold">{outCount} rupture{outCount > 1 ? 's' : ''}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 font-semibold">{lowCount} stock{lowCount > 1 ? 's' : ''} bas</span>
            <span aria-hidden="true">·</span>
            <span>{totalRecommendedUnits} unités à commander</span>
            <span aria-hidden="true">·</span>
            <span>Valeur : {formatDt(totalEstimatedCost)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyOrder()}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
          >
            {copiedOrder ? (
              <>
                <Check className="w-4 h-4 text-emerald-700" />
                <span>Bon copié</span>
              </>
            ) : (
              <>
                <ClipboardCopy className="w-4 h-4" />
                <span>Copier bon fournisseur</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isBatchBusy}
            onClick={() => void onRestockAllAlerts(alertProducts.map((p) => p.id))}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${isBatchBusy ? 'animate-spin' : ''}`} />
            <span>Tout réapprovisionner ({totalRecommendedUnits} u.)</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-medium text-zinc-500">
                <th className="py-3 pl-5 pr-3">Produit & Fournisseur</th>
                <th className="py-3 px-3">Statut</th>
                <th className="py-3 px-3 text-right">Stock actuel</th>
                <th className="py-3 px-3 text-right">Seuil alerte</th>
                <th className="py-3 px-3 text-right">Cible</th>
                <th className="py-3 px-3 text-right">À commander</th>
                <th className="py-3 pl-3 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {alertProducts.map((product) => {
                const status = getStockStatus(product);
                const recommended = getRecommendedOrderQty(product);
                const isBusy = busyProductId === product.id || isBatchBusy;

                return (
                  <tr key={product.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-3.5 pl-5 pr-3">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 rounded-lg"
                      >
                        <ProductThumbnail
                          imageUrl={product.imageUrl}
                          name={product.name}
                          category={product.category}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 group-hover:text-emerald-900 truncate max-w-[240px]">
                            {product.name}
                          </p>
                          <p className="text-xs text-zinc-500 truncate max-w-[260px]">
                            <span>{product.supplier}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">{product.sku}</span>
                          </p>
                        </div>
                      </button>
                    </td>

                    <td className="py-3.5 px-3">
                      <StockStatusIndicator status={status} />
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-zinc-900">
                      {product.stock}
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        max={999}
                        value={product.minStock}
                        aria-label={`Seuil minimum pour ${product.name}`}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          void onUpdateThreshold(product.id, val);
                        }}
                        className="w-16 text-right font-mono tabular-nums text-xs py-1.5 px-2 border border-zinc-200 rounded-md bg-zinc-50 focus:bg-white focus:border-emerald-800 focus:outline-none"
                      />
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-500">
                      {product.targetStock}
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap">
                      +{recommended} u.
                    </td>

                    <td className="py-3.5 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onRestockProduct(product)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Réapprovisionner</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
