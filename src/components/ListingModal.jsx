// Mark an item as listed for sale, or change / remove the listing. Only a
// note in the portfolio: nothing is listed on the market from here.
import React, { useState } from "react";
import { X } from "lucide-react";
import { Field } from "./ui";
import { panelFrame, panelInset } from "./Panel";
import { PriceRow, usePricePair } from "./PriceRow";
import { useDialog } from "../hooks/useDialog";
import { useDefaultSellPlatform, usePriceCurrency } from "../hooks/useSettings";
import { getPlatformFee } from "../utils/platformFees";
import { SELL_PLATFORMS } from "../utils/platforms";
import { signed } from "./chartParts";

const MARKETS = SELL_PLATFORMS.filter((p) => p.value !== "other");

export default function ListingModal({ theme, item, exchangeRate, currencySymbol, displayCurrency, onSave, onClose }) {
  const defaultSell = useDefaultSellPlatform();
  const [platform, setPlatform] = useState(item.listed?.platform || defaultSell);
  const fx = usePriceCurrency(platform, { exchangeRate, currencySymbol, displayCurrency });
  const price = usePricePair(fx.exchangeRate, setPlatform, { pickYoupinOnLocal: fx.pickYoupinOnLocal, initial: item.listed?.price });
  const amount = parseFloat(price.usd);
  const dialogRef = useDialog(onClose);
  const fee = getPlatformFee(platform, undefined, amount);
  const profit = amount > 0 ? amount * (1 - fee) - item.purchasePrice : null;

  const save = (listing) => { onSave(item.id, listing); onClose(); };
  const submit = (e) => {
    e.preventDefault();
    if (amount > 0) save({ platform, price: amount });
  };
  const quiet = `h-9 px-3.5 rounded-lg text-[13px] font-medium ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="listing-title"
        onSubmit={submit}
        className={`dialog-in w-full max-w-sm shadow-2xl ${panelFrame(theme)}`}
      >
        <div className="flex items-start gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5">
          <div className="min-w-0">
            <h2 id="listing-title" className={`text-[13px] font-semibold ${theme.text}`}>Listed for sale</h2>
            <p title={item.itemName} className={`text-[12px] mt-0.5 truncate ${theme.subtext}`}>{item.itemName}</p>
          </div>
          <button type="button" onClick={onClose} className={`ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover}`} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className={`p-4 flex flex-col gap-1 ${panelInset(theme)}`}>
          <Field theme={theme} label="Your price, before the fee">
            <PriceRow
              theme={theme}
              label="Price"
              autoFocus
              price={price}
              platform={platform}
              onPlatform={setPlatform}
              platforms={MARKETS}
              exchangeRate={fx.exchangeRate}
              currencySymbol={fx.currencySymbol}
              displayCurrency={fx.displayCurrency}
              localFirst={fx.localFirst}
            />
          </Field>
          <p className={`h-4 flex items-baseline justify-between text-[12px] ${theme.subtext}`}>
            {profit != null && (<>
              <span>Profit after {Math.round(fee * 1000) / 10}% fee</span>
              <span className={`font-mono font-semibold ${profit >= 0 ? "text-profit" : "text-loss"}`}>{signed(profit)}</span>
            </>)}
          </p>
        </div>
        <div className="flex justify-end gap-2 px-1.5 pt-2.5 pb-1.5">
          {item.listed && <button type="button" onClick={() => save(null)} className={`mr-auto ${quiet}`}>Not listed anymore</button>}
          <button type="button" onClick={onClose} className={quiet}>Cancel</button>
          <button type="submit" disabled={!(amount > 0)} className={`h-9 px-4 rounded-lg text-[13px] font-medium disabled:opacity-40 disabled:cursor-not-allowed ${theme.primary}`}>Save</button>
        </div>
      </form>
    </div>
  );
}
