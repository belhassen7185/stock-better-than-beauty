import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import type { Product, ProductInput } from '../types/inventory.ts';

interface ProductModalProps {
  isOpen: boolean;
  isBusy: boolean;
  errorMessage: string | null;
  currentUserName: string;
  initialProduct?: Product | null;
  onClose: () => void;
  onSubmit: (input: ProductInput) => Promise<void>;
  onDelete?: (productId: string) => Promise<void>;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format d’image non reconnu.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier.'));
      }
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  let objectUrl: string | null = null;
  let img: HTMLImageElement;

  try {
    objectUrl = URL.createObjectURL(file);
    img = await loadImageElement(objectUrl);
  } catch {
    const dataUrl = await readFileAsDataUrl(file);
    img = await loadImageElement(dataUrl);
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const encode = (maxSide: number, quality: number): string => {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossible de traiter l’image.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let result = encode(600, 0.85);
  if (result.length > 185_000) {
    result = encode(480, 0.72);
  }
  if (result.length > 185_000) {
    result = encode(360, 0.6);
  }
  if (result.length > 185_000) {
    result = encode(280, 0.52);
  }
  return result;
}

export function ProductModal({
  isOpen,
  isBusy,
  errorMessage,
  currentUserName,
  initialProduct = null,
  onClose,
  onSubmit,
  onDelete,
}: ProductModalProps) {
  const isEditing = Boolean(initialProduct);
  const [name, setName] = useState('');
  const [stock, setStock] = useState('10');
  const [minStock, setMinStock] = useState('5');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isImageProcessing, setIsImageProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastInitKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      lastInitKeyRef.current = null;
      return;
    }

    const sessionKey = initialProduct ? `edit:${initialProduct.id}` : 'create';
    if (lastInitKeyRef.current === sessionKey) {
      return;
    }
    lastInitKeyRef.current = sessionKey;

    if (initialProduct) {
      setName(initialProduct.name);
      setStock(String(initialProduct.stock));
      setMinStock(String(initialProduct.minStock));
      setImageUrl(initialProduct.imageUrl);
    } else {
      setName('');
      setStock('10');
      setMinStock('5');
      setImageUrl(null);
    }
    setIsImageProcessing(false);
    setLocalError(null);
    setConfirmDelete(false);
  }, [isOpen, initialProduct]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (!file) return;

    setLocalError(null);
    setIsImageProcessing(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setImageUrl(dataUrl);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Erreur lors du chargement de l’image.'
      );
    } finally {
      setIsImageProcessing(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isImageProcessing) return;
    if (!name.trim()) {
      setLocalError('Veuillez saisir le nom du produit.');
      return;
    }
    await onSubmit({
      name: name.trim(),
      stock: Math.max(0, Math.round(Number(stock) || 0)),
      minStock: Math.max(0, Math.round(Number(minStock) || 0)),
      imageUrl,
      userName: currentUserName,
    });
  }

  const displayError = errorMessage || localError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/40"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Modifier le produit' : 'Ajouter un nouveau produit'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-zinc-200 rounded-xl overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-zinc-900">
            {isEditing ? 'Modifier le produit' : 'Ajouter un nouveau produit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="p-6 space-y-5">
          {displayError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-700">
              {displayError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-2">
              Image produit
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {imageUrl ? (
              <div className="relative w-full aspect-square max-h-56 rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
                <img
                  src={imageUrl}
                  alt="Aperçu du produit"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isImageProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-lg bg-white/95 border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-white shadow-xs disabled:opacity-50"
                  >
                    {isImageProcessing ? 'Chargement...' : 'Changer'}
                  </button>
                  <button
                    type="button"
                    disabled={isImageProcessing}
                    onClick={() => {
                      setImageUrl(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Supprimer l’image"
                    className="w-9 h-9 rounded-lg bg-white/95 border border-zinc-200 flex items-center justify-center text-red-600 hover:bg-white shadow-xs disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isImageProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 px-4 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 hover:bg-zinc-100/80 hover:border-zinc-400 transition-colors flex flex-col items-center justify-center gap-2 text-zinc-600 disabled:opacity-60"
              >
                <ImagePlus className="w-7 h-7 text-zinc-400" strokeWidth={1.5} />
                <span className="text-xs font-medium text-zinc-800">
                  {isImageProcessing
                    ? 'Traitement de l’image...'
                    : 'Choisir une image produit'}
                </span>
                <span className="text-xs text-zinc-400">
                  PNG, JPG ou WEBP depuis votre appareil
                </span>
              </button>
            )}
          </div>

          <div>
            <label
              htmlFor="new-product-name"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Nom produit
            </label>
            <input
              id="new-product-name"
              type="text"
              required
              placeholder="Ex. Sérum Éclat Vitamine C"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
            />
          </div>

          <div>
            <label
              htmlFor="new-product-qty"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Quantité
            </label>
            <input
              id="new-product-qty"
              type="number"
              min={0}
              required
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
            />
          </div>

          <div>
            <label
              htmlFor="new-product-min-stock"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Seuil d’alerte (niveau bas)
            </label>
            <input
              id="new-product-min-stock"
              type="number"
              min={0}
              required
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-800"
            />
          </div>

          <div className="pt-3 border-t border-zinc-200 flex items-center justify-between gap-2.5">
            {isEditing && initialProduct && onDelete ? (
              !confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDelete(initialProduct.id)}
                    className="min-h-[36px] px-3 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700"
                  >
                    Non
                  </button>
                </div>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isBusy || isImageProcessing}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50"
              >
                {isImageProcessing
                  ? 'Chargement image...'
                  : isBusy
                    ? 'Enregistrement...'
                    : isEditing
                      ? 'Enregistrer'
                      : 'Ajouter le produit'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
