import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Minus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { Product, ProductCategory, StockMovement } from '../types/inventory.ts';
import { formatDateTimeFr, formatDt, getStockStatus } from '../utils/inventoryUtils.ts';
import { ProductThumbnail } from './ProductThumbnail.tsx';
import { StockStatusIndicator } from './StockStatusIndicator.tsx';

interface ProductDetailDrawerProps {
  product: Product | null;
  movements: StockMovement[];
  isBusy: boolean;
  onClose: () => void;
  onAdjustStock: (
    productId: string,
    delta: number,
    reason?: string,
    type?: 'in' | 'out' | 'adjustment'
  ) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    patch: Partial<Product>
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
}

const CATEGORIES: ProductCategory[] = [
  'Solaires',
  'Cheveux',
  'Visage',
  'Corps & Hygiène',
];

export function ProductDetailDrawer({
  product,
  movements,
  isBusy,
  onClose,
  onAdjustStock,
  onUpdateProduct,
  onDeleteProduct,
}: ProductDetailDrawerProps) {
  const [qty, setQty] = useState(5);
  const [reason, setReason] = useState('Réception fournisseur');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Solaires');
  const [priceDt, setPriceDt] = useState(0);
  const [stock, setStock] = useState(0);
  const [minStock, setMinStock] = useState(8);
  const [targetStock, setTargetStock] = useState(25);
  const [warehouseZone, setWarehouseZone] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!product) return;
    setName(product.name);
    setCategory(product.category);
    setPriceDt(product.priceDt);
    setStock(product.stock);
    setMinStock(product.minStock);
    setTargetStock(product.targetStock);
    setWarehouseZone(product.warehouseZone);
    setBatchCode(product.batchCode);
    setConfirmDelete(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const status = getStockStatus(product);
  const productMovements = movements
    .filter((m) => m.productId === product.id)
    .slice(0, 6);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    await onUpdateProduct(product.id, {
      name: name.trim() || product.name,
      category,
      priceDt: Math.max(0, Number(priceDt) || 0),
      stock: Math.max(0, Math.round(Number(stock) || 0)),
      minStock: Math.max(0, Math.round(Number(minStock) || 0)),
      targetStock: Math.max(1, Math.round(Number(targetStock) || 1)),
      warehouseZone: warehouseZone.trim() || product.warehouseZone,
      batchCode: batchCode.trim() || product.batchCode,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/35"
      role="dialog"
      aria-modal="true"
      aria-label={`Gestion du produit ${product.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white h-full border-l border-zinc-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <ProductThumbnail
              imageUrl={product.imageUrl}
              name={product.name}
              category={product.category}
              size="md"
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-zinc-900 truncate">
                {product.name}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5 truncate">
                <span className="font-mono">{product.sku}</span>
                <span aria-hidden="true"> · </span>
                <span>{product.format}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche"
            className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs text-zinc-500">Stock disponible</span>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-semibold font-mono tabular-nums text-zinc-900">
                    {product.stock}
                  </span>
                  <span className="text-xs text-zinc-500 font-mono tabular-nums">
                    / seuil {product.minStock} · cible {product.targetStock}
                  </span>
                </div>
              </div>
              <StockStatusIndicator status={status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Quantité
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Motif du mouvement
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                >
                  <option value="Réception fournisseur">Réception fournisseur</option>
                  <option value="Commande site web">Commande site web</option>
                  <option value="Inventaire physique">Inventaire physique</option>
                  <option value="Retour client">Retour client</option>
                  <option value="Échantillon / Promotion">Échantillon / Promotion</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isBusy || product.stock <= 0}
                onClick={() => void onAdjustStock(product.id, -qty, reason, 'out')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>Retirer {qty}</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onAdjustStock(product.id, qty, reason, 'in')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter {qty}</span>
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900">
                Paramètres & seuils d’alerte
              </h3>
              <a
                href={product.productUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-emerald-800 hover:underline"
              >
                <span>Voir sur le site</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Nom du produit
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Quantité en stock
                </label>
                <input
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(Number(e.target.value))}
                  required
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Catégorie
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Prix unitaire (DT)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={priceDt}
                  onChange={(e) => setPriceDt(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Seuil alerte bas
                </label>
                <input
                  type="number"
                  min={0}
                  value={minStock}
                  onChange={(e) => setMinStock(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Stock cible
                </label>
                <input
                  type="number"
                  min={1}
                  value={targetStock}
                  onChange={(e) => setTargetStock(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Emplacement dépôt
                </label>
                <input
                  type="text"
                  value={warehouseZone}
                  onChange={(e) => setWarehouseZone(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">
                  Numéro de lot
                </label>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-zinc-500 font-mono tabular-nums">
                Valeur en stock : {formatDt(product.stock * product.priceDt)}
              </span>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer</span>
              </button>
            </div>
          </form>

          <div className="border-t border-zinc-200 pt-5 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">
              Historique du produit
            </h3>
            {productMovements.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Aucun mouvement récent enregistré pour cette référence.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg overflow-hidden">
                {productMovements.map((mov) => (
                  <div
                    key={mov.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-800 truncate">
                        {mov.reason}
                      </p>
                      <p className="text-zinc-500 mt-0.5">
                        {formatDateTimeFr(mov.createdAt)}
                        {mov.userName ? ` · ${mov.userName}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold shrink-0 ${
                        mov.delta > 0 ? 'text-emerald-700' : 'text-zinc-800'
                      }`}
                    >
                      {mov.delta > 0 ? `+${mov.delta}` : mov.delta} ({mov.newStock})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-200 pt-5">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Supprimer cette référence</span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-red-200 bg-red-50">
                <span className="text-xs font-medium text-red-800">
                  Confirmer la suppression définitive ?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[36px] px-2.5 rounded-md bg-white border border-zinc-200 text-xs font-medium text-zinc-700"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDeleteProduct(product.id)}
                    className="min-h-[36px] px-2.5 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
