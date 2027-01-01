// The landing page's part about the public pages (api/_lib/skin-pages, pattern-pages, trade-up):
// Skin Prices with every market's logo, the two tools with an example each, and links to the rest.
// Plain links, since the server makes those pages. No prices here: they would be made up.
import React from "react";
import { ArrowRight } from "lucide-react";
import FloatBar from "./FloatBar";
import PatternChip from "./PatternChip";
import { SITE_LINKS } from "./siteLinks";
import { demoImage } from "../utils/demoImages";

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
const PATTERN = { name: "★ Butterfly Knife | Fade (Factory New)", seed: 763, float: 0.0124 };
// Ten Redlines give one of the Phoenix collection's two red skins, equally likely.
const TRADE_UP = { from: "AK-47 | Redline (Field-Tested)", to: "AWP | Asiimov (Field-Tested)", chance: "50%" };

// Shown as tiles of their own; the other pages are the row of links under them.
const TILES = ["/skins", "/tools/pattern-checker", "/tools/trade-up-calculator"];
const MORE = SITE_LINKS.flatMap(({ links }) => links).filter(({ href }) => !TILES.includes(href));

function Tile({ theme, href, title, text, className = "", children }) {
  return (
    <a href={href} className={`group flex flex-col rounded-xl p-5 md:p-6 transition-colors ${theme.card} ${theme.itemHoverBg} ${className}`}>
      <span className={`flex items-center justify-between gap-3 text-base font-semibold tracking-[-0.01em] ${theme.text}`}>
        {title}
        <ArrowRight size={16} aria-hidden="true" className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${theme.subtext}`} />
      </span>
      <span className={`mt-1 max-w-[52ch] text-sm leading-relaxed ${theme.subtext}`}>{text}</span>
      {children}
    </a>
  );
}

const Skin = ({ name, className }) => <img src={demoImage(name)} alt="" loading="lazy" decoding="async" className={`object-contain ${className}`} />;

export default function FreePages({ theme }) {
  return (
    <>
      <div className="grid lg:grid-cols-2 gap-1.5">
        <Tile
          theme={theme}
          href="/skins"
          title="Skin Prices"
          text={`The lowest price of every skin, in every wear, on ${MARKET_COUNT} markets.`}
          className="lg:row-span-2"
        >
          <span aria-hidden="true" className="mt-6 lg:my-auto lg:pt-6 grid grid-cols-6 sm:grid-cols-9 lg:grid-cols-6 gap-1.5">
            {MARKET_LOGOS.map((id) => (
              <span key={id} className={`flex items-center justify-center h-12 lg:h-14 rounded-lg ${theme.media}`}>
                <img src={`${LOGOS}/${id}.webp`} alt="" width={30} height={30} loading="lazy" decoding="async" className="h-[30px] w-[30px] rounded-md bg-black object-contain" />
              </span>
            ))}
          </span>
        </Tile>

        <Tile theme={theme} href="/tools/pattern-checker" title="Pattern Checker" text="Paste an inspect link and see the fade or blue percentage, the float and the skin in 3D.">
          <span className="mt-5 flex items-center gap-5">
            <span className={`flex items-center justify-center w-32 h-24 shrink-0 rounded-lg ${theme.media}`}>
              <Skin name={PATTERN.name} className="w-28 h-20" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center justify-between gap-3">
                <span className={`text-[13px] ${theme.subtext}`}>Pattern #{PATTERN.seed}</span>
                <PatternChip name={PATTERN.name} seed={PATTERN.seed} />
              </span>
              <span className={`block mt-3 mb-2 text-[13px] ${theme.subtext}`}>Float {PATTERN.float}</span>
              <FloatBar name={PATTERN.name} value={PATTERN.float} theme={theme} />
            </span>
          </span>
        </Tile>

        <Tile theme={theme} href="/tools/trade-up-calculator" title="Trade Up Calculator" text="Pick your ten skins and see the odds, the floats and whether the contract pays off.">
          <span className="mt-5 flex items-center gap-3 sm:gap-5">
            <span className="flex-1 grid grid-cols-5 gap-1">
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className={`flex items-center justify-center h-[46px] rounded-md overflow-hidden ${theme.rowActive}`}>
                  <Skin name={TRADE_UP.from} className="w-full h-11 scale-[1.3] brightness-150" />
                </span>
              ))}
            </span>
            <ArrowRight size={16} aria-hidden="true" className={`shrink-0 ${theme.subtext}`} />
            <span className={`relative flex items-center justify-center w-28 sm:w-32 h-24 shrink-0 rounded-lg ${theme.media}`}>
              <Skin name={TRADE_UP.to} className="w-24 h-20" />
              <span className="absolute right-1.5 bottom-1.5 px-1.5 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-semibold tabular-nums">{TRADE_UP.chance}</span>
            </span>
          </span>
        </Tile>
      </div>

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
