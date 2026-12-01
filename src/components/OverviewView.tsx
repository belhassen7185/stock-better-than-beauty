import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Search,
  X,
} from 'lucide-react';
import type { Product, ProductCategory, StockMovement } from '../types/inventory.ts';
import { getStockStatus } from '../utils/inventoryUtils.ts';
import { ProductThumbnail } from './ProductThumbnail.tsx';
import { StockStatusIndicator } from './StockStatusIndicator.tsx';

interface OverviewViewProps {
  products: Product[];
  movements: StockMovement[];
  busyProductId: string | null;
  onAdjustStock: (productId: string, delta: number, reason?: string) => Promise<void>;
  onRestockProduct: (product: Product) => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onNavigateAlerts: () => void;
  onNavigateInventory: (category?: ProductCategory | 'Toutes') => void;
  onNavigateMovements: () => void;
}

type CatalogFilter = 'Tous' | 'Alertes' | ProductCategory;

const FILTER_OPTIONS: CatalogFilter[] = [
  'Tous',
  'Alertes',
  'Solaires',
  'Cheveux',
  'Visage',
  'Corps & Hygiène',
];

export function OverviewView({
  products,
  onSelectProduct,
  onNavigateAlerts,
  onNavigateInventory,
}: OverviewViewProps) {
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('Tous');
  const [searchQuery, setSearchQuery] = useState('');

  const outProducts = useMemo(
    () => products.filter((p) => getStockStatus(p) === 'out'),
    [products]
  );
  const lowProducts = useMemo(
    () => products.filter((p) => getStockStatus(p) === 'low'),
    [products]
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (catalogFilter === 'Alertes') {
        if (getStockStatus(product) === 'ok') return false;
      } else if (catalogFilter !== 'Tous') {
        if (product.category !== catalogFilter) return false;
      }

      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q)
      );
    });
  }, [products, catalogFilter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onNavigateAlerts}
          className="text-left bg-white border border-zinc-200 rounded-xl p-5 hover:border-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Alertes niveau bas</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold text-amber-700 font-mono tabular-nums">
              {lowProducts.length}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
              <span>Voir les alertes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Produits sous leur seuil minimum de réapprovisionnement
          </p>
        </button>

        <button
          type="button"
          onClick={onNavigateAlerts}
          className="text-left bg-white border border-zinc-200 rounded-xl p-5 hover:border-red-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800"
        >
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Ruptures critiques</span>
            <AlertOctagon className="w-4 h-4 text-red-600" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-semibold text-red-600 font-mono tabular-nums">
              {outProducts.length}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-red-600 font-medium">
              <span>Traiter les ruptures</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Références à zéro unité disponibles à la vente
          </p>
        </button>
      </div>

      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              Catalogue des produits
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Cliquez sur un produit pour consulter ou modifier sa fiche complète
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un produit..."
                className="w-full min-h-[40px] pl-9 pr-8 py-2 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-emerald-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigateInventory('Toutes')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
            >
              <span>Voir l’inventaire</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setCatalogFilter(option)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                catalogFilter === option
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300 hover:text-zinc-900'
              }`}
            >
              {option === 'Alertes'
                ? `En alerte (${lowProducts.length + outProducts.length})`
                : option}
            </button>
          ))}
        </div>

        {visibleProducts.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-zinc-900">
              Aucun produit trouvé pour ce filtre
            </p>
            <button
              type="button"
              onClick={() => {
                setCatalogFilter('Tous');
                setSearchQuery('');
              }}
              className="mt-3 min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            >
              Afficher tous les produits
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {visibleProducts.map((product) => {
              const status = getStockStatus(product);

              return (
                <article
                  key={product.id}
                  className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col hover:border-zinc-300 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="h-full flex flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-800 group"
                  >
                    <ProductThumbnail
                      imageUrl={product.imageUrl}
                      name={product.name}
                      category={product.category}
                      size="full"
                    />
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <h3 className="text-sm font-semibold text-zinc-900 group-hover:text-emerald-900 line-clamp-2 min-h-[40px]">
                        {product.name}
                      </h3>

                      <div className="w-full flex flex-col items-center justify-center gap-2 pt-1">
                        <div className="flex items-baseline justify-center gap-1.5">
                          <span
                            className={`text-2xl font-bold font-mono tabular-nums leading-none ${
                              status === 'out'
                                ? 'text-red-600'
                                : status === 'low'
                                  ? 'text-amber-700'
                                  : 'text-zinc-900'
                            }`}
                          >
                            {product.stock}
                          </span>
                          <span className="text-xs text-zinc-500">en stock</span>
                        </div>
                        <StockStatusIndicator status={status} />
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
