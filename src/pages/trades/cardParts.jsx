// Pieces shared by the Trades page's incoming and outgoing cards: name /
// date helpers, the card (Portfolio's, with trade fields), price inputs and the hooks that
// fill them.
import React, { useEffect, useRef } from 'react';
import { X, Check, Zap } from 'lucide-react';
import StickerRow from '../../components/StickerRow';
import { CardMedia, CardTitle, parseItemName, formatDeliveryCountdown } from '../../components/itemCardParts';
import { panelFrame } from '../../components/Panel';
export { PriceRow, usePricePair } from '../../components/PriceRow';

export const SORT_OPTIONS = [
  { value: 'date-new', label: 'Newest' },
  { value: 'date-old', label: 'Oldest' },
  { value: 'name-az', label: 'A–Z' },
];
export const STEAM_IMG_BASE = 'https://community.akamai.steamstatic.com/economy/image/';

export function splitName(name = '') {
  const m = name.match(/^(.*) \((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/);
  return m ? { base: m[1], wear: m[2] } : { base: name, wear: null };
}

// detectedAt is an ISO string from the backend (the trade's accept time), so
// it has to be parsed before sorting — subtracting the strings gives NaN.
export const detectedMs = (e) => {
  const t = e?.detectedAt ? new Date(e.detectedAt).getTime() : 0;
  return Number.isNaN(t) ? 0 : t;
};

export function timeAgo(ms, now = Date.now()) {
  if (!ms) return '';
  const min = Math.round((now - ms) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const fmtUsd = (v) => `$${Math.abs(v).toFixed(2)}`;
export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

// A pending trade in the shape Portfolio's card parts read.
const asItem = (entry) => ({ ...entry, itemName: entry.marketHashName || '' });

// The card itself: low, so many trades fit on the screen. Portfolio's card parts
// (components/itemCardParts.jsx) with a small picture left and the name, float and
// stickers beside it, then the trade's fields (`children`) over the whole width.
// `.trade-card` in index.css sizes the picture; `.trade-wide` shows only when the
// card has room for it.
export function TradeCard({ entry, count = 1, hold, onDismiss, theme, children }) {
  const item = asItem(entry);
  const { baseName, wear } = parseItemName(item.itemName);
  const ms = detectedMs(entry);
  // The same hold chip as in Portfolio; the exact time is on hover.
  const countdown = hold?.onHold
    ? { ...formatDeliveryCountdown(hold.endsAt), title: `Steam trade protection ends ${new Date(hold.endsAt).toLocaleString()}` }
    : null;
  return (
    <article
      className={`trade-card relative group h-full flex flex-col ${panelFrame(theme)}`}
      style={{ animation: 'fadeSlideIn 0.3s ease both' }}
    >
      <button
        type="button"
        onClick={onDismiss}
        title="Dismiss"
        aria-label="Dismiss"
        className="absolute top-1.5 right-1.5 z-30 h-6 w-6 inline-flex items-center justify-center rounded-md bg-black/40 text-slate-300 hover:text-white hover:bg-black/60 transition md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
      >
        <X size={13} />
      </button>
      <div className="flex gap-2.5">
        <div className="trade-media shrink-0">
          <CardMedia item={{ ...item, stickers: null, keychains: null }} wear={wear} countdown={countdown} count={count} theme={theme} />
        </div>
        <div className="relative flex-1 min-w-0 pr-1 pt-0.5">
          {ms > 0 && (
            <span title={new Date(ms).toLocaleString()} className={`trade-wide absolute top-0.5 right-7 md:right-1 text-[11px] leading-tight transition-opacity md:group-hover:opacity-0 ${theme.subtext}`}>
              {timeAgo(ms)}
            </span>
          )}
          <CardTitle item={item} baseName={baseName} wear={wear} theme={theme} />
          {(item.stickers || item.keychains) && (
            <div className="mt-1"><StickerRow stickers={item.stickers} keychains={item.keychains} size={20} theme={theme} /></div>
          )}
        </div>
      </div>
      <div className="mt-auto pt-2 flex flex-col gap-2">{children}</div>
    </article>
  );
}

// Inside the price field when the price was filled in from the CSFloat trade
// (⚡ marks automatic things on this page, as in Recent activity).
// A long price needs the room, so then it is only the ⚡.
export function FromCsfloat({ price = '', title = 'Filled in automatically from your CSFloat trade' }) {
  return (
    <span title={title} className="inline-flex items-center gap-0.5 text-[11px] whitespace-nowrap">
      <Zap size={10} />{String(price).length < 7 && <span className="trade-wide">CSFloat</span>}
    </span>
  );
}

// Prefills a price pair from the CSFloat trade price the backend attached to a
// pending item (`csfloatPrice`, USD). Only fills while the field is empty or
// still holds the value we filled ourselves, so it never overwrites typing.
// Returns true while the shown USD value is the CSFloat one.
export function useCsfloatPrefill(csfloatPrice, exchangeRate, usdValue, setUsd, setLocal, setPlatform) {
  const autoRef = useRef(null);
  useEffect(() => {
    if (csfloatPrice == null) return;
    if (usdValue !== '' && usdValue !== autoRef.current) return;
    const usd = csfloatPrice.toFixed(2);
    const firstFill = autoRef.current === null;
    autoRef.current = usd;
    if (usdValue !== usd) setUsd(usd);
    setLocal(exchangeRate ? (csfloatPrice * exchangeRate).toFixed(2) : '');
    if (firstFill) setPlatform('csfloat');
  }, [csfloatPrice, exchangeRate, usdValue, setUsd, setLocal, setPlatform]);
  return csfloatPrice != null && usdValue !== '' && usdValue === autoRef.current;
}

// The card's one action. Faint until the card has what it needs, then a
// lighter grey (theme.soft, not the white primary: a grid of white buttons is
// too much contrast), so a glance shows which trades are ready. `small`: beside
// the market buttons instead of a row of its own.
export function ActionButton({ theme, done, doneLabel, disabled, onClick, title, small = false, className = '', children }) {
  const ready = !disabled && !done;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`${small ? 'h-7 px-2' : 'w-full h-8'} rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition
        ${done ? 'bg-profit/15 text-profit' : ready ? theme.soft : `bg-zinc-500/[0.08] ${theme.subtext}`}
        disabled:cursor-not-allowed ${className}`}
    >
      {done ? <><Check size={14} /> {doneLabel}</> : children}
    </button>
  );
}
