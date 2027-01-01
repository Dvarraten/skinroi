// App navigation. On desktop a fixed left sidebar: logo, the four pages and Import, the links
// to the public pages (SITE_LINKS), then for the site owner their private pages, then tools
// (currency converter, theme, About) and the account. The public pages have a copy of it in
// api/_lib/skin-pages/sidebar.js: change the look in both. Add is not here:
// it opens from the "+ Add" button in the Portfolio and Trades toolbars.
// On phones the same component is a slim top bar (logo, tools, account; SITE_LINKS in a menu) and
// MobileTabBar carries the pages along the bottom edge.
import React, { useRef, useState, useEffect } from "react";
import {
  Activity, BarChart3, MessageSquareText, LogOut, ExternalLink, User, Inbox, Info,
  AlertTriangle, ArrowLeftRight, Wallet, Crosshair, Sun, Moon, KeyRound, Settings, Download, BellRing, CalendarCheck, Lock, Share2, Smartphone, LayoutGrid,
} from "lucide-react";
import SteamIcon from "./SteamIcon";
import Logo from "./Logo";
import { SITE_LINKS } from "./siteLinks";
import { APP_HEADING, APP_MENU } from "../shared/siteMenus";
import CurrencyConverter from "./CurrencyConverter";
import DataStatus, { statusColor } from "./DataStatus";
import ExtensionPairPanel from "./ExtensionPairPanel";
import { PROFIT_COLOR, WARN_COLOR, LOSS_COLOR } from "../themes/themes";
import { useBackCloses } from "../hooks/useBackCloses";

// null = Portfolio. The start page, Home, opens from the logo.
const NAV_ICONS = { handleItems: Inbox, snipes: Crosshair, analytics: BarChart3 };
export const NAV_ITEMS = APP_MENU.map(({ page, label }) => ({ key: page, label, icon: NAV_ICONS[page] || Wallet }));
// The site owner's own pages: a group of their own at the bottom of the
// sidebar. On phones the watch is a tab and the others are in the account menu.
const WATCH_ITEM = { key: "watch", label: "CSFloat Watch", icon: BellRing };
const PRIVATE_ITEMS = [
  WATCH_ITEM,
  { key: "recap", label: "Daily Recap",     icon: CalendarCheck },
  { key: "forum", label: "Forum Post",      icon: MessageSquareText },
  { key: "admin", label: "Site Statistics", icon: BarChart3 },
];

// Headed groups of plain links: these are server-made pages outside the app.
function SiteLinks({ rowClass, headingClass }) {
  return SITE_LINKS.map(({ heading, links }) => (
    <div key={heading} className="flex flex-col gap-0.5">
      <p className={headingClass}>{heading}</p>
      {links.map(({ href, label, icon: Icon }) => (
        <a key={href} href={href} className={rowClass}>
          <Icon size={16} strokeWidth={1.75} />
          <span>{label}</span>
        </a>
      ))}
    </div>
  ));
}

// The open page's tabs, under its link.
function SubMenu({ theme, items }) {
  if (!items.length) return null;
  return (
    <ul className={"ml-[26px] mt-0.5 mb-1"}>
      {items.map(({ label, current, onOpen }) => (
        <li key={label}>
          <button
            type="button"
            onClick={onOpen}
            aria-current={current ? "true" : undefined}
            className={`w-full h-[30px] px-2.5 rounded-lg text-left text-[13px] font-medium transition-colors ${theme.itemHoverBg} ${current ? theme.text : `${theme.subtext} ${theme.textHover}`}`}
          >
            {label}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Badge({ count }) {
  if (!count) return null;
  return (
    <span data-amounts-visible className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-loss text-white text-[10px] font-semibold leading-none tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function WarnDot() {
  return <span role="img" aria-label="Rate limited by CSFloat" title="Rate limited by CSFloat" className="h-2 w-2 rounded-full bg-warn" />;
}

// Closes a popover on Escape, Back or a click outside `ref`. The currency picker's list is
// portaled to <body>, so clicks inside it must not count as outside.
function useDismiss(ref, open, close) {
  useBackCloses(open, close);
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e) => {
      if (e.target.closest?.("[data-currency-menu]")) return;
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

// Popovers hang from the top bar on phones, at the screen's edge whichever
// button opened them, and open upward from the bottom of the sidebar on desktop.
const POPOVER_POS =
  "fixed z-[60] right-3 top-[60px] origin-top-right md:absolute md:right-auto md:left-0 md:top-auto md:bottom-full md:mb-2 md:origin-bottom-left";

export default function Sidebar({
  theme,
  activePage = null,
  onNavigate,
  // [{ label, current, onOpen }] from utils/subMenus.js: the open page's tabs.
  subItems = [],
  pendingCount = 0,
  // The owner's CSFloat Watch was rate limited and it hasn't been looked at yet.
  watchWarning = false,
  // New users get "Import Inventory" under the four pages, with a red dot.
  showImport = false,
  // Steam items not yet imported or dismissed; the red dot shows only above 0.
  importPending = null,
  user,
  onLogin,
  onLogout,
  // Extension status, shown as the colour of the ring around the avatar:
  // green = connected, orange = not paired yet, red = sync/backend error.
  extension = null,
  syncError = null,
  onExtensionChange,
  isDark,
  onToggleTheme,
  converter,
  lastUpdated,
  // { rows, state, summary } from utils/freshness.js; signed-in only.
  freshness = null,
  // Opens the "Install app" steps (phones, not in the installed app); null hides it.
  onInstall = null,
}) {
  const extStatus = syncError ? "error" : extension?.connected ? "connected" : "disconnected";
  const ringColor = { connected: PROFIT_COLOR, disconnected: WARN_COLOR, error: LOSS_COLOR }[extStatus];
  const ringTitle = {
    connected: "Extension connected",
    disconnected: "Extension not connected",
    error: `Extension sync problem: ${syncError}`,
  }[extStatus];

  const [accountOpen, setAccountOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [freshOpen, setFreshOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const linksRef = useRef(null);
  useDismiss(linksRef, linksOpen, () => setLinksOpen(false));
  const freshRef = useRef(null);
  useDismiss(freshRef, freshOpen, () => setFreshOpen(false));
  // A broken Steam avatar URL falls back to the placeholder icon.
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => { setAvatarFailed(false); }, [user?.avatarUrl]);
  const accountRef = useRef(null);
  const currencyRef = useRef(null);
  useDismiss(accountRef, accountOpen, () => setAccountOpen(false));
  useDismiss(currencyRef, currencyOpen, () => setCurrencyOpen(false));

  const quiet = `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;
  const popover = `pop-in ${POPOVER_POS} max-w-[calc(100vw-1.5rem)] border ${theme.panelBorder} shadow-2xl`;
  const toolBtn = (active) =>
    `tap-y relative p-2 rounded-lg transition-colors ${active ? theme.rowActive : quiet}`;
  const menuRow = `w-full flex items-center gap-3 px-4 py-2 text-[13px] ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg} transition-colors`;

  const avatar = user?.avatarUrl && !avatarFailed ? (
    <img
      src={user.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setAvatarFailed(true)}
      className="w-7 h-7 rounded-full shrink-0"
      style={{ boxShadow: `0 0 0 2px ${ringColor}` }}
    />
  ) : (
    <span
      className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center ${theme.card}`}
      style={{ boxShadow: `0 0 0 2px ${ringColor}` }}
    >
      <User size={14} className={theme.subtext} />
    </span>
  );

  return (
    <aside
      data-top-bar
      className={`relative z-40 shrink-0 flex items-center gap-2 h-14 px-3 border-b md:h-auto md:w-[224px] md:flex-col md:items-stretch md:gap-0 md:px-3 md:py-4 md:border-b-0 md:border-r app-sidebar ${theme.sidebar} ${theme.sidebarBorder}`}
    >
      <button
        type="button"
        onClick={() => onNavigate("home")}
        title="Home"
        aria-label="SkinROI home"
        aria-current={activePage === "home" ? "page" : undefined}
        className="flex items-center h-9 md:px-1.5 md:mb-5 hover:opacity-80 transition-opacity"
      >
        {/* Only the mark on the narrowest phones: the top bar's buttons need the room. */}
        <Logo theme={theme} nameClass="max-[374px]:hidden" />
      </button>

      {/* Scrolls on a low screen, so the account row stays in view. */}
      <div className="hidden md:flex flex-col flex-1 min-h-0 overflow-y-auto -mx-1 px-1 -mt-1 pt-1">
      <nav aria-label="Main" className="flex flex-col gap-0.5 shrink-0">
        {user && <p className={`px-2.5 mb-0.5 text-[11px] ${theme.subtext}`}>{APP_HEADING}</p>}
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = (activePage || null) === key;
          return (
            <React.Fragment key={label}>
            <button
              onClick={() => onNavigate(key)}
              data-nav-target={key || "portfolio"}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${active ? theme.navCurrent : quiet}`}
            >
              <Icon size={16} strokeWidth={1.75} data-fly-target={key === null ? "nav-portfolio" : undefined} />
              <span className="flex-1 text-left">{label}</span>
              {key === "handleItems" && <Badge count={pendingCount} />}
            </button>
            {active && <SubMenu theme={theme} items={subItems} />}
            </React.Fragment>
          );
        })}
        {showImport && (
          <button
            onClick={() => onNavigate("import")}
            data-guide="import"
            aria-current={activePage === "import" ? "page" : undefined}
            className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${activePage === "import" ? theme.navCurrent : quiet}`}
          >
            <Download size={16} strokeWidth={1.75} />
            <span className="flex-1 text-left">Import Inventory</span>
            {importPending > 0 && (
              <span className="relative flex h-2 w-2" role="img" aria-label={`${importPending} item${importPending === 1 ? "" : "s"} to import`} title={`${importPending} item${importPending === 1 ? "" : "s"} to import`}>
                <span className="absolute inset-0 rounded-full bg-loss opacity-60 motion-safe:animate-ping" />
                <span className="relative h-2 w-2 rounded-full bg-loss" />
              </span>
            )}
          </button>
        )}
      </nav>

      <nav aria-label="Tools and pages" className="flex flex-col gap-3 mt-4 mb-3 shrink-0">
        <SiteLinks
          headingClass={`px-2.5 mb-0.5 text-[11px] ${theme.subtext}`}
          rowClass={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium shrink-0 transition-colors ${quiet}`}
        />
      </nav>

      {user?.isAdmin && (
        <nav aria-label="Private pages" className="flex flex-col gap-0.5 mt-auto mb-3 shrink-0">
          <p className={`flex items-center gap-1.5 px-2.5 mb-1 text-[11px] ${theme.subtext}`}>
            <Lock size={11} /> Only you
          </p>
          {PRIVATE_ITEMS.map(({ key, label, icon: Icon }) => (
            <React.Fragment key={key}>
            <button
              onClick={() => onNavigate(key)}
              data-nav-target={key}
              aria-current={activePage === key ? "page" : undefined}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${activePage === key ? theme.navCurrent : quiet}`}
            >
              <Icon size={16} strokeWidth={1.75} />
              <span className="flex-1 text-left">{label}</span>
              {key === "watch" && watchWarning && <WarnDot />}
            </button>
            {activePage === key && <SubMenu theme={theme} items={subItems} />}
            </React.Fragment>
          ))}
        </nav>
      )}
      </div>

      <div className="flex-1 md:hidden" />

      {/* Tools */}
      <div className="flex items-center gap-0.5 md:mb-2 md:px-0.5">
        {user && freshness && (
          <div className="relative" ref={freshRef}>
            <button
              onClick={() => setFreshOpen((o) => !o)}
              title={freshness.summary}
              aria-label={`Data status: ${freshness.summary}`}
              aria-expanded={freshOpen}
              className={`relative ${toolBtn(freshOpen)}`}
            >
              <Activity size={16} strokeWidth={1.75} />
              <span className="absolute top-1 right-1 flex w-2 h-2" aria-hidden="true">
                {freshness.state !== "ok" && (
                  <span className="absolute inset-0 rounded-full opacity-40 motion-safe:animate-ping" style={{ backgroundColor: statusColor(theme, freshness.state) }} />
                )}
                <span className="relative w-2 h-2 rounded-full" style={{ backgroundColor: statusColor(theme, freshness.state) }} />
              </span>
            </button>
            {freshOpen && (
              <DataStatus theme={theme} freshness={freshness} className={`${popover} w-80`} />
            )}
          </div>
        )}
        <div className="relative md:hidden" ref={linksRef}>
          <button
            onClick={() => setLinksOpen((o) => !o)}
            title="Tools and pages"
            aria-label="Tools and pages"
            aria-expanded={linksOpen}
            className={toolBtn(linksOpen)}
          >
            <LayoutGrid size={16} strokeWidth={1.75} />
          </button>
          {linksOpen && (
            <div className={`${popover} w-56 max-h-[calc(100dvh-9rem)] overflow-y-auto r-menu ${theme.material} flex flex-col gap-2`}>
              <SiteLinks headingClass={`px-2.5 py-1 text-[11px] ${theme.subtext}`} rowClass={menuRow.replace("px-4 py-2", "px-2.5 py-2 coarse:min-h-11 rounded-inner")} />
            </div>
          )}
        </div>
        <div className="relative" ref={currencyRef}>
          <button
            onClick={() => setCurrencyOpen((o) => !o)}
            title="Currency converter"
            aria-label="Currency converter"
            aria-expanded={currencyOpen}
            className={toolBtn(currencyOpen)}
          >
            <ArrowLeftRight size={16} strokeWidth={1.75} />
          </button>
          {currencyOpen && (
            <CurrencyConverter theme={theme} {...converter} lastUpdated={lastUpdated} className={`${popover} w-80`} />
          )}
        </div>
        <button
          onClick={onToggleTheme}
          title={isDark ? "Switch to light" : "Switch to dark"}
          aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          className={toolBtn(false)}
        >
          {isDark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </button>
        <button
          onClick={() => onNavigate("about")}
          title="About SkinROI"
          aria-label="About SkinROI"
          aria-current={activePage === "about" ? "page" : undefined}
          className={toolBtn(activePage === "about")}
        >
          <Info size={16} strokeWidth={1.75} />
        </button>
      </div>

      {/* Account */}
      {user ? (
        <div className="relative" ref={accountRef}>
          <button
            onClick={() => setAccountOpen((o) => !o)}
            title={ringTitle}
            className={`flex items-center gap-2.5 p-1.5 rounded-lg md:w-full transition-colors ${accountOpen ? theme.rowActive : quiet}`}
          >
            {avatar}
            <span className={`hidden md:block flex-1 min-w-0 text-left text-[13px] font-medium truncate ${theme.text}`}>
              {user.personaName || "Account"}
            </span>
          </button>

          {accountOpen && (
            <div className={`pop-in ${POPOVER_POS} w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border ${theme.panelBorder} ${theme.material} shadow-2xl overflow-hidden`}>
              {/* Extension status + pairing */}
              <div className={`p-3 border-b ${theme.panelBorder} space-y-2`}>
                {syncError && (
                  <div className="px-3 py-2 rounded-lg border border-loss/30 bg-loss/5 text-[11px] text-loss flex items-start gap-1.5">
                    <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                    <span>{syncError}</span>
                  </div>
                )}
                <ExtensionPairPanel theme={theme} extension={extension} onChange={onExtensionChange} onOpenConnect={() => setAccountOpen(false)} />
              </div>
              <div className="py-1">
                <button onClick={() => { onNavigate("settings"); setAccountOpen(false); }} className={menuRow}>
                  <Settings size={14} /> Settings
                </button>
                <button onClick={() => { onNavigate("connections"); setAccountOpen(false); }} className={menuRow}>
                  <KeyRound size={14} /> Marketplace Connections
                </button>
                <button onClick={() => { onNavigate("collection"); setAccountOpen(false); }} className={menuRow}>
                  <Share2 size={14} /> Public Collection
                </button>
                {onInstall && (
                  <button onClick={() => { setAccountOpen(false); onInstall(); }} className={`${menuRow} md:hidden`}>
                    <Smartphone size={14} /> Install App
                  </button>
                )}
                {user.isAdmin && (
                  <button onClick={() => { onNavigate("admin"); setAccountOpen(false); }} className={`${menuRow} md:hidden`}>
                    <BarChart3 size={14} /> Site Statistics
                  </button>
                )}
                {user.isAdmin && (
                  <button onClick={() => { onNavigate("recap"); setAccountOpen(false); }} className={`${menuRow} md:hidden`}>
                    <CalendarCheck size={14} /> Daily Recap
                  </button>
                )}
                {user.isAdmin && (
                  <button onClick={() => { onNavigate("forum"); setAccountOpen(false); }} className={`${menuRow} md:hidden`}>
                    <MessageSquareText size={14} /> Forum Post
                  </button>
                )}
                <a
                  href={`https://steamcommunity.com/profiles/${user.steamId}`}
                  target="_blank" rel="noreferrer"
                  className={menuRow}
                  onClick={() => setAccountOpen(false)}
                >
                  <ExternalLink size={14} /> Steam profile
                </a>
                <a
                  href={`https://steamcommunity.com/profiles/${user.steamId}/inventory/#730`}
                  target="_blank" rel="noreferrer"
                  className={menuRow}
                  onClick={() => setAccountOpen(false)}
                >
                  <ExternalLink size={14} /> CS2 inventory
                </a>
                <div className={`border-t ${theme.panelBorder} mt-1 pt-1`}>
                  <button
                    onClick={() => { onLogout(); setAccountOpen(false); }}
                    className={`w-full flex items-center gap-3 px-4 py-2 text-[13px] text-loss ${theme.itemHoverBg} transition-colors`}
                  >
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <button
          onClick={onLogin}
          className={`flex items-center justify-center gap-2 h-9 px-3 shrink-0 whitespace-nowrap rounded-lg border text-[13px] font-medium transition-colors ${theme.cardBorder} ${theme.text} ${theme.itemHoverBg}`}
        >
          <SteamIcon />
          <span>Sign in<span className="hidden md:inline"> with Steam</span></span>
        </button>
      )}
    </aside>
  );
}

// Bottom tab bar on phones: the four pages, and CSFloat Watch for the owner. Add opens from the "+ Add" button
// in the Portfolio and Trades toolbars.
export function MobileTabBar({ theme, activePage = null, onNavigate, pendingCount = 0, isAdmin = false, watchWarning = false }) {
  const tab = (key, label, Icon, extra = null) => {
    const active = (activePage || null) === key;
    return (
      <button
        key={label}
        onClick={() => onNavigate(key)}
        data-nav-target={key || "portfolio"}
        aria-current={active ? "page" : undefined}
        className={`relative flex-1 flex flex-col items-center justify-center gap-1 h-14 text-[10px] font-medium transition-colors ${active ? theme.text : theme.subtext}`}
      >
        <Icon size={18} strokeWidth={1.75} data-fly-target={key === null ? "nav-portfolio" : undefined} />
        {label}
        {extra}
      </button>
    );
  };
  const [portfolio, trades, snipes, analytics] = NAV_ITEMS;
  return (
    <nav aria-label="Main" className={`md:hidden shrink-0 flex items-stretch pb-[env(safe-area-inset-bottom)] border-t app-sidebar ${theme.sidebar} ${theme.sidebarBorder}`}>
      {tab(portfolio.key, portfolio.label, portfolio.icon)}
      {tab(trades.key, trades.label, trades.icon, pendingCount > 0 && (
        <span className="absolute top-1.5 left-1/2 ml-1.5"><Badge count={pendingCount} /></span>
      ))}
      {tab(snipes.key, snipes.label, snipes.icon)}
      {tab(analytics.key, analytics.label, analytics.icon)}
      {isAdmin && tab(WATCH_ITEM.key, "Watch", WATCH_ITEM.icon, watchWarning && (
        <span className="absolute top-2 left-1/2 ml-2.5 flex"><WarnDot /></span>
      ))}
    </nav>
  );
}
