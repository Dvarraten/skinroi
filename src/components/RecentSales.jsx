// Ruled list of the most-recently sold items with purchase→sale
// price and profit/loss indicator.
import React, { useState } from "react";
import { ArrowDownUp } from "lucide-react";
import PatternChip from "./PatternChip";
import PhaseChip from "./PhaseChip";
import { signed } from "./chartParts";
import { isPlainSwap } from "../utils/swaps";
import { useItemImage } from "../utils/itemImages";

function SaleRow({ item, theme }) {
  const imgUrl = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const [imgFailed, setImgFailed] = useState(false);
  const profit = item.profit ?? 0;
  const isGain = profit >= 0;
  return (
    <div className={`flex items-center gap-3 py-2.5 border-b ${theme.cardBorder}`}>
      {item.isTransaction ? (
        <div className="w-8 h-8 rounded shrink-0 bg-white/5 flex items-center justify-center">
          <ArrowDownUp size={14} className={item.transactionType === 'deposit' ? 'text-profit/60' : 'text-loss/60'} />
        </div>
      ) : imgUrl && !imgFailed ? (
        <img src={imgUrl} alt="" onError={() => setImgFailed(true)} className="w-8 h-8 object-contain shrink-0" />
      ) : (
        <div className="w-8 h-8 rounded shrink-0 bg-white/5" />
      )}
      <div className="flex-1 min-w-0">
        <p className={`text-xs ${theme.textSecondary} font-medium leading-snug break-words`}>
          {item.itemName}
          <PhaseChip small name={item.itemName} paintIndex={item.paintIndex} className="ml-1.5 align-[1px]" />
          <PatternChip small name={item.itemName} seed={item.paintSeed} className="ml-1.5 align-[1px]" />
        </p>
        {item.isTransaction ? (
          <p className={`text-[11px] ${theme.subtext} mt-0.5 font-mono capitalize`}>
            ${item.transactionAmount?.toFixed(2)} · fee {item.transactionFeePercent}%
          </p>
        ) : (
          <p className={`text-[11px] ${theme.subtext} mt-0.5 font-mono`}>
            ${item.purchasePrice.toFixed(2)} → ${(item.salePrice ?? 0).toFixed(2)}
          </p>
        )}
      </div>
      <div className="text-right shrink-0">
        <p className={`text-xs font-mono font-semibold ${isGain ? "text-profit" : "text-loss"}`}>
          {signed(profit)}
        </p>
        <p className={`text-[11px] font-mono mt-0.5 ${theme.subtext}`}>
          {(item.profitPercent ?? 0) >= 0 ? "+" : "−"}{Math.abs(item.profitPercent ?? 0).toFixed(1)}%
        </p>
      </div>
    </div>
  );
}

export default function RecentSales({ items, theme, limit = 6 }) {
  const sold = [...items]
    .filter(i => i.sold && !isPlainSwap(i))
    .sort((a, b) => {
      const aTime = a.soldAt ?? (a.dateSold ? new Date(a.dateSold).getTime() : 0);
      const bTime = b.soldAt ?? (b.dateSold ? new Date(b.dateSold).getTime() : 0);
      return bTime - aTime || (b.id - a.id);
    })
    .slice(0, limit);

  if (!sold.length) {
    return (
      <div className={`px-4 py-6 text-center text-xs ${theme.subtext}`}>
        No sales yet. Items you mark sold show up here.
      </div>
    );
  }

  return (
    <div className={`border-t ${theme.cardBorder}`}>
      {sold.map(item => <SaleRow key={item.id} item={item} theme={theme} />)}
    </div>
  );
}
