// The main item list — renders cards for Active, Pending, and Sold tabs.
// Sell form collapses to a single button by default; click to expand.
// Trash icon revealed on card hover. Wear chip top-left, notes chip top-right on the image.
import React, { memo, useCallback, useState, useRef, useEffect, useMemo } from "react";
import { Trash2, CheckCircle, PackageCheck, Tag, Archive, ChevronRight, X, ArrowDownUp, MoreHorizontal, Layers, Search, Package, Receipt, Download, Scale, Pencil, Undo2 } from "lucide-react";
import { EmptyState, Spinner } from "./feedback";
import { getPlatformFee } from "../utils/platformFees";
import { SELL_PLATFORMS } from "../utils/platforms";
import { PlatformBadge, PLATFORM_CONFIG } from "./PlatformBadge";
import { PROFIT_COLOR, LOSS_COLOR, WARN_COLOR } from "../themes/themes";
import { useItemImage } from "../utils/itemImages";
import { CARD_COLUMNS, CardMedia, CardTitle, CostRow, HoldChip, StorageChip, WEAR_SHORT, parseItemName, formatShortDate, formatDeliveryCountdown } from "./itemCardParts";
import StickerRow from "./StickerRow";
import HoverCard from "./HoverCard";
import PatternChip from "./PatternChip";
import PhaseChip from "./PhaseChip";
import { displayPhase, sellPriceTarget } from "../shared/dopplerPhase";
import { useLocalPriceSync } from "../hooks/useLocalPriceSync";
import { PriceRow } from "./PriceRow";
import { useStableHandlers } from "../hooks/useStableHandlers";
import { CNY_MARKETS, useDefaultSellPlatform, usePriceCurrency, useSettings } from "../hooks/useSettings";
import { Input } from "./ui";
import { sellPricesFor, formatAge } from "../utils/sellPrices";
import ListingModal from "./ListingModal";
import ListingChip from "./ListingChip";
import EditItemModal from "./EditItemModal";
import ItemDetailModal from "./ItemDetailModal";
import FloatBar from "./FloatBar";
import RarityLine from "./RarityLine";
import MarketCompareModal from "./MarketCompareModal";
import { useMarketRows } from "../hooks/useMarketRows";
import { compareRows, ownMarketLink } from "../utils/marketCompare";

// Marks the market that pays more after fees.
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
                theme.itemHoverBg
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
                className={`text-right font-mono text-[11px] ${r.profit == null ? theme.subtext : r.profit >= 0 ? 'text-profit' : 'text-loss'}`}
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
  useSettings(); // own seller fees change what each market pays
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
        light ? 'bg-[color:var(--t-hover)] hover:bg-[color:var(--t-active)]' : 'bg-white/[0.04] hover:bg-white/[0.08]'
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
            className={`ml-auto min-w-0 truncate whitespace-nowrap font-mono text-[11px] ${profit >= 0 ? 'text-profit' : 'text-loss'}`}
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

// "14 days" from purchase to sale, or null when a date is missing.
function heldDays(item) {
  const a = Date.parse(item.datePurchased); const b = Date.parse(item.dateSold);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const days = Math.max(0, Math.round((b - a) / 86400000));
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

// "Sold Nov 30 · held 14 days" for the sold card.
function heldText(item) {
  const sold = `${item.swap ? 'Swapped' : 'Sold'} ${formatShortDate(item.dateSold)}`;
  const held = heldDays(item);
  return held ? `${sold} · held ${held}` : sold;
}

// Item picture on the same darker inset as the cards.
function ListThumb({ item, onOpen, theme }) {
  const url = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const [failed, setFailed] = useState(false);
  return (
    <div
      onClick={onOpen}
      className={`relative w-[54px] h-[42px] sm:w-[72px] sm:h-[52px] rounded-lg flex items-center justify-center shrink-0 ${onOpen ? 'cursor-pointer' : ''} ${theme.inset}`}
    >
      {!item.isTransaction && <RarityLine name={item.itemName} />}
      {item.isTransaction ? (
        <ArrowDownUp size={18} className={item.transactionType === 'deposit' ? 'text-profit/70' : 'text-loss/70'} />
      ) : url && !failed ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="relative h-[84%] w-[88%] object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.4)]" />
      ) : null}
    </div>
  );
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

// Menu entry for Compare markets (only when the server has a CSMarketAPI key).
const compareAction = (onCompare, item) => (onCompare
  ? [{ label: 'Compare markets', icon: <Scale size={12} />, onClick: () => onCompare(item) }]
  : []);

// Opens an item's sell form, filled in with its listing if it has one.
const openSellForm = (item, { sellData, setSellData, setSellPlatform, setSellOpen }) => () => {
  if (item.listed && !sellData[item.id]) {
    setSellData((prev) => ({ ...prev, [item.id]: String(item.listed.price) }));
    setSellPlatform((prev) => ({ ...prev, [item.id]: item.listed.platform }));
  }
  setSellOpen(true);
};

// Portfolio's ⋯ menu for one item (cards and list rows). A sold item can be
// corrected, taken back or removed; a deposit / withdrawal only removed.
function itemActions(item, { onSell, onReceived, onCompare, onEdit, onList, onStorage, onUnsell, onDelete }) {
  const remove = (label) => ({ label, icon: <Trash2 size={12} />, danger: true, onClick: onDelete });
  if (item.isTransaction) return [remove('Delete')];
  const edit = { label: 'Edit', icon: <Pencil size={12} />, onClick: () => onEdit([item]) };
  if (item.sold) {
    return [
      edit,
      { label: 'Move back to Holding', icon: <Undo2 size={12} />, onClick: () => onUnsell(item.id) },
      remove('Delete'),
    ];
  }
  return [
    item.pending
      ? { label: 'Mark received', icon: <PackageCheck size={12} />, onClick: () => onReceived?.(item.id) }
      : { label: 'Sell', icon: <ChevronRight size={12} />, onClick: onSell },
    { label: item.listed ? 'Change listing' : 'Listed for sale', icon: <Tag size={12} />, onClick: () => onList(item) },
    edit,
    ...(item.pending ? [] : [{
      label: item.inStorage ? 'Not in storage unit' : 'In storage unit', icon: <Archive size={12} />, onClick: () => onStorage([item.id], !item.inStorage),
    }]),
    ...compareAction(onCompare, item),
    remove(item.pending ? 'Cancel purchase' : 'Delete'),
  ];
}

// --- ActionMenu ---
// "⋯" button with a small dropdown, so cards stay clean. On cards it shows on
// hover, and always on touch screens (`.card-menu` in index.css).
// actions: [{ label, icon, onClick, danger }]
function ActionMenu({ actions, theme, className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const buttons = () => [...ref.current.querySelectorAll('[role="menuitem"]')];
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector('button')?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const list = buttons();
        const at = list.indexOf(document.activeElement);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        list[at === -1 ? (step === 1 ? 0 : list.length - 1) : (at + step + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Actions"
        aria-label="Actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`card-menu-button p-1 rounded-md transition-colors ${open ? 'bg-black/60 text-white' : 'bg-black/40 text-slate-300 hover:text-white hover:bg-black/60'}`}
      >
        <MoreHorizontal size={14} />
      </button>
      {open && (
        <div role="menu" className={`pop-in origin-top-right absolute right-0 top-full mt-1 z-40 min-w-[150px] py-1 rounded-lg border shadow-xl ${theme.card} ${theme.cardBorder}`}>
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); a.onClick(); }}
              className={`card-menu-item w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left whitespace-nowrap transition-colors ${theme.itemHoverBg} ${
                a.danger ? 'text-loss' : theme.textSecondary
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

// --- SellForm ---
// Market, one price field with a $ / local switch, the expected profit as a
// line, and the primary Sell button. Shared by the cards and the list rows
// (`stacked` puts the market above the price, for narrow cards).
function SellForm({
  theme, stacked = false, price, platform, onPlatform, customFee, setCustomFee,
  exchangeRate, currencySymbol, displayCurrency, localFirst, cost, onSell, sold,
}) {
  const amount = parseFloat(price.usd);
  const fee = amount > 0 ? getPlatformFee(platform, customFee || undefined, amount) : null;
  const estProfit = fee !== null ? amount * (1 - fee) - cost : null;
  const estProfitPct = estProfit !== null ? (estProfit / cost) * 100 : null;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <PriceRow
          theme={theme}
          stacked={stacked}
          autoFocus
          label="Sell price"
          price={price}
          platform={platform}
          onPlatform={(val) => { onPlatform(val); setCustomFee(val === 'other' ? '0' : ''); }}
          platforms={SELL_PLATFORMS}
          exchangeRate={exchangeRate}
          currencySymbol={currencySymbol}
          displayCurrency={displayCurrency}
          localFirst={localFirst}
        />
        {platform === 'other' && (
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
        disabled={!(amount > 0)}
        className={`w-full h-9 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition ${
          sold ? 'bg-profit/15 text-profit'
            : amount > 0 ? theme.primary
            : `border ${theme.cardBorder} ${theme.subtext} cursor-not-allowed`
        }`}
      >
        {sold ? <><CheckCircle size={14} /> Sold</> : 'Sell'}
      </button>
    </div>
  );
}

// --- ItemCard ---
// Cards and rows are memo(): the page renders again for every answer that comes
// in while it loads, and for each letter typed in the search.

const ItemCard = memo(function ItemCard({
  item, theme, accentHex,
  sellData, setSellData, sellPlatform, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  selectMode, isSelected, onToggleSelect,
  exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency,
  initialSellOpen = false,
  menuActions = false,
  sellPrices = null,
  onCompare = null,
  onEdit, onList, onStorage, onOpen, handleUnsellItem,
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

  const { baseName, wear } = parseItemName(item.itemName);
  const openSell = openSellForm(item, { sellData, setSellData, setSellPlatform, setSellOpen });

  const menuItems = itemActions(item, {
    onSell: openSell,
    onReceived: promotePendingItem,
    onCompare,
    onEdit,
    onList,
    onStorage,
    onUnsell: handleUnsellItem,
    // No confirm: App removes it at once and the toast offers Undo.
    onDelete,
  });
  const hasMenu = menuActions || item.sold;
  const open = !selectMode && !item.isTransaction ? () => onOpen(item.id) : undefined;

  return (
    <div
      className={`relative group flex flex-col h-full p-1.5 ${theme.card} rounded-xl border ${
        selectMode && isSelected ? 'border-red-500 ring-2 ring-red-500/40' : 'border-transparent'
      } transition duration-200 overflow-hidden
        ${exiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}
        ${soldFeedback && !item.sold ? 'ring-2 ring-profit/60' : ''}
        ${selectMode ? 'cursor-pointer' : ''}
      `}
      style={{ animation: 'fadeSlideIn 0.3s ease both' }}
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
      ) : hasMenu ? (
        <ActionMenu
          actions={menuItems}
          theme={theme}
          className="card-menu on-hover !absolute top-2.5 right-2.5 z-30"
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
        keepNotesOnHover={!hasMenu}
        onOpen={open}
        prices={sellPrices?.prices}
      />

      {/* Accent bar — profit/loss colour once sold (also shows the sell animation) */}
      <div
        className={`h-[3px] mx-2 mt-1 rounded-full ${item.sold || soldFeedback ? '' : 'opacity-0'}`}
        style={{ backgroundColor: currentBarColor, transition: 'background-color 0.1s' }}
      />

      <div className="flex-1 px-2 pt-2.5 pb-2 min-w-0 flex flex-col gap-3.5">
        <CardTitle item={item} baseName={baseName} wear={wear} showWear={selectMode} onOpen={open} theme={theme} />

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
                  onClick={openSell}
                  className={`w-full flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-medium border transition-colors ${theme.card} ${theme.cardBorder} ${theme.textSecondary} ${theme.textHover} hover:border-white/20`}
                >
                  Sell
                  <ChevronRight size={12} className="opacity-50" />
                </button>
              )}

              {sellOpen && (
                <SellForm
                  theme={theme} stacked
                  price={{ usd: sellData[item.id] || '', local: localSellAmount, onUsd: handleSellUsd, onLocal: handleSellLocal }}
                  platform={sellPlatform[item.id] || defaultSell}
                  onPlatform={(val) => setSellPlatform(prev => ({ ...prev, [item.id]: val }))}
                  customFee={customFee} setCustomFee={setCustomFee}
                  exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency} localFirst={localFirst}
                  cost={item.purchasePrice}
                  onSell={onSell} sold={soldFeedback}
                />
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
});


// --- StackedCard ---
// Representative card with xN badge. Clicking Sell expands the group to individual cards.
// Read-only (Home) stacks have no button.
const StackedCard = memo(function StackedCard({ items, theme, rowKey, onExpandGroup, menuActions = false, sellPrices = null, onCompare = null, onEdit, onOpen }) {
  const onExpand = () => onExpandGroup(rowKey);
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
          actions={[{ label: `Show ${items.length} items`, icon: <Layers size={12} />, onClick: onExpand }, { label: `Edit ${items.length} copies`, icon: <Pencil size={12} />, onClick: () => onEdit(items) }, ...compareAction(onCompare, rep)]}
          theme={theme}
          className="card-menu on-hover !absolute top-2.5 right-2.5 z-30"
        />
      )}
      <CardMedia item={rep} wear={wear} countdown={countdown} count={items.length} keepNotesOnHover={!menuActions} perCopy={false} onOpen={() => onOpen(rep.id)} theme={theme} />
      {/* Spacer matching ItemCard's accent bar so rows line up */}
      <div className="h-[3px] mt-1" />
      <div className="flex-1 px-2 pt-2.5 pb-2 flex flex-col gap-3">
        <CardTitle item={rep} baseName={baseName} perCopy={false} onOpen={() => onOpen(rep.id)} theme={theme} />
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
});

// --- ListRow ---
// One table row of the list view, with the same facts as a card: wear, float,
// pattern, phase, stickers / charms, hold and notes under the name, the
// sell-price button, and paid / net / held for sold items. Below lg only the
// item and one number column stay; the rest folds in under the name.
// An open sell form adds a second <tr>.
function MarketPrice({ label, platform, value, strong, theme }) {
  const config = platform && (PLATFORM_CONFIG[platform] || { label: platform });
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={config ? `${label} on ${config.label}` : label}>
      {config && <PlatformIcon platform={config} size={13} />}
      <span className={`font-mono ${strong ? `font-semibold ${theme.text}` : theme.textSecondary}`}>${value.toFixed(2)}</span>
    </span>
  );
}

const ListRow = memo(function ListRow({
  row, theme,
  sellData, setSellData, sellPlatform, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency,
  onExpandGroup,
  sellPrices = null,
  onCompare = null,
  onEdit, onList, onStorage, onOpen, handleUnsellItem,
}) {
  const [sellOpen, setSellOpen] = useState(false);
  const [localSellAmount, setLocalSellAmount] = useState('');
  const [customFee, setCustomFee] = useState('');
  const [soldFeedback, setSoldFeedback] = useState(false);

  const isStack = row.type === 'stack';
  const item = isStack ? row.items[0] : row.item;
  const count = isStack ? row.items.length : 1;
  // The sell form starts on the market picked in Settings.
  const defaultSell = useDefaultSellPlatform();
  const platform = sellPlatform[item.id] || defaultSell;
  // With the RMB setting on, YouPin / Buff163 switch the sell price to ¥.
  const { exchangeRate, currencySymbol, displayCurrency, localFirst, pickYoupinOnLocal } = usePriceCurrency(
    platform,
    { exchangeRate: baseRate, currencySymbol: baseSymbol, displayCurrency: baseCurrency },
  );
  useLocalPriceSync(sellData[item.id], exchangeRate, setLocalSellAmount);

  const countdown = item.pending ? formatDeliveryCountdown(item.expectedDelivery) : null;
  const { baseName, wear } = parseItemName(item.itemName);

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
    if (!(parseFloat(sellData[item.id]) > 0)) return;
    setSoldFeedback(true);
    setTimeout(() => {
      handleSellItem(item.id, platform, customFee || undefined);
      setSellOpen(false);
    }, 300);
  };

  const openSell = openSellForm(item, { sellData, setSellData, setSellPlatform, setSellOpen });
  const rowActions = itemActions(item, {
    onSell: openSell,
    onReceived: promotePendingItem,
    onCompare,
    onEdit,
    onList,
    onStorage,
    onUnsell: handleUnsellItem,
    onDelete: () => handleDeleteItem(item.id),
  });

  const open = item.isTransaction ? undefined : () => onOpen(item.id);
  // A stack shows one copy's name, so it leaves out the per-copy facts.
  const facts = item.isTransaction ? [] : [
    wear && { key: 'wear', text: WEAR_SHORT[wear], title: wear },
    !isStack && typeof item.floatValue === 'number' && { key: 'float', text: `Float ${item.floatValue.toFixed(4)}` },
    !isStack && typeof item.paintSeed === 'number' && { key: 'seed', text: `Pattern #${item.paintSeed}`, title: 'Paint seed' },
  ].filter(Boolean);
  const showSell = sellPrices && !item.sold && !item.isTransaction;
  const cell = 'px-1.5 sm:px-3 py-2';
  const profitClass = item.profit >= 0 ? 'text-profit' : 'text-loss';

  return (
    <React.Fragment>
      <tr className={`${sellOpen ? '' : `border-b ${theme.cardBorder}`} transition-colors hover:bg-zinc-500/[0.06]`}>
        {/* Item: takes the space the other columns leave (max-w-0 lets it truncate) */}
        <td className={`${cell} w-full max-w-0`}>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ListThumb item={item} onOpen={open} theme={theme} />
            <div className="min-w-0 flex-1 flex flex-col xl:flex-row xl:items-center gap-x-4 gap-y-1.5">
              <div className="min-w-0 xl:flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <p title={item.itemName} className={`text-[13px] font-semibold tracking-[-0.01em] ${theme.text} truncate leading-tight`}>
                    {open ? <button type="button" onClick={open} className="max-w-full truncate active:!scale-100">{baseName}</button> : baseName}
                  </p>
                  {count > 1 && (
                    <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md ${theme.accentBg} text-white leading-tight shrink-0`}>×{count}</span>
                  )}
                </div>
                <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] leading-tight ${theme.subtext}`}>
                  {facts.map((f) => <span key={f.key} title={f.title} className="whitespace-nowrap">{f.text}</span>)}
                  {!item.isTransaction && !isStack && <FloatBar name={item.itemName} value={item.floatValue} theme={theme} className="w-16" />}
                  {!item.isTransaction && <PhaseChip small name={item.itemName} paintIndex={item.paintIndex} />}
                  {!item.isTransaction && !isStack && <PatternChip small name={item.itemName} seed={item.paintSeed} />}
                  {countdown && <HoldChip countdown={countdown} />}
                  {!isStack && <ListingChip item={item} prices={sellPrices?.prices} />}
                  {!isStack && <StorageChip item={item} />}
                  {item.notes && (
                    <span title={item.notes} className="max-w-full sm:max-w-[220px] truncate text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-black/70 text-warn">{item.notes}</span>
                  )}
                </div>
              </div>
              <StickerRow stickers={item.stickers} keychains={item.keychains} size={20} theme={theme} className="self-start xl:self-auto shrink-0" />
              {/* Narrow screens: what the hidden columns hold */}
              {showSell && <div className="lg:hidden w-full max-w-[180px]"><SellPriceRow item={item} sellPrices={sellPrices} theme={theme} /></div>}
              {item.sold && !item.isTransaction && (
                <div className={`lg:hidden flex flex-wrap items-center gap-x-1.5 text-[11px] ${theme.subtext}`}>
                  <MarketPrice label="Paid" platform={item.platform} value={item.purchasePrice} theme={theme} />
                  →
                  <MarketPrice label="Sold" platform={item.soldPlatform} value={item.purchasePrice + item.profit} strong theme={theme} />
                </div>
              )}
              {item.sold && (
                <p className={`lg:hidden text-[11px] ${theme.subtext}`}>
                  {item.isTransaction
                    ? `$${(item.transactionAmount || 0).toFixed(2)} · fee ${item.transactionFeePercent}% · ${formatShortDate(item.dateSold)}`
                    : heldText(item)}
                </p>
              )}
            </div>
          </div>
        </td>

        {item.sold ? (
          <>
            <td className={`${cell} hidden lg:table-cell text-[13px]`}>
              <MarketPrice
                label={item.isTransaction ? item.transactionType : 'Paid'}
                platform={item.platform}
                value={(item.isTransaction ? item.transactionAmount : item.purchasePrice) || 0}
                theme={theme}
              />
            </td>
            <td className={`${cell} hidden lg:table-cell text-[13px]`}>
              {item.isTransaction
                ? <span className={`text-xs whitespace-nowrap ${theme.subtext}`}>fee {item.transactionFeePercent}%</span>
                : <MarketPrice label="Sold, after fee," platform={item.soldPlatform} value={item.purchasePrice + item.profit} strong theme={theme} />}
            </td>
            <td className={`${cell} hidden lg:table-cell whitespace-nowrap`}>
              <p className={`text-xs ${theme.textSecondary}`}>{formatShortDate(item.dateSold)}</p>
              {!item.isTransaction && heldDays(item) && <p className={`text-[11px] ${theme.subtext}`}>held {heldDays(item)}</p>}
            </td>
            <td className={`${cell} whitespace-nowrap text-right font-mono ${profitClass}`}>
              <p className="text-[13px] font-semibold">{item.profit >= 0 ? '+' : '−'}${Math.abs(item.profit).toFixed(2)}</p>
              {!item.isTransaction && (
                <p className="text-[11px] opacity-70">{item.profitPercent >= 0 ? '+' : ''}{item.profitPercent?.toFixed(1)}%</p>
              )}
            </td>
            <td className={`${cell} !pl-0`}><ActionMenu theme={theme} actions={rowActions} /></td>
          </>
        ) : (
          <>
            <td className={`${cell} whitespace-nowrap text-right lg:text-left`}>
              <p className={`font-mono text-[13px] font-semibold ${theme.text}`}>${item.purchasePrice.toFixed(2)}</p>
              {isStack && <p title="Total cost of the stack" className={`font-mono text-[11px] ${theme.subtext}`}>Σ ${(item.purchasePrice * count).toFixed(2)}</p>}
              <p className={`lg:hidden text-[11px] ${theme.subtext}`}>{formatShortDate(item.datePurchased)}</p>
            </td>
            {sellPrices && (
              <td className={`${cell} hidden lg:table-cell`}>
                <div className="w-[172px]"><SellPriceRow item={item} sellPrices={sellPrices} theme={theme} /></div>
              </td>
            )}
            <td className={`${cell} hidden lg:table-cell whitespace-nowrap`}>
              {item.platform && <div className={`-ml-1.5 ${theme.textSecondary}`}><PlatformBadge platform={item.platform} size="xs" /></div>}
              <p className={`text-[11px] ${theme.subtext}`}>{formatShortDate(item.datePurchased)}</p>
            </td>
            <td className={`${cell} !pl-0`}>
              {sellOpen ? (
                <button
                  type="button"
                  onClick={() => setSellOpen(false)}
                  title="Cancel sell"
                  className="p-1 rounded-md transition bg-black/40 text-red-300/70 hover:text-red-400 hover:bg-red-500/20"
                >
                  <X size={14} />
                </button>
              ) : (
                <ActionMenu
                  theme={theme}
                  actions={isStack ? [
                    { label: `Show ${count} items`, icon: <Layers size={12} />, onClick: () => onExpandGroup(row.key) },
                    { label: `Edit ${count} copies`, icon: <Pencil size={12} />, onClick: () => onEdit(row.items) },
                    ...compareAction(onCompare, item),
                  ] : rowActions}
                />
              )}
            </td>
          </>
        )}
      </tr>

      {sellOpen && (
        <tr className={`border-b ${theme.cardBorder}`}>
          <td colSpan={5} className="px-2 sm:px-3 pt-1 pb-3">
            <div className="sm:max-w-sm ml-auto">
              <SellForm
                theme={theme}
                price={{ usd: sellData[item.id] || '', local: localSellAmount, onUsd: handleSellUsd, onLocal: handleSellLocal }}
                platform={platform}
                onPlatform={(val) => setSellPlatform(prev => ({ ...prev, [item.id]: val }))}
                customFee={customFee} setCustomFee={setCustomFee}
                exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency} localFirst={localFirst}
                cost={item.purchasePrice}
                onSell={onSell} sold={soldFeedback}
              />
            </div>
          </td>
        </tr>
      )}
    </React.Fragment>
  );
});

// --- ItemGrid ---

// The first cards fill the window; the rest follow once those are on screen.
const INITIAL_VISIBLE = 30;
const VISIBLE_STEP = 30;

export default function ItemGrid({
  sellPlatform = {}, setSellData, sellData = {}, setSellPlatform,
  handleSellItem, handleDeleteItem, promotePendingItem,
  theme, sortedItems, allItems = sortedItems, searchTerm, filtered = false, activeTab,
  selectMode, selectedIds, onToggleSelect,
  exchangeRate, currencySymbol, displayCurrency,
  viewMode = 'grid',
  menuActions = false,
  sellPrices = null,
  onImport = null,
  handleEditItems, handleUnsellItem, handleListItem, handleStorageItems,
}) {
  const accentHex = theme.dotColor;
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const expandGroup = useCallback((key) => setExpandedGroups((prev) => new Set([...prev, key])), []);
  const sentinelRef = useRef(null);
  // Compare markets: the item whose market list is open, if any.
  const [compareItem, setCompareItem] = useState(null);
  const onCompare = sellPrices?.compareMarkets ? setCompareItem : null;
  // The copies being edited (one item, or a whole stack), if any.
  const [editing, setEditing] = useState(null);
  // The item whose "Listed for sale" is open, if any.
  const [listing, setListing] = useState(null);
  const closeListing = useCallback(() => setListing(null), []);
  const closeEdit = useCallback(() => setEditing(null), []);
  // The item open in the detail view, by id so it follows edits.
  const [detailId, setDetailId] = useState(null);
  const closeDetail = useCallback(() => setDetailId(null), []);
  const stepList = useMemo(() => sortedItems.filter((i) => !i.isTransaction), [sortedItems]);
  const modals = (<>
    {detailId != null && (
      <ItemDetailModal
        theme={theme} itemId={detailId} list={stepList} items={allItems} sellPrices={sellPrices}
        onPick={setDetailId} onClose={closeDetail}
        onEdit={(list) => { closeDetail(); setEditing(list); }}
        onCompare={onCompare && ((item) => { closeDetail(); onCompare(item); })}
      />
    )}
    {compareItem && (
      <MarketCompareModal theme={theme} item={compareItem} demo={!!sellPrices?.demo} onClose={() => setCompareItem(null)} />
    )}
    {listing && (
      <ListingModal
        theme={theme} item={listing}
        exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency}
        onSave={handleListItem} onClose={closeListing}
      />
    )}
    {editing && (
      <EditItemModal
        theme={theme} items={editing}
        exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency}
        onSave={handleEditItems} onClose={closeEdit}
      />
    )}
  </>);

  const listKey = `${activeTab}|${searchTerm}|${sortedItems.length}|${sortedItems[0]?.id ?? ''}`;
  useEffect(() => { setVisibleCount(INITIAL_VISIBLE); setExpandedGroups(new Set()); }, [listKey]);

  // Group active items with identical name+price (and Doppler phase, which
  // shares a name across phases) into stacks.
  const displayRows = useMemo(() => {
    if (activeTab !== 'active') return sortedItems.map(item => ({ type: 'item', key: String(item.id), items: [item] }));
    const map = new Map();
    const order = [];
    for (const item of sortedItems) {
      const k = `${item.pending ? 'p:' : ''}${item.itemName}||${displayPhase(item) || ''}||${item.purchasePrice.toFixed(2)}${item.listed ? `||l${item.listed.platform}${item.listed.price}${item.id}` : ''}${item.inStorage ? '||s' : ''}`;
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
      // The page scrolls inside its own container, and a margin only counts
      // against the root it is given.
      { root: node.closest('[data-page-scroll]'), rootMargin: '1000px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [visibleCount, flatRows.length]);

  const visibleRows = flatRows.slice(0, visibleCount);
  const hasMore = visibleCount < flatRows.length;

  const emptyText =
    filtered ? { title: 'No items match', text: 'Try fewer filters, or clear the search.' }
    : searchTerm ? { title: `Nothing matches "${searchTerm}"`, text: 'Try another name, or clear the search.' }
    : activeTab === 'active' && onImport ? { title: 'Your portfolio is empty', text: 'Import the skins in your Steam inventory and type what you paid for them.' }
    : activeTab === 'active' ? { title: 'No items yet', text: 'Add a purchase from the Add page, or import your Steam inventory.' }
    : activeTab === 'pending' ? { title: 'No pending purchases', text: 'Items on trade hold show up here until they arrive.' }
    : { title: 'Nothing sold yet', text: 'Items you sell move here with their profit.' };
  const emptyIcon = searchTerm || filtered ? Search : activeTab === 'sold' ? Receipt : Package;
  const emptyAction = !searchTerm && !filtered && activeTab === 'active' && onImport ? (
    <button
      type="button"
      onClick={onImport}
      className={`press inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[13px] font-medium transition-colors ${theme.soft}`}
    >
      <Download size={15} strokeWidth={2} /> Import inventory
    </button>
  ) : null;

  const handlers = useStableHandlers({
    handleSellItem, handleDeleteItem, promotePendingItem, handleUnsellItem, onStorage: handleStorageItems,
  });
  const commonProps = {
    theme, sellData, setSellData, sellPlatform, setSellPlatform,
    ...handlers,
    selectMode, selectedIds, onToggleSelect,
    exchangeRate, currencySymbol, displayCurrency,
    menuActions,
    sellPrices,
    onCompare,
    onEdit: setEditing,
    onList: setListing,
    onOpen: setDetailId,
  };

  const loadMore = hasMore ? (
    <div ref={sentinelRef} className={`w-full text-center py-6 text-xs ${theme.subtext}`}>
      Loading more… ({visibleCount} of {flatRows.length})
    </div>
  ) : flatRows.length > INITIAL_VISIBLE ? (
    <div className={`w-full text-center py-4 text-xs ${theme.subtext}`}>
      Showing all {flatRows.length} item{flatRows.length !== 1 ? 's' : ''}
    </div>
  ) : null;

  // --- List view ---
  if (viewMode === 'list') {
    const sold = activeTab === 'sold';
    return (
      <>
        <table className="w-full border-collapse">
          <thead>
            <tr className={`border-b ${theme.cardBorder}`}>
              {(sold ? [
                ['Item'], ['Paid', 'hidden lg:table-cell'], ['Net', 'hidden lg:table-cell', 'After the platform fee'],
                ['Sold', 'hidden lg:table-cell'], ['Profit', '!text-right'], [''],
              ] : [
                ['Item'], ['Cost', '!text-right lg:!text-left'],
                ...(sellPrices ? [['Sell price', 'hidden lg:table-cell', 'Best market after fees; click a price for every market']] : []),
                ['Bought', 'hidden lg:table-cell'], [''],
              ]).map(([label, cls = '', title]) => (
                <th key={label} title={title} className={`text-left px-1.5 sm:px-3 py-2 text-xs font-medium ${theme.subtext} ${cls}`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <ListRow
                key={row.key}
                row={row}
                onExpandGroup={expandGroup}
                {...commonProps}
              />
            ))}
            {flatRows.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <EmptyState theme={theme} icon={emptyIcon} title={emptyText.title} text={emptyText.text} action={emptyAction} className="py-14" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loadMore}
        {modals}
      </>
    );
  }

  // --- Grid view (default) ---
  return (
    <>
      <div className="grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: CARD_COLUMNS }}>
        <style>{`
          @keyframes fadeSlideIn {
            from { opacity: 0; transform: translateY(8px); }
            to   { opacity: 1; transform: translateY(0); }
          }
        `}</style>

        {visibleRows.map((row) => row.type === 'stack' ? (
          <StackedCard
            key={row.key}
            items={row.items}
            theme={theme}
            menuActions={menuActions}
            sellPrices={sellPrices}
            onCompare={onCompare}
            onEdit={setEditing}
            onOpen={setDetailId}
            rowKey={row.key}
            onExpandGroup={expandGroup}
          />
        ) : (
          <ItemCard
            key={row.key}
            item={row.item}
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
      {modals}
    </>
  );
}
