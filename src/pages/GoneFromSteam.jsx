// The list on the Update inventory page: held portfolio items with no copy
// left in the Steam inventory (utils/inventorySync.js). For the picked ones the
// user says what happened: sold (needs a price), in a storage unit (stays in
// the portfolio, marked so) or removed. App applies it with Undo in the toast.
// An item that left in a trade still waiting on Trades says so, with that
// trade's CSFloat price filled in, and the trade is cleared with it.
import React, { useMemo, useState } from "react";
import { Archive, ArrowUpRight, Check, PackageCheck, AlertTriangle, Trash2 } from "lucide-react";
import { Input } from "../components/ui";
import { CARD_COLUMNS, CardMedia, CardTitle, CostRow, parseItemName } from "../components/itemCardParts";
import PlatformPicker from "../components/PlatformPicker";
import { panelFrame, panelInset } from "../components/Panel";
import { EmptyState } from "../components/feedback";
import { SELL_PLATFORMS } from "../utils/platforms";
import { RECENT_DAYS } from "../utils/inventorySync";
import { FromCsfloat } from "./trades/cardParts";

// The same card as on Portfolio, Trades and Import (components/itemCardParts.jsx),
// with a tick to pick it and a field for what it sold for.
function GoneCard({ theme, item, trade, picked, price, fromCsfloat, onToggle, onPrice }) {
  const { baseName, wear } = parseItemName(item.itemName);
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
      <div className="relative">
        {/* hideNotes: the tick has that corner. */}
        <CardMedia item={item} wear={wear} hideNotes theme={theme} />
        {trade && (
          <span
            title="This item left in a trade that is waiting on Trades"
            className={`absolute top-2 ${wear ? "left-10" : "left-2"} inline-flex items-center gap-0.5 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/60 text-slate-200`}
          >
            <ArrowUpRight size={10} strokeWidth={2.5} className="opacity-70" /> Traded
          </span>
        )}
        <span
          aria-hidden
          className={`absolute top-2 right-2 h-5 w-5 rounded-full inline-flex items-center justify-center transition-colors ${picked ? "" : "border border-zinc-500/50"}`}
          style={picked ? { backgroundColor: theme.pickedColor } : undefined}
        >
          {picked && <Check size={12} strokeWidth={3} style={{ color: theme.pickedTick }} />}
        </span>
      </div>
      <div className="px-2 pt-3 pb-3 flex-1 min-w-0 flex flex-col gap-3.5">
        <CardTitle item={item} baseName={baseName} wear={wear} theme={theme} />
        <div className="mt-auto"><CostRow item={{ ...item, purchasePrice: Number(item.purchasePrice) || 0 }} theme={theme} /></div>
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
          aria-label={`What you sold ${item.itemName} for, in USD`}
          suffix={fromCsfloat ? <FromCsfloat price={price} /> : null}
          value={price ?? ""}
          onChange={(e) => onPrice(e.target.value)}
        />
      </div>
    </div>
  );
}

export default function GoneFromSteam({ theme, missing, stored = [], trades = [], skipped, complete, tooBig, onResolve, onStorage, btn }) {
  const [picked, setPicked] = useState({});
  const [typed, setTyped] = useState({});
  const [platform, setPlatform] = useState("csfloat");

  const tradeOf = useMemo(() => {
    const byAsset = new Map(trades.map((t) => [String(t.assetid), t]));
    return (it) => (it.assetid != null && byAsset.get(String(it.assetid))) || null;
  }, [trades]);
  // What is in the price field: what was typed, else the trade's CSFloat price.
  const shownPrice = (it) => typed[it.id] ?? tradeOf(it)?.csfloatPrice?.toFixed(2) ?? "";
  const priceOf = (it) => {
    const v = parseFloat(shownPrice(it));
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const chosen = missing.filter((it) => picked[it.id]);
  const priced = chosen.filter((it) => priceOf(it) != null);
  const quiet = `inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;
  const allPicked = missing.length > 0 && missing.every((it) => picked[it.id]);

  // Takes the handled items out of the selection.
  const finish = (list) => {
    const ids = new Set(list.map((it) => String(it.id)));
    const keep = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => !ids.has(id)));
    setPicked(keep);
    setTyped(keep);
  };
  const resolve = (list, change) => {
    if (!list.length) return;
    onResolve(list.map(change), platform);
    finish(list);
  };
  const markSold = () => resolve(priced, (it) => ({
    id: it.id,
    salePrice: priceOf(it),
    // A price that came from the CSFloat trade was a sale there.
    platform: typed[it.id] == null ? "csfloat" : platform,
    trade: tradeOf(it)?.assetid,
  }));
  const remove = () => resolve(chosen, (it) => ({ id: it.id, trade: tradeOf(it)?.assetid }));
  const store = () => {
    onStorage(chosen.map((it) => it.id), true);
    finish(chosen);
  };

  const storedNote = stored.length > 0 && (
    <p className={`text-xs ${theme.subtext}`}>
      {stored.length} item{stored.length === 1 ? " is" : "s are"} marked as in a storage unit.{" "}
      <button
        onClick={() => onStorage(stored.map((it) => it.id), false)}
        className={`underline underline-offset-2 ${theme.textHover}`}
      >
        List {stored.length === 1 ? "it" : "them"} again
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
        title={tooBig ? "Your inventory is too big to check" : "Only part of your inventory was read"}
        text={tooBig
          ? "Only the first 6000 items of your Steam inventory are read, so items past that would look gone. Nothing is listed here to be safe."
          : "Steam stopped answering halfway, so items in the rest would look gone. Nothing is listed here to be safe. Try Reload in a few minutes."}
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
          text={stored.length ? "Every item you hold is still in your Steam inventory, apart from the ones in a storage unit." : "Every item you hold in your portfolio is still in your Steam inventory."}
        />
        {(skippedNote || storedNote) && <div className="text-center space-y-1">{skippedNote}{storedNote}</div>}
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

      <div className="grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: CARD_COLUMNS }}>
        {missing.map((it) => (
          <GoneCard
            key={it.id}
            theme={theme}
            item={it}
            picked={!!picked[it.id]}
            trade={tradeOf(it)}
            price={shownPrice(it)}
            fromCsfloat={typed[it.id] == null && tradeOf(it)?.csfloatPrice != null}
            onToggle={() => setPicked((p) => ({ ...p, [it.id]: !p[it.id] }))}
            onPrice={(v) => {
              setTyped((p) => ({ ...p, [it.id]: v }));
              if (v) setPicked((p) => ({ ...p, [it.id]: true }));
            }}
          />
        ))}
      </div>

      {(skippedNote || storedNote) && <div className="mt-4 space-y-1">{skippedNote}{storedNote}</div>}

      <div className="sticky bottom-3 md:bottom-4 mt-6 z-10">
        <div className={`${panelFrame(theme)} shadow-xl shadow-black/20`}>
          <div className={`${panelInset(theme)} flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5`}>
            <p className={`text-[13px] ${theme.subtext}`} aria-live="polite">
              <span className={`font-mono tabular-nums ${theme.text}`}>{chosen.length}</span> selected
              {priced.length < chosen.length && <> · <span className="text-warn">{chosen.length - priced.length} without a price</span></>}
            </p>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <button onClick={remove} disabled={chosen.length === 0} title="Take the picked items out of your portfolio. No sale is recorded." className={quiet}>
                <Trash2 size={14} /> Remove{chosen.length > 0 && ` ${chosen.length}`}
              </button>
              <button onClick={store} disabled={chosen.length === 0} title="Keep in your portfolio. Steam doesn't show what is in a storage unit." className={quiet}>
                <Archive size={14} /> In storage unit
              </button>
              {priced.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className={`text-xs ${theme.subtext}`}>Sold on</span>
                  <div className="w-36">
                    <PlatformPicker value={platform} onChange={setPlatform} theme={theme} platforms={SELL_PLATFORMS} compact ariaLabel="Sold on" />
                  </div>
                </div>
              )}
              <button
                onClick={markSold}
                disabled={priced.length === 0}
                title={priced.length === 0 ? "Type what you sold them for first" : undefined}
                className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 ${theme.soft}`}
              >
                Mark {priced.length > 0 ? `${priced.length} sold` : "sold"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
