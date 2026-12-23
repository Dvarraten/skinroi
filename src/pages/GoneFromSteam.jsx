// The list on the Update inventory page: held portfolio items
// with no copy left in the Steam inventory (utils/inventorySync.js). The user
// picks the ones to clear; a picked item with a price is marked sold at that
// price, one without is removed. App applies it with Undo in the toast.
// Dismiss hides the picked items from this list without changing them
// (`syncDismissed` on the item, so it follows the portfolio between devices).
import React, { useState } from "react";
import { Check, PackageOpen, PackageCheck, AlertTriangle, EyeOff } from "lucide-react";
import { Input } from "../components/ui";
import PatternChip from "../components/PatternChip";
import PhaseChip from "../components/PhaseChip";
import PlatformPicker from "../components/PlatformPicker";
import { panelFrame, panelInset } from "../components/Panel";
import { EmptyState } from "../components/feedback";
import { SELL_PLATFORMS } from "../utils/platforms";
import { useItemImage } from "../utils/itemImages";
import { RECENT_DAYS } from "../utils/inventorySync";

const WEAR_SHORT = { "Factory New": "FN", "Minimal Wear": "MW", "Field-Tested": "FT", "Well-Worn": "WW", "Battle-Scarred": "BS" };
const splitName = (name) => {
  const m = name.match(/^(.*) \(([^)]+)\)$/);
  const wear = m && WEAR_SHORT[m[2]] ? WEAR_SHORT[m[2]] : null;
  const base = wear ? m[1] : name;
  const [weapon, skin] = base.includes(" | ") ? base.split(" | ") : [null, base];
  return { weapon, skin, wear };
};

function GoneCard({ theme, item, picked, price, onToggle, onPrice }) {
  const { weapon, skin, wear } = splitName(item.itemName);
  const img = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const toggleKey = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); }
  };
  return (
    <div
      role="checkbox"
      aria-checked={picked}
      aria-label={item.itemName}
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={toggleKey}
      className={`${panelFrame(theme)} flex flex-col cursor-pointer transition-shadow select-none focus-visible:outline-none`}
      style={picked ? { boxShadow: `0 0 0 1.5px ${theme.pickedColor}` } : undefined}
    >
      <div className={`${panelInset(theme)} relative aspect-[4/3] flex items-center justify-center`}>
        {img
          ? <img src={img} alt="" loading="lazy" draggable={false} className={`w-[78%] h-[78%] object-contain transition-opacity ${picked ? "" : "opacity-60"}`} />
          : <PackageOpen size={22} className={theme.subtext} />}
        <div className="absolute top-2 left-2 flex gap-1">
          {wear && <span className={`px-1.5 h-5 inline-flex items-center rounded-md text-[10px] font-semibold ${theme.card} ${theme.textSecondary}`}>{wear}</span>}
        </div>
        <PhaseChip name={item.itemName} paintIndex={item.paintIndex} className="absolute bottom-2 right-2" />
        <PatternChip name={item.itemName} seed={item.paintSeed} className="absolute bottom-2 right-2" />
        <span
          aria-hidden
          className={`absolute top-2 right-2 h-5 w-5 rounded-full inline-flex items-center justify-center transition-colors ${picked ? "" : "border border-zinc-500/50"}`}
          style={picked ? { backgroundColor: theme.pickedColor } : undefined}
        >
          {picked && <Check size={12} strokeWidth={3} style={{ color: theme.pickedTick }} />}
        </span>
      </div>
      <div className="px-1.5 pt-2.5 pb-1 flex-1 flex flex-col gap-0.5 min-w-0">
        <p className={`text-[11px] truncate ${theme.subtext}`}>{weapon || "\u00a0"}</p>
        <p className={`text-[13px] font-semibold tracking-[-0.01em] truncate ${theme.text}`} title={item.itemName}>{skin}</p>
        <p className={`text-[11px] font-mono truncate ${theme.subtext}`}>
          Paid ${Number(item.purchasePrice || 0).toFixed(2)}
          {typeof item.floatValue === "number" ? ` · ${item.floatValue.toFixed(4)}` : ""}
        </p>
      </div>
      <div className="px-0.5 pb-0.5" onClick={(e) => e.stopPropagation()}>
        <Input
          theme={theme}
          compact
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          prefix="$"
          placeholder="Sold for"
          aria-label={`What you sold ${item.itemName} for, in USD. Leave empty to remove it.`}
          value={price ?? ""}
          onChange={(e) => onPrice(e.target.value)}
        />
      </div>
    </div>
  );
}

export default function GoneFromSteam({ theme, missing, dismissed = [], skipped, complete, onResolve, onDismiss, btn }) {
  const [picked, setPicked] = useState({});
  const [prices, setPrices] = useState({});
  const [platform, setPlatform] = useState("csfloat");

  const priceOf = (id) => {
    const v = parseFloat(prices[id]);
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const chosen = missing.filter((it) => picked[it.id]);
  const sellCount = chosen.filter((it) => priceOf(it.id) != null).length;
  const removeCount = chosen.length - sellCount;
  const allPicked = missing.length > 0 && missing.every((it) => picked[it.id]);

  const apply = () => {
    if (!chosen.length) return;
    onResolve(chosen.map((it) => ({ id: it.id, salePrice: priceOf(it.id) })), platform);
    setPicked({});
    setPrices({});
  };

  const dismiss = () => {
    if (!chosen.length || !onDismiss) return;
    onDismiss(chosen.map((it) => it.id), true);
    setPicked({});
    setPrices({});
  };

  const dismissedNote = dismissed.length > 0 && onDismiss && (
    <p className={`text-xs ${theme.subtext}`}>
      {dismissed.length} dismissed item{dismissed.length === 1 ? "" : "s"} hidden.{" "}
      <button
        onClick={() => onDismiss(dismissed.map((it) => it.id), false)}
        className={`underline underline-offset-2 ${theme.textHover}`}
      >
        Show again
      </button>
    </p>
  );

  const skippedNote = skipped > 0 && (
    <p className={`text-xs ${theme.subtext}`}>
      {skipped} item{skipped === 1 ? "" : "s"} bought in the last {RECENT_DAYS} days or still on trade hold {skipped === 1 ? "isn't" : "aren't"} listed: Steam hides items under trade protection.
    </p>
  );

  if (!complete) {
    return (
      <EmptyState
        theme={theme}
        icon={AlertTriangle}
        title="Your inventory is too big to check"
        text="Only the first 6000 items of your Steam inventory are read, so items past that would look gone. Nothing is listed here to be safe."
      />
    );
  }

  if (missing.length === 0) {
    return (
      <>
        <EmptyState
          theme={theme}
          icon={PackageCheck}
          title="Portfolio matches Steam"
          text={dismissed.length ? "Every item you hold is still in your Steam inventory, apart from the ones you dismissed." : "Every item you hold in your portfolio is still in your Steam inventory."}
        />
        {(skippedNote || dismissedNote) && <div className="text-center space-y-1">{skippedNote}{dismissedNote}</div>}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
        <p className={`text-[13px] ${theme.subtext}`}>
          <span className={`font-mono tabular-nums ${theme.text}`}>{missing.length}</span> item{missing.length === 1 ? "" : "s"} no longer in Steam
        </p>
        <button
          onClick={() => setPicked(allPicked ? {} : Object.fromEntries(missing.map((it) => [it.id, true])))}
          className={`${btn} sm:ml-auto`}
        >
          {allPicked ? "Clear selection" : `Select all ${missing.length}`}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-x-3 gap-y-4">
        {missing.map((it) => (
          <GoneCard
            key={it.id}
            theme={theme}
            item={it}
            picked={!!picked[it.id]}
            price={prices[it.id]}
            onToggle={() => setPicked((p) => ({ ...p, [it.id]: !p[it.id] }))}
            onPrice={(v) => {
              setPrices((p) => ({ ...p, [it.id]: v }));
              if (v) setPicked((p) => ({ ...p, [it.id]: true }));
            }}
          />
        ))}
      </div>

      {(skippedNote || dismissedNote) && <div className="mt-4 space-y-1">{skippedNote}{dismissedNote}</div>}

      <div className="sticky bottom-3 md:bottom-4 mt-6 z-10">
        <div className={`${panelFrame(theme)} shadow-xl shadow-black/20`}>
          <div className={`${panelInset(theme)} flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5`}>
            <p className={`text-[13px] ${theme.subtext}`} aria-live="polite">
              <span className={`font-mono tabular-nums ${theme.text}`}>{chosen.length}</span> selected
              {chosen.length > 0 && <> · {sellCount} sold, {removeCount} removed</>}
            </p>
            {sellCount > 0 && (
              <div className="flex items-center gap-2 sm:ml-auto">
                <span className={`text-xs ${theme.subtext}`}>Sold on</span>
                <div className="w-36">
                  <PlatformPicker value={platform} onChange={setPlatform} theme={theme} platforms={SELL_PLATFORMS} compact ariaLabel="Sold on" />
                </div>
              </div>
            )}
            {onDismiss && (
              <button
                onClick={dismiss}
                disabled={chosen.length === 0}
                title="Hide from this list and keep in your portfolio"
                className={`${sellCount > 0 ? "" : "sm:ml-auto"} inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
              >
                <EyeOff size={14} /> Dismiss
              </button>
            )}
            <button
              onClick={apply}
              disabled={chosen.length === 0}
              className={`${sellCount > 0 || onDismiss ? "" : "sm:ml-auto"} inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${theme.soft}`}
            >
              {chosen.length > 0 ? `Update ${chosen.length} item${chosen.length === 1 ? "" : "s"}` : "Update portfolio"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
