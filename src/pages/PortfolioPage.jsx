// Portfolio, the start page: onboarding checklist, the summary hero, the
// Holding / Sold tabs and the item grid with sell prices.
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Page } from '../components/PageHeader';
import ItemGrid from '../components/ItemGrid';
import TabsAndSearchbar, { TabButton } from '../components/TabsAndSearchbar';
import PortfolioHero from '../components/PortfolioHero';
import SellPriceStatus from '../components/SellPriceStatus';
import { ItemGridSkeleton } from '../components/Skeleton';
import { AddButton } from '../components/ui';
import OnboardingChecklist from '../components/OnboardingChecklist';
import { FilterMenus, ListTotals } from '../components/PortfolioFilters';
import { usePortfolioView } from '../hooks/usePortfolioView';
import { NO_FILTERS, activeFilterCount, listTotals } from '../utils/portfolioFilter';

export default function PortfolioPage({
  theme, user, loading, items, stats, sellPrices, valueHistory, valueSnapshot,
  extension, onExtensionChange, onImportSteam, canImport = false, onUpdateInventory, onAddManually,
  portfolioTab, setPortfolioTab, itemActions,
  exchangeRate, currencySymbol, displayCurrency,
}) {
  const sold = portfolioTab === 'sold';
  const {
    searchTerm, setSearchTerm, filters, setFilters, choices, sortBy, setSortBy, sortedItems,
  } = usePortfolioView(items, portfolioTab, sellPrices);
  const filterCount = activeFilterCount(filters);
  const [filtersOpen, setFiltersOpen] = useState(filterCount > 0);
  const narrowed = filterCount > 0 || !!searchTerm.trim();
  const totals = useMemo(
    () => (narrowed ? listTotals(sortedItems, { sold, prices: sellPrices?.prices }) : null),
    [narrowed, sortedItems, sold, sellPrices],
  );
  const [viewMode, setViewMode] = useState(() => {
    try { return localStorage.getItem('skinroi-view-mode') === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
  });
  useEffect(() => {
    try { localStorage.setItem('skinroi-view-mode', viewMode); } catch { /* ignore */ }
  }, [viewMode]);
  const {
    sellData, setSellData, sellPlatform, setSellPlatform,
    handleSellItem, handleDeleteItem, promotePendingItem, handleEditItems, handleUnsellItem, handleListItem, handleStorageItems,
  } = itemActions;

  return (
    <Page>
      {user && !loading && extension && (
        <div className="mb-8 empty:hidden">
          <OnboardingChecklist
            theme={theme}
            steamId={user.steamId}
            extension={extension}
            items={items}
            onExtensionChange={onExtensionChange}
            onImportSteam={onImportSteam}
            onAddManually={onAddManually}
          />
        </div>
      )}

      <PortfolioHero
        stats={stats}
        items={items}
        history={valueHistory}
        snapshot={valueSnapshot}
        theme={theme}
        loading={loading}
      />

      <div className={`mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-b ${theme.cardBorder}`}>
        <TabButton
          label="Holding" count={loading ? '' : stats.totalActiveCount}
          isActive={portfolioTab === 'active'} onClick={() => setPortfolioTab('active')}
          theme={theme}
          badgeClass={theme.subtext}
        />
        <TabButton
          label="Sold" count={loading ? '' : stats.totalSoldCount}
          isActive={portfolioTab === 'sold'} onClick={() => setPortfolioTab('sold')}
          theme={theme}
          badgeClass={theme.subtext}
        />
        {!loading && portfolioTab === 'active' && (
          <SellPriceStatus sellPrices={sellPrices} hasItems={stats.totalActiveCount > 0} />
        )}
      </div>

      <div className="mt-4">
        <TabsAndSearchbar
          theme={theme}
          activeTab={portfolioTab}
          searchTerm={searchTerm} setSearchTerm={setSearchTerm}
          sortBy={sortBy} setSortBy={setSortBy}
          canSortGain={!!sellPrices}
          filtersOpen={filtersOpen || filterCount > 0}
          filterCount={filterCount}
          onToggleFilters={() => {
            // Closing the menus also clears them, so no filter hides out of sight.
            const open = filtersOpen || filterCount > 0;
            if (open) setFilters(NO_FILTERS);
            setFiltersOpen(!open);
          }}
          viewMode={viewMode} setViewMode={setViewMode}
          actions={(
            <div className="ml-auto sm:ml-0 flex items-center gap-1.5">
              {canImport && onUpdateInventory && portfolioTab === 'active' && (
                <button
                  type="button"
                  onClick={onUpdateInventory}
                  title="Find items you no longer have in Steam"
                  className={`shrink-0 flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
                >
                  <RefreshCw size={13} /> Update inventory
                </button>
              )}
              {onAddManually && <AddButton theme={theme} onClick={onAddManually} />}
            </div>
          )}
        />
        {!loading && (filtersOpen || filterCount > 0) && (
          <FilterMenus theme={theme} sold={sold} filters={filters} onChange={setFilters} choices={choices} />
        )}
        {!loading && totals && <ListTotals theme={theme} sold={sold} totals={totals} />}
      </div>

      <div className="mt-4">
        {loading ? (
          <ItemGridSkeleton theme={theme} viewMode={viewMode} />
        ) : (
          <ItemGrid
            menuActions={portfolioTab === 'active'}
            sellPlatform={sellPlatform} setSellData={setSellData}
            sellData={sellData} setSellPlatform={setSellPlatform}
            handleSellItem={handleSellItem} handleDeleteItem={handleDeleteItem}
            promotePendingItem={promotePendingItem}
            handleEditItems={handleEditItems} handleUnsellItem={handleUnsellItem}
          handleListItem={handleListItem}
          handleStorageItems={handleStorageItems}
            exchangeRate={exchangeRate}
            currencySymbol={currencySymbol}
            displayCurrency={displayCurrency}
            theme={theme} sortedItems={sortedItems} allItems={items}
            searchTerm={searchTerm} filtered={filterCount > 0} activeTab={portfolioTab}
            viewMode={viewMode}
            sellPrices={portfolioTab === 'active' ? sellPrices : null}
            onImport={canImport ? onImportSteam : null}
          />
        )}
      </div>
    </Page>
  );
}
