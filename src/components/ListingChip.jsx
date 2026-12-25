// "Listed $249" on an item's picture: where and for how much the user has it
// up for sale. Amber when someone else is cheaper on that market.
import React from "react";
import { Tag } from "lucide-react";
import { PLATFORM_CONFIG } from "./PlatformBadge";
import { undercutBy } from "../utils/listing";

const usd = (v) => `$${v.toLocaleString("en-US", v >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ListingChip({ item, prices, className = "" }) {
  if (!item.listed || item.sold) return null;
  const { platform, price } = item.listed;
  const cheaper = undercutBy(item, prices);
  const market = PLATFORM_CONFIG[platform]?.label || platform;
  const title = `Listed on ${market} for ${usd(price)}${cheaper != null ? `. The lowest there is ${usd(cheaper)}` : ""}`;
  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/50 whitespace-nowrap ${cheaper != null ? "text-warn" : "text-slate-200"} ${className}`}
    >
      <Tag size={10} strokeWidth={2.5} className="opacity-70" /> {usd(price)}
    </span>
  );
}
