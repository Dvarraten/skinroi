// Central portfolio state — loads items from the API (logged in) or
// localStorage (guest), auto-saves on change with a debounce, and exposes
// add / sell / delete / promote-pending mutations plus the add-item form state.
//
// Demo mode (logged-out visitor trying the app) loads an example portfolio
// and never saves anything: not to localStorage and never to /api/items.
import { useState, useEffect, useRef } from 'react';
import { getPlatformFee } from '../utils/platformFees';
import { withoutHeldNotes } from '../utils/listing';
import { localDay } from '../utils/portfolioValue';
import { swapOutItem } from '../utils/swaps';
import { buildDemoPortfolio } from '../utils/demoPortfolio';
import { earlyFetch } from '../utils/earlyFetch';

// Unique, increasing ids for items added in quick succession (a Steam import
// adds hundreds in one go; Date.now() + random could collide).
let lastDirectId = 0;
const nextDirectId = () => {
  lastDirectId = Math.max(Date.now(), lastDirectId + 1);
  return lastDirectId;
};

// The float and pattern typed on Add item, when they are possible ones.
const copyFacts = ({ floatValue, paintSeed }) => {
  const float = parseFloat(floatValue);
  const seed = parseInt(paintSeed, 10);
  return {
    ...(float > 0 && float < 1 ? { floatValue: float } : {}),
    ...(seed >= 0 && seed <= 1000 ? { paintSeed: seed } : {}),
  };
};

export const useItems = (steamId, { demo = false } = {}) => {
  // Where the list comes from. A signed-in user always wins over demo mode.
  const source = steamId || (demo ? 'demo' : 'guest');
  // The demo portfolio is built locally, so it is there on the first render
  // (no skeleton) when the page opens straight into the demo.
  const [items, setItems] = useState(() => (source === 'demo' ? buildDemoPortfolio(Date.now(), { held: false }) : []));
  const [isLoaded, setIsLoaded] = useState(false);
  // steamId whose portfolio was loaded successfully from the API. Unlike
  // isLoaded it is never set after a failed load, and is cleared the moment
  // steamId changes, so automation can't act on a stale or guest list.
  const [loadedFor, setLoadedFor] = useState(null);
  // Which source (steamId or 'guest') the current list came from, set when a
  // load finishes (also after a failed one). While it doesn't match the
  // current source the portfolio is still loading, so Home shows skeletons
  // instead of an empty state.
  const [settledFor, setSettledFor] = useState(source === 'demo' ? 'demo' : null);
  const saveTimerRef = useRef(null);
  // Signed-in saves: 'saved', 'conflict' when another tab had saved first
  // (this tab then reloads that list), or 'failed' after a POST that didn't
  // go through (network down, Redis over its quota). A failed save is retried with the
  // latest list, 5 s, 10 s, 20 s … up to 60 s apart, and the page shows a
  // "Not saved" chip until one succeeds.
  const [saveStatus, setSaveStatus] = useState('saved');
  const latestItemsRef = useRef(items);
  latestItemsRef.current = items;
  const saveAttemptsRef = useRef(0);
  // Version of the stored portfolio this tab's list is based on (from GET
  // and each successful save). Sent with every save so the server can refuse
  // one from a tab that missed another tab's edits. null = unknown.
  const versionRef = useRef(null);
  // Set when the list is replaced from the server, so that replacement
  // isn't saved straight back.
  const skipSaveRef = useRef(false);
  const [formData, setFormData] = useState({
    itemName: '',
    purchasePrice: '',
    notes: '',
    platform: 'csfloat',
    quantity: 1,
    pending: false,
    expectedDelivery: '',
    iconUrl: null,
    datePurchased: '', // '' = today
    floatValue: '',
    paintSeed: '',
  });
  // The account's Settings page, which comes with the portfolio (useSettingsSync).
  const [remoteSettings, setRemoteSettings] = useState(undefined);
  const [sellData, setSellData] = useState({});
  const [sellPlatform, setSellPlatform] = useState({});

  // Load items — from API when logged in, localStorage otherwise
  useEffect(() => {
    setRemoteSettings(undefined);
    setIsLoaded(false);
    setLoadedFor(null);
    skipSaveRef.current = false;
    if (steamId) {
      earlyFetch('/api/items')
        // An error answer has no items: it must not count as an empty portfolio,
        // which would then be saved over the stored one.
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(({ items, firstLogin, version, settings, changed }) => {
          // What was just loaded is what the server has, so don't send it back
          // (unless the server filled something in, or it is this browser's list).
          skipSaveRef.current = !firstLogin && !changed;
          if (settings !== undefined) setRemoteSettings(settings);
          versionRef.current = Number.isInteger(version) ? version : null;
          if (firstLogin) {
            // Key never written — migrate any existing localStorage items so
            // they aren't lost when the user logs in for the first time.
            try {
              const local = localStorage.getItem('cs2-trading-items');
              const localItems = local ? JSON.parse(local) : [];
              setItems(Array.isArray(localItems) ? localItems : []);
            } catch {
              setItems([]);
            }
          } else {
            setItems(Array.isArray(items) ? items : []);
          }
          setIsLoaded(true);
          setLoadedFor(steamId);
          setSettledFor(steamId);
        })
        .catch(() => { setIsLoaded(true); setSettledFor(steamId); });
    } else if (source === 'demo') {
      setItems(buildDemoPortfolio(Date.now(), { held: false }));
      setIsLoaded(true);
      setSettledFor('demo');
    } else {
      try {
        const saved = localStorage.getItem('cs2-trading-items');
        if (saved) setItems(JSON.parse(saved));
      } catch {}
      setIsLoaded(true);
      setSettledFor('guest');
    }
  }, [steamId, source]);

  // Sends the latest list to the API. On failure it marks the save failed and
  // schedules a retry; any new change replaces that timer with its own save.
  const saveNowRef = useRef(null);
  // Changes queued and changes the server has answered for; unequal means unsaved.
  const queuedRef = useRef(0);
  const savedRef = useRef(0);
  saveNowRef.current = () => {
    clearTimeout(saveTimerRef.current);
    const savingFor = steamId;
    const sending = queuedRef.current;
    fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: latestItemsRef.current, baseVersion: versionRef.current ?? undefined }),
    })
      .then(async (r) => {
        if (r.status === 409) return 'conflict';
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const json = await r.json().catch(() => ({}));
        if (Number.isInteger(json.version)) versionRef.current = json.version;
        return 'saved';
      })
      .then((result) => {
        if (savingFor !== steamIdRef.current) return;
        saveAttemptsRef.current = 0;
        savedRef.current = sending;
        if (result === 'conflict') {
          // Another tab saved first: take its list instead of overwriting it.
          // This tab's last change is dropped, and the chip says so.
          setSaveStatus('conflict');
          reloadRef.current();
        } else {
          setSaveStatus((s) => (s === 'conflict' ? s : 'saved'));
        }
      })
      .catch(() => {
        if (savingFor !== steamIdRef.current) return;
        const delay = Math.min(60000, 5000 * 2 ** saveAttemptsRef.current);
        saveAttemptsRef.current += 1;
        setSaveStatus('failed');
        saveTimerRef.current = setTimeout(() => saveNowRef.current(), delay);
      });
  };
  const steamIdRef = useRef(steamId);
  steamIdRef.current = steamId;

  // Replaces the list with the stored one (after a conflict, or when another
  // tab saved while this one was in the background).
  const reloadRef = useRef(null);
  reloadRef.current = () => {
    const forId = steamId;
    if (!forId) return;
    fetch('/api/items')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(({ items: stored, version, settings }) => {
        if (forId !== steamIdRef.current || !Array.isArray(stored)) return;
        if (settings) setRemoteSettings(settings);
        clearTimeout(saveTimerRef.current);
        versionRef.current = Number.isInteger(version) ? version : null;
        savedRef.current = queuedRef.current;
        skipSaveRef.current = true;
        setItems(stored);
      })
      .catch(() => {});
  };

  // Coming back to the tab: if another tab saved meanwhile, load its list
  // before this tab's next change would be refused. Costs one small read.
  useEffect(() => {
    if (!steamId || loadedFor !== steamId) return undefined;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || versionRef.current == null) return;
      fetch('/api/items?v=1')
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json && Number.isInteger(json.version) && json.version !== versionRef.current) reloadRef.current();
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [steamId, loadedFor]);

  // A new user (or logging out) drops any pending retry for the old one.
  useEffect(() => {
    savedRef.current = queuedRef.current;
    saveAttemptsRef.current = 0;
    setSaveStatus('saved');
  }, [steamId]);

  // Warn before leaving the page while changes aren't saved, also in the short
  // wait before a save: the sidebar links to pages outside the app.
  useEffect(() => {
    if (!steamId) return undefined;
    const warn = (e) => {
      if (queuedRef.current === savedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [steamId]);

  // Save items — API (debounced) when logged in, localStorage otherwise.
  // Only once the list on screen belongs to the current source: right after a
  // switch (e.g. demo → guest) the old list is still in state for one render
  // and must not be written over the new source's data. A signed-in list is
  // only saved after it loaded from the API (a failed load never overwrites
  // the stored portfolio). Demo never saves.
  useEffect(() => {
    if (!isLoaded || settledFor !== source || source === 'demo') return;
    if (steamId) {
      if (loadedFor !== steamId) return;
      if (skipSaveRef.current) { skipSaveRef.current = false; return; }
      clearTimeout(saveTimerRef.current);
      queuedRef.current += 1;
      saveTimerRef.current = setTimeout(() => saveNowRef.current(), 1500);
      return () => clearTimeout(saveTimerRef.current);
    } else {
      try {
        localStorage.setItem('cs2-trading-items', JSON.stringify(items));
      } catch {}
    }
  }, [items, isLoaded, steamId, settledFor, source, loadedFor]);

  const handleAddItem = () => {
    if (!formData.itemName || !formData.purchasePrice) return;

    const today = localDay();
    const datePurchased = formData.datePurchased || today;
    const quantity = Math.max(1, parseInt(formData.quantity) || 1);
    const isPending = !!formData.pending;
    // Default expected delivery = exactly 7 days (168 hours) — Steam trade protection window.
    const expectedDelivery = isPending
      ? formData.expectedDelivery
        ? new Date(formData.expectedDelivery).getTime()
        : Date.now() + 7 * 24 * 60 * 60 * 1000
      : null;

    const newItems = Array.from({ length: quantity }, (_, i) => ({
      id: Date.now() + i,
      itemName: formData.itemName,
      purchasePrice: parseFloat(formData.purchasePrice),
      notes: formData.notes,
      datePurchased,
      // An older purchase sorts by its date, not by when it was added.
      ...(datePurchased < today ? { acquiredAt: new Date(`${datePurchased}T12:00`).getTime() } : {}),
      ...(quantity === 1 ? copyFacts(formData) : {}),
      sold: false,
      salePrice: null,
      platform: formData.platform,
      profit: null,
      profitPercent: null,
      pending: isPending,
      expectedDelivery,
      iconUrl: formData.iconUrl || null,
    }));

    setItems(prev => [...newItems, ...prev]);
    setFormData({
      itemName: '', purchasePrice: '', notes: '', platform: 'csfloat',
      quantity: 1, pending: false, expectedDelivery: '', iconUrl: null,
      datePurchased: '', floatValue: '', paintSeed: '',
    });
  };

  const handleSellItem = (id, platform, customFee) => {
    const salePrice = parseFloat(sellData[id]);
    if (!salePrice || salePrice <= 0) return;

    const fee = getPlatformFee(platform, customFee, salePrice);
    const now = Date.now();

    setItems(items.map(item => {
      if (item.id === id) {
        const netSalePrice = salePrice * (1 - fee);
        const profit = netSalePrice - item.purchasePrice;
        const profitPercent = (profit / item.purchasePrice) * 100;

        return {
          ...withoutHeldNotes(item),
          sold: true,
          salePrice,
          soldPlatform: platform,
          profit,
          profitPercent,
          dateSold: new Date(now).toISOString().split('T')[0],
          // Full epoch ms so multiple sells on the same day sort
          // correctly in Recent Sales / by-profit views.
          soldAt: now,
        };
      }
      return item;
    }));

    setSellData({ ...sellData, [id]: '' });
  };

  const handleDeleteItem = (id) => {
    setItems(items.filter(item => item.id !== id));
  };

  // ── Direct (non-form) helpers used by the Steam-sync "Handle Items" modal.
  // These bypass the controlled formData / sellData state so we can drive
  // them imperatively from outside the form components.
  const addItemDirect = ({
    itemName, purchasePrice, platform = 'csfloat', notes = '',
    iconUrl = null, pending = false, expectedDelivery = null,
    // Inspect metadata surfaced by the extension. Kept off the item unless
    // the extension resolved them so old rows and manual adds stay clean.
    floatValue = null, paintSeed = null, paintIndex = null, defIndex = null,
    stickers = null, keychains = null,
    // When the extension saw the trade (epoch ms). Drives the Date sort and
    // datePurchased, so items show when they were traded, not when added.
    acquiredAt = null,
    // Steam assetid the item landed with. It stays the same while the item
    // sits in this inventory, so a later sale can be matched to exactly this
    // copy (see useCsfloatAutoSync).
    assetid = null,
    // Steam trade offer it came in with, ties it to its CSFloat trade
    // (utils/csfloatDetails.js).
    tradeid = null,
    // Who added it: 'trades' (a Trades card), 'swap' (a swap there), 'csfloat-auto'
    // (useCsfloatAutoSync) or 'steam-import' (ImportPage). Trades' Recent activity reads it from the item,
    // so the list is the same in every browser.
    addedVia = null,
    // Came in a swap: the cash paid on top of the skins given for it
    // (utils/swaps.js), 0 when none.
    swapCash = null,
    // Imported while on trade hold: its assetid changes when the hold ends
    // (utils/inventoryImport.js).
    importedOnHold = false,
  }) => {
    if (!itemName || !purchasePrice) return null;
    const newItem = {
      id: nextDirectId(),
      itemName,
      purchasePrice: parseFloat(purchasePrice),
      notes,
      datePurchased: new Date(acquiredAt || Date.now()).toISOString().split('T')[0],
      sold: false,
      salePrice: null,
      platform,
      profit: null,
      profitPercent: null,
      pending,
      expectedDelivery,
      iconUrl,
    };
    if (importedOnHold) newItem.importedOnHold = true;
    if (typeof floatValue === 'number' && Number.isFinite(floatValue)) {
      newItem.floatValue = floatValue;
    }
    if (typeof paintSeed === 'number' && Number.isFinite(paintSeed)) {
      newItem.paintSeed = paintSeed;
    }
    if (typeof paintIndex === 'number' && Number.isFinite(paintIndex)) {
      newItem.paintIndex = paintIndex;
    }
    if (typeof defIndex === 'number' && Number.isFinite(defIndex)) {
      newItem.defIndex = defIndex;
    }
    if (Array.isArray(stickers) && stickers.length > 0) {
      newItem.stickers = stickers;
    }
    if (Array.isArray(keychains) && keychains.length > 0) {
      newItem.keychains = keychains;
    }
    if (typeof acquiredAt === 'number' && Number.isFinite(acquiredAt)) {
      newItem.acquiredAt = acquiredAt;
    }
    if (swapCash != null) newItem.swapCash = swapCash;
    if (addedVia) newItem.addedVia = addedVia;
    if (assetid != null && assetid !== '') {
      newItem.assetid = String(assetid);
    }
    if (tradeid != null && tradeid !== '') newItem.tradeid = String(tradeid);
    setItems(prev => [newItem, ...prev]);
    return newItem.id;
  };

  // Promote a pending purchase to active (when the trade hold ends or the
  // Steam sync sees the item land in the inventory). Updates iconUrl if the
  // sync gave us one, since manual adds may not have had it.
  const promotePendingItem = (id, { iconUrl } = {}) => {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      return {
        ...item,
        pending: false,
        expectedDelivery: null,
        // Refresh datePurchased to reflect actual delivery for accurate
        // hold-time history.
        datePurchased: new Date().toISOString().split('T')[0],
        iconUrl: iconUrl || item.iconUrl || null,
      };
    }));
  };

  const handleAddTransaction = ({ type, platform, method, amount, feePercent }) => {
    const feeAmt = Math.round(amount * feePercent / 100 * 100) / 100;
    const now = Date.now();
    const PLATFORM_LABELS = {
      buff163: 'Buff163', csfloat: 'CSFloat', csmoney: 'CS.MONEY',
      skinswap: 'SkinSwap', dmarket: 'DMarket', youpin: 'Youpin', skins: 'Skins.com',
    };
    const platformLabel = PLATFORM_LABELS[platform] || platform;
    const newItem = {
      id: now,
      itemName: `${platformLabel} ${type === 'deposit' ? 'Deposit' : 'Withdrawal'}`,
      purchasePrice: 0,
      salePrice: 0,
      profit: -feeAmt,
      profitPercent: -feePercent,
      sold: true,
      soldAt: now,
      dateSold: new Date(now).toISOString().split('T')[0],
      datePurchased: new Date(now).toISOString().split('T')[0],
      platform,
      notes: '',
      pending: false,
      isTransaction: true,
      transactionType: type,
      transactionMethod: method || 'crypto',
      transactionAmount: amount,
      transactionFeePercent: feePercent,
      iconUrl: null,
    };
    setItems(prev => [newItem, ...prev]);
    return newItem.id;
  };

  // Bulk delete by IDs (used by the select-mode toolbar).
  const handleBulkDelete = (ids) => {
    if (!ids || ids.length === 0) return;
    const toRemove = new Set(ids);
    setItems(prev => prev.filter(item => !toRemove.has(item.id)));
  };

  // Only Trades and CSFloat auto-sync sell through here; `soldVia` says which
  // ('trades' | 'csfloat-auto') for Trades' Recent activity.
  const sellItemDirect = (id, salePrice, platform = 'csfloat', customFee, soldVia = 'trades', notes = null) => {
    const price = parseFloat(salePrice);
    if (!price || price <= 0) return false;
    const fee = getPlatformFee(platform, customFee, price);
    const now = Date.now();
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const netSalePrice = price * (1 - fee);
      const profit = netSalePrice - item.purchasePrice;
      const profitPercent = (profit / item.purchasePrice) * 100;
      return {
        ...withoutHeldNotes(item),
        ...(notes != null ? { notes } : {}),
        sold: true,
        salePrice: price,
        soldPlatform: platform,
        profit,
        profitPercent,
        dateSold: new Date(now).toISOString().split('T')[0],
        soldAt: now,
        soldVia,
      };
    }));
    return true;
  };

  // Closes held items that were given away in a swap. `gain` is the swap's
  // profit or loss, shared by cost.
  const swapOutItems = (ids, gain = 0) => {
    const gone = new Set(ids);
    setItems((prev) => {
      const given = prev.filter((i) => gone.has(i.id));
      const cost = given.reduce((sum, i) => sum + (Number(i.purchasePrice) || 0), 0);
      return prev.map((i) => (gone.has(i.id)
        ? swapOutItem(i, cost > 0 ? (gain * (Number(i.purchasePrice) || 0)) / cost : gain / given.length)
        : i));
    });
  };

  return {
    items,
    setItems,
    // True once the logged-in user's portfolio has loaded from the API.
    portfolioReady: !!steamId && loadedFor === steamId,
    // True until the list for the current user (or guest) has been loaded.
    itemsLoading: settledFor !== source,
    // 'saved', 'failed' or 'conflict' (signed-in only). retrySave sends the
    // list now; dismissConflict hides the "changed in another tab" note.
    saveStatus,
    remoteSettings,
    retrySave: () => { saveAttemptsRef.current = 0; saveNowRef.current(); },
    dismissConflict: () => setSaveStatus((s) => (s === 'conflict' ? 'saved' : s)),
    formData,
    setFormData,
    sellData,
    setSellData,
    sellPlatform,
    setSellPlatform,
    handleAddItem,
    handleSellItem,
    handleDeleteItem,
    addItemDirect,
    sellItemDirect,
    promotePendingItem,
    handleBulkDelete,
    handleAddTransaction,
    swapOutItems,
  };
};