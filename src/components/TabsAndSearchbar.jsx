// Portfolio's toolbar: search, the Filter button, the segmented sort control,
// grid / list, and the page's own right-hand `actions`. PageTabs is the page's
// tabs above it and on Trades.
import React from "react";
import { Search, SlidersHorizontal, LayoutGrid, List, X } from "lucide-react";
import { SlideThumb, useSlideThumb } from "./ui";

const SORTS = {
  active: [
    { label: 'Date',     desc: 'newest',        asc: 'oldest'        },
    { label: 'Price',    desc: 'price-high',    asc: 'price-low'     },
    { label: 'Profit',   desc: 'gain-high',     asc: 'gain-low', title: 'Profit if sold now: best market after fees, over cost' },
    { label: 'Delivery', desc: 'delivery-late', asc: 'delivery-soon' },
  ],
  sold: [
    { label: 'Date',     desc: 'newest',              asc: 'oldest'             },
    { label: 'Price',    desc: 'price-high',           asc: 'price-low'          },
    { label: 'Profit $', desc: 'profit-dollar-high',   asc: 'profit-dollar-low'  },
    { label: 'Profit %', desc: 'profit-high',          asc: 'profit-low'         },
  ],
};

// The page's own tabs (Holding / Sold, Incoming / Outgoing / Swaps): one filled track with a
// selection that slides, a step taller than the toolbar beside it. Fills the width on phones.
// tabs: [{ value, label, count, guide? }].
export function PageTabs({ theme, tabs, value, onChange, ariaLabel }) {
  const [ref, thumb] = useSlideThumb(`${value}:${tabs.map((t) => `${t.value}${t.count}`).join()}`);
  return (
    <div ref={ref} role="group" aria-label={ariaLabel} className={`relative flex w-full sm:w-auto rounded-xl p-1 ${theme.card}`}>
      <SlideThumb theme={theme} style={thumb} className="rounded-lg" />
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            onClick={() => onChange(t.value)}
            aria-pressed={on}
            data-on={on}
            data-guide={t.guide}
            className={`relative flex-1 sm:flex-none flex items-center justify-center gap-2 h-8 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
              on ? theme.text : `${theme.subtext} ${theme.textHover}`
            }`}
          >
            {t.label}
            {t.count !== '' && t.count != null && (
              <span data-amounts-visible className={`text-xs font-mono font-medium ${on ? theme.navActiveSub : theme.subtext}`}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default function TabsAndSearchbar({
  theme, activeTab, searchTerm, setSearchTerm, sortBy, setSortBy,
  // "Profit" needs sell prices, which guests don't have.
  canSortGain = false,
  filtersOpen = false, filterCount = 0, onToggleFilters,
  viewMode, setViewMode,
  actions = null,
}) {
  const sorts = (SORTS[activeTab] ?? SORTS.active).filter((s) => s.desc !== 'gain-high' || canSortGain);

  const isSortActive = (sort) => sortBy === sort.desc || sortBy === sort.asc;
  const [sortRef, sortThumb] = useSlideThumb(`${activeTab}:${sortBy}:${sorts.length}`);
  const [viewRef, viewThumb] = useSlideThumb(viewMode);

  const handleSortClick = (sort) => {
    if (sortBy === sort.desc) setSortBy(sort.asc);
    else if (sortBy === sort.asc) setSortBy(sort.desc);
    else setSortBy(sort.desc);
  };

  const sortArrow = (sort) => {
    if (sortBy === sort.desc) return ' ↓';
    if (sortBy === sort.asc)  return ' ↑';
    return '';
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Search and Filter share a line of their own on phones */}
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <div className="relative flex-1 sm:flex-none sm:w-64">
          <Search size={13} className={`absolute left-3 top-1/2 -translate-y-1/2 ${theme.subtext} pointer-events-none`} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearchTerm(''); }}
            placeholder="Search, e.g. ak red ft"
            aria-label="Search items"
            className={`field w-full h-8 pl-8 pr-8 ${theme.input} border rounded-lg text-xs ${theme.textSecondary} placeholder-slate-500 focus:outline-none transition-colors`}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear search"
              className={`absolute right-1 top-1 h-6 w-6 inline-flex items-center justify-center rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
            >
              <X size={12} />
            </button>
          )}
        </div>
        {onToggleFilters && (
          <button
            type="button"
            onClick={onToggleFilters}
            aria-expanded={filtersOpen}
            className={`shrink-0 flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition-colors ${
              filtersOpen || filterCount ? theme.navActive : `${theme.card} ${theme.subtext} ${theme.textHover}`
            }`}
          >
            <SlidersHorizontal size={13} /> Filter{filterCount > 0 && <span data-amounts-visible className="font-mono">{filterCount}</span>}
          </button>
        )}
      </div>

      {/* Segmented sort control */}
      <div ref={sortRef} className={`relative flex items-center rounded-lg p-[3px] ${theme.card}`}>
        <SlideThumb theme={theme} style={sortThumb} />
        {sorts.map((sort) => (
          <button
            key={sort.label}
            onClick={() => handleSortClick(sort)}
            data-on={isSortActive(sort)}
            aria-pressed={isSortActive(sort)}
              title={sort.title}
            className={`relative px-2.5 h-[26px] rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              isSortActive(sort) ? theme.text : `${theme.subtext} ${theme.textHover}`
            }`}
          >
            {sort.label}{sortArrow(sort)}
          </button>
        ))}
      </div>

      {/* View toggle */}
      {setViewMode && (
        <div ref={viewRef} className={`relative flex items-center rounded-lg p-[3px] ${theme.card}`}>
          <SlideThumb theme={theme} style={viewThumb} />
          <button
            onClick={() => setViewMode('grid')}
            title="Grid view"
            aria-pressed={viewMode === 'grid'}
            data-on={viewMode === 'grid'}
            className={`relative px-2 h-[26px] rounded-md transition-colors ${
              viewMode === 'grid' ? theme.text : `${theme.subtext} ${theme.textHover}`
            }`}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            onClick={() => setViewMode('list')}
            title="List view"
            aria-pressed={viewMode === 'list'}
            data-on={viewMode === 'list'}
            className={`relative px-2 h-[26px] rounded-md transition-colors ${
              viewMode === 'list' ? theme.text : `${theme.subtext} ${theme.textHover}`
            }`}
          >
            <List size={14} />
          </button>
        </div>
      )}

      {actions && <div className="hidden sm:block h-5 w-px bg-slate-600/40 ml-auto" />}
      {actions}
    </div>
  );
}
