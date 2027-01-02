import React, { Suspense, useCallback, useState, useEffect, useMemo } from 'react';
import { themes } from './themes/themes';
import './index.css';

import { useAuth } from './hooks/useAuth';
import { useItems } from './hooks/useItems';
import { usePageRoute } from './hooks/usePageRoute';
import { useExchangeRate } from './hooks/useExchangeRate';
import { useChartData } from './hooks/useChartData';
import { useSteamSync } from './hooks/useSteamSync';
import { useClearHandledTrades } from './hooks/useClearHandledTrades';
import { useCsfloatAutoSync } from './hooks/useCsfloatAutoSync';
import { useInventoryDetails } from './hooks/useInventoryDetails';
import { useCsfloatDetails } from './hooks/useCsfloatDetails';
import { useTradePrices } from './hooks/useTradePrices';
import { groupSwaps } from './utils/swaps';
import { subMenu } from './utils/subMenus';
import { splitIgnored } from './utils/ignoredTrades';
import { useSellPrices } from './hooks/useSellPrices';
import { freshnessRows } from './utils/freshness';
import { useValueHistory } from './hooks/useValueHistory';
import { useWatchLimits } from './hooks/useWatchLimits';
import { portfolioSnapshot, withSnapshot } from './utils/portfolioValue';
import { applyItemEdit, unsellItem } from './utils/editItem';
import { withListing } from './utils/listing';
import { priceReference } from './utils/priceCheck';
import { exportToCSV } from './utils/exportCSV';
import { importFromCSV } from './utils/importCSV';
import { portfolioStats } from './utils/portfolioStats';
import { buildDemoSellPrices, buildDemoValueHistory } from './utils/demoPortfolio';
import { LANDING_TITLE, pageTitle } from './utils/routes';
import { trackPageOpened, trackStat } from './utils/siteStats';
import { isInstalledApp, isIosApp } from './utils/installedApp';
import { watchForNewVersion } from './utils/newVersion';

import Sidebar, { MobileTabBar } from './components/Sidebar';
import { isAddRoute } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
import { ConnectExtensionProvider } from './components/ConnectExtension';
import InstallApp from './components/InstallApp';
import SignInCode from './components/SignInCode';
import SaveStatusChip from './components/SaveStatusChip';
import HomePage from './pages/HomePage';
import PortfolioPage from './pages/PortfolioPage';
import {
  AboutPage, AddPage, AdminPage, AnalyticsPage, CollectionPage, ConnectionsPage, DailyRecapPage, ForumPostPage, HandleItemsPage,
  ImportPage, LandingPage, SettingsPage, SnipesPage, UpdateInventoryPage, WatchPage, preloadPages,
} from './pages/lazyPages';
import { lazyPage, whenIdle } from './utils/lazyPage';
import { GUIDE_DONE_KEY } from './utils/demoGuide';
import { demoTradesLeft, demoTradesToShow } from './utils/demoTrades';
import { useSettingsSync } from './hooks/useSettingsSync';
import { leaveDeletedAccount, takeDeletedNotice } from './utils/deleteAccount';
import { SettingsContext, useSettingsState, useSettingsValue } from './hooks/useSettings';
import DemoBanner from './components/DemoBanner';
import SetupNotice from './components/SetupNotice';
import { setupNotice } from './utils/setupNotice';
import StartChoice from './components/StartChoice';
import { importDone, markImportDone } from './utils/inventoryImport';
import { useImportBadge } from './hooks/useImportBadge';
import { useImportDismissed } from './hooks/useImportDismissed';
import { FeedbackContext, useFeedbackRoot } from './components/feedback';

// Demo mode lasts for the browser tab, so a reload keeps the visitor in it.
const DEMO_KEY = 'skinroi-demo';

// 'dark' or 'light' from the OS setting, kept up to date.
function useSystemTheme() {
  const query = '(prefers-color-scheme: light)';
  const [value, setValue] = useState(() => (window.matchMedia?.(query).matches ? 'light' : 'dark'));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const onChange = () => setValue(mq.matches ? 'light' : 'dark');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return value;
}
const DemoGuide = lazyPage(() => import('./components/DemoGuide'));
const readGuide = () => { try { return !sessionStorage.getItem(GUIDE_DONE_KEY); } catch { return true; } };
const readDemo = () => { try { return sessionStorage.getItem(DEMO_KEY) === '1'; } catch { return false; } };

export default function CS2TradingTracker() {
  const { user, loading: authLoading, login, logout } = useAuth();
  // Guest mode: the visitor chose to use the app without an account (data in
  // localStorage). Kept from the old welcome modal's key.
  const [authDismissed, setAuthDismissed] = useState(
    () => !!localStorage.getItem('cs2-auth-dismissed')
  );
  const [demoState, setDemoState] = useState(readDemo);
  // "See how it works" on the public pages (LANDING_LINK) leads to the landing page, also
  // for a visitor who has been in the demo or guest mode.
  const [landingAsked, setLandingAsked] = useState(() => new URLSearchParams(window.location.search).has('landing'));
  // A signed-in user is never in demo mode, whatever the tab remembers.
  const demo = demoState && !user;
  const showLanding = !authLoading && !user && (landingAsked || (!authDismissed && !demo));
  const setDemo = (on) => {
    try { on ? sessionStorage.setItem(DEMO_KEY, '1') : sessionStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
    setDemoState(on);
  };
  // Leaving for Steam ends the demo, so the user doesn't come back to it.
  const [signInCode, setSignInCode] = useState(false);
  const signIn = () => { setDemo(false); login(); if (isIosApp()) setSignInCode(true); };
  const [installOpen, setInstallOpen] = useState(false);
  // The demo's guided tour: on from "Try the demo" until it is finished or closed.
  const [guide, setGuideState] = useState(readGuide);
  const setGuide = (on) => {
    try { on ? sessionStorage.removeItem(GUIDE_DONE_KEY) : sessionStorage.setItem(GUIDE_DONE_KEY, '1'); } catch { /* ignore */ }
    setGuideState(on);
  };
  // "Skip demo": the choice between signing in and guest mode.
  const [startOpen, setStartOpen] = useState(false);
  const startDemo = () => { trackStat('demo'); setLandingAsked(false); setDemo(true); setGuide(true); };
  const continueAsGuest = () => {
    trackStat('guest');
    localStorage.setItem('cs2-auth-dismissed', '1');
    setAuthDismissed(true);
    setLandingAsked(false);
    setDemo(false);
  };
  // One visit count per page load, once we know who it is (the owner's own
  // visits are left out).
  const tracked = React.useRef(false);
  useEffect(() => {
    if (authLoading || tracked.current) return;
    tracked.current = true;
    if (!user?.isAdmin) trackStat('view', { landing: showLanding });
  }, [authLoading]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Import Inventory" sits in the menu for new users until they import or hide it.
  const [importHidden, setImportHidden] = useState(false);
  const feedback = useFeedbackRoot();
  const { toast } = feedback.api;
  useEffect(() => {
    if (takeDeletedNotice()) toast('Your account and its data are deleted');
  }, [toast]);

  // The installed app has no reload button and can stay open for days.
  useEffect(() => (isInstalledApp() ? watchForNewVersion(() => toast({
    message: 'A new version is ready',
    tone: 'info',
    action: { label: 'Reload', onClick: () => window.location.reload() },
  })) : undefined), [toast]);

  const {
    items, setItems, portfolioReady, itemsLoading, formData, setFormData, sellData, setSellData,
    sellPlatform, setSellPlatform, handleAddItem, handleSellItem, handleDeleteItem,
    addItemDirect, sellItemDirect, promotePendingItem, handleAddTransaction, handleBulkDelete, swapOutItems,
    saveStatus, remoteSettings, retrySave, dismissConflict,
  } = useItems(user?.steamId, { demo });

  const handleImportCSV = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const { items: imported, skipped } = importFromCSV(e.target.result, items);
      if (imported.length === 0) {
        toast(skipped
          ? 'Everything in that file is already in your portfolio.'
          : { tone: 'error', message: 'No items found in that file. Check that it is a SkinROI CSV export.' });
        return;
      }
      setItems(prev => [...imported, ...prev]);
      const already = skipped ? `, ${skipped} already there` : '';
      toast({
        message: `Imported ${imported.length} item${imported.length === 1 ? '' : 's'}${already}`,
        action: { label: 'Undo', onClick: () => handleBulkDelete(imported.map(i => i.id)) },
      });
    };
    reader.readAsText(file);
  };

  // Portfolio actions answer with a toast. Removing or selling happens at
  // once and offers Undo instead of asking first (DESIGN.md, Feedback).
  const shortName = (item) => (item?.itemName || 'Item').replace(/\s*\(.*\)\s*$/, '');
  const restoreItem = (snapshot) => setItems(prev => (
    prev.some(i => i.id === snapshot.id)
      ? prev.map(i => (i.id === snapshot.id ? snapshot : i))
      : [snapshot, ...prev]
  ));
  const deleteItem = (id) => {
    const snapshot = items.find(i => i.id === id);
    handleDeleteItem(id);
    if (!snapshot) return;
    toast({
      message: snapshot.pending ? `Cancelled ${shortName(snapshot)}` : `Deleted ${shortName(snapshot)}`,
      action: { label: 'Undo', onClick: () => restoreItem(snapshot) },
    });
  };
  const sellItem = (id, platform, customFee) => {
    const snapshot = items.find(i => i.id === id);
    const price = parseFloat(sellData[id]);
    handleSellItem(id, platform, customFee);
    if (!snapshot || !(price > 0)) return;
    toast({
      message: `Sold ${shortName(snapshot)}`,
      action: { label: 'Undo', onClick: () => restoreItem(snapshot) },
    });
  };
  // Edit from the ⋯ menu; `ids` is more than one for a stack.
  const editItems = (ids, patch) => {
    const picked = new Set(ids);
    const snapshots = items.filter(i => picked.has(i.id));
    if (!snapshots.length) return;
    setItems(prev => prev.map(i => (picked.has(i.id) ? applyItemEdit(i, patch) : i)));
    toast({
      message: snapshots.length > 1 ? `Saved ${snapshots.length} copies` : `Saved ${shortName(snapshots[0])}`,
      action: { label: 'Undo', onClick: () => snapshots.forEach(restoreItem) },
    });
  };
  // Takes a sale back: the item is held again.
  const unsell = (id) => {
    const snapshot = items.find(i => i.id === id);
    if (!snapshot?.sold) return;
    setItems(prev => prev.map(i => (i.id === id ? unsellItem(i) : i)));
    toast({
      message: `${shortName(snapshot)} is back in Holding`,
      action: { label: 'Undo', onClick: () => restoreItem(snapshot) },
    });
  };
  // Update Inventory page: items with a price are marked sold, the rest
  // removed, and the trades they left in are cleared from Trades. One Undo.
  const resolveMissing = (changes, platform) => {
    const ids = new Set(changes.map(c => c.id));
    const snapshots = items.filter(i => ids.has(i.id));
    let sold = 0;
    for (const c of changes) {
      if (c.salePrice && sellItemDirect(c.id, c.salePrice, c.platform || platform, undefined, 'steam-sync')) sold++;
    }
    handleBulkDelete(changes.filter(c => !c.salePrice).map(c => c.id));
    const trades = changes.map(c => c.trade).filter(Boolean);
    const cleared = trades.length ? steamSync.dismissWithUndo(trades, 'outgoing') : null;
    const removed = changes.length - sold;
    const parts = [
      sold && `marked ${sold} sold`, removed && `removed ${removed}`,
      cleared && `cleared ${trades.length} trade${trades.length === 1 ? '' : 's'}`,
    ].filter(Boolean).join(', ');
    toast({
      message: parts.charAt(0).toUpperCase() + parts.slice(1),
      action: { label: 'Undo', onClick: () => { cleared?.undo(); snapshots.forEach(restoreItem); } },
      onGone: cleared?.commit,
    });
  };
  // Changes some items at once, with one Undo.
  const changeItems = (ids, change, message) => {
    const picked = new Set(ids);
    const snapshots = items.filter(i => picked.has(i.id));
    if (!snapshots.length) return;
    setItems(prev => prev.map(i => (picked.has(i.id) ? change(i) : i)));
    toast({ message, action: { label: 'Undo', onClick: () => snapshots.forEach(restoreItem) } });
  };
  // "Listed for sale" from the ⋯ menu; null takes the listing away.
  const listItem = (id, listing) => changeItems(
    [id], i => withListing(i, listing), listing ? 'Marked as listed for sale' : 'No longer listed',
  );
  // In a storage unit (or back from one): Update Inventory then doesn't ask
  // about it, since Steam's inventory leaves those items out.
  const setInStorage = (ids, on) => changeItems(ids, ({ inStorage, syncDismissed, ...rest }) => (
    on ? { ...rest, inStorage: true } : rest
  ), `${ids.length === 1 ? 'Marked as' : `${ids.length} items marked as`} ${on ? 'in' : 'not in'} a storage unit`);
  const markReceived = (id) => {
    const snapshot = items.find(i => i.id === id);
    promotePendingItem(id);
    if (snapshot) toast(`${shortName(snapshot)} is now in your holdings`);
  };
  const addItem = () => {
    if (!formData.itemName || !formData.purchasePrice) return;
    const qty = Math.max(1, parseInt(formData.quantity, 10) || 1);
    const name = shortName(formData);
    handleAddItem();
    toast({
      message: qty > 1 ? `Added ${qty}× ${name}` : `Added ${name}`,
      brief: true,
      action: { label: 'View', onClick: () => openPage(null) },
    });
  };
  const addTransaction = (tx) => {
    const id = handleAddTransaction(tx);
    toast({
      message: tx.type === 'deposit' ? 'Deposit added' : 'Withdrawal added',
      action: { label: 'Undo', onClick: () => handleBulkDelete([id]) },
    });
  };

  // Account settings (Settings page). Held here so hooks below can read them.
  const settingsState = useSettingsState();
  // The demo is thrown away, so a balance can't be set (or shown) from settings there.
  const balanceAdjust = demo ? null : settingsState.settings.balanceAdjust;
  const setBalanceAdjust = (value) => {
    settingsState.setSetting('balanceAdjust', value);
    toast({ message: 'Balance set', action: { label: 'Undo', onClick: () => settingsState.setSetting('balanceAdjust', balanceAdjust) } });
  };
  const sync = useSteamSync({ demo });
  // The demo's sales wait until the visitor has added the skins they are of.
  const steamSync = useMemo(() => {
    if (!demo) return sync;
    const pending = demoTradesToShow(sync.pending, items);
    return { ...sync, pending, outgoing: pending.filter((p) => p.type === 'outgoing') };
  }, [demo, sync, items]);
  const {
    usdAmount, rmbAmount,
    exchangeRate, sidebarRate, lastUpdated, allRates, handleUsdChange, handleRmbChange,
    currency1, setCurrency1, currency1Symbol,
    displayCurrency, setDisplayCurrency, currencySymbol,
  } = useExchangeRate();
  const settingsReady = useSettingsSync({ steamId: user?.steamId, remote: remoteSettings, settingsState, currency: displayCurrency, setCurrency: setDisplayCurrency });
  // Trades under the limit in Settings: not shown, counted or added automatically.
  const { minTradeUsd, minTradeBy } = settingsState.settings;
  const tradePrices = useTradePrices({ enabled: !!user && minTradeUsd > 0, demo, pending: steamSync.pending });
  const trades = useMemo(
    () => splitIgnored(steamSync.pending, items, { minUsd: minTradeUsd, by: minTradeBy, prices: tradePrices }),
    [steamSync.pending, items, minTradeUsd, minTradeBy, tradePrices],
  );
  useCsfloatAutoSync({
    // Not before the account's own limit and switch are known.
    enabled: portfolioReady && settingsReady && settingsState.settings.csfloatAutoSync,
    pending: trades.settled,
    items,
    addItemDirect,
    sellItemDirect,
    dismiss: steamSync.dismiss,
  });
  useClearHandledTrades({
    enabled: portfolioReady && !demo, pending: steamSync.pending, items, dismiss: steamSync.dismiss,
  });
  // Float, seed, Doppler phase and stickers for items added without them.
  useInventoryDetails({ steamId: user?.steamId, enabled: portfolioReady && !demo, items, setItems });
  // The same for CSFloat buys, from CSFloat's trade record (works during trade protection).
  useCsfloatDetails({ steamId: user?.steamId, enabled: portfolioReady && !demo, items, setItems });
  // Red dot on "Import Inventory": only while Steam has items not yet imported or dismissed.
  const { dismissed: importDismissed } = useImportDismissed(user?.steamId, demo);
  const importPending = useImportBadge({ steamId: user?.steamId, demo, enabled: portfolioReady && !demo, items, dismissed: importDismissed });

  // Shared with every price field and the Settings page.
  const settingsApi = useSettingsValue(settingsState, allRates);

  // Portfolio lists what the user holds and, on its second tab, what they sold.
  // Trades are handled on the Trades page; manual sell / mark received / delete
  // sit in the ⋯ menu on each card.
  // The open page is in the address (hooks/usePageRoute.js), so Back, reload
  // and links work. Portfolio's Sold tab has its own address.
  // 'home' = the start page (the logo) | null = Portfolio | 'add' | 'deposit' | 'withdrawal' | 'handleItems' | 'snipes' | 'analytics' | 'about' | 'connections' | 'settings' | 'admin' | 'forum' | 'watch' | 'recap' | 'import' | 'update-inventory'
  const [route, openPage] = usePageRoute();
  const activePage = route === 'sold' ? null : route;
  useEffect(() => {
    if (user && !user.isAdmin && !demo) trackPageOpened(isAddRoute(route) ? 'add' : route === 'home' ? null : route);
  }, [user, demo, route]);
  const portfolioTab = route === 'sold' ? 'sold' : 'active';
  const setPortfolioTab = (tab) => openPage(tab === 'sold' ? 'sold' : null);
  // An address this visitor can't open (the owner's pages, import without an
  // account) falls back to Home once we know who it is.
  const canOpen = ['admin', 'forum', 'watch', 'recap'].includes(route) ? !!user?.isAdmin
    : ['import', 'update-inventory'].includes(route) ? !!user || demo
    : true;
  useEffect(() => {
    if (!authLoading && !showLanding && !canOpen) openPage('home', { replace: true });
  }, [authLoading, showLanding, canOpen, openPage]);
  useEffect(() => {
    document.title = showLanding ? LANDING_TITLE : pageTitle(route, trades.kept.length);
  }, [showLanding, route, trades.kept.length]);
  // The open tab on Trades, CSFloat Watch and Site Statistics, shared with the sidebar; starts over when the page is left.
  const [openTab, setOpenTab] = useState(null);
  const pageTab = openTab?.page === activePage ? openTab.tab : null;
  const setPageTab = useCallback((tab) => setOpenTab({ page: activePage, tab }), [activePage]);
  useEffect(() => () => setOpenTab(null), [activePage]);
  const hasSwaps = useMemo(() => {
    const side = (type) => trades.kept.filter((t) => t.type === type);
    return groupSwaps(side('incoming'), side('outgoing')).swaps.length > 0;
  }, [trades.kept]);
  const [chartPeriod, setChartPeriod] = useState('30d');
  // Dark is the default; a theme the user picked is kept in localStorage.
  // 'system' follows the OS (Settings page). (Older saved themes that no
  // longer exist fall back to Dark.)
  const [themePref, setThemePref] = useState(() => {
    const saved = localStorage.getItem('cs2-theme');
    return saved === 'light' || saved === 'system' ? saved : 'dark';
  });
  const systemTheme = useSystemTheme();
  const theme = themePref === 'system' ? systemTheme : themePref;

  const isHomePage         = activePage === 'home';
  const isPortfolioPage    = !activePage;
  const isForumPage        = activePage === 'forum' && !!user?.isAdmin;
  const liveSellPrices = useSellPrices(!!user && (isHomePage || isPortfolioPage || activePage === 'about' || activePage === 'collection' || isForumPage));
  // The demo shows made-up sell prices for its example items.
  const demoSellPrices = useMemo(() => (demo ? buildDemoSellPrices() : null), [demo]);
  const sellPrices = demo ? demoSellPrices : liveSellPrices;
  // Last sell prices seen this session, so the sidebar's data status still
  // knows them on other pages (they are only fetched on Home and Portfolio).
  const [lastSellPrices, setLastSellPrices] = useState(null);
  useEffect(() => { if (sellPrices) setLastSellPrices(sellPrices); }, [sellPrices]);
  useEffect(() => { setLastSellPrices(null); }, [user?.steamId]);
  // Today's holding cost vs. market value, from the sell prices Portfolio
  // shows; stored once a day for the Analytics value chart. The demo has no
  // steamId (so nothing is posted) but still shows At market / Unrealised.
  const valueSnapshot = useMemo(
    () => ((portfolioReady || demo) && sellPrices ? portfolioSnapshot(items, sellPrices.prices) : null),
    [portfolioReady, demo, sellPrices, items]
  );
  const liveValueHistory = useValueHistory(user?.steamId, valueSnapshot);
  // The demo draws its value curve from made-up snapshots.
  const demoValueHistory = useMemo(() => {
    if (!demo) return null;
    const history = buildDemoValueHistory(items);
    return valueSnapshot?.count ? withSnapshot(history, valueSnapshot) : history;
  }, [demo, items, valueSnapshot]);
  const valueHistory = demo ? demoValueHistory : liveValueHistory;
  // Auth or portfolio still on its way: Home and Portfolio show skeletons, not empty states.
  // The demo is all local data, so it never waits.
  const homeLoading = !demo && (authLoading || itemsLoading);
  // The other pages are files of their own: fetch them once this one is in place.
  useEffect(() => (showLanding || homeLoading ? undefined : whenIdle(preloadPages)), [showLanding, homeLoading]);
  const isAnalyticsPage    = activePage === 'analytics';
  const isAddPage          = isAddRoute(activePage);
  const isHandleItemsPage  = activePage === 'handleItems';
  const isAboutPage        = activePage === 'about';
  const isConnectionsPage  = activePage === 'connections';
  const isSettingsPage     = activePage === 'settings';
  const isAdminPage        = activePage === 'admin' && !!user?.isAdmin;
  const isWatchPage        = activePage === 'watch' && !!user?.isAdmin;
  const isSnipesPage       = activePage === 'snipes';
  // The owner hears about it when CSFloat rate limits the listing watch.
  const watchLimits = useWatchLimits(!!user?.isAdmin, () => toast({
    message: 'CSFloat rate limited the watch',
    tone: 'error',
    action: { label: 'Show', onClick: () => openPage('watch') },
  }));
  const isImportPage       = activePage === 'import' && (!!user || demo);
  const isUpdateInvPage    = activePage === 'update-inventory' && (!!user || demo);
  const showImportNav = (!!user || demo) && (isImportPage || (!importHidden && !(user && importDone(user.steamId))));
  const hideImportNav = () => {
    if (user) markImportDone(user.steamId);
    setImportHidden(true);
    openPage(null);
    toast('Hidden from the menu. You can still import from the Add page.');
  };

  const themeStyles = themes[theme];
  const { profitChartData } = useChartData(items, chartPeriod);

  useEffect(() => {
    localStorage.setItem('cs2-theme', themePref);
    // Selection, caret and focus rings in index.css read the theme accent.
    document.documentElement.style.setProperty('--accent', themes[theme].accentColor);
    document.documentElement.style.colorScheme = theme;
    document.documentElement.dataset.theme = theme;
  }, [theme, themePref]);

  // The phone's status bar continues the bar at the top (or the landing page).
  const rootRef = React.useRef(null);
  useEffect(() => {
    const top = document.querySelector('[data-top-bar]') || rootRef.current;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(top).backgroundColor);
  }, [theme, showLanding]);

  useEffect(() => {
    if (isHandleItemsPage) steamSync.refreshState();
  }, [isHandleItemsPage]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const now = Date.now();
    items
      .filter(i => i.pending && !i.sold && i.expectedDelivery)
      .forEach(i => {
        const ts = typeof i.expectedDelivery === 'string'
          ? new Date(i.expectedDelivery).getTime()
          : i.expectedDelivery;
        if (!isNaN(ts) && ts <= now) promotePendingItem(i.id);
      });
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => portfolioStats(items), [items]);
  const notice = setupNotice({
    route, steamId: user?.steamId, demo, loading: authLoading, extension: steamSync.extension, tradesWaiting: trades.kept.length,
  });

  return (
    <FeedbackContext.Provider value={feedback.api}>
    <SettingsContext.Provider value={settingsApi}>
    <div ref={rootRef} className={`flex flex-col md:flex-row h-[100dvh] overflow-hidden ${showLanding ? themeStyles.bg : themeStyles.shell} ${themeStyles.text}`}>
      {showLanding && (
        <Suspense fallback={null}>
          <LandingPage
            theme={themeStyles}
            isDark={theme === 'dark'}
            onToggleTheme={() => setThemePref(theme === 'dark' ? 'light' : 'dark')}
            onLogin={signIn}
            onDemo={() => { startDemo(); openPage(null); }}
            onGuest={continueAsGuest}
          />
        </Suspense>
      )}

      {!showLanding && (
      <ConnectExtensionProvider theme={themeStyles} signedIn={!!user} extension={steamSync.extension} onConnected={steamSync.refreshState} onImport={() => openPage('import')}>
      <Sidebar
        theme={themeStyles}
        activePage={activePage}
        onNavigate={openPage}
        subItems={subMenu(route, { tab: pageTab, hasSwaps, setTab: setPageTab, openPage })}
        pendingCount={trades.kept.length}
        watchWarning={watchLimits.unseen}
        showImport={showImportNav}
        importPending={importPending}
        user={user}
        onLogin={signIn}
        onLogout={logout}
        onInstall={isInstalledApp() ? null : () => setInstallOpen(true)}
        extension={steamSync.extension}
        syncError={
          steamSync.reachable === false ? 'Backend unreachable. Check your connection or try again.'
          : steamSync.lastSyncOk === false ? `Last push failed: ${steamSync.lastError || 'unknown error'}`
          : null
        }
        onExtensionChange={steamSync.refreshState}
        isDark={theme === 'dark'}
        onToggleTheme={() => setThemePref(theme === 'dark' ? 'light' : 'dark')}
        lastUpdated={lastUpdated}
        freshness={user ? freshnessRows({
          extension: steamSync.extension,
          sellPrices: lastSellPrices,
          saveStatus,
          reachable: steamSync.reachable,
          lastSyncOk: steamSync.lastSyncOk,
          lastError: steamSync.lastError,
        }) : null}
        converter={{
          usdAmount, rmbAmount, sidebarRate, handleUsdChange, handleRmbChange,
          currency1, setCurrency1, currency1Symbol,
          displayCurrency, setDisplayCurrency, currencySymbol,
        }}
      />

      <main className={`flex-1 min-w-0 min-h-0 flex flex-col ${themeStyles.sheet}`}>
      {demo && (
        <DemoBanner
          theme={themeStyles}
          onLogin={signIn}
          onSkip={() => setStartOpen(true)}
          onTour={guide ? null : () => setGuide(true)}
        />
      )}

      {notice && <SetupNotice key={notice} theme={themeStyles} kind={notice} account={user?.steamId} onLogin={signIn} />}

      <ErrorBoundary theme={themeStyles} resetKey={route} onHome={isHomePage ? null : () => openPage('home')}>
      <Suspense fallback={<div role="status" aria-label="Loading page" className="flex-1" />}>
      {isHomePage && (
        <HomePage
          theme={themeStyles}
          user={user}
          demo={demo}
          loading={homeLoading}
          items={items}
          stats={stats}
          sellPrices={sellPrices}
          snapshot={valueSnapshot}
          trades={trades.kept}
          importPending={importPending}
          extension={steamSync.extension}
          rates={allRates}
          onOpen={openPage}
          onLogin={signIn}
        />
      )}

      {/* ── Portfolio ─────────────────────────────────────────────────────── */}
      {isPortfolioPage && (
        <PortfolioPage
          theme={themeStyles}
          user={user}
          loading={homeLoading}
          items={items}
          stats={stats}
          sellPrices={sellPrices}
          valueHistory={valueHistory}
          valueSnapshot={valueSnapshot}
          extension={steamSync.extension}
          onImportSteam={() => openPage('import')}
          canImport={!!user || demo}
          onUpdateInventory={() => openPage('update-inventory')}
          onAddManually={() => openPage('add')}
          onAdd={(page) => openPage(page)}
          balanceAdjust={balanceAdjust}
          portfolioTab={portfolioTab}
          setPortfolioTab={setPortfolioTab}
          itemActions={{
            sellData, setSellData, sellPlatform, setSellPlatform,
            handleSellItem: sellItem, handleDeleteItem: deleteItem, promotePendingItem: markReceived,
            handleEditItems: editItems, handleUnsellItem: unsell,
            handleListItem: listItem, handleStorageItems: setInStorage,
          }}
          exchangeRate={exchangeRate}
          currencySymbol={currencySymbol}
          displayCurrency={displayCurrency}
        />
      )}

      {/* ── Add (item or deposit / withdrawal) ────────────────────────────── */}
      {isAddPage && (
        <AddPage
          tab={activePage}
          onTab={(page) => openPage(page)}
          balanceAdjust={balanceAdjust}
          onBalanceAdjust={demo ? undefined : setBalanceAdjust}
          formData={formData} setFormData={setFormData}
          handleAddItem={addItem} theme={themeStyles}
          exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency}
          items={items}
          canImport={!!user || demo}
          onImportSteam={() => openPage('import')}
          onLogin={signIn}
          demo={demo}
          steamId={user?.steamId}
          itemsReady={portfolioReady}
          onAddTransaction={addTransaction}
          priceRef={(item) => priceReference(item, { items, prices: (sellPrices || lastSellPrices)?.prices, online: !!user })}
        />
      )}

      {isAboutPage && <AboutPage theme={themeStyles} onOpenSettings={() => openPage('settings')} signedIn={!!user} demo={demo} sellPrices={sellPrices || lastSellPrices} ratesAt={lastUpdated} extension={steamSync.extension} />}

      {isAdminPage && <AdminPage tab={pageTab || 'overview'} onTab={setPageTab} theme={themeStyles} />}

      {isUpdateInvPage && (
        <UpdateInventoryPage
          theme={themeStyles}
          user={user}
          demo={demo}
          items={items}
          onResolveMissing={resolveMissing}
          outgoing={steamSync.outgoing}
          extension={steamSync.extension}
          onStorage={setInStorage}
          onOpenImport={() => openPage('import')}
        />
      )}

      {isImportPage && (
        <ImportPage
          theme={themeStyles}
          user={user}
          demo={demo}
          items={items}
          addItemDirect={addItemDirect}
          extension={steamSync.extension}
          waiting={steamSync.incoming}
          onHide={hideImportNav}
          onOpenPortfolio={() => openPage(null)}
        />
      )}
      {isForumPage && <ForumPostPage theme={themeStyles} items={items} prices={lastSellPrices?.prices} pricesLoading={!sellPrices && !lastSellPrices} />}

      {activePage === 'recap' && !!user?.isAdmin && <DailyRecapPage theme={themeStyles} items={items} loading={itemsLoading} />}

      {isWatchPage && <WatchPage tab={pageTab || 'alerts'} onTab={setPageTab} theme={themeStyles} items={items} valueHistory={valueHistory} onLimitsSeen={watchLimits.markSeen} />}

      {isConnectionsPage && <ConnectionsPage theme={themeStyles} signedIn={!!user} onLogin={signIn} />}

      {activePage === 'collection' && (
        <CollectionPage
          theme={themeStyles}
          items={items}
          itemsLoading={itemsLoading}
          prices={(sellPrices || lastSellPrices)?.prices}
          user={user}
          onLogin={signIn}
        />
      )}

      {isSettingsPage && (
        <SettingsPage
          theme={themeStyles}
          themePref={themePref}
          onThemePref={setThemePref}
          displayCurrency={displayCurrency}
          onDisplayCurrency={setDisplayCurrency}
          onExportCSV={(list = items, range = null) => exportToCSV(list, range)}
          onExportSheet={async (list, range) => {
            const { exportToSheet } = await import('./utils/exportSheet');
            exportToSheet(list, { range, prices: (sellPrices || lastSellPrices)?.prices });
          }}
          onImportCSV={handleImportCSV}
          items={items}
          signedIn={!!user}
          onAccountDeleted={leaveDeletedAccount}
        />
      )}

      {isSnipesPage && (
        <SnipesPage key={user ? 'live' : 'demo'} theme={themeStyles} rates={allRates} demo={!user} onLogin={signIn} />
      )}

      {isAnalyticsPage && (
        <AnalyticsPage
          profitChartData={profitChartData}
          chartPeriod={chartPeriod}
          setChartPeriod={setChartPeriod}
          stats={stats}
          theme={themeStyles}
          items={items}
          valueHistory={valueHistory}
        />
      )}

      {/* ── Trades (pending Steam trades) ─────────────────────────────────── */}
      {isHandleItemsPage && (
        <HandleItemsPage
          tab={pageTab}
          onTab={setPageTab}
          theme={themeStyles}
          items={items}
          addItemDirect={addItemDirect}
          sellItemDirect={sellItemDirect}
          swapOutItems={swapOutItems}
          sellPrices={sellPrices || lastSellPrices}
          signedIn={!!user}
          onLogin={signIn}
          promotePendingItem={promotePendingItem}
          exchangeRate={exchangeRate}
          currencySymbol={currencySymbol}
          displayCurrency={displayCurrency}
          usdAmount={usdAmount}
          rmbAmount={rmbAmount}
          handleUsdChange={handleUsdChange}
          handleRmbChange={handleRmbChange}
          {...steamSync}
          pending={trades.kept}
          ignored={trades.ignored}
          ignoredUnder={minTradeUsd}
          ignoredBy={minTradeBy}
          removeItems={handleBulkDelete}
          restoreItem={restoreItem}
          onAdd={(page) => openPage(page)}
        />
      )}
      </Suspense>
      </ErrorBoundary>
      </main>

      <MobileTabBar
        theme={themeStyles}
        activePage={activePage}
        onNavigate={openPage}
        pendingCount={trades.kept.length}
        isAdmin={!!user?.isAdmin}
        watchWarning={watchLimits.unseen}
      />
      <SaveStatusChip theme={themeStyles} status={saveStatus} onRetry={retrySave} onDismiss={dismissConflict} />
      </ConnectExtensionProvider>
      )}

      {demo && guide && !showLanding && (
        <Suspense fallback={null}>
          <DemoGuide
            theme={themeStyles}
            route={route}
            imported={items.some((i) => i.addedVia === 'steam-import' && !i.sold)}
            trades={demoTradesLeft(steamSync.pending)}
            onNavigate={openPage}
            onStart={() => setStartOpen(true)}
            onClose={() => setGuide(false)}
          />
        </Suspense>
      )}
      {demo && startOpen && (
        <StartChoice
          theme={themeStyles}
          onClose={() => setStartOpen(false)}
          onLogin={() => { setStartOpen(false); signIn(); }}
          onGuest={() => { setStartOpen(false); continueAsGuest(); openPage(null); }}
          onLeave={() => { setStartOpen(false); setDemo(false); openPage('home'); }}
        />
      )}
      {installOpen && <InstallApp theme={themeStyles} onClose={() => setInstallOpen(false)} />}
      {signInCode && <SignInCode theme={themeStyles} onClose={() => setSignInCode(false)} />}
      {feedback.layer(themeStyles)}
    </div>
    </SettingsContext.Provider>
    </FeedbackContext.Provider>
  );
}
