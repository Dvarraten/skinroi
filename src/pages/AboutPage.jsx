// About: the answers a user needs to trust the numbers. How profit is worked
// out (with a worked example per market), how old each price can be, what the
// extension does, and where the portfolio is kept. What each page is for is
// the landing page's job, not this one's. Fees come from platformFees.js, so
// an own fee from Settings shows here too; keep the "how old" column in step
// with maxAgeMs in utils/sellPrices.js and the Snipes caches.
import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import Panel from "../components/Panel";
import { SELL_PLATFORMS } from "../utils/platforms";
import { formatPlatformFee, getPlatformFee } from "../utils/platformFees";
import { formatAge, SELL_PRICE_MARKETS } from "../utils/sellPrices";
import { CONTACT_EMAIL } from "../utils/legal";
import { EXTENSION_PAGE_URL } from "../utils/extension";

const MARKETS = SELL_PLATFORMS.filter((p) => p.icon)
  .map((p) => ({ value: p.value, icon: p.icon, label: p.value === "youpin" ? "YouPin" : p.label }));
const BUY = 100;
const SELL = 120;

const usd = (n) => `$${n.toFixed(2)}`;

const PRICES = [
  { id: "youpin", what: "YouPin price on your skins", from: "SteamDT", age: "Up to 1 hour old" },
  { id: "csfloat", what: "CSFloat price on your skins", from: "CSFloat, read by the extension", age: "Up to 2 days old" },
  { id: "snipes", what: "New listings in Snipes", from: "CSFloat and DMarket", age: "Checked every few minutes" },
  { what: "Market prices Snipes compares with", from: "SteamDT, CSFloat, DMarket and CSMarketAPI", age: "Often under an hour, at most a day" },
  { id: "rates", what: "Exchange rates", from: "ExchangeRate-API", age: "Updated once a day" },
];

// The questions that come up when something is missing.
const HELP = [
  {
    q: "A trade doesn't show up under Trades",
    steps: [
      "Chrome has to be open with the extension installed, and it checks every five minutes. Open the extension and press Check now to skip the wait.",
      "The Steam account in Chrome has to be the one you signed in here with.",
      "Trades you accepted before you paired the extension are never listed. Add those with Import inventory or + Add.",
    ],
  },
  {
    q: "A skin has no price",
    steps: [
      "CSFloat prices are read by the extension, a few skins every five minutes. A big inventory takes a while the first time.",
      "YouPin prices older than an hour and CSFloat prices older than two days are hidden, not shown as if they were new.",
      "Some skins have no listing at all right now, so there is nothing to show.",
    ],
  },
  {
    q: "The Steam inventory can't be read",
    steps: [
      "Inventory has to be set to Public in Steam, under Edit profile, Privacy settings.",
      "Steam often turns our server away for a few minutes. With the extension paired, your browser's own copy is used instead.",
      "Skins under trade protection are hidden by Steam for a week, and skins in a storage unit are never shown.",
    ],
  },
];

const EXTENSION = [
  { title: "What it reads", text: "Your accepted Steam trades, your CS2 inventory, and prices on CSFloat. It checks every five minutes while Chrome is open." },
  { title: "What it never does", text: "It doesn't send, accept or cancel trades, and it doesn't see your Steam password." },
  { title: "How to stop it", text: "Press Disconnect in the account menu. Its access ends at once and your portfolio stays as it is." },
];

const DATA = [
  { title: "With Steam sign-in", text: "Your portfolio is saved to your account, so it is the same on every device." },
  { title: "Without an account", text: "Your portfolio is saved only in this browser. Clearing the browser's site data deletes it." },
  { title: "Take it with you", text: "Export every item as a spreadsheet or CSV file from Settings, whenever you like." },
];

function Section({ theme, title, intro, children }) {
  return (
    <section className="mt-12">
      <h2 className={`text-base font-semibold tracking-[-0.01em] ${theme.text}`}>{title}</h2>
      {intro && <p className={`mt-1 mb-4 max-w-[65ch] text-sm leading-relaxed ${theme.subtext}`}>{intro}</p>}
      {children}
    </section>
  );
}

function Facts({ theme, items }) {
  return (
    <dl className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-3">
      {items.map(({ title, text }) => (
        <div key={title}>
          <dt className={`text-sm font-medium ${theme.text}`}>{title}</dt>
          <dd className={`mt-1 text-sm leading-relaxed ${theme.subtext}`}>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

// When the newest price of a market was read, over all the user's skins.
function newestPrice(sellPrices, market) {
  let at = 0;
  for (const entry of Object.values(sellPrices?.prices || {})) at = Math.max(at, entry?.[market]?.at || 0);
  return at || null;
}

// The last Snipes scan (one small read, signed in only).
function useSnipesScan(enabled) {
  const [at, setAt] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    fetch("/api/snipes?meta=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (!cancelled) setAt(json?.meta?.updatedAt || null); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [enabled]);
  return at;
}

// Pick a market on the left, see what a $100 → $120 flip leaves on the right.
function ProfitExample({ theme }) {
  const [market, setMarket] = useState("csfloat");
  const picked = MARKETS.find((m) => m.value === market) || MARKETS[0];
  const fee = SELL * getPlatformFee(picked.value, undefined, SELL);
  const profit = SELL - fee - BUY;
  const lines = [
    ["Sold for", usd(SELL)],
    [`${picked.label} fee, ${formatPlatformFee(picked.value)}`, `−${usd(fee)}`],
    ["Bought for", `−${usd(BUY)}`],
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Panel theme={theme} title="Seller fee per market" bodyClassName="p-1.5">
        <div className="grid sm:grid-cols-2 gap-x-1.5">
        {MARKETS.map((m) => {
          const on = m.value === picked.value;
          return (
            <button
              key={m.value}
              type="button"
              aria-pressed={on}
              onClick={() => setMarket(m.value)}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-md text-left text-[13px] transition-colors ${on ? theme.navActive : `${theme.textSecondary} ${theme.itemHoverBg}`}`}
            >
              {/* YouPin's logo is white: flip it on Light so it shows */}
              <img src={m.icon} alt="" className="h-4 w-4 rounded-sm object-contain" />
              <span className="flex-1">{m.label}</span>
              <span data-amounts-visible className="font-mono tabular-nums">{formatPlatformFee(m.value)}</span>
            </button>
          );
        })}
        </div>
      </Panel>

      <Panel theme={theme} title={`Example: a sale on ${picked.label}`}>
        <dl className="flex-1 flex flex-col text-sm" aria-live="polite">
          {lines.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2">
              <dt className={theme.subtext}>{label}</dt>
              <dd data-amounts-visible className={`font-mono tabular-nums ${theme.text}`}>{value}</dd>
            </div>
          ))}
          <div className={`mt-auto pt-4 border-t flex items-end justify-between gap-4 ${theme.panelBorder}`}>
            <dt className={`font-medium ${theme.text}`}>Your profit</dt>
            <dd data-amounts-visible className="text-right font-mono tabular-nums text-profit">
              <span className="block text-2xl font-medium leading-none">+{usd(profit)}</span>
              <span className="block mt-1.5 text-[13px]">{((profit / BUY) * 100).toFixed(1)}% return</span>
            </dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
}

export default function AboutPage({ theme, onOpenSettings, signedIn = false, demo = false, sellPrices, ratesAt, extension }) {
  const scannedAt = useSnipesScan(signedIn);
  // The demo's prices are made up, so it only shows the general limits.
  const now = Date.now();
  const read = (at) => (at ? `Read ${formatAge(now - at)}` : null);
  const live = {
    ...(demo ? {} : Object.fromEntries(SELL_PRICE_MARKETS.map((m) => [m.id, read(newestPrice(sellPrices, m.id))]))),
    snipes: read(scannedAt),
    rates: ratesAt ? `From ${ratesAt}` : null,
  };
  const link = `underline underline-offset-[3px] decoration-1 ${theme.textSecondary} ${theme.textHover}`;

  return (
    <Page width="max-w-5xl">
      <PageHeader theme={theme} title="About SkinROI" />
      <p className={`-mt-2 max-w-[65ch] text-[15px] leading-relaxed ${theme.textSecondary}`}>
        SkinROI keeps track of the CS2 skins you buy and sell, and shows what you earned once
        the market has taken its fee. This page explains where the numbers come from.
      </p>

      <Section
        theme={theme}
        title="How profit is counted"
        intro="Profit is what you sold for, minus the market's seller fee, minus what you paid. Return is that profit as a share of what you paid. Pick a market to see the difference."
      >
        <ProfitExample theme={theme} />
        <p className={`mt-3 max-w-[65ch] text-[13px] leading-relaxed ${theme.subtext}`}>
          Fees for withdrawing money from a market are not included. If you pay a different
          seller fee, <button type="button" onClick={onOpenSettings} className={link}>set your own in Settings</button>.
        </p>
      </Section>

      <Section
        theme={theme}
        title="How fresh the prices are"
        intro="Prices are the lowest listing on each market, and they can be older than what the market shows right now. Check the listing before you buy or sell."
      >
        <Panel theme={theme} bodyClassName="px-4 py-1">
          <ul>
            {PRICES.map(({ id, what, from, age }, i) => (
              <li key={what} className={`grid gap-x-6 gap-y-0.5 py-3 text-sm md:grid-cols-[1.1fr_1.3fr_1fr] ${i ? `border-t ${theme.panelBorder}` : ""}`}>
                <span className={`font-medium ${theme.text}`}>{what}</span>
                <span className={theme.subtext}>{from}</span>
                <span className={`md:text-right ${theme.textSecondary}`}>
                  {live[id] || age}
                  {live[id] && <span className={`block text-xs ${theme.subtext}`}>{age}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </Section>

      <Section theme={theme} title="The Chrome extension">
        <Facts theme={theme} items={EXTENSION} />
        <p className={`mt-4 text-sm ${theme.textSecondary}`}>
          <a href={EXTENSION_PAGE_URL} target="_blank" rel="noreferrer" className={link}>Get it from the Chrome Web Store</a>. It works in Chrome and Edge.
        </p>
        {signedIn && extension && (
          <p className={`mt-1 text-sm ${theme.textSecondary}`}>
            {!extension.connected ? "Yours is not paired yet. Pair it from the account menu."
              : extension.lastSeen ? `Yours was last seen ${formatAge(now - extension.lastSeen)}.` : "Yours is paired but has not checked in yet."}
          </p>
        )}
      </Section>

      <Section theme={theme} title="If something is missing">
        <Panel theme={theme} bodyClassName="px-4 py-1" className="mt-4">
          {HELP.map(({ q, steps }, i) => (
            <details key={q} className={`group ${i ? `border-t ${theme.panelBorder}` : ""}`}>
              <summary className={`flex items-center justify-between gap-4 py-3 text-sm font-medium cursor-pointer list-none [&::-webkit-details-marker]:hidden ${theme.text}`}>
                {q}
                <ChevronDown size={15} className={`shrink-0 transition-transform group-open:rotate-180 ${theme.subtext}`} />
              </summary>
              <ul className={`pb-4 pl-4 max-w-[70ch] list-disc space-y-1.5 text-sm leading-relaxed ${theme.subtext}`}>
                {steps.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </details>
          ))}
        </Panel>
      </Section>

      <Section theme={theme} title="Where your portfolio is saved">
        <Facts theme={theme} items={DATA} />
      </Section>

      <footer className={`mt-12 pt-6 border-t text-[13px] leading-relaxed ${theme.panelBorder} ${theme.subtext}`}>
        <p>
          Questions or something that looks wrong? Write to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className={link}>{CONTACT_EMAIL}</a>. What we store
          about you is described in <a href="/privacy" className={link}>Privacy and cookies</a>.
        </p>
        <p className="mt-3 max-w-[75ch]">
          SkinROI is an independent project, not affiliated with Valve, Steam or any of the
          markets. Skin names and images come from{" "}
          <a href="https://github.com/ByMykel/CSGO-API" target="_blank" rel="noreferrer" className={link}>ByMykel/CSGO-API</a>.
          Nothing here is financial advice.
        </p>
      </footer>
    </Page>
  );
}
