// Pieces shared by the Trades page's incoming and outgoing cards: name /
// date helpers, the card frame and image, price inputs and the hooks that
// fill them.
import React, { useEffect, useRef } from 'react';
import { X, Check, Lock, Unlock } from 'lucide-react';
import StickerRow from '../../components/StickerRow';
import PhaseChip from '../../components/PhaseChip';
import { CARD_IMAGE_SIZE } from '../../utils/itemImages';
import { panelFrame, panelInset } from '../../components/Panel';
export { PriceRow, usePricePair } from '../../components/PriceRow';

export const SORT_OPTIONS = [
  { value: 'date-new', label: 'Newest' },
  { value: 'date-old', label: 'Oldest' },
  { value: 'name-az', label: 'A–Z' },
];
export const STEAM_IMG_BASE = 'https://community.akamai.steamstatic.com/economy/image/';

export const WEAR_SHORT = {
  'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS',
};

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

// Small label on the item image.
export function Chip({ theme, warn = false, title, children }) {
  const light = theme.name === 'Light';
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[10px] font-semibold tracking-wide backdrop-blur-sm ${
        light ? 'bg-white/90 shadow-sm' : 'bg-black/55'
      } ${warn ? 'text-warn' : light ? 'text-zinc-700' : 'text-zinc-100'}`}
    >
      {children}
    </span>
  );
}

// The card's inset (page background, like the Analytics panels): the skin
// with wear / count / hold / stickers / Doppler phase as chips and dismiss in
// the corner, then the float under it, with the pattern (paint seed) on the right.
export function CardMedia({ entry, count = 1, hold, onDismiss, theme }) {
  const { wear } = splitName(entry.marketHashName);
  const facts = typeof entry.floatValue === 'number' ? `Float ${entry.floatValue.toFixed(4)}` : null;
  const pattern = typeof entry.paintSeed === 'number' ? `Pattern #${entry.paintSeed}` : null;
  return (
    <div className={`overflow-hidden ${panelInset(theme)}`}>
      <div className="relative h-32 flex items-center justify-center px-6">
        {entry.iconUrl ? (
          <img
            data-fly-source
            src={`${STEAM_IMG_BASE}${entry.iconUrl}/${CARD_IMAGE_SIZE}`}
            alt={entry.marketHashName || ''}
            loading="lazy"
            className="max-h-24 w-auto max-w-full object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.3)] transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div data-fly-source className="w-16 h-16 rounded-xl bg-zinc-500/10" />
        )}

        <div className="absolute top-2 left-2 flex items-center gap-1">
          {wear && <Chip theme={theme} title={wear}>{WEAR_SHORT[wear]}</Chip>}
          {count > 1 && <Chip theme={theme} title={`${count} of this item in the trade`}>×{count}</Chip>}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          title="Dismiss"
          aria-label="Dismiss"
          className={`absolute top-1.5 right-1.5 h-6 w-6 inline-flex items-center justify-center rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg} transition md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100`}
        >
          <X size={13} />
        </button>

        <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-1">
          {hold ? (
            hold.onHold ? (
              <Chip theme={theme} warn title={`Steam trade protection ends ${new Date(hold.endsAt).toLocaleString()}`}>
                <Lock size={10} /> Hold {hold.label}
              </Chip>
            ) : (
              <Chip theme={theme} title="Trade protection is over"><Unlock size={10} /> Tradeable</Chip>
            )
          ) : <span />}
          <div className="flex flex-col items-end gap-1">
            <StickerRow stickers={entry.stickers} keychains={entry.keychains} size={20} theme={theme} />
            <PhaseChip name={entry.marketHashName} paintIndex={entry.paintIndex} />
          </div>
        </div>
      </div>
      {/* Kept even when empty so cards in a row line up. */}
      <p className={`h-7 px-3 flex items-center justify-between gap-2 text-[11px] font-mono ${theme.subtext}`}>
        <span className="min-w-0 truncate">{facts}</span>
        {pattern && <span title="Paint seed" className="shrink-0">{pattern}</span>}
      </p>
    </div>
  );
}

// Title row of the card frame: the name (whole name on hover) and when the
// trade happened, like a panel title on Analytics.
export function CardTitle({ entry, theme, prefix }) {
  const { base } = splitName(entry.marketHashName);
  return (
    <div className="flex items-center justify-between gap-2 min-h-[30px] pl-2 pr-1.5 pb-1">
      <h3 title={entry.marketHashName} className={`min-w-0 truncate text-[13px] font-semibold ${theme.text}`}>{base}</h3>
      <span className={`shrink-0 text-[11px] ${theme.subtext}`} title={new Date(detectedMs(entry)).toLocaleString()}>{prefix}{timeAgo(detectedMs(entry))}</span>
    </div>
  );
}

// The card frame, the same as an Analytics panel: grey surface with a
// hairline, title row on top, the picture in a darker inset, the fields
// under it on the frame itself (no boxes inside boxes).
export function Card({ theme, children }) {
  return (
    <article
      className={`group h-full flex flex-col ${panelFrame(theme)}`}
      style={{ animation: 'fadeSlideIn 0.3s ease both' }}
    >
      {children}
    </article>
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
// too much contrast), so a glance shows which trades are ready.
export function ActionButton({ theme, done, doneLabel, disabled, onClick, title, className = '', children }) {
  const ready = !disabled && !done;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`w-full h-8 rounded-lg text-[12px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition
        ${done ? 'bg-profit/15 text-profit' : ready ? theme.soft : `bg-zinc-500/[0.08] ${theme.subtext}`}
        disabled:cursor-not-allowed ${className}`}
    >
      {done ? <><Check size={14} /> {doneLabel}</> : children}
    </button>
  );
}
