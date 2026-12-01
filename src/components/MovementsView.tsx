import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Search, Sliders, X } from 'lucide-react';
import type { MovementType, StockMovement } from '../types/inventory.ts';
import { formatDateTimeFr } from '../utils/inventoryUtils.ts';

interface MovementsViewProps {
  movements: StockMovement[];
}

type TypeFilter = 'all' | MovementType;

export function MovementsView({ movements }: MovementsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q)
      );
    });
  }, [movements, searchQuery, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-zinc-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par produit, SKU ou motif..."
            className="w-full min-h-[40px] pl-9 pr-9 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-emerald-800"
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

        <div
          className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg overflow-x-auto"
          role="tablist"
          aria-label="Filtrer par type de mouvement"
        >
          {(
            [
              { id: 'all', label: 'Tous' },
              { id: 'in', label: 'Entrées' },
              { id: 'out', label: 'Sorties' },
              { id: 'adjustment', label: 'Corrections' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab.id}
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === tab.id
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-zinc-900">
            Aucun mouvement trouvé
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Chaque entrée, vente ou correction de stock apparaîtra ici automatiquement.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-3">Date & Heure</th>
                  <th className="py-3 px-3">Utilisateur</th>
                  <th className="py-3 px-3">Produit</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Motif</th>
                  <th className="py-3 px-3 text-right">Variation</th>
                  <th className="py-3 pl-3 pr-5 text-right">Stock final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-sm">
                {filtered.map((mov) => (
                  <tr key={mov.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3 text-xs font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                      {formatDateTimeFr(mov.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-zinc-800 whitespace-nowrap">
                      {mov.userName || 'Équipe'}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-zinc-900 text-sm truncate max-w-[220px]">
                        {mov.productName}
                      </p>
                      <p className="text-xs font-mono text-zinc-500">{mov.sku}</p>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap">
                        {mov.type === 'in' ? (
                          <>
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Entrée</span>
                          </>
                        ) : mov.type === 'out' ? (
                          <>
                            <ArrowDownRight className="w-3.5 h-3.5 text-zinc-600" />
                            <span>Sortie</span>
                          </>
                        ) : (
                          <>
                            <Sliders className="w-3.5 h-3.5 text-amber-700" />
                            <span>Correction</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-600 max-w-[260px] truncate">
                      {mov.reason}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                        mov.delta > 0 ? 'text-emerald-700' : 'text-zinc-900'
                      }`}
                    >
                      {mov.delta > 0 ? `+${mov.delta}` : mov.delta}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-xs text-zinc-600 whitespace-nowrap">
                      {mov.previousStock} → <strong className="text-zinc-900">{mov.newStock}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
