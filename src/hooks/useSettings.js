// Account settings (the Settings page, account menu). Kept in localStorage per
// browser, like the theme and currency, so they cost no Redis commands.
// App owns the state (useSettingsRoot) and shares it through SettingsContext
// together with the live exchange rates, so any price field can follow the
// settings without prop drilling.
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const STORAGE_KEY = 'skinroi-settings';

export const DEFAULT_SETTINGS = {
  // YouPin and Buff163 price in RMB: picking one of them switches the price
  // field to ¥ CNY, whatever the display currency is.
  cnyForChinaMarkets: false,
  // Trades cards (Incoming and Outgoing) start on YouPin instead of CSFloat.
  // A trade with a known CSFloat price still picks CSFloat.
  youpinDefaultOnTrades: false,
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

// App: the one place that holds the settings.
export function useSettingsRoot(rates) {
  const [settings, setSettings] = useState(readSettings);
  const setSetting = useCallback((key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);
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
