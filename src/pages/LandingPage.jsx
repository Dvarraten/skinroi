// Landing page for logged-out visitors: an animation of how it works, a guided
// tour of the working app (Import, Trades, Portfolio, Sold, Analytics, Snipes), the public
// price pages and tools, and the ways in (Steam sign-in, demo, guest). Screenshots in
// public/landing/ come from the demo: `npm run landing:shots` (Dark and
// Light sets).
import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Moon, Sun } from "lucide-react";
import SteamIcon from "../components/SteamIcon";
import Logo from "../components/Logo";
import { EXTENSION_STORES } from "../shared/extensionStores";
import { panelFrame, panelInset } from "../components/Panel";
import FlowAnimation from "../components/flow/FlowAnimation";
import FreePages, { MARKET_COUNT } from "../components/FreePages";

const SHOTS = `${process.env.PUBLIC_URL || ""}/landing`;
const TOUR_MS = 7000;

const CHAPTERS = [
  {
    id: "import",
    title: "Import",
    line: "Start with the skins you own",
    text: "Bring in your whole Steam inventory at once, or pick the skins you want to track, and enter what you paid. Link CSFloat to fill in the price of skins you bought there.",
    alt: "Import Inventory page: Steam inventory items as cards with a price field, all selected",
  },
  {
    id: "trades",
    title: "Trades",
    line: "Your Steam trades, ready to add",
    text: "The browser extension finds your accepted Steam trades. Check the price, then add the skin to your portfolio or mark it as sold.",
    alt: "Trades page: incoming Steam trades as cards with float, seed and a price field",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    line: "See what your skins are worth",
    text: `See what each skin would make you if you sold it now on YouPin or CSFloat, or open it to compare ${MARKET_COUNT} markets.`,
    alt: "Portfolio page: holding value, profit curve and item cards with sell prices",
  },
  {
    id: "sold",
    title: "Sold",
    line: "What every sale made you",
    text: "Each sale keeps what you paid, what you sold for and your profit after fees. Export all of it as a spreadsheet whenever you like.",
    alt: "Sold tab: sold skins as cards with buy price, sale price, profit and return",
  },
  {
    id: "analytics",
    title: "Analytics",
    line: "Follow your profit over time",
    text: "See how much you have made, which days went well and what you earned on each sale. Fees are already deducted.",
    alt: "Analytics page: profit curve, figures, daily heatmap and latest sales",
  },
  {
    id: "snipes",
    title: "Snipes",
    line: "Find skins to resell for profit",
    text: "See skins listed for less than they sell for on other markets. Each deal shows where to buy, where to sell and your profit after fees.",
    alt: "Snipes page: a list of deals with buy price, best sell market, profit after fees and liquidity",
  },
];

// No price is decided yet: everything is free while in beta.
const PLAN_POINTS = [
  "Your whole Steam inventory, imported at once",
  "Steam trades picked up by the browser extension",
  "Profit and ROI on every skin you sell",
  "Snipes: skins listed under market price",
  `Prices compared on ${MARKET_COUNT} markets`,
  "A public page to show off your skins",
  "Export to Google Sheets, Excel or CSV",
];

const HEADER_LINKS = [
  { href: "/skins", label: "Skin Prices" },
  { href: "/tools/pattern-checker", label: "Pattern Checker" },
  { href: "/tools/trade-up-calculator", label: "Trade Up Calculator" },
];

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The tour: chapters on the left (a row of tabs on phones), the chapter's
// screenshot on the right. Moves on by itself until the visitor picks a
// chapter; pauses on hover, focus, or when scrolled out of view.
function Tour({ theme, isDark }) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(() => !prefersReducedMotion());
  const [hold, setHold] = useState(false);
  const [visible, setVisible] = useState(true);
  const rootRef = useRef(null);
  const tabRefs = useRef([]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const pick = (i, focus = false) => {
    setActive(i);
    setAuto(false);
    if (focus) tabRefs.current[i]?.focus();
  };
  const next = () => setActive((i) => (i + 1) % CHAPTERS.length);

  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) {
      e.preventDefault();
      pick((active + step + CHAPTERS.length) % CHAPTERS.length, true);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      pick(e.key === "Home" ? 0 : CHAPTERS.length - 1, true);
    }
  };

  const paused = hold || !visible;
  const suffix = isDark ? "" : "-light";
  const chapter = CHAPTERS[active];

  return (
    <div
      ref={rootRef}
      className={`${panelFrame(theme)} grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-1.5`}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); }}
    >
      <div role="tablist" aria-label="Pages in SkinROI" aria-orientation="vertical" onKeyDown={onKeyDown}
        className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-1 lg:content-start gap-1 p-0.5 lg:p-1.5">
        {CHAPTERS.map((c, i) => {
          const on = i === active;
          return (
            <button
              key={c.id}
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              id={`tour-tab-${c.id}`}
              aria-selected={on}
              aria-controls="tour-panel"
              tabIndex={on ? 0 : -1}
              onClick={() => pick(i)}
              className={`relative overflow-hidden text-left rounded-lg px-1 sm:px-2.5 lg:px-3.5 py-2 lg:py-3 transition-colors ${on ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}`}
            >
              <span className="block text-[13px] lg:text-sm font-semibold tracking-[-0.01em] text-center lg:text-left">{c.title}</span>
              <span className={`hidden lg:block text-[13px] mt-0.5 ${on ? theme.textSecondary : theme.subtext}`}>{c.line}</span>
              {on && (
                <span className={`hidden lg:block text-[13px] leading-relaxed mt-2.5 ${theme.subtext}`}>{c.text}</span>
              )}
              {on && auto && (
                <span aria-hidden className="absolute left-0 right-0 bottom-0 h-px bg-current opacity-40 lg:mx-3.5 lg:mb-2">
                  <span
                    key={active}
                    className="tour-progress block h-full bg-current"
                    style={{ "--tour-ms": `${TOUR_MS}ms`, animationPlayState: paused ? "paused" : "running" }}
                    onAnimationEnd={next}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div id="tour-panel" role="tabpanel" aria-labelledby={`tour-tab-${chapter.id}`} className={`${panelInset(theme)} overflow-hidden`}>
        {/* The shots are the whole app at 1440 px; the crop drops its sidebar
            (224 px) so the page itself reads larger. Phones get their own
            shots of the app on a phone (390x600). */}
        <div className="relative overflow-hidden aspect-[390/600] sm:aspect-[1216/820]">
          {CHAPTERS.map((c, i) => {
            const on = i === active;
            return (
              <picture key={c.id + suffix}>
              <source media="(max-width: 639px)" srcSet={`${SHOTS}/${c.id}-phone${suffix}.webp`} width={390} height={600} />
              <img
                src={`${SHOTS}/${c.id}${suffix}.webp`}
                alt={on ? c.alt : ""}
                aria-hidden={!on}
                width={1440}
                height={820}
                loading="lazy"
                decoding="async"
                className="tour-shot absolute top-0 left-0 w-full sm:left-[-18.42%] sm:w-[118.42%] max-w-none h-auto"
                style={{ opacity: on ? 1 : 0, filter: on ? "none" : "blur(6px)", scale: on ? "1" : "1.01" }}
              />
              </picture>
            );
          })}
        </div>
      </div>

      <p className={`lg:hidden px-2 pt-1.5 pb-2 text-[13px] leading-relaxed ${theme.subtext}`} aria-live={auto ? "off" : "polite"}>
        <span className={`font-semibold ${theme.text}`}>{chapter.line}.</span> {chapter.text}
      </p>
    </div>
  );
}

export default function LandingPage({ theme, isDark = true, onToggleTheme, onLogin, onDemo, onGuest }) {
  const primary = `inline-flex items-center justify-center gap-2.5 h-11 px-5 sq-clip rounded-btn text-sm font-medium transition-colors ${theme.primary}`;
  const secondary = `inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg text-sm font-medium ${theme.card} ${theme.text} ${theme.itemHoverBg} transition-colors`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <header className="px-4 md:px-8">
        <div className="max-w-7xl mx-auto h-16 flex items-center">
          <Logo theme={theme} />
          <div className="ml-auto flex items-center gap-5">
            {HEADER_LINKS.map(({ href, label }) => (
              <a key={href} href={href} className={`hidden md:block text-[13px] font-medium ${theme.subtext} ${theme.textHover} transition-colors`}>{label}</a>
            ))}
            <button onClick={onDemo} className={`text-[13px] font-medium ${theme.subtext} ${theme.textHover} transition-colors`}>
              Demo
            </button>
            <button
              onClick={onToggleTheme}
              title={isDark ? "Switch to light" : "Switch to dark"}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className={`-mx-2 p-2 rounded-lg ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg} transition-colors`}
            >
              {isDark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
            </button>
            <button onClick={onLogin} className={`flex items-center gap-1.5 text-[13px] font-medium ${theme.text} hover:opacity-80 transition-opacity`}>
              <SteamIcon className="h-3.5 w-3.5" /> Sign in
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 md:px-8">
        {/* Hero: the claim and the two ways in on one row, then how it works,
            from sign-in to profit, as an animation */}
        <section className="max-w-7xl mx-auto pt-8 md:pt-12" aria-labelledby="landing-title">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-6 lg:gap-12 lg:items-end">
            <div>
              <h1 id="landing-title" className={`text-[2.5rem] md:text-[3.5rem] xl:text-6xl font-semibold tracking-[-0.035em] leading-[1.04] ${theme.text}`} style={{ textWrap: "balance" }}>
                You trade.<br /> It keeps track.
              </h1>
              <p className={`mt-5 max-w-[56ch] text-[15px] leading-relaxed ${theme.subtext}`}>
                SkinROI is a portfolio for your CS2 skins. It picks up your Steam trades, works out your profit on every sale and finds skins listed under market price.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <div className="flex flex-wrap gap-2.5">
                <button onClick={onLogin} className={primary}>
                  <SteamIcon className="h-5 w-5" /> Sign in with Steam
                </button>
                <button onClick={onDemo} className={secondary}>
                  Try the demo <ArrowRight size={15} />
                </button>
              </div>
              <p className={`text-xs ${theme.subtext}`}>
                Free during the beta.{" "}
                <button onClick={onGuest} className={`underline underline-offset-[3px] decoration-current/40 ${theme.textHover}`}>
                  Continue without an account
                </button>
              </p>
            </div>
          </div>

          <div className="mt-8 md:mt-10">
            <FlowAnimation theme={theme} />
          </div>
        </section>

        {/* The pages themselves */}
        <section className="max-w-7xl mx-auto pt-24 md:pt-32" aria-labelledby="landing-tour">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 lg:gap-12">
            <h2 id="landing-tour" className={`text-2xl md:text-3xl font-semibold tracking-[-0.025em] leading-tight ${theme.text}`} style={{ textWrap: "balance" }}>
              Your trades, logged in a click
            </h2>
            <p className={`max-w-[52ch] text-sm leading-relaxed ${theme.subtext}`}>
              The extension for{" "}
              <a href={EXTENSION_STORES.chrome.url} target="_blank" rel="noreferrer" className={`underline underline-offset-[3px] ${theme.textHover}`}>Chrome</a>{" "}
              and{" "}
              <a href={EXTENSION_STORES.firefox.url} target="_blank" rel="noreferrer" className={`underline underline-offset-[3px] ${theme.textHover}`}>Firefox</a>{" "}
              finds your accepted Steam trades. Link CSFloat, and what you buy and sell there can log itself.
            </p>
          </div>
          <div className="mt-6 md:mt-8">
            <Tour theme={theme} isDark={isDark} />
          </div>
        </section>

        {/* The public pages: prices and tools, open to everyone */}
        <section className="max-w-7xl mx-auto pt-24 md:pt-32" aria-labelledby="landing-free">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 lg:gap-12">
            <h2 id="landing-free" className={`text-2xl md:text-3xl font-semibold tracking-[-0.025em] leading-tight ${theme.text}`} style={{ textWrap: "balance" }}>
              Check a skin before you buy it
            </h2>
            <p className={`max-w-[52ch] text-sm leading-relaxed ${theme.subtext}`}>
              Prices and tools for every CS2 skin. No account needed.
            </p>
          </div>
          <div className="mt-6 md:mt-8">
            <FreePages theme={theme} />
          </div>
        </section>

        {/* Pricing and the close */}
        <section className="max-w-7xl mx-auto pt-24 md:pt-32 pb-24 md:pb-32" aria-labelledby="landing-pricing">
          <div className={`${panelFrame(theme)}`}>
            <div className={`${panelInset(theme)} grid md:grid-cols-2 gap-10 p-6 md:p-10`}>
              <div className="flex flex-col">
                <h2 id="landing-pricing" className={`text-2xl md:text-3xl font-semibold tracking-[-0.025em] ${theme.text}`} style={{ textWrap: "balance" }}>
                  Free while in beta
                </h2>
                <p className={`mt-6 font-mono font-medium leading-none text-6xl tabular-nums ${theme.text}`}>$0</p>
                <p className={`mt-3 text-sm max-w-sm ${theme.subtext}`}>
                  Every feature. Paid plans may come later; beta users hear first, and nothing is charged without asking.
                </p>
                <div className="mt-8 md:mt-auto pt-0 md:pt-8 flex flex-wrap gap-2.5">
                  <button onClick={onLogin} className={primary}>
                    <SteamIcon className="h-5 w-5" /> Sign in with Steam
                  </button>
                  <button onClick={onDemo} className={secondary}>
                    Try the demo <ArrowRight size={15} />
                  </button>
                </div>
              </div>
              <ul>
                {PLAN_POINTS.map((p, i) => (
                  <li key={p} className={`flex items-center gap-3 py-3.5 text-sm ${i ? `border-t ${theme.panelBorder}` : ""} ${theme.textSecondary}`}>
                    <Check size={15} className={`shrink-0 ${theme.subtext}`} /> {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className={`px-4 md:px-8 py-8 border-t ${theme.panelBorder}`}>
        <div className={`max-w-7xl mx-auto flex flex-wrap gap-x-6 gap-y-2 text-xs ${theme.subtext}`}>
          <span>© {new Date().getFullYear()} SkinROI</span>
          <span>Not affiliated with Valve, Steam or any marketplace.</span>
          <a href="/skins" className={theme.textHover}>Skin Prices</a>
          <a href="/markets" className={theme.textHover}>Marketplaces</a>
          <a href="/privacy" className={theme.textHover}>Privacy and Cookies</a>
          <a href={EXTENSION_STORES.chrome.url} target="_blank" rel="noreferrer" className={theme.textHover}>Chrome extension</a>
          <a href={EXTENSION_STORES.firefox.url} target="_blank" rel="noreferrer" className={theme.textHover}>Firefox extension</a>
          <button onClick={onDemo} className={`ml-auto ${theme.textHover}`}>Try the demo</button>
        </div>
      </footer>
    </div>
  );
}
