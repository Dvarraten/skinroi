// Mark an item as listed for sale, or change / remove the listing. Only a
// note in the portfolio: nothing is listed on the market from here.
import React, { useState } from "react";
import { Field } from "./ui";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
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
  const quiet = `h-9 coarse:h-11 px-3.5 rounded-btn text-[13px] font-medium ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;

  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-sm" as="form" dialogRef={dialogRef} aria-labelledby="listing-title" onSubmit={submit}>
        <SheetHeader theme={theme} id="listing-title" title="Listed for sale" text={item.itemName} onClose={onClose} />
        <div className={`min-h-0 overflow-y-auto p-4 flex flex-col gap-1 ${panelInset(theme)}`}>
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
          <button type="submit" disabled={!(amount > 0)} className={`h-9 coarse:h-11 px-4 sq-clip rounded-btn text-[13px] font-medium disabled:opacity-40 disabled:cursor-not-allowed ${theme.primary}`}>Save</button>
        </div>
    </Sheet>
  );
}
