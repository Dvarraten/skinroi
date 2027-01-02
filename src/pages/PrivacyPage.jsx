// Privacy and cookie policy, served at /privacy (and /cookies) on its own so
// logged-out visitors and the Chrome Web Store listing can link to it.
// Keep it in step with what the code does: if you add a cookie, a tracker or
// a new service that sees user data, update this page.
import React from "react";
import { ArrowLeft } from "lucide-react";
import Logo from "../components/Logo";
import { LEGAL_NAME, CONTACT_EMAIL, POLICY_UPDATED } from "../utils/legal";

const STORAGE = [
  { name: "cs2-session", kind: "Cookie", why: "Keeps you signed in. Holds your Steam ID with a signature, nothing else.", lasts: "30 days or until you sign out" },
  { name: "cs2-theme, skinroi-currency, skinroi-settings, sort, view and filter settings", kind: "Local storage", why: "Remembers your choices (Dark or Light, currency, sorting, Snipes filters, the Settings page).", lasts: "Until you clear site data" },
  { name: "skinroi-signed-in", kind: "Local storage", why: "Says that someone is signed in (not who), so your portfolio can start loading at once.", lasts: "Until you sign out" },
  { name: "skinroi-account", kind: "Local storage", why: "Your Steam name and the address of your picture, so the menu can show them on every page. Stays in your browser.", lasts: "Until you sign out" },
  { name: "skinroi-menu-scroll", kind: "Session storage", why: "How far the menu was scrolled.", lasts: "Until you close the tab" },
  { name: "cs2-trading-items", kind: "Local storage", why: "Your portfolio when you use SkinROI as a guest, without an account.", lasts: "Until you clear site data" },
  { name: "cs2-auth-dismissed, onboarding and save stamps", kind: "Local storage", why: "Remembers that you chose guest mode, closed the checklist, or when the app last saved.", lasts: "Until you clear site data" },
  { name: "skinroi-trades-recent, skinroi-import-dismissed", kind: "Local storage", why: "The Recent activity list on Trades, and the Steam items you chose to hide on Import Inventory (by item id).", lasts: "Until you clear site data" },
  { name: "skinroi-pictures", kind: "IndexedDB and local storage", why: "The pictures you created of your items, so they show on your portfolio without being made again. Stays in your browser.", lasts: "Until you go back to the standard picture, delete your account or clear site data" },
  { name: "cs2-login-state", kind: "Cookie", why: "Set only while you sign in with Steam. Stops forged sign-ins and holds a label for the kind of site that sent you (for example \"reddit\"), so a new account can be counted per source, and the page you were on, so you come back to it.", lasts: "10 minutes" },
  { name: "skinroi-demo", kind: "Session storage", why: "Keeps the demo, and its Recent activity list, during this tab.", lasts: "Until you close the tab" },
];

const SERVICES = [
  { name: "Vercel", role: "Hosts the site and runs the server. Keeps short-lived request logs (including IP address) for security and debugging. Vercel Web Analytics counts page views without cookies: page address, referring site, campaign tags, country, browser and device type, with visitors told apart by a hash that is reset every day.", where: "USA / EU" },
  { name: "Upstash", role: "Database for accounts, portfolios, the extension link and the aggregate statistics.", where: "USA / EU" },
  { name: "Steam (Valve)", role: "Sign-in through Steam OpenID, your public profile name and avatar, skin images, and the public inventory when you import it.", where: "USA" },
  { name: "CSFloat and other marketplaces", role: "Only if you connect an API key or use the extension: your trades and prices are read from them on your behalf.", where: "Varies" },
  { name: "CSMarketAPI", role: "Only when you open Compare markets: our server asks it for that item's prices by item name. Nothing about you is sent.", where: "Germany" },
  { name: "open.er-api.com", role: "Currency rates. Your browser fetches them directly, so the service sees your IP address.", where: "Varies" },
  { name: "skins.cstema.lt", role: "Only when you check an item in the pattern checker, start the 3D view on the landing page or the page of a skin, sticker, charm or agent, or create a picture of an item in your portfolio: your browser loads its 3D view, which gets the item data from the inspect link you pasted, the item you described or the one you want a picture of (the item's details and Steam item ID), or the item, float or pattern you picked, and sees your IP address. The view loads fonts from Google, which then sees your IP address too. It counts visits with Cloudflare Web Analytics, without cookies.", where: "Varies" },
  { name: "Sentry", role: "Error reports, only when turned on. Sent without IP address or cookies.", where: "USA / EU" },
];

function H2({ theme, children }) {
  return <h2 className={`mt-10 mb-3 text-base font-semibold ${theme.text}`}>{children}</h2>;
}

function P({ theme, children }) {
  return <p className={`mt-3 text-sm leading-relaxed ${theme.textSecondary}`}>{children}</p>;
}

function Li({ theme, children }) {
  return <li className={`text-sm leading-relaxed ${theme.textSecondary}`}>{children}</li>;
}

export default function PrivacyPage({ theme }) {
  const contact = CONTACT_EMAIL
    ? <a href={`mailto:${CONTACT_EMAIL}`} className={`underline underline-offset-2 ${theme.text}`}>{CONTACT_EMAIL}</a>
    : <span className={theme.text}>the contact address on this page</span>;
  const rule = `border-t ${theme.panelBorder}`;

  return (
    <div className={`min-h-[100dvh] ${theme.bg} ${theme.text}`}>
      <header className={`px-4 md:px-6 h-14 flex items-center justify-between border-b ${theme.panelBorder}`}>
        <a href="/" className="flex items-center" aria-label="SkinROI home"><Logo theme={theme} size={24} /></a>
        <a href="/" className={`inline-flex items-center gap-1.5 text-[13px] ${theme.subtext} ${theme.textHover}`}>
          <ArrowLeft size={14} /> Back to SkinROI
        </a>
      </header>

      <main className="px-4 md:px-6 py-10">
        <article className="max-w-2xl mx-auto">
          <p className={`text-sm ${theme.subtext}`}>Last updated {POLICY_UPDATED}</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">Privacy and Cookies</h1>
          <P theme={theme}>
            SkinROI collects as little as it can. There are no ads, no tracking cookies and no
            advertising or cross-site trackers, which is why you don't see a cookie banner. This
            page explains what is stored, why, and what you can ask for.
          </P>

          <H2 theme={theme}>Who is responsible</H2>
          <P theme={theme}>
            SkinROI is run by {LEGAL_NAME || "an independent developer"} in Sweden, who is the data controller under the EU General
            Data Protection Regulation (GDPR). Questions and requests: {contact}.
          </P>

          <H2 theme={theme}>What we store when you sign in</H2>
          <ul className="mt-3 space-y-2 list-disc pl-5">
            <Li theme={theme}><b className={theme.text}>Your Steam ID</b>, plus the public display name and avatar Steam shows (refreshed when you visit, at most every 24 hours, and read again for our own list of accounts when the saved copy has expired). We never see your Steam password.</Li>
            <Li theme={theme}><b className={theme.text}>Your portfolio</b>: the items, prices, dates, notes, deposits and withdrawals you add, and daily snapshots of its value.</Li>
            <Li theme={theme}><b className={theme.text}>Your settings</b>: currency, your own seller fees, the balance you set and the choices about trades and selling, so every device has the same.</Li>
            <Li theme={theme}><b className={theme.text}>Trades from the extension</b>, if you pair it: accepted Steam trades (trade id, items, float, paint seed, stickers) waiting for you on the Trades page, and lowest-price lookups for items you own.</Li>
            <Li theme={theme}><b className={theme.text}>Marketplace API keys</b>, if you connect one. They are encrypted (AES-256-GCM), tied to your Steam ID and never sent back to the browser.</Li>
            <Li theme={theme}><b className={theme.text}>Your public collection</b>, only if you publish one: its address and the items you picked. Anyone with the link sees those items' name, picture, float, pattern and stickers, and your Steam name and picture if you turn that on. Never prices, dates, notes or your Steam ID. Take it down at any time under Public Collection.</Li>
          </ul>
          <P theme={theme}>
            We use this to run the service you signed up for (GDPR article 6(1)(b)). As a guest,
            your portfolio stays in your own browser and never reaches our server.
          </P>

          <H2 theme={theme}>Visitor statistics</H2>
          <P theme={theme}>
            To see how many people visit, we count visits on our own server, without cookies and
            without storing anything in your browser. For each visit the server makes a one-way
            hash of your IP address and browser version together with a secret that changes every
            day and is never saved, and adds it to a daily counter. The hash can't be turned back
            into an IP address, and visits on different days can't be linked. We also count the
            country (from the IP address, which is then discarded), phone or desktop, and which
            kind of site sent you (for example X, Reddit or Google, or the utm_source and
            utm_campaign tags in the link you clicked). When you create an account, the same kind
            of label is added to a daily count of new accounts per source; it is not stored with
            your account. For new accounts we keep the time the account was made and the last
            day it was used, for 60 days, to see how many come back and how many add items. For visitors who
            aren't signed in only daily totals are kept:
            the totals for up to 400 days, the anonymous daily counters for 100 days. We count
            this under our legitimate interest in knowing whether the site is used
            (article 6(1)(f)).
          </P>
          <P theme={theme}>
            When you are signed in we also count, for your account, how many visits you make, when
            the last one was and which pages of SkinROI you open. We can see this in a list of the
            accounts that have signed in, with your Steam ID, public name and avatar, whether the
            extension is connected, since when, and when it was last active, how many items you have added,
            imported and sold, how many deposits and withdrawals you have recorded, and whether you
            have linked a marketplace or published a collection. The list has no item names, prices
            or amounts. We use it to understand what people need help with and what to improve
            (legitimate interest, article 6(1)(f)). The visit and page counts are deleted 180 days
            after your last visit, and you can object to them by writing to {contact}.
          </P>
          <P theme={theme}>
            We also use Vercel Web Analytics, run by our host. It works without cookies and
            without storing anything in your browser, and shows us page views, referring sites,
            campaign tags, countries and device types in aggregate. Vercel tells visitors apart
            with a hash of the request that is discarded after 24 hours, so it can't follow you
            across days or across other sites.
          </P>

          <H2 theme={theme} >Cookies and browser storage</H2>
          <P theme={theme}>
            SkinROI sets cookies only when you sign in: one while the Steam sign-in runs and one
            that keeps you signed in. The rest is stored in your browser
            to remember your own choices. All of it is needed for something you asked for, so
            under the Swedish Electronic Communications Act (LEK) and the ePrivacy Directive no
            consent is required. Our own fonts are served from our own site, not from Google.
          </P>
          <div className={`mt-4 border rounded-xl overflow-hidden ${theme.cardBorder}`}>
            {STORAGE.map((s, i) => (
              <div key={s.name} className={`px-4 py-3 ${i ? rule : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className={`text-[13px] font-mono ${theme.text}`}>{s.name}</span>
                  <span className={`text-xs ${theme.subtext}`}>{s.kind} · {s.lasts}</span>
                </div>
                <p className={`mt-1 text-[13px] ${theme.subtext}`}>{s.why}</p>
              </div>
            ))}
          </div>

          <H2 theme={theme}>Services that handle data for us</H2>
          <P theme={theme}>
            Some of these companies are in the USA. Transfers rely on the EU–US Data Privacy
            Framework or the EU's standard contractual clauses.
          </P>
          <div className={`mt-4 border rounded-xl overflow-hidden ${theme.cardBorder}`}>
            {SERVICES.map((s, i) => (
              <div key={s.name} className={`px-4 py-3 grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-1 sm:gap-4 ${i ? rule : ""}`}>
                <span className={`text-[13px] font-medium ${theme.text}`}>{s.name}</span>
                <span className={`text-[13px] ${theme.subtext}`}>{s.role} <span className="whitespace-nowrap">({s.where})</span></span>
              </div>
            ))}
          </div>

          <H2 theme={theme}>The browser extension</H2>
          <P theme={theme}>
            The extension reads your accepted trades and inventory with the Steam session already
            in your browser, and CSFloat listings with your own CSFloat session. It sends your
            accepted trades, your CS2 inventory and listing prices to SkinROI. Of trades accepted
            before you paired it, only the trade id is kept, so they aren't added later. It
            refuses to send anything if the Steam account in the browser isn't the one you paired.
            Disconnecting it in the account menu revokes its access at once.
          </P>

          <H2 theme={theme}>How long we keep it</H2>
          <ul className="mt-3 space-y-2 list-disc pl-5">
            <Li theme={theme}>Account data: as long as you have an account. Copies in our daily backup are kept for 30 days.</Li>
            <Li theme={theme}>After you delete your account: everything tied to your Steam ID is erased from the database at once, and the last backup copies are gone within 30 days. For those 30 days we also keep your Steam ID with the time of the deletion, only so that old sign-ins stop working.</Li>
            <Li theme={theme}>Cached profile, inventory and prices: from 10 minutes to 30 days.</Li>
            <Li theme={theme}>Visitor statistics: daily totals only, as described above, for visitors who aren't signed in. The dates of a new account: 60 days. Visits and opened pages of an account: 180 days after the last visit.</Li>
          </ul>

          <H2 theme={theme}>Your rights</H2>
          <P theme={theme}>
            You can ask for a copy of your data, have it corrected or deleted, object to the
            statistics, or ask us to stop using it. You can export your portfolio as a file yourself
            from Settings at any time. You can also delete your account there, with everything
            tied to your Steam ID: Settings, Account, Delete account. For anything else, or if you
            can't sign in, write to {contact}; we answer within 30 days. If you think we handle your data
            wrongly you can complain to the Swedish Authority for Privacy Protection (IMY,{" "}
            <a href="https://www.imy.se" target="_blank" rel="noreferrer" className={`underline underline-offset-2 ${theme.text}`}>imy.se</a>)
            or the authority where you live.
          </P>

          <H2 theme={theme}>Changes</H2>
          <P theme={theme}>
            If this changes, we update the date at the top. Bigger changes, such as adding a
            service that sees your data, are announced on the site first.
          </P>

          <p className={`mt-12 pt-6 text-xs ${rule} ${theme.subtext}`}>
            SkinROI is not affiliated with Valve, Steam or any marketplace.
          </p>
        </article>
      </main>
    </div>
  );
}
