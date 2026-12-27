// One price field with a $ / local-currency switch, the market beside it
// (or above it when `stacked`, for narrow cards) and a hint line under it.
// Used by the Trades cards and the sell form on Portfolio cards.
import React, { useEffect, useRef, useState } from 'react';
import { Input } from './ui';
import PlatformPicker from './PlatformPicker';
import MarketPills from './MarketPills';
import { useLocalPriceSync } from '../hooks/useLocalPriceSync';
import { CNY_MARKETS } from '../hooks/useSettings';

// One price field instead of a USD + local pair. It takes USD by default;
// the currency button switches it to the local currency (YouPin prices are
// in CNY). The other currency, converted, goes in the hint line under the row.
function PriceField({ value, onChange, isLocal, canSwitch, onSwitch, currencySymbol, displayCurrency, theme, label, autoFocus, bare, suffix }) {
  const prefix = canSwitch ? (
    <button
      type="button"
      onClick={onSwitch}
      title={isLocal ? 'Type the price in USD' : `Type the price in ${displayCurrency}`}
      aria-label={isLocal ? `Price in ${displayCurrency}, switch to USD` : `Price in USD, switch to ${displayCurrency}`}
      className={`-ml-1.5 min-w-[24px] px-1 h-6 rounded-md font-mono text-xs ${theme.textSecondary} ${theme.itemHoverBg} active:!scale-100`}
    >
      {isLocal ? currencySymbol : '$'}
    </button>
  ) : '$';
  return (
    <Input
      theme={theme}
      bare={bare}
      type="number"
      step="0.01"
      min="0"
      inputMode="decimal"
      aria-label={`${label} in ${isLocal ? displayCurrency : 'USD'}`}
      prefix={prefix}
      suffix={suffix}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoFocus={autoFocus}
    />
  );
}

// Price and market on one row (the two things every trade needs), then one
// quiet hint line: the converted price, where it came from, and `aside`
// (e.g. the note link) on the right.
// `joined`: Trades cards' form: `label` with `meta` on its right (what the sale
// makes), a soft price field without an outline under it, then the market as small
// buttons (MarketPills) with `aside` and the card's `action` (.trade-actions in index.css).
// `localFirst` (from usePriceCurrency) switches the field to the local
// currency, e.g. ¥ when YouPin is picked with the RMB setting on, and back to
// $ when it turns off again.
export function PriceRow({ price, platform, onPlatform, platforms, exchangeRate, currencySymbol, displayCurrency, theme, label = 'Price', source, meta, aside, action, stacked = false, joined = false, autoFocus = false, localFirst = false }) {
  const [mode, setMode] = useState(localFirst ? 'local' : 'usd');
  const prevLocalFirst = useRef(localFirst);
  useEffect(() => {
    if (prevLocalFirst.current === localFirst) return;
    prevLocalFirst.current = localFirst;
    setMode(localFirst ? 'local' : 'usd');
  }, [localFirst]);
  const canSwitch = !!exchangeRate && !!displayCurrency && displayCurrency !== 'USD';
  const isLocal = canSwitch && mode === 'local';
  const converted = isLocal
    ? (price.usd ? `≈ $${price.usd}` : '')
    : (canSwitch && price.local ? `≈ ${currencySymbol}${price.local}` : '');
  // Inside the narrow field: no cents from 100 up, all of it on hover.
  const other = parseFloat(isLocal ? price.usd : price.local);
  const convertedShort = converted && Number.isFinite(other)
    ? `≈${isLocal ? '$' : currencySymbol}${other >= 100 ? Math.round(other) : other.toFixed(2)}`
    : '';
  return (
    <div>
      {joined ? (
        // Trades cards: a soft price field (no outline) and the market as
        // small buttons, the same vocabulary as the Analytics panels.
        <div className="flex flex-col gap-1.5">
          <div>
            <div className={`mb-1 h-3.5 flex items-center justify-between gap-2 text-[11px] leading-none font-medium whitespace-nowrap ${theme.subtext}`}>
              {label}{meta}
            </div>
            <div className="flex items-center h-[30px] rounded-md bg-zinc-500/[0.08] focus-within:bg-zinc-500/[0.14] transition-colors">
            <PriceField
              theme={theme}
              bare
              label="Price"
              value={isLocal ? price.local : price.usd}
              onChange={isLocal ? price.onLocal : price.onUsd}
              isLocal={isLocal}
              canSwitch={canSwitch}
              onSwitch={() => setMode(isLocal ? 'usd' : 'local')}
              currencySymbol={currencySymbol}
              displayCurrency={displayCurrency}
              autoFocus={autoFocus}
              suffix={source || (convertedShort ? <span title={converted} className="font-mono text-[11px]">{convertedShort}</span> : null)}
            />
            </div>
          </div>
          <div className="trade-actions">
            <div className="flex items-center justify-between gap-0.5">
              <MarketPills theme={theme} value={platform} onChange={onPlatform} platforms={platforms} />
              {aside}
            </div>
            {action}
          </div>
        </div>
      ) : (
      <div className={stacked ? 'flex flex-col-reverse gap-2' : 'flex gap-2'}>
        <div className="flex-1 min-w-0">
          <PriceField
            theme={theme}
            label={label}
            value={isLocal ? price.local : price.usd}
            onChange={isLocal ? price.onLocal : price.onUsd}
            isLocal={isLocal}
            canSwitch={canSwitch}
            onSwitch={() => setMode(isLocal ? 'usd' : 'local')}
            currencySymbol={currencySymbol}
            displayCurrency={displayCurrency}
            autoFocus={autoFocus}
          />
        </div>
        <div className={stacked ? '' : 'w-[124px] shrink-0'}>
          <PlatformPicker value={platform} onChange={onPlatform} theme={theme} platforms={platforms} hideFee ariaLabel="Market" />
        </div>
      </div>
      )}
      {!joined && (
      /* Always rendered (even empty) so cards in a row keep the same rhythm. */
      <div className={`mt-1.5 h-4 flex items-center justify-between gap-2 text-[11px] ${theme.subtext}`}>
        {/* A prefilled price says where it came from; the converted price
            would only repeat the number that is already in the field. */}
        <span className="truncate">
          {source || (converted && <span className="font-mono">{converted}</span>)}
        </span>
        {aside}
      </div>
      )}
    </div>
  );
}

// Linked USD / local price state. Typing a local price picks YouPin, like the
// rest of the site (unless a Chinese market is already picked, or
// `pickYoupinOnLocal` is false because the RMB setting lets the market decide
// the currency). setPlatform must accept an updater function. `initial` is a
// saved USD price to start from.
export function usePricePair(exchangeRate, setPlatform, { pickYoupinOnLocal = true, initial = null } = {}) {
  const [usd, setUsd] = useState(() => (initial > 0 ? String(Math.round(initial * 100) / 100) : ''));
  const [local, setLocal] = useState(() => (initial > 0 && exchangeRate ? (initial * exchangeRate).toFixed(2) : ''));
  useLocalPriceSync(usd, exchangeRate, setLocal);
  const onUsd = (val) => {
    setUsd(val);
    setLocal(exchangeRate && val && !isNaN(val) ? (parseFloat(val) * exchangeRate).toFixed(2) : '');
  };
  const onLocal = (val) => {
    setLocal(val);
    setUsd(exchangeRate && val && !isNaN(val) ? (parseFloat(val) / exchangeRate).toFixed(2) : '');
    if (val && pickYoupinOnLocal) setPlatform((p) => (CNY_MARKETS.includes(p) ? p : 'youpin'));
  };
  return { usd, local, setUsd, setLocal, onUsd, onLocal };
}
