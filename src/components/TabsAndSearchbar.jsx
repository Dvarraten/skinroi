// Tab bar (Active / Pending / Sold) with item counts, free-text search,
// segmented sort control, stacked-view toggle, and bulk-delete select mode.
// Home hides the tabs and select mode (showTabs / allowSelect = false) and
// passes its own right-hand `actions` instead.
import React from "react";
import { Search, MousePointer2, LayoutGrid, List } from "lucide-react";
import { SlideThumb, useSlideThumb } from "./ui";

const SORTS = {
  active: [
    { label: 'Date',     desc: 'newest',        asc: 'oldest'        },
    { label: 'Price',    desc: 'price-high',    asc: 'price-low'     },
    { label: 'Delivery', desc: 'delivery-late', asc: 'delivery-soon' },
  ],
  pending: [
    { label: 'Date',     desc: 'newest',          asc: 'oldest'           },
    { label: 'Price',    desc: 'price-high',      asc: 'price-low'        },
    { label: 'Delivery', desc: 'delivery-late',   asc: 'delivery-soon'    },
  ],
  sold: [
    { label: 'Date',     desc: 'newest',              asc: 'oldest'             },
    { label: 'Price',    desc: 'price-high',           asc: 'price-low'          },
    { label: 'Profit $', desc: 'profit-dollar-high',   asc: 'profit-dollar-low'  },
    { label: 'Profit %', desc: 'profit-high',          asc: 'profit-low'         },
  ],
};

export function TabButton({ label, count, isActive, onClick, theme, accentColor, badgeClass }) {
  // Text tab marked by a 2px accent line, like the nav and Analytics periods.
  // Put tabs in a row with a bottom border; the line sits on that border.
  return (
    <button
      onClick={onClick}
      aria-pressed={isActive}
      className={`relative py-2.5 text-[13px] font-medium transition-colors flex items-center gap-1.5 group ${
        isActive ? theme.text : `${theme.subtext} ${theme.textHover}`
      }`}
    >
      <span>{label}</span>
      <span data-amounts-visible className={`text-[11px] font-mono ${badgeClass}`}>{count}</span>
      <span
        className={`absolute -bottom-px left-0 h-[2px] w-full rounded-full origin-left transition-transform duration-200 ${isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`}
        style={{ backgroundColor: accentColor }}
      />
    </button>
  );
}

export default function TabsAndSearchbar({
  theme, setActiveTab, activeTab, stats, searchTerm, setSearchTerm, sortBy, setSortBy,
  selectMode, selectedIds, onEnterSelectMode, onCancelSelectMode, onConfirmBulkDelete,
  viewMode, setViewMode,
  showTabs = true, allowSelect = true, actions = null,
}) {
  const sorts = SORTS[activeTab] ?? SORTS.active;

  const isSortActive = (sort) => sortBy === sort.desc || sortBy === sort.asc;
  const [sortRef, sortThumb] = useSlideThumb(`${activeTab}:${sortBy}`);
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

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSortBy('newest');
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
        {showTabs && (<>
        <TabButton
          label="Active" count={stats.totalActiveCount}
          isActive={activeTab === 'active'} onClick={() => switchTab('active')}
          theme={theme} accentColor={theme.accentColor}
          badgeClass={activeTab === 'active' ? `bg-white/15 ${theme.text}` : 'bg-white/5 text-slate-500'}
        />
        <TabButton
          label="Pending" count={stats.totalPending}
          isActive={activeTab === 'pending'} onClick={() => switchTab('pending')}
          theme={theme} accentColor={theme.accentColor}
          badgeClass={
            stats.totalPending > 0
              ? 'bg-warn/20 text-warn'
              : activeTab === 'pending' ? `bg-white/15 ${theme.text}` : 'bg-white/5 text-slate-500'
          }
        />
        <TabButton
          label="Sold" count={stats.totalSoldCount}
          isActive={activeTab === 'sold'} onClick={() => switchTab('sold')}
          theme={theme} accentColor={theme.accentColor}
          badgeClass={activeTab === 'sold' ? `bg-white/15 ${theme.text}` : 'bg-white/5 text-slate-500'}
        />

        <div className="h-5 w-px bg-slate-600/40 mx-1" />
        </>)}

        {/* Search + segmented sort + view toggle + select */}

        {/* Search */}
        <div className="relative flex-1 sm:flex-none sm:w-72 min-w-[180px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search items…"
            className={`field w-full h-8 pl-8 pr-3 ${theme.input} border rounded-lg text-xs ${theme.textSecondary} placeholder-slate-500 focus:outline-none transition-colors`}
          />
        </div>

        {/* Segmented sort control */}
        <div ref={sortRef} className={`relative flex items-center rounded-lg border p-0.5 ${theme.cardBorder}`}>
          <SlideThumb theme={theme} style={sortThumb} />
          {sorts.map((sort) => (
            <button
              key={sort.label}
              onClick={() => handleSortClick(sort)}
              data-on={isSortActive(sort)}
              aria-pressed={isSortActive(sort)}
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
          <div ref={viewRef} className={`relative flex items-center rounded-lg border p-0.5 ${theme.cardBorder}`}>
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

        {/* Divider + Select — pushed to far right */}
        {(allowSelect || actions) && <div className="hidden sm:block h-5 w-px bg-slate-600/40 ml-auto" />}
        {!allowSelect ? actions : !selectMode ? (
          <button
            onClick={onEnterSelectMode}
            className={`flex items-center gap-1.5 text-xs px-3 h-8 rounded-lg border ${theme.cardBorder} ${theme.subtext} ${theme.textHover} transition-colors`}
          >
            <MousePointer2 size={12} />
            Select
          </button>
        ) : (
          <>
            <span className={`text-xs ${theme.subtext}`}>{selectedIds?.size || 0} selected</span>
            <button
              onClick={onConfirmBulkDelete}
              disabled={!selectedIds || selectedIds.size === 0}
              className="text-xs px-3 h-8 rounded-lg bg-red-600 hover:bg-red-500 text-white font-medium disabled:opacity-40 transition-colors"
            >
              Delete
            </button>
            <button
              onClick={onCancelSelectMode}
              className={`text-xs px-3 h-8 rounded-lg border ${theme.cardBorder} ${theme.subtext} ${theme.textHover} transition-colors`}
            >
              Cancel
            </button>
          </>
        )}
    </div>
  );
}

