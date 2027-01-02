// One item up close, opened from its picture or name on Portfolio: a large
// picture, where its float sits, stickers by name, what it cost, what it
// sells for, and every other copy of the skin the user has had. The arrows
// (and ← →) step through the list as it is filtered and sorted.
import React, { useEffect, useMemo, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Pencil, Scale } from "lucide-react";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { PlatformBadge } from "./PlatformBadge";
import { parseItemName, formatShortDate, formatDeliveryCountdown, HoldChip, StorageChip } from "./itemCardParts";
import { splitStickerName } from "./StickerRow";
import FloatBar from "./FloatBar";
import RarityLine from "./RarityLine";
import PatternChip from "./PatternChip";
import PhaseChip from "./PhaseChip";
import { signed, money } from "./chartParts";
import { useDialog } from "../hooks/useDialog";
import { useSwipe } from "../hooks/useSwipe";
import { largeImage, useItemImage } from "../utils/itemImages";
import { blobUrl, useSavedPicture } from "../utils/savedPictures";
import { daysHeld, itemHistory } from "../utils/itemHistory";
import { ownMarketLink } from "../utils/marketCompare";
import { formatAge, sellPricesFor } from "../utils/sellPrices";
import { useSkinFacts } from "../utils/skinFacts";
import { useStickerRows } from "../utils/stickers";
import { sellPriceTarget } from "../shared/dopplerPhase";
import { hasWear } from "../shared/skinFacts";

const tone = (v) => (v >= 0 ? "text-profit" : "text-loss");
// Up to six decimals, but no made-up zeros after a typed-in 0.0123.
const floatText = (v) => (Number(v.toFixed(6)) === Number(v.toFixed(4)) ? v.toFixed(4) : v.toFixed(6));
const days = (n) => `${n} ${n === 1 ? "day" : "days"}`;

const NONE = { itemName: "" };

function Picture({ item, own, theme, onPrev, onNext }) {
  const swipeRef = useSwipe({ onPrev, onNext });
  const url = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const [failed, setFailed] = useState(null);
  const large = own ? blobUrl(own.front) : largeImage(url);
  return (
    <div ref={swipeRef} className={`sq-clip relative h-52 sm:h-64 overflow-hidden rounded-inner touch-pan-y ${theme.media}`} style={{ "--clip-radius": "10px" }}>
      <RarityLine name={item.itemName} />
      <div className="h-full flex items-center justify-center">
      {large && failed !== large && (
        <img
          key={large}
          src={large}
          alt=""
          onError={() => setFailed(large)}
          className="fade-in relative h-[86%] w-[86%] object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.5)]"
        />
      )}
      </div>
    </div>
  );
}

function Fact({ theme, label, children }) {
  return (
    <div className="min-w-0">
      <dt className={`text-[11px] ${theme.subtext}`}>{label}</dt>
      <dd className={`mt-0.5 text-[13px] font-medium ${theme.text}`}>{children}</dd>
    </div>
  );
}

function Deal({ theme, label, date, platform }) {
  return (
    <Fact theme={theme} label={label}>
      {formatShortDate(date)}
      {platform && <span className="block -ml-1.5"><PlatformBadge platform={platform} size="xs" /></span>}
    </Fact>
  );
}

function Section({ theme, title, aside, children }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-1.5">
        <h3 className={`text-[12px] font-semibold ${theme.text}`}>{title}</h3>
        {aside && <span className={`text-[11px] ${theme.subtext}`}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stickers({ item, theme }) {
  const rows = useStickerRows(item.stickers, item.keychains);
  if (rows.length === 0) return null;
  return (
    <Section theme={theme} title={rows.every((r) => r.kind === "charm") ? "Charm" : "Stickers"}>
      <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map((r) => {
          const { title, event } = splitStickerName(r.name);
          const scraped = Math.round(r.wear * 100);
          return (
            <li key={r.key} className="flex items-center gap-2 min-w-0">
              {r.srcLarge ? <img src={r.srcLarge} alt="" className="w-9 h-9 object-contain shrink-0" /> : <span className="w-9 h-9 shrink-0" />}
              <span className="min-w-0">
                <span className={`block truncate text-[12px] ${theme.text}`}>{title}</span>
                <span className={`block truncate text-[11px] ${theme.subtext}`}>
                  {[scraped > 0 ? `${scraped}% scraped` : null, event].filter(Boolean).join(" · ")}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function SellsFor({ item, prices, theme }) {
  const { rows, best } = sellPricesFor(prices, item, Date.now());
  const { name } = sellPriceTarget(item);
  return (
    <Section theme={theme} title="Sells for" aside="after fee">
      <ul className="flex flex-col">
        {rows.map((r) => {
          const profit = r.state === "ok" ? r.net - item.purchasePrice : null;
          return (
            <li key={r.id}>
              <a
                href={ownMarketLink(r.id, name)}
                target="_blank"
                rel="noopener noreferrer"
                title={r.state === "ok" ? `Listed at $${money(r.priceUsd)}, ${formatAge(r.age)}` : r.note}
                className={`-mx-2 px-2 h-8 flex items-center gap-3 rounded-md ${theme.itemHoverBg}`}
              >
                <PlatformBadge platform={r.id} size="xs" />
                {r.state === "ok" ? (
                  <>
                    <span className={`ml-auto font-mono text-[12px] ${best === r.id ? `font-semibold ${theme.text}` : theme.textSecondary}`}>
                      ${money(r.net)}{r.anyPhase ? "*" : ""}
                    </span>
                    <span className={`w-20 text-right font-mono text-[12px] ${tone(profit)}`}>{signed(profit)}</span>
                  </>
                ) : (
                  <span className={`ml-auto text-[11px] ${theme.subtext}`}>{r.state === "none" ? "Nothing listed" : "No fresh price"}</span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function History({ item, items, onPick, theme }) {
  const { copies, soldCount, avgProfit } = useMemo(() => itemHistory(items, item), [items, item]);
  if (copies.length < 2) return null;
  return (
    <Section
      theme={theme}
      title={`Your ${copies.length} copies`}
      aside={soldCount > 0 && <>{soldCount} sold, <span className={`font-mono ${tone(avgProfit)}`}>{signed(avgProfit)}</span> on average</>}
    >
      <ul className="flex flex-col max-h-52 overflow-y-auto -mx-2">
        {copies.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onPick(c.id)}
              aria-current={c.id === item.id}
              className={`w-full px-2 h-8 flex items-center gap-3 rounded-md text-left text-[12px] whitespace-nowrap ${c.id === item.id ? theme.rowActive : theme.itemHoverBg}`}
            >
              <span className={`w-14 ${theme.subtext}`}>{formatShortDate(c.datePurchased)}</span>
              <span className={`font-mono ${theme.textSecondary}`}>${money(c.purchasePrice)}</span>
              {typeof c.floatValue === "number" && <span className={`hidden sm:inline text-[11px] ${theme.subtext}`}>{c.floatValue.toFixed(4)}</span>}
              {c.sold
                ? <span className={`ml-auto font-mono ${tone(c.profit)}`}>{signed(c.profit)}</span>
                : <span className={`ml-auto ${theme.subtext}`}>Holding</span>}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export default function ItemDetailModal({ theme, itemId, list, items, sellPrices, onPick, onEdit, onCompare, onPicture, onClose }) {
  const dialogRef = useDialog(onClose);
  const item = items.find((i) => i.id === itemId);
  const at = list.findIndex((i) => i.id === itemId);
  const prev = at > 0 ? list[at - 1].id : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1].id : null;

  useEffect(() => { dialogRef.current?.focus({ preventScroll: true }); }, [dialogRef]);
  // Deleted while open (another tab, a sync): nothing left to show.
  useEffect(() => { if (!item) onClose(); }, [item, onClose]);
  useEffect(() => {
    const onKey = (e) => {
      const to = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : null;
      if (to != null) { e.preventDefault(); onPick(to); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, onPick]);

  const facts = useSkinFacts(item?.itemName);
  const own = useSavedPicture(item || NONE);
  if (!item) return null;

  const { baseName, wear } = parseItemName(item.itemName);
  const countdown = item.pending ? formatDeliveryCountdown(item.expectedDelivery) : null;
  const held = daysHeld(item);
  const button = `h-9 coarse:h-11 px-3.5 rounded-btn text-[13px] font-medium inline-flex items-center gap-1.5 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;
  const step = `tap-y relative h-8 w-8 inline-flex items-center justify-center rounded-lg disabled:opacity-30 ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;

  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-3xl" dialogRef={dialogRef} aria-labelledby="item-detail-title">
        <SheetHeader
          theme={theme}
          id="item-detail-title"
          title={baseName}
          text={[wear, facts?.rarity].filter(Boolean).join(" · ") || "\u00a0"}
          onClose={onClose}
          aside={(
            <div className="shrink-0 flex items-center -my-0.5">
              <button type="button" disabled={prev == null} onClick={() => onPick(prev)} className={step} aria-label="Previous item"><ChevronLeft size={16} /></button>
              <button type="button" disabled={next == null} onClick={() => onPick(next)} className={step} aria-label="Next item"><ChevronRight size={16} /></button>
            </div>
          )}
        />

        <div className="min-h-0 overflow-y-auto grid md:grid-cols-2 gap-1.5 content-start">
          <div className="min-w-0 flex flex-col gap-1.5">
            <Picture item={item} own={own} theme={theme} onPrev={prev != null ? () => onPick(prev) : null} onNext={next != null ? () => onPick(next) : null} />
            <div className={`flex-1 p-4 flex flex-col gap-4 ${panelInset(theme)}`}>
              {typeof item.floatValue === "number" && (
                <div>
                  <p className={`flex items-baseline justify-between mb-3 text-[12px] ${theme.subtext}`}>
                    Float
                    <span className={`text-[13px] font-medium ${theme.text}`}>{floatText(item.floatValue)}</span>
                  </p>
                  <FloatBar name={item.itemName} value={item.floatValue} theme={theme} labels />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px]">
                {typeof item.paintSeed === "number" && <span className={theme.textSecondary}>Pattern #{item.paintSeed}</span>}
                <PhaseChip name={item.itemName} paintIndex={item.paintIndex} />
                <PatternChip name={item.itemName} seed={item.paintSeed} />
                {countdown && <HoldChip countdown={countdown} />}
                <StorageChip item={item} />
              </div>
              <Stickers item={item} theme={theme} />
            </div>
          </div>

          <div className={`min-w-0 p-4 flex flex-col gap-5 ${panelInset(theme)}`}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Fact theme={theme} label="Bought for"><span className="font-mono">${money(item.purchasePrice)}</span></Fact>
              {item.sold && <Fact theme={theme} label="Sold for, after fee"><span className="font-mono">${money(item.purchasePrice + item.profit)}</span></Fact>}
              <Deal theme={theme} label="Bought" date={item.datePurchased} platform={item.platform} />
              {item.sold && <Deal theme={theme} label={item.swap ? "Swapped" : "Sold"} date={item.dateSold} platform={item.soldPlatform} />}
              {item.sold && <Fact theme={theme} label="Profit"><span className={`font-mono ${tone(item.profit)}`}>{signed(item.profit)}</span></Fact>}
              {item.listed && !item.sold && (
                <Fact theme={theme} label="Listed for">
                  <span className="font-mono">${money(item.listed.price)}</span>
                  <span className="block -ml-1.5"><PlatformBadge platform={item.listed.platform} size="xs" /></span>
                </Fact>
              )}
              <Fact theme={theme} label="Held for">{held != null ? days(held) : "—"}</Fact>
            </dl>
            {item.notes && <p className={`text-[12px] break-words ${theme.textSecondary}`}>{item.notes}</p>}
            {!item.sold && sellPrices && <SellsFor item={item} prices={sellPrices.prices} theme={theme} />}
            <History item={item} items={items} onPick={onPick} theme={theme} />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-1 px-1 pt-2 pb-0.5">
          {onPicture && hasWear(item.itemName) && <button type="button" onClick={() => onPicture(item.id)} className={button}><Camera size={14} /> {own ? "Show picture" : "Create picture"}</button>}
          {!item.sold && onCompare && <button type="button" onClick={() => onCompare(item)} className={button}><Scale size={14} /> Compare markets</button>}
          {onEdit && <button type="button" onClick={() => onEdit([item])} className={button}><Pencil size={14} /> Edit</button>}
        </div>
    </Sheet>
  );
}
