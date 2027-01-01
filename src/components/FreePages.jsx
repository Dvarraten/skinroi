// The landing page's part about the public pages (api/_lib/skin-pages, pattern-pages, trade-up):
// Skin Prices with every market's logo and links to the rest. The two tools are in components/landing/.
// Plain links, since the server makes those pages. No prices here: they would be made up.
import React from "react";
import { ArrowRight } from "lucide-react";
import { SITE_LINKS } from "./siteLinks";

// Every market in api/_lib/csm/markets.js (FreePages.test.js compares them). The logos are the
// public pages' own, public/skin-pages/{id}.webp.
export const MARKET_LOGOS = [
  "csfloat", "youpin", "buff163", "steam", "skinport", "dmarket", "csmoney", "marketcsgo", "waxpeer",
  "whitemarket", "lisskins", "buffmarket", "skinbaron", "csdeals", "tradeit", "skinswap", "skins", "avanmarket",
  "skinland", "aceskin", "aimmarket", "cstrade", "lootfarm", "sih", "skins49", "balticskins", "csboard",
  "skinflow", "skinout", "skinsell", "skinvault", "itrade", "rapidskins", "skinsmonkey", "skinthunder", "tastyrock",
];
export const MARKET_COUNT = MARKET_LOGOS.length;

const LOGOS = `${process.env.PUBLIC_URL || ""}/skin-pages`;
// Shown on their own on the landing page; the other pages are the row of links under the tile.
const TILES = ["/skins", "/tools/pattern-checker", "/tools/trade-up-calculator"];
const MORE = SITE_LINKS.flatMap(({ links }) => links).filter(({ href }) => !TILES.includes(href));

export default function FreePages({ theme }) {
  return (
    <>
      <a href="/skins" className={`group grid lg:grid-cols-[20rem_minmax(0,1fr)] gap-6 lg:gap-10 rounded-xl p-5 md:p-6 transition-colors ${theme.card} ${theme.itemHoverBg}`}>
        <span className="flex flex-col">
          <span className={`flex items-center gap-2 text-base font-semibold tracking-[-0.01em] ${theme.text}`}>
            Skin Prices
            <ArrowRight size={16} aria-hidden="true" className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${theme.subtext}`} />
          </span>
          <span className={`mt-1 max-w-[52ch] text-sm leading-relaxed ${theme.subtext}`}>Every skin, in every wear, on {MARKET_COUNT} markets.</span>
        </span>
        <span aria-hidden="true" className="grid grid-cols-6 sm:grid-cols-9 lg:grid-cols-12 gap-1.5">
          {MARKET_LOGOS.map((id) => (
            <span key={id} className={`flex items-center justify-center h-12 lg:h-14 rounded-lg ${theme.media}`}>
              <img src={`${LOGOS}/${id}.webp`} alt="" width={30} height={30} loading="lazy" decoding="async" className="h-[30px] w-[30px] rounded-md bg-black object-contain" />
            </span>
          ))}
        </span>
      </a>

      <ul className="mt-4 flex flex-wrap gap-x-1 gap-y-1">
        {MORE.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <a href={href} className={`flex items-center gap-2 h-10 px-3 rounded-lg text-[13px] font-medium transition-colors ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> {label}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
