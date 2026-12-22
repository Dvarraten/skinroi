// The main item list — renders cards for Active, Pending, and Sold tabs.
// Sell form collapses to a single button by default; click to expand.
// Trash icon revealed on card hover. Wear chip top-left, notes chip top-right on the image.
import React, { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { Trash2, CheckCircle, ChevronDown, PackageCheck, ChevronRight, X, Lock, Unlock, ArrowDownUp, MoreHorizontal, Layers, Search, Package, Receipt, Download, Scale } from "lucide-react";
import { EmptyState, Spinner } from "./feedback";
import { getPlatformFee } from "../utils/platformFees";
import { SELL_PLATFORMS } from "../utils/platforms";
import { PlatformBadge, PLATFORM_CONFIG } from "./PlatformBadge";
import { PROFIT_COLOR, LOSS_COLOR, WARN_COLOR } from "../themes/themes";
import { useItemImage } from "../utils/itemImages";
import StickerRow from "./StickerRow";
import HoverCard from "./HoverCard";
import PhaseChip from "./PhaseChip";
import { displayPhase, sellPriceTarget } from "../shared/dopplerPhase";
import { useLocalPriceSync } from "../hooks/useLocalPriceSync";
import { PriceRow } from "./PriceRow";
import { CNY_MARKETS, useDefaultSellPlatform, usePriceCurrency } from "../hooks/useSettings";
import { Input } from "./ui";
import { sellPricesFor, formatAge } from "../utils/sellPrices";
import MarketCompareModal from "./MarketCompareModal";
import { useMarketRows } from "../hooks/useMarketRows";
import { compareRows, ownMarketLink } from "../utils/marketCompare";

// --- helpers ---

const WEAR_SUFFIXES = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];

function parseItemName(name) {
  for (const wear of WEAR_SUFFIXES) {
    if (name.endsWith(`(${wear})`)) {
      return { baseName: name.slice(0, -(wear.length + 3)).trim(), wear };
    }
  }
  return { baseName: name, wear: null };
}

// Short wear labels for the chip on the card image.
const WEAR_SHORT = {
  'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS',
};

function formatShortDate(value) {
  return value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
}

function ItemThumbnail({ item }) {
  const url = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const [failed, setFailed] = useState(false);
  if (item.isTransaction) {
    return (
      <div className="h-20 w-full flex items-center justify-center">
        <ArrowDownUp size={28} className={item.transactionType === 'deposit' ? 'text-profit/60' : 'text-loss/60'} />
      </div>
    );
  }
  if (!url || failed) return <div className="w-14 h-14 rounded-lg bg-white/5" />;
  return (
    <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="h-24 w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]" />
  );
}

// Trade-hold chip shown on the card image for pending items.
function HoldChip({ countdown }) {
  return (
    <span
      title={countdown.overdue ? 'Trade hold is over' : `Trade-locked, tradeable in ${countdown.label}`}
      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border backdrop-blur-sm inline-flex items-center gap-1 ${
        countdown.overdue
          ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
          : 'bg-black/60 text-warn border-warn/30'
      }`}
    >
      {countdown.overdue ? <Unlock size={10} /> : <Lock size={10} />}
      {countdown.overdue ? 'Tradeable' : `Hold ${countdown.label}`}
    </span>
  );
}

// Image area shared by ItemCard and StackedCard: wear chip top-left, notes
// chip top-right, stickers / charms and trade-hold chip bottom-left, Doppler
// phase and stack count bottom-right.
// The action menu / close buttons also sit top-right, so the notes chip fades
// out on hover when there is a menu (keepNotesOnHover=false) and hides with hideNotes.
function CardMedia({ item, wear, countdown, count, hideWear, hideNotes, keepNotesOnHover = true, theme }) {
  const wearShort = wear ? WEAR_SHORT[wear] : null;
  // A full sticker row would run into the phase chip, so it moves up a line
  // (it already sits a line up when the hold chip is under it).
  const applied = (item.stickers?.length || 0) + (item.keychains?.length || 0);
  const liftStickers = applied > 3 && !countdown && !!sellPriceTarget(item).phase;
  return (
    <div className={`relative h-28 px-4 flex justify-center items-center rounded-lg ${theme.inset}`}>
      <ItemThumbnail item={item} />
      {wearShort && !hideWear && (
        <span title={wear} className="absolute top-2 left-2 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/50 text-slate-200">
          {wearShort}
        </span>
      )}
      {item.notes && !hideNotes && (
        <span
          title={item.notes}
          className={`absolute top-2 right-2 max-w-[60%] truncate text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-black/50 text-warn transition-opacity ${
            keepNotesOnHover ? '' : 'group-hover:opacity-0 group-focus-within:opacity-0'
          }`}
        >
          {item.notes}
        </span>
      )}
      <div className="absolute bottom-2 right-2 flex items-center gap-1">
        <PhaseChip name={item.itemName} paintIndex={item.paintIndex} />
        {count > 1 && (
          <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md ${theme.accentBg} text-white leading-tight`}>
            ×{count}
          </span>
        )}
      </div>
      {(countdown || item.stickers || item.keychains) && (
        <div className={`absolute left-2 flex flex-col items-start gap-1 ${liftStickers ? 'bottom-8' : 'bottom-2'}`}>
          <StickerRow stickers={item.stickers} keychains={item.keychains} size={18} theme={theme} />
          {countdown && <div className="pointer-events-none"><HoldChip countdown={countdown} /></div>}
        </div>
      )}
    </div>
  );
}

// Name (up to two lines), then float on the left and the pattern (paint
// seed) on the right. Wear, phase and notes are badges on the image,
// so the wear is only repeated here when that badge is hidden (select mode).
// A stack shows one copy's name, so it leaves out the per-copy facts.
function CardTitle({ item, baseName, wear, showWear, perCopy = true, theme }) {
  const sub = [
    showWear ? wear : null,
    perCopy && typeof item.floatValue === 'number' ? `Float ${item.floatValue.toFixed(4)}` : null,
  ].filter(Boolean).join(' · ');
  const pattern = perCopy && typeof item.paintSeed === 'number' ? `Pattern #${item.paintSeed}` : null;
  return (
    <div className="min-w-0">
      <h3 title={item.itemName} className={`text-[14px] font-semibold tracking-[-0.01em] ${theme.text} leading-tight line-clamp-2`}>
        {baseName}
      </h3>
      <p className={`flex items-baseline justify-between gap-2 text-[11px] ${theme.subtext} leading-tight mt-1`}>
        <span className="min-w-0 truncate">{sub || '\u00a0'}</span>
        {pattern && <span title="Paint seed" className="shrink-0">{pattern}</span>}
      </p>
    </div>
  );
}

// "Cost" block for active / pending cards: big price left, platform + date right.
function CostRow({ item, theme }) {
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <p className={`text-[11px] font-medium ${theme.subtext}`}>Cost</p>
        <p className={`font-mono text-base font-semibold ${theme.text} leading-tight`}>${item.purchasePrice.toFixed(2)}</p>
      </div>
      <div className={`flex flex-col items-end gap-0.5 text-[11px] ${theme.textSecondary} min-w-0`}>
        {item.platform && <PlatformBadge platform={item.platform} size="xs" />}
        <span className={`${theme.subtext} pr-1.5`}>{formatShortDate(item.datePurchased)}</span>
      </div>
    </div>
  );
}

// Lowest YouPin / CSFloat listing for an owned item (Home only). The one that
// pays more after fees gets a dot; hover shows fee, profit and age.
function sellPriceTitle(r, item) {
  if (r.state !== 'ok') return `${r.label}: ${r.note}`;
  const profit = r.net - item.purchasePrice;
  return [
    `Lowest ${r.label} listing $${r.priceUsd.toFixed(2)}`,
    `$${r.net.toFixed(2)} after fee (${profit >= 0 ? '+' : '−'}$${Math.abs(profit).toFixed(2)} vs cost)`,
    `updated ${formatAge(r.age)}`,
    ...(r.anyPhase ? ['* lowest of any Doppler phase'] : []),
  ].join(' · ');
}

function sellPriceText(r) {
  if (r.state === 'ok') return `$${r.priceUsd.toFixed(2)}${r.anyPhase ? '*' : ''}`;
  return r.state === 'none' ? 'none' : '—';
}

function sellPriceClass(r, best, theme) {
  if (r.state !== 'ok') return theme.subtext;
  return best === r.id ? `font-semibold ${theme.text}` : theme.textSecondary;
}

function BestDot({ show }) {
  if (!show) return null;
  return <span title="Pays more after fees" className="inline-block h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: PROFIT_COLOR }} />;
}

// The card's sell prices as one compact button: the best price after fees
// and what it makes over cost. A click (or tap) shows each market's lowest
// listing, its after-fee price and profit, best first.
function MarketIcon({ id, size = 14, className = "" }) {
  const icon = PLATFORM_CONFIG[id]?.icon;
  if (!icon) return null;
  return <img src={icon} alt="" style={{ width: size, height: size }} className={`rounded-sm object-contain shrink-0 ${className}`} />;
}

function signedUsd(v) {
  return `${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Short form for narrow spots: cents dropped from `wholeFrom` up (default
// $1,000), "k" from $100k up, so a big price and a big loss fit on one line.
function shortUsd(v, wholeFrom = 1000) {
  const a = Math.abs(v);
  if (a >= 100000) return `$${(a / 1000).toFixed(0)}k`;
  if (a >= wholeFrom) return `$${Math.round(a).toLocaleString('en-US')}`;
  return `$${a.toFixed(2)}`;
}

// Every market with a price, best after fees first: our own YouPin / CSFloat
// prices, plus the other markets from CSMarketAPI when the server has a key
// (fetched once the card opens, see hooks/useMarketRows.js).
function mergeMarketRows(own, compare, cost, name) {
  const mine = own.filter((r) => r.state === 'ok').map((r) => ({
    market: r.id, label: r.label, askUsd: r.priceUsd, net: r.net, profit: r.net - cost,
    anyPhase: r.anyPhase, age: r.age, link: ownMarketLink(r.id, name),
  }));
  const have = new Set(mine.map((r) => r.market));
  const more = compareRows(compare, cost, name).rows
    .filter((r) => r.priced && !have.has(r.market))
    .map((r) => ({ ...r, age: r.at ? Date.now() - r.at : null }));
  // Steam last: its funds can't be cashed out, so it is never "best".
  return [...mine, ...more].sort((x, y) => (
    (x.market === 'steam') - (y.market === 'steam')
    || (x.net == null) - (y.net == null) || (y.net ?? y.askUsd) - (x.net ?? x.askUsd)
  ));
}

function SellPricesCard({ item, rows, theme, compare, demo }) {
  const { name } = sellPriceTarget(item);
  const more = useMarketRows(item, { enabled: compare, demo });
  const list = mergeMarketRows(rows, more.rows, item.purchasePrice, name);
  const best = list.find((r) => r.net != null && r.market !== 'steam')?.market;
  const light = theme.name === 'Light';
  return (
    <div className="min-w-[340px] max-w-[92vw] p-1.5">
      <div className={`grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(58px,auto))] whitespace-nowrap gap-x-1 px-1.5 pt-0.5 pb-1.5 text-[11px] ${theme.subtext}`}>
        <span className={`text-[12px] font-semibold ${theme.text}`}>Sell prices</span>
        <span className="text-right">Listed</span>
        <span className="text-right">After fee</span>
        <span className="text-right">Profit</span>
      </div>
      <div className="flex flex-col max-h-[60vh] overflow-y-auto">
        {list.map((r) => {
          const Row = r.link ? 'a' : 'div';
          return (
            <Row
              key={r.market}
              {...(r.link ? { href: r.link, target: '_blank', rel: 'noopener noreferrer' } : {})}
              title={[
                r.link ? `Open on ${r.label}` : null,
                r.age != null ? `updated ${formatAge(r.age)}` : null,
                r.net == null ? 'fee not known (set it in Settings)' : null,
                r.market === 'steam' ? 'Steam funds can\'t be cashed out' : null,
                r.anyPhase ? '* lowest of any Doppler phase' : null,
              ].filter(Boolean).join(' · ') || undefined}
              className={`grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(58px,auto))] whitespace-nowrap gap-x-1 items-center h-7 px-1.5 rounded-md ${
                light ? 'hover:bg-black/[0.05]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <span className={`flex items-center gap-1.5 min-w-0 text-[12px] ${theme.text}`}>
                <MarketIcon id={r.market} size={14} />
                <span className="truncate">{r.label}</span>
                <BestDot show={best === r.market} />
              </span>
              <span className={`text-right font-mono text-[11px] ${theme.subtext}`}>{shortUsd(r.askUsd)}{r.anyPhase ? '*' : ''}</span>
              <span className={`text-right font-mono text-[12px] ${r.net != null ? theme.text : theme.subtext}`}>
                {r.net != null ? shortUsd(r.net) : '?'}
              </span>
              <span
                className={`text-right font-mono text-[11px] ${r.profit == null ? theme.subtext : ''}`}
                style={r.profit != null ? { color: r.profit >= 0 ? PROFIT_COLOR : LOSS_COLOR } : undefined}
              >
                {r.profit != null ? `${r.profit >= 0 ? '+' : '−'}${shortUsd(r.profit)}` : '—'}
              </span>
            </Row>
          );
        })}
        {list.length === 0 && !more.loading && (
          <p className={`px-1.5 py-2 text-[12px] ${theme.subtext}`}>No market has a price for this item yet.</p>
        )}
        {more.loading && (
          <p className={`flex items-center gap-2 h-7 px-1.5 text-[11px] ${theme.subtext}`}>
            <Spinner size={11} /> Checking more markets…
          </p>
        )}
        {more.error && (
          <p className={`px-1.5 py-1.5 text-[11px] ${theme.subtext}`}>Other markets: {more.error}</p>
        )}
      </div>
    </div>
  );
}

function SellPriceRow({ item, sellPrices, theme }) {
  const { rows, best } = sellPricesFor(sellPrices.prices, item, Date.now());
  const priced = rows.filter((r) => r.state === 'ok');
  // The one shown on the button: the market that pays more, or the only
  // priced one (no dot then, there's nothing to compare it with).
  const top = priced.find((r) => r.id === best) || priced.reduce((a, b) => (!a || b.net > a.net ? b : a), null);
  const profit = top ? top.net - item.purchasePrice : null;
  const light = theme.name === 'Light';
  return (
    <HoverCard
      theme={theme}
      trigger="click"
      label={top ? `Sell prices: best ${top.label} $${top.priceUsd.toFixed(2)}` : 'Sell prices'}
      className={`relative z-10 w-full min-w-0 overflow-hidden flex items-center gap-1.5 h-8 pl-1.5 pr-2 rounded-lg text-left transition-colors ${
        light ? 'bg-black/[0.04] hover:bg-black/[0.08]' : 'bg-white/[0.04] hover:bg-white/[0.08]'
      } focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-400`}
      content={<SellPricesCard item={item} rows={rows} theme={theme} compare={!!sellPrices.compareMarkets} demo={!!sellPrices.demo} />}
    >
      {top ? <MarketIcon id={top.id} size={14} /> : (
        <span className="flex items-center gap-0.5 shrink-0 opacity-50">
          {rows.map((r) => <MarketIcon key={r.id} id={r.id} size={14} />)}
        </span>
      )}
      {top ? (
        <>
          <span className={`shrink-0 whitespace-nowrap font-mono text-xs font-semibold ${theme.text}`}>{shortUsd(top.priceUsd)}{top.anyPhase ? '*' : ''}</span>
          <BestDot show={best === top.id} />
          <span
            title={signedUsd(profit)}
            className="ml-auto min-w-0 truncate whitespace-nowrap font-mono text-[11px]"
            style={{ color: profit >= 0 ? PROFIT_COLOR : LOSS_COLOR }}
          >
            {profit >= 0 ? '+' : '−'}{shortUsd(profit, 10)}
          </span>
        </>
      ) : (
        <span className={`text-[11px] ${theme.subtext}`}>No sell price yet</span>
      )}
    </HoverCard>
  );
}

function SellPriceCell({ item, sellPrices, theme }) {
  const { rows, best } = sellPricesFor(sellPrices.prices, item, Date.now());
  return (
    <div className="flex flex-col leading-tight">
      {rows.map((r) => (
        <span key={r.id} title={sellPriceTitle(r, item)} className={`flex items-center gap-1 text-[11px] font-mono ${sellPriceClass(r, best, theme)}`}>
          <span className={`w-12 font-sans font-normal ${theme.subtext}`}>{r.label}</span>
          {sellPriceText(r)}
          <BestDot show={best === r.id} />
        </span>
      ))}
    </div>
  );
}

// "Sold Nov 30 · held 14 days" for the sold card.
function heldText(item) {
  const sold = formatShortDate(item.dateSold);
  const a = Date.parse(item.datePurchased); const b = Date.parse(item.dateSold);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return `Sold ${sold}`;
  const days = Math.max(0, Math.round((b - a) / 86400000));
  return `Sold ${sold} · held ${days} ${days === 1 ? 'day' : 'days'}`;
}

function ListThumb({ item }) {
  const url = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  if (item.isTransaction) {
    return (
      <div className="w-9 h-9 rounded-md bg-white/5 flex items-center justify-center flex-shrink-0">
        <ArrowDownUp size={15} className={item.transactionType === 'deposit' ? 'text-profit/70' : 'text-loss/70'} />
      </div>
    );
  }
  if (!url) return <div className="w-9 h-9 rounded-md bg-white/5 flex-shrink-0" />;
  return (
    <img src={url} alt="" loading="lazy" className="w-9 h-9 object-contain flex-shrink-0" />
  );
}

function formatDeliveryCountdown(expectedDelivery) {
  if (!expectedDelivery) return null;
  const ts = typeof expectedDelivery === 'string'
    ? new Date(expectedDelivery).getTime()
    : expectedDelivery;
  if (isNaN(ts)) return null;
  const days = Math.round((ts - Date.now()) / (24 * 60 * 60 * 1000));
  if (days > 1) return { label: `${days}d`, overdue: false };
  if (days === 1) return { label: '1d', overdue: false };
  if (days === 0) return { label: 'today', overdue: false };
  return { label: 'Tradeable', overdue: true };
}


function lerpColor(a, b, t) {
  const ah = a.replace('#','');
  const bh = b.replace('#','');
  const ar = parseInt(ah.slice(0,2),16), ag = parseInt(ah.slice(2,4),16), ab = parseInt(ah.slice(4,6),16);
  const br = parseInt(bh.slice(0,2),16), bg = parseInt(bh.slice(2,4),16), bb = parseInt(bh.slice(4,6),16);
  const r = Math.round(ar + (br-ar)*t);
  const g = Math.round(ag + (bg-ag)*t);
  const b2 = Math.round(ab + (bb-ab)*t);
  return `rgb(${r},${g},${b2})`;
}

// --- sub-components ---

function DeleteButton({ onDelete, onConfirmingChange }) {
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef(null);
  const btnRef = useRef(null);

  const setC = (val) => { setConfirming(val); onConfirmingChange?.(val); };
  const reset = () => { clearTimeout(timerRef.current); setC(false); };

  const handleClick = () => {
    if (!confirming) {
      setC(true);
      timerRef.current = setTimeout(reset, 2500);
    } else {
      clearTimeout(timerRef.current);
      onDelete();
    }
  };

  useEffect(() => {
    if (!confirming) return;
    const handler = (e) => {
      if (btnRef.current && !btnRef.current.contains(e.target)) {
        clearTimeout(timerRef.current);
        setConfirming(false);
        onConfirmingChange?.(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [confirming, onConfirmingChange]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return (
    <button
      ref={btnRef}
      onClick={handleClick}
      title={confirming ? 'Click again to delete' : 'Delete item'}
      className={`p-1.5 rounded-lg transition ${
        confirming
          ? 'text-white bg-red-500 hover:bg-red-400'
          : 'text-slate-600 hover:text-red-400 hover:bg-red-500/10'
      }`}
    >
      <Trash2 size={14} />
    </button>
  );
}

function PlatformIcon({ platform, size = 14 }) {
  if (platform.icon) {
    return (
      <img
        src={platform.icon}
        alt={platform.label}
        className="rounded-sm object-contain flex-shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center flex-shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.9 }}
    >
      {platform.emoji || platform.label[0]}
    </span>
  );
}

function SellPlatformPicker({ value, onChange, theme }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, openUpward: false });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const selected = SELL_PLATFORMS.find((p) => p.value === value) || SELL_PLATFORMS[0];
  const ESTIMATED_MENU_H = 9 * 32 + 8;

  const updatePos = useCallback(() => {
    if (!triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const spaceAbove = r.top;
    const openUpward = spaceBelow < ESTIMATED_MENU_H && spaceAbove > spaceBelow;
    setPos({ top: openUpward ? r.top - 4 : r.bottom + 4, left: r.left, width: r.width, openUpward });
  }, [ESTIMATED_MENU_H]);

  useEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    return () => { window.removeEventListener("scroll", updatePos, true); window.removeEventListener("resize", updatePos); };
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-8 flex items-center gap-1.5 px-2 rounded-lg border text-[10px] font-medium transition-colors ${theme.inputSell} ${theme.text}`}
      >
        <PlatformIcon platform={selected} size={13} />
        <span className="truncate">{selected.label}</span>
        <span className={`${theme.subtext} text-[9px] shrink-0`}>{selected.fee}</span>
        <ChevronDown size={10} className={`text-slate-400 transition-transform ml-auto shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          style={{
            position: "fixed",
            top: pos.openUpward ? "auto" : pos.top,
            bottom: pos.openUpward ? window.innerHeight - pos.top : "auto",
            left: pos.left,
            width: pos.width,
            zIndex: 100,
          }}
          className={`${theme.card} border ${theme.cardBorder} rounded-lg shadow-xl max-h-60 overflow-y-auto`}
          role="listbox"
        >
          {SELL_PLATFORMS.map((p) => {
            const isSelected = p.value === value;
            return (
              <button
                key={p.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => { onChange(p.value); setOpen(false); }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs transition-colors
                  ${isSelected ? `bg-white/10 ${theme.text}` : `${theme.textSecondary} hover:bg-white/10`}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <PlatformIcon platform={p} size={14} />
                  <span className="truncate">{p.label}</span>
                </span>
                <span className={`${theme.subtext} text-[10px] shrink-0`}>{p.fee}</span>
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}

// Menu entry for Compare markets (only when the server has a CSMarketAPI key).
const compareAction = (onCompare, item) => (onCompare
  ? [{ label: 'Compare markets', icon: <Scale size={12} />, onClick: () => onCompare(item) }]
  : []);

// --- ActionMenu ---
// "⋯" button with a small dropdown. Used on the Home grid, where cards stay
// clean and sell / mark received / delete live behind this menu.
// actions: [{ label, icon, onClick, danger }]
function ActionMenu({ actions, theme, className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Actions"
        className={`p-1 rounded-md transition-colors ${open ? `bg-black/60 ${theme.text}` : 'bg-black/40 text-slate-300 hover:text-white hover:bg-black/60'}`}
      >
        <MoreHorizontal size={14} />
      </button>
      {open && (
        <div className={`pop-in origin-top-right absolute right-0 top-full mt-1 z-40 min-w-[150px] py-1 rounded-lg border shadow-xl ${theme.card} ${theme.cardBorder}`}>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => { setOpen(false); a.onClick(); }}
              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors hover:bg-white/10 ${
                a.danger ? 'text-red-400' : theme.textSecondary
              }`}
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --- ItemCard ---

function ItemCard({
  item, index, theme, accentHex,
  sellData, setSellData, sellPlatform, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  selectMode, isSelected, onToggleSelect,
  exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency,
  initialSellOpen = false,
  menuActions = false,
  sellPrices = null,
  onCompare = null,
}) {
  const [barColor, setBarColor] = useState(accentHex);
  const [localSellAmount, setLocalSellAmount] = useState('');
  // The sell form starts on the market picked in Settings.
  const defaultSell = useDefaultSellPlatform();
  // With the RMB setting on, YouPin / Buff163 switch the sell price to ¥.
  const { exchangeRate, currencySymbol, displayCurrency, localFirst, pickYoupinOnLocal } = usePriceCurrency(
    sellPlatform[item.id] || defaultSell,
    { exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency },
  );
  useLocalPriceSync(sellData[item.id], exchangeRate, setLocalSellAmount);
  const [customFee, setCustomFee] = useState('');
  const [exiting, setExiting] = useState(false);
  const [soldFeedback, setSoldFeedback] = useState(false);
  const [sellOpen, setSellOpen] = useState(initialSellOpen);
  const sellAnimRef = useRef(null);

  const soldBarColor = item.profit >= 0 ? PROFIT_COLOR : LOSS_COLOR;

  const animateBarTo = (targetColor, duration, onDone) => {
    const start = performance.now();
    const fromColor = barColor;
    cancelAnimationFrame(sellAnimRef.current);
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      setBarColor(lerpColor(fromColor, targetColor, t));
      if (t < 1) sellAnimRef.current = requestAnimationFrame(tick);
      else { setBarColor(targetColor); onDone?.(); }
    };
    sellAnimRef.current = requestAnimationFrame(tick);
  };

  const onSell = () => {
    if (!sellData[item.id] || parseFloat(sellData[item.id]) <= 0) return;
    setSoldFeedback(true);
    animateBarTo(PROFIT_COLOR, 500, () => {
      handleSellItem(item.id, sellPlatform[item.id] || defaultSell, customFee || undefined);
    });
  };

  const onDelete = () => {
    setExiting(true);
    setTimeout(() => handleDeleteItem(item.id), 400);
  };

  const handleSellUsd = (val) => {
    setSellData(prev => ({ ...prev, [item.id]: val }));
    setLocalSellAmount(exchangeRate && val && !isNaN(val)
      ? (parseFloat(val) * exchangeRate).toFixed(2) : '');
  };

  const handleSellLocal = (val) => {
    setLocalSellAmount(val);
    const usd = exchangeRate && val && !isNaN(val)
      ? (parseFloat(val) / exchangeRate).toFixed(2) : '';
    setSellData(prev => ({ ...prev, [item.id]: usd }));
    if (val && pickYoupinOnLocal) setSellPlatform(prev => (CNY_MARKETS.includes(prev[item.id] || defaultSell) ? prev : { ...prev, [item.id]: 'youpin' }));
  };

  const countdown = item.pending ? formatDeliveryCountdown(item.expectedDelivery) : null;
  const isOnHold = item.pending && countdown && !countdown.overdue;
  const currentBarColor = item.sold
    ? soldBarColor
    : isOnHold
    ? WARN_COLOR
    : barColor;

  const fee = !item.sold && sellData[item.id] && parseFloat(sellData[item.id]) > 0
    ? getPlatformFee(sellPlatform[item.id] || defaultSell, customFee || undefined, parseFloat(sellData[item.id])) : null;
  const estProfit = fee !== null ? parseFloat(sellData[item.id]) * (1 - fee) - item.purchasePrice : null;
  const estProfitPct = estProfit !== null ? (estProfit / item.purchasePrice) * 100 : null;

  const { baseName, wear } = parseItemName(item.itemName);

  const menuItems = item.sold ? [] : [
    ...(item.pending
      ? [{ label: 'Mark received', icon: <PackageCheck size={12} />, onClick: () => promotePendingItem && promotePendingItem(item.id) }]
      : [{ label: 'Sell', icon: <ChevronRight size={12} />, onClick: () => setSellOpen(true) }]),
    ...compareAction(onCompare, item),
    {
      label: item.pending ? 'Cancel purchase' : 'Delete',
      icon: <Trash2 size={12} />,
      danger: true,
      // No confirm: App removes it at once and the toast offers Undo.
      onClick: () => onDelete(),
    },
  ];

  return (
    <div
      className={`relative group flex flex-col h-full p-1.5 ${theme.card} rounded-xl border ${
        selectMode && isSelected ? 'border-red-500 ring-2 ring-red-500/40' : 'border-transparent'
      } transition duration-200 overflow-hidden
        ${exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}
        ${soldFeedback && !item.sold ? 'ring-2 ring-profit/60' : ''}
        ${selectMode ? 'cursor-pointer' : ''}
      `}
      style={{ animationDelay: `${index * 40}ms`, animation: 'fadeSlideIn 0.3s ease both' }}
    >
      {selectMode && (
        <div
          className="absolute inset-0 z-20"
          onClick={(e) => { e.stopPropagation(); onToggleSelect && onToggleSelect(item.id); }}
          aria-label={isSelected ? 'Deselect item' : 'Select item'}
          role="button"
        />
      )}

      {/* Top-right action: X cancel-sell when sell open, trash in select mode */}
      {sellOpen ? (
        <div className="absolute top-2.5 right-2.5 z-30">
          <button
            type="button"
            onClick={() => setSellOpen(false)}
            title="Cancel sell"
            className="p-1.5 rounded-lg transition bg-black/40 text-red-300/70 hover:text-red-400 hover:bg-red-500/20 active:text-red-500"
          >
            <X size={13} />
          </button>
        </div>
      ) : selectMode ? (
        <div className="absolute top-2.5 right-2.5 z-30" onClick={(e) => e.stopPropagation()}>
          <DeleteButton onDelete={onDelete} />
        </div>
      ) : menuActions && menuItems.length > 0 ? (
        <ActionMenu
          actions={menuItems}
          theme={theme}
          className="!absolute top-2.5 right-2.5 z-30 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
        />
      ) : null}

      {/* Select checkbox */}
      {selectMode && !item.sold && (
        <div className="absolute top-2 left-2 z-10">
          <div className={`w-4 h-4 rounded border flex items-center justify-center ${
            isSelected ? 'bg-red-500 border-red-500' : 'border-white/30 bg-white/5'
          }`}>
            {isSelected && <CheckCircle size={10} className="text-white" />}
          </div>
        </div>
      )}

      <CardMedia
        item={item} wear={wear} countdown={countdown} hideWear={selectMode} theme={theme}
        hideNotes={sellOpen || selectMode}
        keepNotesOnHover={!(menuActions && menuItems.length > 0)}
      />

      {/* Accent bar — profit/loss colour once sold (also shows the sell animation) */}
      <div
        className={`h-[3px] mx-2 mt-1 rounded-full ${item.sold || soldFeedback ? '' : 'opacity-0'}`}
        style={{ backgroundColor: currentBarColor, transition: 'background-color 0.1s' }}
      />

      <div className="flex-1 px-2 pt-2.5 pb-2 min-w-0 flex flex-col gap-3.5">
        <CardTitle item={item} baseName={baseName} wear={wear} showWear={selectMode} theme={theme} />

        {/* Cost row — active/pending only, hidden when sell is open. Directly under
            the name; on Home (no action zone) it sits at the bottom instead, so cost
            rows line up when a neighbour's name wraps to two lines. */}
        {!item.sold && !sellOpen && (
          <div className={`flex flex-col gap-3 ${menuActions ? 'mt-auto' : ''}`}>
            <CostRow item={item} theme={theme} />
            {sellPrices && <SellPriceRow item={item} sellPrices={sellPrices} theme={theme} />}
          </div>
        )}

        {/* Action zone — on Home it only appears once Sell is picked from the menu */}
        {(!menuActions || sellOpen) && (
        <div className={!item.sold && !item.pending && sellOpen ? "" : "mt-auto"}>
          {item.pending && !item.sold ? (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => promotePendingItem && promotePendingItem(item.id)}
                title="Mark as received"
                className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2 h-8 rounded-lg text-xs font-medium whitespace-nowrap ${theme.card} border ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} hover:border-white/20 transition-colors`}
              >
                <PackageCheck size={13} className="shrink-0" />
                Received
              </button>
              <button
                type="button"
                onClick={() => handleDeleteItem(item.id)}
                title="Cancel pending purchase"
                className={`px-2.5 h-8 rounded-lg text-xs whitespace-nowrap ${theme.card} border ${theme.cardBorder} text-slate-500 hover:text-red-400 hover:border-red-500/30 transition-colors`}
              >
                Cancel
              </button>
            </div>
          ) : !item.sold ? (
            <>
              {/* Collapsed sell trigger */}
              {!sellOpen && (
                <button
                  type="button"
                  onClick={() => setSellOpen(true)}
                  className={`w-full flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-medium border transition-colors ${theme.card} ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} hover:border-white/20`}
                >
                  Sell
                  <ChevronRight size={12} className="opacity-50" />
                </button>
              )}

              {/* Sell form: market, one price field with a $ / local switch,
                  the expected profit as a line, and the primary Sell button. */}
              {sellOpen && (
                <div className="flex flex-col gap-3">
                  <div>
                    <PriceRow
                      theme={theme}
                      stacked
                      autoFocus
                      label="Sell price"
                      price={{ usd: sellData[item.id] || '', local: localSellAmount, onUsd: handleSellUsd, onLocal: handleSellLocal }}
                      platform={sellPlatform[item.id] || defaultSell}
                      onPlatform={(val) => { setSellPlatform(prev => ({ ...prev, [item.id]: val })); setCustomFee(val === 'other' ? '0' : ''); }}
                      platforms={SELL_PLATFORMS}
                      exchangeRate={exchangeRate}
                      currencySymbol={currencySymbol}
                      displayCurrency={displayCurrency}
                      localFirst={localFirst}
                    />
                    {(sellPlatform[item.id] || defaultSell) === 'other' && (
                      <Input className="mt-1" theme={theme} type="number" min="0" max="100" step="0.1" prefix="Fee" suffix="%" value={customFee} onChange={(e) => setCustomFee(e.target.value)} />
                    )}
                  </div>
                  <div
                    className="flex items-baseline justify-between gap-2 text-[12px] h-4 whitespace-nowrap"
                    title={estProfit !== null ? `${estProfitPct >= 0 ? '+' : ''}${estProfitPct.toFixed(1)}% on cost` : undefined}
                  >
                    {estProfit !== null && (<>
                      <span className={theme.subtext}>After {Math.round(fee * 1000) / 10}% fee</span>
                      <span className={`font-mono font-semibold ${estProfit >= 0 ? 'text-profit' : 'text-loss'}`}>
                        {estProfit >= 0 ? '+' : '−'}${Math.abs(estProfit).toFixed(2)}
                      </span>
                    </>)}
                  </div>
                  <button
                    type="button"
                    onClick={onSell}
                    disabled={!(parseFloat(sellData[item.id]) > 0)}
                    className={`w-full h-9 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition ${
                      soldFeedback ? 'bg-profit/15 text-profit'
                        : parseFloat(sellData[item.id]) > 0 ? theme.primary
                        : `border ${theme.cardBorder} ${theme.subtext} cursor-not-allowed`
                    }`}
                  >
                    {soldFeedback ? <><CheckCircle size={14} /> Sold</> : 'Sell'}
                  </button>
                </div>
              )}
            </>
          ) : item.isTransaction ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                <span className={`capitalize font-semibold ${item.transactionType === 'deposit' ? 'text-profit' : 'text-loss'}`}>
                  {item.transactionType}
                </span>
                <span className="text-slate-600">·</span>
                <span className={`${theme.text} font-semibold`}>${item.transactionAmount?.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {item.platform ? <PlatformBadge platform={item.platform} size="xs" /> : null}
                <span className="text-slate-500 ml-auto">
                  {item.dateSold ? new Date(item.dateSold).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
                </span>
              </div>
              <div className="rounded-md py-1.5 px-2 flex items-center justify-between bg-loss/10">
                <span className="text-xs font-mono font-semibold text-loss">
                  −${Math.abs(item.profit).toFixed(2)}
                </span>
                <span className="text-xs font-mono text-loss/70">
                  fee {item.transactionFeePercent}%
                </span>
              </div>
            </div>
          ) : (
            // Bought and sold on one line each (market + price), the dates on
            // one line, and the profit as coloured text: no boxes inside the card.
            <div className="flex flex-col gap-1.5 text-[12px]">
              <div className="flex items-center justify-between gap-2" title={`Paid on ${item.platform || 'unknown market'}, ${formatShortDate(item.datePurchased)}`}>
                <span className={`flex items-center gap-1.5 min-w-0 ${theme.subtext}`}>
                  Paid {item.platform && <PlatformIcon platform={PLATFORM_CONFIG[item.platform] || { label: item.platform }} size={12} />}
                </span>
                <span className={`font-mono ${theme.textSecondary}`}>${item.purchasePrice.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between gap-2" title={`Sold on ${item.soldPlatform || 'unknown market'}, ${formatShortDate(item.dateSold)}; after the platform fee`}>
                <span className={`flex items-center gap-1.5 min-w-0 ${theme.subtext}`}>
                  Net {item.soldPlatform && <PlatformIcon platform={PLATFORM_CONFIG[item.soldPlatform] || { label: item.soldPlatform }} size={12} />}
                </span>
                <span className={`font-mono font-semibold ${theme.text}`}>${(item.purchasePrice + item.profit).toFixed(2)}</span>
              </div>
              <div className={`mt-1 pt-2 border-t ${theme.cardBorder} flex items-baseline justify-between gap-2 whitespace-nowrap`}>
                <span className={`font-mono font-semibold text-[13px] ${item.profit >= 0 ? 'text-profit' : 'text-loss'}`}>
                  {item.profit >= 0 ? '+' : '−'}${Math.abs(item.profit).toFixed(2)}
                </span>
                <span className={`font-mono text-[11px] ${item.profit >= 0 ? 'text-profit' : 'text-loss'} opacity-70`}>
                  {item.profit >= 0 ? '+' : ''}{item.profitPercent.toFixed(1)}%
                </span>
              </div>
              <p className={`text-[11px] ${theme.subtext}`}>{heldText(item)}</p>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}


// --- StackedCard ---
// Representative card with xN badge. Clicking Sell expands the group to individual cards.
// Read-only (Home) stacks have no button.
function StackedCard({ items, theme, onExpand, menuActions = false, sellPrices = null, onCompare = null }) {
  const rep = items[0];
  const countdown = rep.pending ? formatDeliveryCountdown(rep.expectedDelivery) : null;
  const { baseName, wear } = parseItemName(rep.itemName);
  const total = rep.purchasePrice * items.length;

  return (
    <div
      className={`relative group flex flex-col h-full p-1.5 ${theme.card} rounded-xl overflow-hidden transition-colors`}
      style={{ animation: 'fadeSlideIn 0.3s ease both' }}
    >
      {menuActions && (
        <ActionMenu
          actions={[{ label: `Show ${items.length} items`, icon: <Layers size={12} />, onClick: onExpand }, ...compareAction(onCompare, rep)]}
          theme={theme}
          className="!absolute top-2.5 right-2.5 z-30 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
        />
      )}
      <CardMedia item={rep} wear={wear} countdown={countdown} count={items.length} keepNotesOnHover={!menuActions} theme={theme} />
      {/* Spacer matching ItemCard's accent bar so rows line up */}
      <div className="h-[3px] mt-1" />
      <div className="flex-1 px-2 pt-2.5 pb-2 flex flex-col gap-3">
        <CardTitle item={rep} baseName={baseName} perCopy={false} theme={theme} />
        <div className={`flex flex-col gap-3 ${menuActions ? 'mt-auto' : ''}`}>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-[11px] font-medium ${theme.subtext}`}>Cost each</p>
            <p className={`font-mono text-base font-semibold ${theme.text} leading-tight`}>${rep.purchasePrice.toFixed(2)}</p>
          </div>
          <div className={`flex flex-col items-end gap-0.5 text-[11px] ${theme.textSecondary} min-w-0`}>
            <span className={`font-mono ${theme.subtext}`} title="Total cost of the stack">Σ ${total.toFixed(2)}</span>
            <span className={theme.subtext}>{formatShortDate(rep.datePurchased)}</span>
          </div>
        </div>
        {sellPrices && <SellPriceRow item={rep} sellPrices={sellPrices} theme={theme} />}
        </div>
        {!menuActions && (
        <div className="mt-auto">
          <button
            type="button"
            onClick={onExpand}
            className={`w-full flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-medium border transition-colors ${theme.card} ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} hover:border-white/20`}
          >
            {rep.pending ? `Show ${items.length} on hold` : `Sell ${items.length} items`}
            <ChevronRight size={12} className="opacity-50" />
          </button>
        </div>
        )}
      </div>
    </div>
  );
}

// --- ListRow ---
// Single table row for list/ledger view. Returns two <tr> elements via Fragment
// (main row + optional sell-form expansion row).

function ListRow({
  row, theme,
  sellData, setSellData, sellPlatform, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  selectMode, selectedIds, onToggleSelect,
  exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency,
  onExpandGroup,
  menuActions = false,
  sellPrices = null,
  onCompare = null,
}) {
  const [sellOpen, setSellOpen] = useState(false);
  const [localSellAmount, setLocalSellAmount] = useState('');
  const [customFee, setCustomFee] = useState('');
  const [soldFeedback, setSoldFeedback] = useState(false);

  const isStack = row.type === 'stack';
  const item = isStack ? row.items[0] : row.item;
  // The sell form starts on the market picked in Settings.
  const defaultSell = useDefaultSellPlatform();
  // With the RMB setting on, YouPin / Buff163 switch the sell price to ¥.
  const { exchangeRate, currencySymbol, displayCurrency, pickYoupinOnLocal } = usePriceCurrency(
    sellPlatform[item.id] || defaultSell,
    { exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency },
  );
  useLocalPriceSync(sellData[item.id], exchangeRate, setLocalSellAmount);
  const count = isStack ? row.items.length : null;

  const countdown = item.pending ? formatDeliveryCountdown(item.expectedDelivery) : null;
  const { baseName, wear } = parseItemName(item.itemName);

  const fee = !item.sold && sellData[item.id] && parseFloat(sellData[item.id]) > 0
    ? getPlatformFee(sellPlatform[item.id] || defaultSell, customFee || undefined, parseFloat(sellData[item.id])) : null;
  const estProfit = fee !== null ? parseFloat(sellData[item.id]) * (1 - fee) - item.purchasePrice : null;
  const estProfitPct = estProfit !== null ? (estProfit / item.purchasePrice) * 100 : null;

  const isSelected = !isStack && selectedIds && selectedIds.has(item.id);

  const handleSellUsd = (val) => {
    setSellData(prev => ({ ...prev, [item.id]: val }));
    setLocalSellAmount(exchangeRate && val && !isNaN(val)
      ? (parseFloat(val) * exchangeRate).toFixed(2) : '');
  };

  const handleSellLocal = (val) => {
    setLocalSellAmount(val);
    const usd = exchangeRate && val && !isNaN(val)
      ? (parseFloat(val) / exchangeRate).toFixed(2) : '';
    setSellData(prev => ({ ...prev, [item.id]: usd }));
    if (val && pickYoupinOnLocal) setSellPlatform(prev => (CNY_MARKETS.includes(prev[item.id] || defaultSell) ? prev : { ...prev, [item.id]: 'youpin' }));
  };

  const onSell = () => {
    if (!sellData[item.id] || parseFloat(sellData[item.id]) <= 0) return;
    setSoldFeedback(true);
    setTimeout(() => {
      handleSellItem(item.id, sellPlatform[item.id] || defaultSell, customFee || undefined);
      setSellOpen(false);
    }, 300);
  };

  const rowCls = `border-b ${theme.cardBorder} transition-colors ${
    selectMode && isSelected ? 'bg-red-500/10' : 'hover:bg-white/[0.02]'
  } ${selectMode && !isStack && !item.sold ? 'cursor-pointer' : ''}`;

  const handleRowClick = selectMode && !isStack && !item.sold
    ? () => onToggleSelect(item.id)
    : undefined;

  return (
    <React.Fragment>
      <tr className={rowCls} onClick={handleRowClick}>
        {/* Item */}
        <td className="px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectMode && !item.sold && !isStack && (
              <div className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                isSelected ? 'bg-red-500 border-red-500' : 'border-white/30 bg-white/5'
              }`}>
                {isSelected && <CheckCircle size={10} className="text-white" />}
              </div>
            )}
            <ListThumb item={item} />
            <div className="min-w-0">
              <p className={`text-xs font-medium ${theme.textSecondary} truncate leading-tight`}>{baseName}</p>
              {wear && <p className={`text-[10px] ${theme.subtext} truncate leading-tight`}>{wear}</p>}
              <PhaseChip small name={item.itemName} paintIndex={item.paintIndex} className="mt-0.5" />
              {item.notes && <p title={item.notes} className="text-[9px] font-medium text-warn truncate leading-tight mt-0.5">{item.notes}</p>}
            </div>
            {count && count > 1 && (
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${theme.accentBg} text-white leading-tight flex-shrink-0`}>
                ×{count}
              </span>
            )}
          </div>
        </td>

        {/* Cost */}
        <td className="px-3 py-2 whitespace-nowrap">
          <span className={`text-xs font-mono font-semibold ${item.isTransaction ? theme.subtext : theme.text}`}>
            {item.isTransaction
              ? `$${item.transactionAmount?.toFixed(2)}`
              : `$${item.purchasePrice.toFixed(2)}`
            }
          </span>
        </td>

        {/* Sell prices (Home only) */}
        {sellPrices && (
          <td className="px-3 py-2 whitespace-nowrap">
            {!item.sold && !item.isTransaction && <SellPriceCell item={item} sellPrices={sellPrices} theme={theme} />}
          </td>
        )}

        {/* Acquired / Dates */}
        <td className="px-3 py-2 whitespace-nowrap">
          {item.isTransaction ? (
            <span className="text-[10px] text-slate-500">
              {item.dateSold ? new Date(item.dateSold).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
            </span>
          ) : item.sold ? (
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] text-slate-500">
                {item.datePurchased ? new Date(item.datePurchased).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
              </span>
              <span className="text-[9px] text-slate-700">↓</span>
              <span className="text-[10px] text-slate-500">
                {item.dateSold ? new Date(item.dateSold).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
              </span>
            </div>
          ) : (
            <span className="text-xs text-slate-500">
              {item.datePurchased ? new Date(item.datePurchased).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
            </span>
          )}
        </td>

        {/* Platform */}
        <td className="px-3 py-2">
          {item.isTransaction ? (
            item.platform ? <PlatformBadge platform={item.platform} size="xs" /> : <span className="text-slate-700 text-xs">—</span>
          ) : item.sold ? (
            <div className="flex flex-col gap-0.5">
              {item.platform && <PlatformBadge platform={item.platform} size="xs" />}
              {item.soldPlatform && <PlatformBadge platform={item.soldPlatform} size="xs" />}
            </div>
          ) : (
            item.platform
              ? <PlatformBadge platform={item.platform} size="xs" />
              : <span className="text-slate-700 text-xs">—</span>
          )}
        </td>

        {/* Status */}
        <td className="px-3 py-2 whitespace-nowrap">
          {item.sold && item.isTransaction ? (
            <span className="inline-flex items-center rounded-md py-0.5 px-1.5 text-[10px] font-mono font-semibold bg-loss/10 text-loss">
              fee {item.transactionFeePercent}%
            </span>
          ) : item.sold ? (
            <span className={`inline-flex items-center rounded-md py-0.5 px-1.5 text-[10px] font-mono font-semibold ${item.profit >= 0 ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss'}`}>
              {item.profit >= 0 ? '+' : ''}{item.profitPercent?.toFixed(1)}%
            </span>
          ) : item.pending && countdown ? (
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${
              countdown.overdue ? 'bg-blue-500/20 text-blue-400 border-blue-500/20' : 'bg-black/50 text-warn border-warn/25'
            }`}>
              {countdown.overdue ? <Unlock size={9} /> : <Lock size={9} />}{countdown.label}
            </span>
          ) : (
            <span className="text-slate-700 text-xs">—</span>
          )}
        </td>

        {/* Action — a ⋯ menu on Home, buttons elsewhere */}
        {menuActions && !sellOpen ? (
          <td className="px-3 py-2">
            {!item.sold && (
              <div className="flex justify-end">
                <ActionMenu
                  theme={theme}
                  actions={isStack ? [
                    { label: `Show ${count} items`, icon: <Layers size={12} />, onClick: onExpandGroup },
                    ...compareAction(onCompare, item),
                  ] : [
                    ...(item.pending
                      ? [{ label: 'Mark received', icon: <PackageCheck size={12} />, onClick: () => promotePendingItem && promotePendingItem(item.id) }]
                      : [{ label: 'Sell', icon: <ChevronRight size={12} />, onClick: () => setSellOpen(true) }]),
                    ...compareAction(onCompare, item),
                    {
                      label: item.pending ? 'Cancel purchase' : 'Delete',
                      icon: <Trash2 size={12} />,
                      danger: true,
                      onClick: () => handleDeleteItem(item.id),
                    },
                  ]}
                />
              </div>
            )}
          </td>
        ) : (
        <td className="px-3 py-2">
          <div className="flex items-center gap-1.5 justify-end">
            {item.sold ? (
              <span className={`inline-flex items-center rounded-md py-0.5 px-1.5 text-[10px] font-mono font-semibold ${item.profit >= 0 ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss'}`}>
                {item.profit >= 0 ? '+' : ''}${Math.abs(item.profit).toFixed(2)}
              </span>
            ) : item.pending ? (
              <>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); promotePendingItem && promotePendingItem(item.id); }}
                  className={`flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium ${theme.card} border ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} transition-colors`}
                >
                  <PackageCheck size={11} />
                  Received
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleDeleteItem(item.id); }}
                  className={`px-2 h-7 rounded-lg text-[11px] ${theme.card} border ${theme.cardBorder} text-slate-600 hover:text-slate-300 transition-colors`}
                >
                  Cancel
                </button>
              </>
            ) : isStack ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onExpandGroup(); }}
                className={`flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium border transition-colors ${theme.card} ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover}`}
              >
                Sell {count} items
                <ChevronRight size={11} className="opacity-50" />
              </button>
            ) : (
              <>
                {!sellOpen ? (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setSellOpen(true); }}
                    className={`flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium border transition-colors ${theme.card} ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover}`}
                  >
                    Sell
                    <ChevronRight size={11} className="opacity-50" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setSellOpen(false); }}
                    className="p-1.5 rounded-lg transition text-red-400/50 hover:text-red-400 hover:bg-red-500/10"
                  >
                    <X size={12} />
                  </button>
                )}
                {selectMode && !sellOpen && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <DeleteButton onDelete={() => handleDeleteItem(item.id)} />
                  </div>
                )}
              </>
            )}
          </div>
        </td>
        )}
      </tr>

      {/* Inline sell form row */}
      {sellOpen && (
        <tr className={`border-b ${theme.cardBorder}`}>
          <td colSpan={6} className="px-3 py-2.5">
            <div className="max-w-sm ml-auto space-y-1.5">
              <SellPlatformPicker
                value={sellPlatform[item.id] || defaultSell}
                onChange={(val) => { setSellPlatform(prev => ({ ...prev, [item.id]: val })); setCustomFee(val === 'other' ? '0' : ''); }}
                theme={theme}
              />
              {(sellPlatform[item.id] || defaultSell) === 'other' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number" min="0" max="100" step="0.1"
                    value={customFee}
                    onChange={(e) => setCustomFee(e.target.value)}
                    placeholder="Fee"
                    className={`flex-1 h-7 ${theme.inputSell} rounded-lg px-2 ${theme.text} text-xs font-mono focus:outline-none border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                  />
                  <span className={`text-xs ${theme.subtext} shrink-0`}>%</span>
                </div>
              )}
              <div className="grid gap-1.5" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) auto' }}>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[10px] font-mono pointer-events-none">$</span>
                  <input
                    type="number" step="0.01"
                    value={sellData[item.id] || ''}
                    onChange={(e) => handleSellUsd(e.target.value)}
                    className={`w-full h-8 ${theme.inputSell} rounded-lg pl-5 pr-2 ${theme.text} text-xs font-mono focus:outline-none transition-colors border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                    placeholder="USD"
                    autoFocus
                  />
                </div>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[10px] font-mono pointer-events-none">{currencySymbol}</span>
                  <input
                    type="number" step="0.01"
                    value={localSellAmount}
                    onChange={(e) => handleSellLocal(e.target.value)}
                    disabled={!exchangeRate}
                    className={`w-full h-8 ${theme.inputSell} rounded-lg ${currencySymbol.length > 1 ? 'pl-8' : 'pl-5'} pr-2 ${theme.text} text-xs font-mono focus:outline-none transition-colors border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${!exchangeRate ? 'opacity-50' : ''}`}
                    placeholder={displayCurrency || currencySymbol}
                  />
                </div>
                <button
                  onClick={onSell}
                  className={`px-2 h-8 rounded-lg text-xs font-medium transition flex items-center gap-1
                    ${soldFeedback ? 'bg-profit/15 text-profit' : theme.primary}`}
                >
                  {soldFeedback ? <><CheckCircle size={12} /> Sold!</> : 'Sell'}
                </button>
              </div>
              {estProfit !== null && (
                <div className={`rounded-md py-1 px-2 text-xs font-mono font-semibold text-center ${estProfit >= 0 ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss'}`}>
                  {estProfit >= 0 ? '+' : ''}${estProfit.toFixed(2)}
                  <span className="opacity-60 ml-1">({estProfitPct >= 0 ? '+' : ''}{estProfitPct.toFixed(0)}%)</span>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </React.Fragment>
  );
}

// --- ItemGrid ---

const INITIAL_VISIBLE = 60;
const VISIBLE_STEP = 30;

export default function ItemGrid({
  sellPlatform = {}, setSellData, sellData = {}, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  theme, sortedItems, searchTerm, activeTab,
  selectMode, selectedIds, onToggleSelect,
  exchangeRate, currencySymbol, displayCurrency,
  viewMode = 'grid',
  menuActions = false,
  sellPrices = null,
  onImport = null,
}) {
  const accentHex = theme.dotColor;
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const sentinelRef = useRef(null);
  // Compare markets: the item whose market list is open, if any.
  const [compareItem, setCompareItem] = useState(null);
  const onCompare = sellPrices?.compareMarkets ? setCompareItem : null;
  const compareModal = compareItem && (
    <MarketCompareModal theme={theme} item={compareItem} demo={!!sellPrices?.demo} onClose={() => setCompareItem(null)} />
  );

  const listKey = `${activeTab}|${searchTerm}|${sortedItems.length}|${sortedItems[0]?.id ?? ''}`;
  useEffect(() => { setVisibleCount(INITIAL_VISIBLE); setExpandedGroups(new Set()); }, [listKey]);

  // Group active items with identical name+price (and Doppler phase, which
  // shares a name across phases) into stacks.
  const displayRows = useMemo(() => {
    if (activeTab !== 'active') return sortedItems.map(item => ({ type: 'item', key: String(item.id), items: [item] }));
    const map = new Map();
    const order = [];
    for (const item of sortedItems) {
      const k = `${item.pending ? 'p:' : ''}${item.itemName}||${displayPhase(item) || ''}||${item.purchasePrice.toFixed(2)}`;
      if (!map.has(k)) { map.set(k, []); order.push({ type: 'group', key: k, items: map.get(k) }); }
      map.get(k).push(item);
    }
    return order;
  }, [sortedItems, activeTab]);

  // Flatten groups for pagination (expanded groups count as N rows)
  const flatRows = useMemo(() => {
    const rows = [];
    for (const row of displayRows) {
      if (row.type === 'item' || row.items.length === 1 || expandedGroups.has(row.key)) {
        row.items.forEach(item => rows.push({ type: 'item', key: String(item.id), item, expandedSell: row.items.length > 1 && expandedGroups.has(row.key) }));
      } else {
        rows.push({ type: 'stack', key: row.key, items: row.items });
      }
    }
    return rows;
  }, [displayRows, expandedGroups]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || visibleCount >= flatRows.length) return;
    const obs = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) setVisibleCount(c => Math.min(c + VISIBLE_STEP, flatRows.length)); },
      { rootMargin: '300px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [visibleCount, flatRows.length]);

  const visibleRows = flatRows.slice(0, visibleCount);
  const hasMore = visibleCount < flatRows.length;

  const emptyText =
    searchTerm ? { title: `Nothing matches "${searchTerm}"`, text: 'Try another name, or clear the search.' }
    : activeTab === 'active' && onImport ? { title: 'Your portfolio is empty', text: 'Import the skins in your Steam inventory and type what you paid for them.' }
    : activeTab === 'active' ? { title: 'No items yet', text: 'Add a purchase from the Add page, or import your Steam inventory.' }
    : activeTab === 'pending' ? { title: 'No pending purchases', text: 'Items on trade hold show up here until they arrive.' }
    : { title: 'Nothing sold yet', text: 'Items you sell move here with their profit.' };
  const emptyIcon = searchTerm ? Search : activeTab === 'sold' ? Receipt : Package;
  const emptyAction = !searchTerm && activeTab === 'active' && onImport ? (
    <button
      type="button"
      onClick={onImport}
      className={`press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-medium transition-colors ${theme.soft}`}
    >
      <Download size={15} strokeWidth={2} /> Import inventory
    </button>
  ) : null;

  const commonProps = {
    theme, sellData, setSellData, sellPlatform, setSellPlatform,
    handleSellItem, handleDeleteItem, promotePendingItem,
    selectMode, selectedIds, onToggleSelect,
    exchangeRate, currencySymbol, displayCurrency,
    menuActions,
    sellPrices,
    onCompare,
  };

  const loadMore = hasMore ? (
    <div ref={sentinelRef} className="w-full text-center py-6 text-xs text-slate-500">
      Loading more… ({visibleCount} of {flatRows.length})
    </div>
  ) : flatRows.length > INITIAL_VISIBLE ? (
    <div className="w-full text-center py-4 text-xs text-slate-600">
      Showing all {flatRows.length} item{flatRows.length !== 1 ? 's' : ''}
    </div>
  ) : null;

  // --- List view ---
  if (viewMode === 'list') {
    return (
      <>
        <table className="w-full border-collapse">
          <thead>
            <tr className={`border-b ${theme.cardBorder}`}>
              <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`}>Item</th>
              <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`}>Cost</th>
              {sellPrices && (
                <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`} title="Lowest listing (YouPin max 1 hour old, CSFloat max 2 days)">Sell at</th>
              )}
              <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`}>
                {activeTab === 'sold' ? 'Dates' : 'Acquired'}
              </th>
              <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`}>Platform</th>
              <th className={`text-left px-3 py-2 text-xs font-medium ${theme.subtext}`}>Status</th>
              <th className={`text-right px-3 py-2 text-xs font-medium ${theme.subtext}`}>
                {menuActions ? '' : activeTab === 'sold' ? 'P&L' : 'Action'}
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <ListRow
                key={row.key}
                row={row}
                onExpandGroup={() => setExpandedGroups(prev => new Set([...prev, row.key]))}
                {...commonProps}
              />
            ))}
            {flatRows.length === 0 && (
              <tr>
                <td colSpan={sellPrices ? 7 : 6}>
                  <EmptyState theme={theme} icon={emptyIcon} title={emptyText.title} text={emptyText.text} action={emptyAction} className="py-14" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loadMore}
        {compareModal}
      </>
    );
  }

  // --- Grid view (default) ---
  return (
    <>
      <div className="grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))' }}>
        <style>{`
          @keyframes fadeSlideIn {
            from { opacity: 0; transform: translateY(8px); }
            to   { opacity: 1; transform: translateY(0); }
          }
        `}</style>

        {visibleRows.map((row, index) => row.type === 'stack' ? (
          <StackedCard
            key={row.key}
            items={row.items}
            theme={theme}
            menuActions={menuActions}
            sellPrices={sellPrices}
            onCompare={onCompare}
            onExpand={() => setExpandedGroups(prev => new Set([...prev, row.key]))}
          />
        ) : (
          <ItemCard
            key={row.key}
            item={row.item}
            index={index}
            isSelected={selectedIds && selectedIds.has(row.item.id)}
            initialSellOpen={row.expandedSell}
            {...commonProps}
            accentHex={accentHex}
          />
        ))}

        {flatRows.length === 0 && (
          <div className="col-span-full">
            <EmptyState theme={theme} icon={emptyIcon} title={emptyText.title} text={emptyText.text} action={emptyAction} className="py-14" />
          </div>
        )}
      </div>

      {loadMore}
      {compareModal}
    </>
  );
}
