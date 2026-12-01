import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { StockStatus } from '../types/inventory.ts';

interface StockStatusIndicatorProps {
  status: StockStatus;
  compact?: boolean;
}

export function StockStatusIndicator({ status, compact = false }: StockStatusIndicatorProps) {
  if (status === 'out') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-red-200 bg-red-50 text-red-700 text-xs font-medium whitespace-nowrap">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        <span>Rupture</span>
      </span>
    );
  }

  if (status === 'low') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        <span>{compact ? 'Bas' : 'Stock bas'}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
      <span>En stock</span>
    </span>
  );
}
