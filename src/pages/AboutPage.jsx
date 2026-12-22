import React from 'react';
import { panelFrame, panelInset } from "../components/Panel";
import { LogIn, Puzzle, Download, ShieldCheck, KeyRound, HardDrive } from 'lucide-react';
import { SELL_PLATFORMS as PLATFORMS } from "../utils/platforms";

const STEPS = [
  {
    icon: LogIn,
    title: 'Sign in with Steam',
    desc: 'Steam OpenID confirms who you are. SkinROI never sees your password, and your portfolio is saved to your account.',
  },
  {
    icon: Download,
    title: 'Import your inventory',
    desc: 'Pick the skins you already own from your Steam inventory (it has to be public) and type what you paid. Float, pattern and stickers come along.',
  },
  {
    icon: Puzzle,
    title: 'Pair the extension',
    desc: 'Generate a code in your account menu and paste it into the SkinROI Chrome extension. From then on new Steam trades show up under Trades by themselves.',
  },
];

const PAGES = [
  { title: 'Portfolio', desc: 'What you hold, what it cost and what it is worth now. Each unsold skin shows its lowest YouPin and CSFloat price after fees, and Compare markets lists more markets. Update inventory finds skins that have left your Steam inventory. The Sold tab keeps every sale.' },
  { title: 'Trades',    desc: 'Steam trades picked up by the extension, as cards with float, pattern and stickers. Incoming skins get their 7-day trade hold worked out for you, and outgoing ones are matched to the exact copy you own. CSFloat trades are filled in, or added and sold automatically, at the price you paid or got.' },
  { title: 'Snipes',    desc: 'Fresh CSFloat and DMarket listings priced under YouPin, Buff163, CSFloat, DMarket and other markets. Only very liquid skins are kept; you filter by fees, return and liquidity. Needs an account.' },
  { title: 'Analytics', desc: 'Total profit, return, share of profitable sales and average per sale, plus your profit curve, portfolio value over time, a daily profit calendar you can step back through by year and month, buy and sell activity and latest sales.' },
  { title: 'Add',       desc: 'Opens from the + Add button. Log a purchase by hand, import from Steam, or record deposits and withdrawals so your cash flow adds up.' },
  { title: 'Settings',  desc: 'In the account menu: Dark or Light, display currency, YouPin and Buff163 prices in ¥, your own seller fees, hiding amounts, CSV export and import. Marketplace connections lets you link a CSFloat API key.' },
];

const TRUST = [
  {
    icon: KeyRound,
    title: 'No Steam password or Steam API key',
    desc: 'The extension reads trades with the Steam session already in your browser. Marketplace keys you choose to link are encrypted and never sent back to the browser.',
  },
  {
    icon: ShieldCheck,
    title: 'Your account only',
    desc: 'The extension refuses to sync if the Steam account in your browser differs from the one you paired.',
  },
  {
    icon: HardDrive,
    title: 'Works without an account',
    desc: 'As a guest, your portfolio stays in your browser. No tracking cookies anywhere, so there is no cookie banner.',
  },
];

const SOURCES = [
  { name: 'Steam',          use: 'Sign-in, trades and inventory, read by the extension' },
  { name: 'CSFloat',        use: 'Your trades, listings and lowest prices' },
  { name: 'DMarket',        use: 'Listings and prices for Snipes' },
  { name: 'SteamDT',        use: 'YouPin and Buff163 prices and listing counts', href: 'https://steamdt.com' },
  { name: 'CSMarketAPI',    use: 'Prices from Skinport, Waxpeer and more', href: 'https://csmarketapi.com' },
  { name: 'csgotrader.app', use: 'Buff163 prices when SteamDT has none', href: 'https://csgotrader.app' },
  { name: 'ByMykel/CSGO-API', use: 'Skin names, images and stickers', href: 'https://github.com/ByMykel/CSGO-API' },
  { name: 'ExchangeRate-API', use: 'Live currency rates', href: 'https://www.exchangerate-api.com' },
];

function SectionTitle({ theme, children, hint }) {
  return (
    <div className="mb-4">
      <h2 className={`text-base font-semibold ${theme?.text}`}>{children}</h2>
      {hint && <p className={`text-sm mt-1 ${theme?.subtext}`}>{hint}</p>}
    </div>
  );
}

export default function AboutPage({ theme }) {
  const markets = PLATFORMS.filter((p) => p.icon);
  const rule = `border-t ${theme?.panelBorder}`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-8 pt-6 md:pt-8 pb-10">
      <div className="max-w-3xl">
        {/* ── Intro ─────────────────────────────────────────────────── */}
        <header className="pb-10">
          <p className={`text-sm ${theme?.subtext}`}>About SkinROI</p>
          <h1 className={`mt-3 text-2xl sm:text-3xl font-semibold tracking-tight leading-tight ${theme?.text}`}>
            Know what your CS2 skins really return.
          </h1>
          <p className={`mt-4 text-sm sm:text-base leading-relaxed max-w-2xl ${theme?.textSecondary}`}>
            SkinROI tracks every skin you buy and sell across markets and shows your profit
            after each market's seller fee. Import what you own from Steam, and a Chrome
            extension picks up new trades, so you spend less time typing prices and more
            time trading.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <span className={`text-xs ${theme?.subtext}`}>Fees built in for</span>
            <div className="flex flex-wrap items-center gap-3">
              {markets.map((p) => (
                <span key={p.value} className="flex items-center gap-1.5" title={`${p.label} · ${p.fee} fee`}>
                  <img src={p.icon} alt="" className="h-4 w-4 rounded-sm object-contain" />
                  <span className={`text-xs ${theme?.textSecondary}`}>{p.label}</span>
                </span>
              ))}
            </div>
          </div>
        </header>

        {/* ── How it works ──────────────────────────────────────────── */}
        <section className={`${rule} py-10`}>
          <SectionTitle theme={theme} hint="From sign-in to synced trades in a few minutes.">
            How it works
          </SectionTitle>
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {STEPS.map(({ icon: Icon, title, desc }, i) => (
              <li key={title} className={`${panelFrame(theme)} flex flex-col`}>
                <div className="flex items-center justify-between min-h-[36px] px-3 pb-1.5 pt-0.5">
                  <Icon size={16} className={theme?.subtext} />
                  <span className={`text-xs tabular-nums ${theme?.subtext}`}>{String(i + 1).padStart(2, '0')}</span>
                </div>
                <div className={`flex-1 p-4 ${panelInset(theme)}`}>
                <p className={`text-sm font-medium ${theme?.text}`}>{title}</p>
                <p className={`mt-1.5 text-xs leading-relaxed ${theme?.subtext}`}>{desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Pages ─────────────────────────────────────────────────── */}
        <section className={`${rule} py-10`}>
          <SectionTitle theme={theme}>What's inside</SectionTitle>
          <dl>
            {PAGES.map(({ title, desc }, i) => (
              <div
                key={title}
                className={`grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-1 sm:gap-6 py-3 ${i > 0 ? rule : ''}`}
              >
                <dt className={`text-sm font-medium ${theme?.text}`}>{title}</dt>
                <dd className={`text-sm leading-relaxed ${theme?.subtext}`}>{desc}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ── Privacy ───────────────────────────────────────────────── */}
        <section className={`${rule} py-10`}>
          <SectionTitle theme={theme}>Privacy and security</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TRUST.map(({ icon: Icon, title, desc }) => (
              <div key={title}>
                <Icon size={16} className={theme?.subtext} />
                <p className={`mt-3 text-sm font-medium ${theme?.text}`}>{title}</p>
                <p className={`mt-1.5 text-xs leading-relaxed ${theme?.subtext}`}>{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Data sources ──────────────────────────────────────────── */}
        <section className={`${rule} py-10`}>
          <SectionTitle theme={theme} hint="Prices can lag the markets by a few minutes. Always check the listing before you buy.">
            Data sources
          </SectionTitle>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            {SOURCES.map(({ name, use, href }) => (
              <li key={name} className={`flex items-baseline justify-between gap-4 py-2.5 ${rule}`}>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className={`text-sm shrink-0 underline underline-offset-2 decoration-1 ${theme?.text}`}
                  >
                    {name}
                  </a>
                ) : (
                  <span className={`text-sm shrink-0 ${theme?.text}`}>{name}</span>
                )}
                <span className={`text-xs text-right ${theme?.subtext}`}>{use}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Footer ────────────────────────────────────────────────── */}
        <footer className={`${rule} pt-6 pb-4`}>
          <p className={`text-xs leading-relaxed max-w-xl ${theme?.subtext}`}>
            SkinROI is an independent project and is not affiliated with or endorsed by Valve
            Corporation or any of the markets listed. Counter-Strike, CS2 and Steam are trademarks
            of Valve Corporation. Nothing here is financial advice.
          </p>
          <a href="/privacy" className={`mt-3 inline-block text-xs underline underline-offset-2 decoration-1 ${theme?.textSecondary}`}>
            Privacy and cookies
          </a>
        </footer>
      </div>
    </div>
  );
}
