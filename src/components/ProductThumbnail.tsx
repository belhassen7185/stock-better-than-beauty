import { useEffect, useState } from 'react';
import { Droplets, Flower2, Sun, Leaf } from 'lucide-react';
import type { ProductCategory } from '../types/inventory.ts';

interface ProductThumbnailProps {
  imageUrl: string | null;
  name: string;
  category: ProductCategory;
  size?: 'sm' | 'md' | 'lg' | 'full';
}

const CATEGORY_STYLES: Record<
  ProductCategory,
  { bg: string; iconColor: string; Icon: typeof Sun }
> = {
  Solaires: {
    bg: 'bg-amber-50/80 border-amber-200/70',
    iconColor: 'text-amber-700',
    Icon: Sun,
  },
  Cheveux: {
    bg: 'bg-emerald-50/80 border-emerald-200/70',
    iconColor: 'text-emerald-800',
    Icon: Flower2,
  },
  Visage: {
    bg: 'bg-stone-100 border-stone-200',
    iconColor: 'text-stone-700',
    Icon: Leaf,
  },
  'Corps & Hygiène': {
    bg: 'bg-zinc-100 border-zinc-200',
    iconColor: 'text-zinc-700',
    Icon: Droplets,
  },
};

export function ProductThumbnail({
  imageUrl,
  name,
  category,
  size = 'sm',
}: ProductThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const dimensions =
    size === 'full'
      ? 'w-full aspect-square'
      : size === 'lg'
        ? 'w-20 h-20 rounded-xl'
        : size === 'md'
          ? 'w-12 h-12 rounded-lg'
          : 'w-10 h-10 rounded-lg';

  const iconSize =
    size === 'full'
      ? 'w-11 h-11'
      : size === 'lg'
        ? 'w-7 h-7'
        : size === 'md'
          ? 'w-5 h-5'
          : 'w-4 h-4';

  const config = CATEGORY_STYLES[category];
  const Icon = config.Icon;

  if (!imageUrl || hasError) {
    return (
      <div
        className={`${dimensions} ${config.bg} ${size === 'full' ? 'border-b' : 'border'} flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <Icon className={`${iconSize} ${config.iconColor}`} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div
      className={`${dimensions} ${size === 'full' ? 'border-b border-zinc-200' : 'border border-zinc-200'} bg-zinc-100 overflow-hidden shrink-0`}
    >
      <img
        src={imageUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
