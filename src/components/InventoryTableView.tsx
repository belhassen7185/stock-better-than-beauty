import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Pencil, Search, ShoppingBag, Trash2, User, X } from 'lucide-react';
import type { Product, ProductCategory } from '../types/inventory.ts';
import { formatDateTimeFr, getStockStatus } from '../utils/inventoryUtils.ts';
import { ProductThumbnail } from './ProductThumbnail.tsx';

interface InventoryTableViewProps {
  products: Product[];
  selectedCategory: ProductCategory | 'Toutes';
  onCategoryChange: (category: ProductCategory | 'Toutes') => void;
  busyProductId: string | null;
  currentUserName: string;
  onUserNameChange: (name: string) => void;
  onRecordSale: (product: Product, quantity: number, userName: string) => Promise<void>;
  onSelectProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onOpenCreateModal: () => void;
}

export function InventoryTableView({
  products,
  selectedCategory,
  onCategoryChange,
  busyProductId,
  currentUserName,
  onUserNameChange,
  onRecordSale,
  onSelectProduct,
  onDeleteProduct,
  onOpenCreateModal,
}: InventoryTableViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [saleProduct, setSaleProduct] = useState<Product | null>(null);
  const [saleQty, setSaleQty] = useState('1');
  const [saleUser, setSaleUser] = useState(currentUserName);
  const [saleStep, setSaleStep] = useState<'quantity' | 'confirm'>('quantity');
  const [saleError, setSaleError] = useState<string | null>(null);

  useEffect(() => {
    setSaleUser(currentUserName);
  }, [currentUserName]);

  useEffect(() => {
    if (!saleProduct) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSaleProduct(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saleProduct]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (selectedCategory !== 'Toutes' && product.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.sku.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchQuery]);

  function openSalePrompt(product: Product) {
    setSaleProduct(product);
    setSaleQty('1');
    setSaleUser(currentUserName);
    setSaleStep('quantity');
    setSaleError(null);
  }

  function handleQuantitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!saleProduct) return;
    const qty = Math.round(Number(saleQty));
    if (!Number.isFinite(qty) || qty < 1) {
      setSaleError('Veuillez entrer une quantité valide (au moins 1).');
      return;
    }
    if (qty > saleProduct.stock) {
      setSaleError(
        `Quantité insuffisante : il reste ${saleProduct.stock} unité${saleProduct.stock > 1 ? 's' : ''} en stock.`
      );
      return;
    }
    if (!saleUser.trim()) {
      setSaleError('Veuillez indiquer le nom d’utilisateur.');
      return;
    }
    setSaleError(null);
    setSaleStep('confirm');
  }

  async function handleConfirmSale() {
    if (!saleProduct) return;
    const qty = Math.round(Number(saleQty));
    const cleanUser = saleUser.trim() || 'Belhassen';
    onUserNameChange(cleanUser);
    await onRecordSale(saleProduct, qty, cleanUser);
    setSaleProduct(null);
  }

  const parsedQty = Math.max(0, Math.round(Number(saleQty) || 0));
  const projectedStock = saleProduct ? Math.max(0, saleProduct.stock - parsedQty) : 0;
  const projectedStatus = saleProduct
    ? getStockStatus({ stock: projectedStock, minStock: saleProduct.minStock })
    : 'ok';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un produit..."
            className="w-full min-h-[40px] pl-9 pr-9 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-emerald-800"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          {selectedCategory !== 'Toutes' && (
            <button
              type="button"
              onClick={() => onCategoryChange('Toutes')}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
            >
              Catégorie : {selectedCategory} ×
            </button>
          )}
          <span className="font-mono tabular-nums">
            {filteredProducts.length} produit{filteredProducts.length > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-zinc-900">
            Aucun produit trouvé
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onCategoryChange('Toutes');
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            >
              Tout afficher
            </button>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-zinc-900 text-white hover:bg-zinc-800"
            >
              Nouveau produit
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredProducts.map((product) => {
            const isOut = product.stock <= 0;
            const isBusy = busyProductId === product.id;

            return (
              <article
                key={product.id}
                className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col hover:border-zinc-300 transition-colors"
              >
                <div className="flex flex-col">
                  <div className="relative">
                    <ProductThumbnail
                      imageUrl={product.imageUrl}
                      name={product.name}
                      category={product.category}
                      size="full"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      aria-label={`Modifier ${product.name}`}
                      title="Modifier le produit (Admin)"
                      className="absolute top-2.5 left-2.5 w-9 h-9 rounded-lg bg-white/92 backdrop-blur-xs border border-zinc-200 text-zinc-700 hover:bg-white hover:text-zinc-900 shadow-xs flex items-center justify-center transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteProduct(product)}
                      aria-label={`Supprimer ${product.name}`}
                      title="Supprimer le produit (Admin)"
                      className="absolute top-2.5 right-2.5 w-9 h-9 rounded-lg bg-white/92 backdrop-blur-xs border border-zinc-200 text-zinc-600 hover:bg-white hover:text-red-700 hover:border-red-200 shadow-xs disabled:opacity-50 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="px-3.5 pt-3 pb-2 text-center">
                    <h3 className="text-sm font-semibold text-zinc-900 line-clamp-2 min-h-[40px]">
                      {product.name}
                    </h3>
                    <div className="mt-2 flex items-baseline justify-center gap-1.5">
                      <span
                        className={`text-xl font-bold font-mono tabular-nums leading-none ${
                          isOut ? 'text-red-600' : 'text-zinc-900'
                        }`}
                      >
                        {product.stock}
                      </span>
                      <span className="text-xs text-zinc-500">en stock</span>
                    </div>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5 mt-auto pt-2">
                  <button
                    type="button"
                    disabled={isOut || isBusy}
                    onClick={() => openSalePrompt(product)}
                    className={`w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      isOut
                        ? 'bg-zinc-100 text-zinc-400 cursor-not-allowed'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    <span>{isOut ? 'Rupture' : 'En vente'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {saleProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/45"
          role="dialog"
          aria-modal="true"
          aria-label={`Mise en vente — ${saleProduct.name}`}
          onClick={() => setSaleProduct(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-zinc-200 rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ProductThumbnail
                  imageUrl={saleProduct.imageUrl}
                  name={saleProduct.name}
                  category={saleProduct.category}
                  size="sm"
                />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-zinc-900 truncate">
                    {saleProduct.name}
                  </h2>
                  <p className="text-xs text-zinc-500 font-mono tabular-nums">
                    Disponible : {saleProduct.stock} unité{saleProduct.stock > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaleProduct(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {saleStep === 'quantity' ? (
              <form onSubmit={handleQuantitySubmit} className="p-5 space-y-4">
                {saleError && (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-700">
                    {saleError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="sale-quantity-input"
                    className="block text-sm font-medium text-zinc-900 mb-1.5"
                  >
                    Combien ?
                  </label>
                  <input
                    id="sale-quantity-input"
                    type="number"
                    min={1}
                    max={saleProduct.stock}
                    autoFocus
                    required
                    value={saleQty}
                    onChange={(e) => setSaleQty(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tabular-nums border border-zinc-300 rounded-lg focus:outline-none focus:border-emerald-800"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sale-username-input"
                    className="block text-xs font-medium text-zinc-600 mb-1.5"
                  >
                    Nom d’utilisateur
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="sale-username-input"
                      type="text"
                      required
                      value={saleUser}
                      onChange={(e) => setSaleUser(e.target.value)}
                      placeholder="Votre nom"
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-200 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSaleProduct(null)}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800"
                  >
                    Continuer
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5 space-y-4">
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Confirmer la mise à jour du stock ?</span>
                  </div>
                  <p className="text-xs text-amber-900/90">
                    Vous allez retirer{' '}
                    <strong className="font-mono tabular-nums">{parsedQty}</strong>{' '}
                    unité{parsedQty > 1 ? 's' : ''} de{' '}
                    <strong>{saleProduct.name}</strong>.
                  </p>
                </div>

                <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100 text-xs">
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-zinc-500">Stock mis à jour</span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-900">
                      {saleProduct.stock} → {projectedStock}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-zinc-500">Utilisateur</span>
                    <span className="font-medium text-zinc-900">{saleUser.trim()}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-zinc-500">Date & heure</span>
                    <span className="font-mono tabular-nums text-zinc-700">
                      {formatDateTimeFr(new Date().toISOString())}
                    </span>
                  </div>
                </div>

                {projectedStatus !== 'ok' && (
                  <p className="text-xs font-medium text-amber-800">
                    {projectedStatus === 'out'
                      ? 'Attention : cette vente mettra ce produit en rupture de stock.'
                      : `Attention : le stock passera sous le seuil d’alerte (${saleProduct.minStock}).`}
                  </p>
                )}

                <div className="pt-2 border-t border-zinc-200 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSaleStep('quantity')}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    disabled={busyProductId === saleProduct.id}
                    onClick={() => void handleConfirmSale()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirmer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
