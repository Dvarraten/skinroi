// Landing page for logged-out visitors: a guided tour of the working app
// (Snipes, Portfolio, Trades, Analytics), how trades get in, the markets
// priced, and the ways in (Steam sign-in, demo, guest). Screenshots in
// public/landing/ come from the demo: `npm run landing:shots` (Dark and
// Light sets).
import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import steamLogo from "../assets/platforms/steam.png";
import csfloatLogo from "../assets/platforms/csfloat.webp";
import youpinLogo from "../assets/platforms/youpin.webp";
import buffLogo from "../assets/platforms/buff163.webp";
import dmarketLogo from "../assets/platforms/dmarket.webp";
import Logo from "../components/Logo";
import { panelFrame, panelInset } from "../components/Panel";
import { logoClass } from "../components/PlatformBadge";

const SHOTS = `${process.env.PUBLIC_URL || ""}/landing`;
const TOUR_MS = 7000;

const CHAPTERS = [
  {
    id: "import",
    title: "Import",
    line: "Your inventory in one go",
    text: "Pick the skins in your Steam inventory, filter by knives, gloves or rifles, type what you paid, and add them all at once.",
    crop: [240, 810],
    alt: "Import inventory page: Steam inventory items as cards with a price field, some selected",
  },
  {
    id: "snipes",
    title: "Snipes",
    line: "Deals under market price",
    text: "New CSFloat and DMarket listings are checked against YouPin, Buff163 and CSFloat every few minutes. Only liquid items, with the profit after fees.",
    crop: [250, 810],
    alt: "Snipes page: a list of deals with buy price, best sell market, profit after fees and liquidity",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    line: "What your skins are worth now",
    text: "Everything you hold, what you paid, and the lowest YouPin and CSFloat price next to it, with each market's fee taken off.",
    crop: [240, 720],
    alt: "Portfolio page: holding value, profit curve and item cards with sell prices",
  },
  {
    id: "trades",
    title: "Trades",
    line: "Trades that add themselves",
    text: "The SkinROI Sync extension picks up accepted Steam trades with float, pattern and stickers. Add a purchase or mark a sale in one click.",
    crop: [250, 810],
    alt: "Trades page: incoming Steam trades as cards with float, seed and a price field",
  },
  {
    id: "analytics",
    title: "Analytics",
    line: "Profit you can check",
    text: "Your profit curve, inventory value over time and every sale with its return, all after fees.",
    crop: [240, 760],
    alt: "Analytics page: profit curve, figures, daily heatmap and latest sales",
  },
];

const STEPS = [
  { title: "Add the extension", text: "SkinROI Sync runs in Chrome next to your Steam session. No API key, no password." },
  { title: "Pair it once", text: "Generate a code in your account menu and paste it into the extension." },
  { title: "Trades arrive", text: "Every accepted trade shows up under Trades, ready to add or mark as sold." },
];

const MARKETS = [
  { name: "CSFloat", logo: csfloatLogo },
  { name: "YouPin", logo: youpinLogo },
  { name: "Buff163", logo: buffLogo },
  { name: "DMarket", logo: dmarketLogo },
];

// No price is decided yet: everything is free while in beta.
const PLAN_POINTS = [
  "Portfolio tracking with fees and ROI",
  "Real-time Snipes across four markets",
  "Trade sync with the browser extension",
  "One-click Steam inventory import",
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
        className="grid grid-cols-4 lg:grid-cols-1 lg:content-start gap-1 p-0.5 lg:p-1.5">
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
              className={`relative overflow-hidden text-left rounded-lg px-2.5 lg:px-3.5 py-2 lg:py-3 transition-colors ${on ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}`}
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
            (224 px) so the page itself reads larger. Phones crop tighter, to
            each chapter's `crop` ([left, width] in shot pixels). */}
        <div className="relative overflow-hidden aspect-[4/3] sm:aspect-[1216/820]">
          {CHAPTERS.map((c, i) => {
            const on = i === active;
            return (
              <img
                key={c.id + suffix}
                src={`${SHOTS}/${c.id}${suffix}.webp`}
                alt={on ? c.alt : ""}
                aria-hidden={!on}
                width={1440}
                height={820}
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                className="tour-shot absolute top-0 left-[var(--crop-left)] w-[var(--crop-width)] sm:left-[-18.42%] sm:w-[118.42%] max-w-none h-auto"
                style={{ "--crop-left": `${(-c.crop[0] / c.crop[1]) * 100}%`, "--crop-width": `${(1440 / c.crop[1]) * 100}%`, opacity: on ? 1 : 0, filter: on ? "none" : "blur(6px)", scale: on ? "1" : "1.01" }}
              />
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

export default function LandingPage({ theme, isDark = true, onLogin, onDemo, onGuest }) {
  const primary = `inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-lg text-sm font-medium transition-colors ${theme.primary}`;
  const secondary = `inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg text-sm font-medium ${theme.card} ${theme.text} ${theme.itemHoverBg} transition-colors`;
  const steam = (size) => <img src={steamLogo} alt="" className={`${size} ${theme.iconOnPrimary}`} />;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <header>
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center">
          <Logo theme={theme} />
          <div className="ml-auto flex items-center gap-5">
            <button onClick={onDemo} className={`text-[13px] font-medium ${theme.subtext} ${theme.textHover} transition-colors`}>
              Demo
            </button>
            <button onClick={onLogin} className={`flex items-center gap-1.5 text-[13px] font-medium ${theme.text} hover:opacity-80 transition-opacity`}>
              <img src={steamLogo} alt="" className={`h-3.5 w-3.5 ${theme.iconOnSurface}`} /> Sign in
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 md:px-8">
        {/* Hero: the claim and the two ways in on one row, the tour below it */}
        <section className="max-w-7xl mx-auto pt-8 md:pt-12" aria-labelledby="landing-title">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-6 lg:gap-12 lg:items-end">
            <div>
              <h1 id="landing-title" className={`text-[2.5rem] md:text-[3.5rem] xl:text-6xl font-semibold tracking-[-0.035em] leading-[1.04] ${theme.text}`} style={{ textWrap: "balance" }}>
                Track your CS2 skin profit,<br className="hidden md:block" /> without the spreadsheet.
              </h1>
              <p className={`mt-5 max-w-[56ch] text-[15px] leading-relaxed ${theme.subtext}`}>
                Import your Steam inventory in one go. After that, trades add themselves, fees are deducted, and Snipes finds the cheapest skins under market price.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <div className="flex flex-wrap gap-2.5">
                <button onClick={onLogin} className={primary}>
                  {steam("h-5 w-5")} Sign in with Steam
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
            <Tour theme={theme} isDark={isDark} />
          </div>
        </section>

        {/* How trades get in */}
        <section className="max-w-7xl mx-auto pt-24 md:pt-32" aria-labelledby="landing-sync">
          <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-6 lg:gap-12">
            <div>
              <h2 id="landing-sync" className={`text-2xl md:text-3xl font-semibold tracking-[-0.025em] leading-tight ${theme.text}`} style={{ textWrap: "balance" }}>
                No typing in trades
              </h2>
              <p className={`mt-3 text-sm leading-relaxed ${theme.subtext}`}>
                Steam sign-in only shares your public profile. The extension reads your trades from your own browser.
              </p>
            </div>
            <ol className="grid sm:grid-cols-3 gap-x-10 gap-y-8">
              {STEPS.map(({ title, text }, i) => (
                <li key={title} className="min-w-0 flex gap-4 sm:block">
                  <span aria-hidden className={`shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-[13px] tabular-nums ${theme.card} ${theme.text}`}>
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                  <h3 className={`sm:mt-4 text-[15px] font-semibold tracking-[-0.01em] ${theme.text}`}>{title}</h3>
                  <p className={`mt-1.5 text-sm leading-relaxed ${theme.subtext}`}>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Markets priced */}
        <section className="max-w-7xl mx-auto pt-24 md:pt-28" aria-labelledby="landing-markets">
          <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-6 lg:gap-12 lg:items-center">
            <h2 id="landing-markets" className={`text-2xl md:text-3xl font-semibold tracking-[-0.025em] leading-tight ${theme.text}`} style={{ textWrap: "balance" }}>
              Priced where you trade
            </h2>
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {MARKETS.map((m) => (
                <li key={m.name} className={`flex items-center gap-3 h-14 px-4 rounded-xl ${theme.card}`}>
                  <img src={m.logo} alt="" className={`h-6 w-6 rounded-md object-contain ${logoClass(m.logo)}`} />
                  <span className={`text-sm font-medium ${theme.textSecondary}`}>{m.name}</span>
                </li>
              ))}
            </ul>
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
                    {steam("h-5 w-5")} Sign in with Steam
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
          <a href="/privacy" className={theme.textHover}>Privacy and cookies</a>
          <button onClick={onDemo} className={`ml-auto ${theme.textHover}`}>Try the demo</button>
        </div>
      </footer>
    </div>
  );
}
