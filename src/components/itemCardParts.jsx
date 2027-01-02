// The item card's parts shared by Portfolio (ItemGrid), Trades and Import: the
// picture with its chips, the name with float and pattern, and the cost row.
// Change them here and every page stays the same.
import React, { useState } from "react";
import { Archive, Lock, Unlock, ArrowDownUp } from "lucide-react";
import { PlatformBadge } from "./PlatformBadge";
import PatternChip from "./PatternChip";
import PhaseChip from "./PhaseChip";
import ListingChip from "./ListingChip";
import StickerRow from "./StickerRow";
import { realApplied } from "../utils/stickers";
import RarityLine from "./RarityLine";
import FloatBar from "./FloatBar";
import { sellPriceTarget } from "../shared/dopplerPhase";
import { splitSkinName } from "../shared/skinName";
import { patternKind } from "../shared/patternPercent";
import { useItemImage } from "../utils/itemImages";
import { blobUrl, useSavedPicture } from "../utils/savedPictures";

const WEAR_SUFFIXES = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];

export function parseItemName(name) {
  for (const wear of WEAR_SUFFIXES) {
    if (name.endsWith(`(${wear})`)) {
      return { baseName: name.slice(0, -(wear.length + 3)).trim(), wear };
    }
  }
  return { baseName: name, wear: null };
}

// The card grid on Portfolio and Trades: cards from 176px, and always at least
// two to a row, so a phone shows more than one item at a time.
export const CARD_COLUMNS = 'repeat(auto-fill, minmax(min(176px, calc(50% - 6px)), 1fr))';

// Short wear labels for the chip on the card image.
export const WEAR_SHORT = {
  'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS',
};

// One formatter, since toLocaleDateString builds a new one on every call.
const SHORT_DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

export function formatShortDate(value) {
  const date = value ? new Date(value) : null;
  if (!date) return '—';
  return Number.isNaN(date.getTime()) ? 'Invalid Date' : SHORT_DATE.format(date);
}

function ItemThumbnail({ item }) {
  const standard = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  // The user's own copy, when they have made a picture of it.
  const own = useSavedPicture(item);
  // Smaller and a bit up: the chip in the corner must not cover the 3D view's mark.
  const url = own ? blobUrl(own.card) : standard;
  const [failed, setFailed] = useState(false);
  if (item.isTransaction) {
    return (
      <div className="h-20 w-full flex items-center justify-center">
        <ArrowDownUp size={28} className={item.transactionType === 'deposit' ? 'text-profit/60' : 'text-loss/60'} />
      </div>
    );
  }
  if (!url || failed) return <div data-fly-source className="w-14 h-14 rounded-lg bg-white/5" />;
  return (
    <img data-fly-source src={url} alt="" loading="lazy" onError={() => setFailed(true)} className={`relative w-full object-contain ${own ? "item-own h-[72px] bottom-2.5" : "h-24"} drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]`} />
  );
}

// Trade hold: a lock and the time left, in the same quiet chip as the wear.
// What it means is on hover. Shown on pending items.
export function HoldChip({ countdown }) {
  const title = countdown.title || (countdown.overdue ? 'Trade hold is over' : `On trade hold, tradeable in ${countdown.label}`);
  const Icon = countdown.overdue ? Unlock : Lock;
  return (
    <span
      title={title}
      aria-label={title}
      className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/60 text-slate-200 whitespace-nowrap"
    >
      <Icon size={10} strokeWidth={2.5} className="opacity-70" />
      {countdown.label}
    </span>
  );
}

// Kept in a storage unit, where Steam's inventory doesn't show it.
export function StorageChip({ item }) {
  if (!item.inStorage || item.sold) return null;
  return (
    <span
      title="In a storage unit, so not in your Steam inventory"
      className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/60 text-slate-200 whitespace-nowrap"
    >
      <Archive size={10} strokeWidth={2.5} className="opacity-70" /> Storage
    </span>
  );
}

// Where the hold chip moves so it never sits under the card's corner button:
// 'hover' (Portfolio's ⋯ menu), 'touch' (Trades' dismiss, always there on
// phones) or 'always' (cancel sell / delete).
const HOLD_SHIFT = {
  hover: 'group-hover:-translate-x-6 group-focus-within:-translate-x-6',
  touch: '-translate-x-7 md:translate-x-0 md:group-hover:-translate-x-7',
  always: '-translate-x-7',
};

// Image area shared by ItemCard and StackedCard: wear chip top-left, trade
// hold and under it the notes chip top-right, stickers / charms bottom-left,
// Doppler phase or fade / blue % and stack count bottom-right. A stack's copies
// have different patterns (perCopy=false), so it shows no percentage.
// The action menu / close buttons also sit top-right, so the hold chip slides
// aside for them (`corner`, worked out from the notes props unless given), and
// the notes chip fades out on hover when there is a menu
// (keepNotesOnHover=false) and hides with hideNotes. onOpen: a click opens the
// detail view (the name in CardTitle is the button for keyboards).
export function CardMedia({ item, wear, countdown, count, hideWear, hideNotes, keepNotesOnHover = true, corner, perCopy = true, onOpen, prices = null, theme }) {
  const wearShort = wear ? WEAR_SHORT[wear] : null;
  // A full sticker row would run into the chip on the right, so it moves up a line.
  const applied = realApplied(item.stickers).length + realApplied(item.keychains).length;
  const liftStickers = applied > 2
    && (!!sellPriceTarget(item).phase || (perCopy && item.paintSeed != null && !!patternKind(item.itemName)));
  const holdShift = HOLD_SHIFT[corner || (hideNotes ? 'always' : keepNotesOnHover ? '' : 'hover')] || '';
  return (
    <div
      onClick={onOpen}
      className={`item-media sq-clip relative h-28 px-4 flex justify-center items-center rounded-inner ${onOpen ? 'item-open cursor-pointer' : ''} ${theme.media}`}
    >
      {!item.isTransaction && <RarityLine name={item.itemName} />}
      <ItemThumbnail item={item} />
      {wearShort && !hideWear && (
        <span title={wear} className="absolute top-2 left-2 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/60 text-slate-200">
          {wearShort}
        </span>
      )}
      <div className={`absolute top-2 right-2 max-w-[60%] flex flex-col items-end gap-1 ${keepNotesOnHover || hideNotes ? '' : 'beside-card-menu'}`}>
        {countdown && (
          <span className={`beside-corner flex transition-transform ${holdShift}`}><HoldChip countdown={countdown} /></span>
        )}
        {!hideNotes && ((perCopy && item.listed) || item.inStorage) && (
          <span className={`beside-corner flex flex-col items-end gap-1 transition-transform ${countdown ? '' : holdShift}`}>
            {perCopy && <ListingChip item={item} prices={prices} />}
            <StorageChip item={item} />
          </span>
        )}
        {item.notes && !hideNotes && (
          <span
            title={item.notes}
            className={`beside-corner max-w-full truncate text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-black/60 text-warn transition-opacity ${
              keepNotesOnHover ? '' : 'group-hover:opacity-0 group-focus-within:opacity-0'
            }`}
          >
            {item.notes}
          </span>
        )}
      </div>
      <div className="absolute bottom-2 right-2 flex items-center gap-1">
        <PhaseChip name={item.itemName} paintIndex={item.paintIndex} />
        {perCopy && <PatternChip name={item.itemName} seed={item.paintSeed} />}
        {count > 1 && (
          <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md ${theme.accentBg} text-white leading-tight`}>
            ×{count}
          </span>
        )}
      </div>
      {(item.stickers || item.keychains) && (
        <div className={`absolute left-2 max-w-[calc(100%-1rem)] flex ${liftStickers ? 'bottom-8' : 'bottom-2'}`}>
          <StickerRow stickers={item.stickers} keychains={item.keychains} size={27} theme={theme} />
        </div>
      )}
    </div>
  );
}

// Name on two lines that never wrap (weapon small, skin below; the full name is
// on hover), so the float row sits at the same height on every card. Then float
// on the left and the pattern (paint seed) as "#123" on the right. Wear, phase and notes are badges on the image,
// so the wear is only repeated here when that badge is hidden (select mode).
// A stack shows one copy's name, so it leaves out the per-copy facts.
export function CardTitle({ item, baseName, wear, showWear, perCopy = true, onOpen, theme }) {
  const hasFloat = perCopy && typeof item.floatValue === 'number';
  const pattern = perCopy && typeof item.paintSeed === 'number' ? `#${item.paintSeed}` : null;
  const { weapon, skin } = splitSkinName(baseName);
  return (
    <div className="min-w-0">
      <h3 title={item.itemName}>
        <span className={`block truncate text-[11px] font-medium leading-tight ${theme.subtext}`}>{weapon}</span>
        <span className={`block truncate mt-0.5 text-[14px] font-semibold tracking-[-0.01em] leading-tight ${theme.text}`}>
          {onOpen ? <button type="button" onClick={onOpen} aria-label={item.itemName} className="block max-w-full truncate text-left active:!scale-100">{skin}</button> : skin}
        </span>
      </h3>
      <p className={`flex items-baseline justify-between gap-2 text-[11px] ${theme.subtext} leading-tight mt-1`}>
        <span className="min-w-0 truncate">
          {showWear && wear}{showWear && wear && hasFloat && ' · '}
          {hasFloat && <>Float {item.floatValue.toFixed(4)}</>}
          {'\u00a0'}
        </span>
        {pattern && <span title="Pattern (paint seed)" className="shrink-0">{pattern}</span>}
      </p>
      {perCopy && <FloatBar name={item.itemName} value={item.floatValue} theme={theme} className="mt-2" />}
    </div>
  );
}

// "Cost" block for active / pending cards: big price left, platform + date right.
// `aside` sits next to the label (Trades' "Change" link).
export function CostRow({ item, theme, aside = null }) {
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <p className={`text-[11px] font-medium ${theme.subtext}`}>Cost{aside}</p>
        <p className={`font-mono text-base font-semibold ${theme.text} leading-tight`}>${item.purchasePrice.toFixed(2)}</p>
      </div>
      <div className={`flex flex-col items-end gap-0.5 text-[11px] ${theme.textSecondary} min-w-0`}>
        {item.platform && <PlatformBadge platform={item.platform} size="xs" />}
        <span className={`${theme.subtext} pr-1.5`}>{formatShortDate(item.datePurchased)}</span>
      </div>
    </div>
  );
}

export function formatDeliveryCountdown(expectedDelivery) {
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
