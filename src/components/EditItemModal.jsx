// Edit an item from Portfolio's ⋯ menu: what was paid, where and when, the
// note, and for a sold item the sale too. For a stack the change goes to
// every copy. Only fields that were changed are sent, so copies keep what
// they don't share (their own notes and dates).
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Field, Input } from "./ui";
import { panelFrame, panelInset } from "./Panel";
import { PriceRow, usePricePair } from "./PriceRow";
import { usePriceCurrency } from "../hooks/useSettings";
import { PLATFORMS, SELL_PLATFORMS } from "../utils/platforms";
import { getPlatformFee } from "../utils/platformFees";
import { applyItemEdit, soldFee } from "../utils/editItem";
import { localDay } from "../utils/portfolioValue";

const usd = (v) => `$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (value) => String(value || "").slice(0, 10);

// Price + market state for one side (bought or sold).
function useSide(startPrice, startPlatform, currency) {
  const [platform, setPlatform] = useState(startPlatform || "other");
  const fx = usePriceCurrency(platform, currency);
  const price = usePricePair(fx.exchangeRate, setPlatform, { pickYoupinOnLocal: fx.pickYoupinOnLocal, initial: startPrice });
  const amount = parseFloat(price.usd);
  return { platform, setPlatform, fx, price, amount };
}

function PriceFields({ theme, label, side, platforms, autoFocus }) {
  return (
    <PriceRow
      theme={theme}
      label={label}
      autoFocus={autoFocus}
      price={side.price}
      platform={side.platform}
      onPlatform={side.setPlatform}
      platforms={platforms}
      exchangeRate={side.fx.exchangeRate}
      currencySymbol={side.fx.currencySymbol}
      displayCurrency={side.fx.displayCurrency}
      localFirst={side.fx.localFirst}
    />
  );
}

export default function EditItemModal({ theme, items, exchangeRate, currencySymbol, displayCurrency, onSave, onClose }) {
  const item = items[0];
  const currency = { exchangeRate, currencySymbol, displayCurrency };
  const start = {
    purchasePrice: Number(item.purchasePrice) || 0,
    platform: item.platform || "other",
    datePurchased: day(item.datePurchased),
    notes: item.notes || "",
    salePrice: Number(item.salePrice) || 0,
    soldPlatform: item.soldPlatform || "other",
    dateSold: day(item.dateSold),
  };
  const bought = useSide(start.purchasePrice, start.platform, currency);
  const sale = useSide(start.salePrice, start.soldPlatform, currency);
  const [datePurchased, setDatePurchased] = useState(start.datePurchased);
  const [dateSold, setDateSold] = useState(start.dateSold);
  const [notes, setNotes] = useState(start.notes);

  // The sale keeps the fee it was saved with until another market is picked.
  const [otherFee, setOtherFee] = useState(() => (
    item.sold && start.soldPlatform === "other" ? String(Math.round(soldFee(item) * 10000) / 100) : "0"
  ));
  const fee = !item.sold ? 0
    : sale.platform === "other" ? Math.min(100, Math.max(0, parseFloat(otherFee) || 0)) / 100
    : sale.platform === start.soldPlatform ? soldFee(item)
    : getPlatformFee(sale.platform, undefined, sale.amount);

  const patch = {};
  const changed = (key, value) => { if (value !== start[key]) patch[key] = value; };
  // The field shows whole cents, so a saved 33.333 isn't a change by itself.
  const changedPrice = (key, value) => { if (!(Math.abs(value - start[key]) < 0.005)) patch[key] = value; };
  changedPrice("purchasePrice", bought.amount);
  changed("platform", bought.platform);
  changed("datePurchased", datePurchased);
  changed("notes", notes.trim());
  if (item.sold) {
    changedPrice("salePrice", sale.amount);
    changed("soldPlatform", sale.platform);
    changed("dateSold", dateSold);
    if (Math.abs(fee - soldFee(item)) > 1e-6) patch.fee = fee;
  }

  const valid = bought.amount > 0 && !!datePurchased
    && (!item.sold || (sale.amount > 0 && !!dateSold));
  const backwards = item.sold && datePurchased && dateSold && dateSold < datePurchased;
  const dirty = Object.keys(patch).length > 0;
  const result = item.sold && valid ? applyItemEdit(item, patch) : null;

  const opener = useRef(document.activeElement);
  const dialogRef = useRef(null);
  useEffect(() => {
    const from = opener.current;
    const onKey = (e) => {
      if (e.key === "Escape") { onClose(); return; }
      // Tab stays inside the dialog (its market menus are portaled to <body>).
      if (e.key !== "Tab" || !dialogRef.current?.contains(document.activeElement)) return;
      const list = [...dialogRef.current.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
      const edge = e.shiftKey ? list[0] : list[list.length - 1];
      if (document.activeElement !== edge) return;
      e.preventDefault();
      (e.shiftKey ? list[list.length - 1] : list[0]).focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (from?.isConnected) from.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const submit = (e) => {
    e.preventDefault();
    if (!valid || backwards) return;
    if (dirty) onSave(items.map((i) => i.id), patch);
    onClose();
  };

  const today = localDay();
  const many = items.length > 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-item-title"
        onSubmit={submit}
        className={`dialog-in w-full max-w-md max-h-[90dvh] flex flex-col shadow-2xl ${panelFrame(theme)}`}
      >
        <div className="flex items-start gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5">
          <div className="min-w-0">
            <h2 id="edit-item-title" className={`text-[13px] font-semibold ${theme.text}`}>{many ? `Edit ${items.length} copies` : "Edit item"}</h2>
            <p title={item.itemName} className={`text-[12px] mt-0.5 truncate ${theme.subtext}`}>{item.itemName}</p>
          </div>
          <button type="button" onClick={onClose} className={`ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover}`} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className={`min-h-0 overflow-y-auto p-4 flex flex-col gap-3 ${panelInset(theme)}`}>
          <Field theme={theme} label={many ? "Bought for, each" : "Bought for"}>
            <PriceFields theme={theme} label="Price" side={bought} platforms={PLATFORMS} autoFocus />
          </Field>
          <Field theme={theme} label="Date bought">
            <Input theme={theme} type="date" max={today} value={datePurchased} onChange={(e) => setDatePurchased(e.target.value)} aria-label="Date bought" />
          </Field>

          {item.sold && (
            <div className={`mt-1 pt-4 border-t flex flex-col gap-3 ${theme.cardBorder}`}>
              <Field theme={theme} label="Sold for, before the fee">
                <PriceFields theme={theme} label="Sale price" side={sale} platforms={SELL_PLATFORMS} />
              </Field>
              {sale.platform === "other" && (
                <Input theme={theme} type="number" min="0" max="100" step="0.1" prefix="Fee" suffix="%" aria-label="Fee in percent" value={otherFee} onChange={(e) => setOtherFee(e.target.value)} />
              )}
              <Field theme={theme} label="Date sold">
                <Input theme={theme} type="date" max={today} value={dateSold} onChange={(e) => setDateSold(e.target.value)} aria-label="Date sold" />
              </Field>
            </div>
          )}

          <Field theme={theme} label="Note">
            <Input theme={theme} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" aria-label="Note" />
          </Field>

          {backwards ? (
            <p role="alert" className="text-[12px] text-loss">The sale is dated before the purchase.</p>
          ) : result && (
            <p className={`flex items-baseline justify-between text-[12px] ${theme.subtext}`}>
              <span>Profit after {Math.round(fee * 1000) / 10}% fee</span>
              <span className={`font-mono font-semibold ${result.profit >= 0 ? "text-profit" : "text-loss"}`}>
                {result.profit >= 0 ? "+" : "−"}{usd(result.profit)}
              </span>
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 px-1.5 pt-2.5 pb-1.5">
          <button type="button" onClick={onClose} className={`h-9 px-3.5 rounded-lg text-[13px] font-medium ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`}>
            Cancel
          </button>
          <button type="submit" disabled={!valid || backwards || !dirty} className={`h-9 px-4 rounded-lg text-[13px] font-medium disabled:opacity-40 disabled:cursor-not-allowed ${theme.primary}`}>
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
