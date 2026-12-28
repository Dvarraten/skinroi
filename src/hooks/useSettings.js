// Account settings (the Settings page, account menu). Kept in localStorage, and
// for signed-in users also with the account (useSettingsSync.js).
// App owns the state (useSettingsRoot) and shares it through SettingsContext
// together with the live exchange rates, so any price field can follow the
// settings without prop drilling.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setFeeOverrides } from '../utils/platformFees';

const STORAGE_KEY = 'skinroi-settings';

export const DEFAULT_SETTINGS = {
  // YouPin and Buff163 price in RMB: picking one of them switches the price
  // field to ¥ CNY, whatever the display currency is.
  cnyForChinaMarkets: false,
  // Trades cards (Incoming and Outgoing) start on YouPin instead of CSFloat.
  // A trade with a known CSFloat price still picks CSFloat.
  youpinDefaultOnTrades: false,
  // CSFloat trades with a known price are added / sold by themselves
  // (useCsfloatAutoSync). Off: they wait on Trades like every other trade.
  csfloatAutoSync: true,
  // Own seller fees in percent per market ({ youpin: 0.5 }); a market left out
  // uses the standard fee from utils/platformFees.js.
  fees: {},
  // The market Portfolio's sell form starts on.
  defaultSellPlatform: 'csfloat',
  // Blur money amounts (prices, values, profit) for screenshots and streams.
  hideAmounts: false,
  // What the user corrected the balance by in USD (utils/balance.js); null = never.
  balanceAdjust: null,
  // Trades worth less than this in USD are left off Trades (utils/ignoredTrades.js); null = none.
  minTradeUsd: null,
  // What the limit is held against: each 'item' or the whole 'trade'.
  minTradeBy: 'item',
};

// Markets that list prices in RMB.
export const CNY_MARKETS = ['youpin', 'buff163'];

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const SettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  setSetting: () => {},
  rates: {},
});

// App: the one place that holds the settings. Called early in App (before
// the hooks that read a setting); useSettingsValue adds the rates later.
export function useSettingsState() {
  const [settings, setSettings] = useState(readSettings);
  const setSetting = useCallback((key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);
  // Settings from the account (useSettingsSync), over this browser's own.
  const mergeSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);
  // Own fees go into platformFees.js before anything renders a fee, so every
  // getPlatformFee caller (sell forms, Snipes, sell prices) uses them.
  setFeeOverrides(settings.fees);
  useEffect(() => {
    document.documentElement.classList.toggle('hide-amounts', !!settings.hideAmounts);
  }, [settings.hideAmounts]);
  return { settings, setSetting, mergeSettings };
}

// The SettingsContext value: settings plus the live exchange rates.
export function useSettingsValue({ settings, setSetting }, rates) {
  return useMemo(() => ({ settings, setSetting, rates: rates || {} }), [settings, setSetting, rates]);
}

export function useSettings() {
  return useContext(SettingsContext);
}

// The market a Trades card starts on.
export function useDefaultTradePlatform() {
  const { settings } = useSettings();
  return settings.youpinDefaultOnTrades ? 'youpin' : 'csfloat';
}

// The market Portfolio's sell form starts on.
export function useDefaultSellPlatform() {
  const { settings } = useSettings();
  return settings.defaultSellPlatform || 'csfloat';
}

// The currency a price field shows for `platform`. With the RMB setting on and
// a Chinese market picked, that is CNY and the field starts in ¥; otherwise the
// display currency from the converter. `pickYoupinOnLocal` says whether typing
// a local price should still pick YouPin (the old shortcut): not while the
// setting is on, because the market then decides the currency, not the other
// way round.
export function usePriceCurrency(platform, { exchangeRate, currencySymbol, displayCurrency }) {
  const { settings, rates } = useSettings();
  const on = !!settings.cnyForChinaMarkets;
  if (on && CNY_MARKETS.includes(platform) && rates?.CNY) {
    return { exchangeRate: rates.CNY, currencySymbol: '¥', displayCurrency: 'CNY', localFirst: true, pickYoupinOnLocal: false };
  }
  return { exchangeRate, currencySymbol, displayCurrency, localFirst: false, pickYoupinOnLocal: !on };
}
