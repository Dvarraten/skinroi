// App navigation. On desktop a fixed left sidebar: logo, the four pages and Import, then
// for the site owner their private pages, then tools (currency converter, theme, About) and the account. Add is not here:
// it opens from the "+ Add" button in the Portfolio and Trades toolbars.
// On phones the same component is a slim top bar (logo, tools, account) and
// MobileTabBar carries the pages along the bottom edge.
import React, { useRef, useState, useEffect } from "react";
import {
  BarChart3, MessageSquareText, LogOut, ExternalLink, User, Inbox, Info,
  AlertTriangle, ArrowLeftRight, Wallet, Crosshair, Sun, Moon, KeyRound, Settings, Download, BellRing, Lock,
} from "lucide-react";
import steamLogo from "../assets/platforms/steam.png";
import Logo from "./Logo";
import CurrencyConverter from "./CurrencyConverter";
import ExtensionPairPanel from "./ExtensionPairPanel";
import { PROFIT_COLOR, WARN_COLOR, LOSS_COLOR } from "../themes/themes";

// null = Portfolio (the start page).
export const NAV_ITEMS = [
  { key: null,          label: "Portfolio", icon: Wallet },
  { key: "handleItems", label: "Trades",    icon: Inbox },
  { key: "snipes",      label: "Snipes",    icon: Crosshair },
  { key: "analytics",   label: "Analytics", icon: BarChart3 },
];
// The site owner's own pages: a group of their own at the bottom of the
// sidebar. On phones the watch is a tab and the others are in the account menu.
const WATCH_ITEM = { key: "watch", label: "CSFloat watch", icon: BellRing };
const PRIVATE_ITEMS = [
  WATCH_ITEM,
  { key: "forum", label: "Forum post",      icon: MessageSquareText },
  { key: "admin", label: "Site statistics", icon: BarChart3 },
];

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

// Closes a popover on a click outside `ref`. The currency picker's list is
// portaled to <body>, so clicks inside it must not count as outside.
function useClickOutside(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e) => {
      if (e.target.closest?.("[data-currency-menu]")) return;
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, open, close]);
}

// Dot colours for the data status button (utils/freshness.js states).
const STATE_COLOR = { ok: PROFIT_COLOR, warn: WARN_COLOR, bad: LOSS_COLOR };

// Popovers drop down from the top bar on phones and open upward from the
// bottom of the sidebar on desktop.
const POPOVER_POS =
  "absolute z-[60] right-0 top-full mt-2 origin-top-right md:right-auto md:left-0 md:top-auto md:mt-0 md:bottom-full md:mb-2 md:origin-bottom-left";

export default function Sidebar({
  theme,
  activePage = null,
  onNavigate,
  pendingCount = 0,
  // The owner's CSFloat watch was rate limited and it hasn't been looked at yet.
  watchWarning = false,
  // New users get "Import inventory" under the four pages, with a red dot.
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
  const freshRef = useRef(null);
  useClickOutside(freshRef, freshOpen, () => setFreshOpen(false));
  // A broken Steam avatar URL falls back to the placeholder icon.
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => { setAvatarFailed(false); }, [user?.avatarUrl]);
  const accountRef = useRef(null);
  const currencyRef = useRef(null);
  useClickOutside(accountRef, accountOpen, () => setAccountOpen(false));
  useClickOutside(currencyRef, currencyOpen, () => setCurrencyOpen(false));

  const quiet = `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;
  const stateColor = (state) => STATE_COLOR[state] || theme.chartAxis;
  const toolBtn = (active) =>
    `p-2 rounded-lg transition-colors ${active ? theme.navActive : quiet}`;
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
      className={`relative z-40 shrink-0 flex items-center gap-2 h-14 px-3 border-b md:h-auto md:w-[224px] md:flex-col md:items-stretch md:gap-0 md:px-3 md:py-4 md:border-b-0 md:border-r ${theme.sidebar} ${theme.panelBorder}`}
    >
      <button
        type="button"
        onClick={() => onNavigate(null)}
        title="Portfolio"
        className="flex items-center h-9 md:px-1.5 md:mb-5 hover:opacity-80 transition-opacity"
      >
        <Logo theme={theme} />
      </button>

      <nav aria-label="Main" className="hidden md:flex flex-col gap-0.5">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = (activePage || null) === key;
          return (
            <button
              key={label}
              onClick={() => onNavigate(key)}
              data-nav-target={key || "portfolio"}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${active ? theme.navActive : quiet}`}
            >
              <Icon size={16} strokeWidth={1.75} data-fly-target={key === null ? "nav-portfolio" : undefined} />
              <span className="flex-1 text-left">{label}</span>
              {key === "handleItems" && <Badge count={pendingCount} />}
            </button>
          );
        })}
        {showImport && (
          <button
            onClick={() => onNavigate("import")}
            aria-current={activePage === "import" ? "page" : undefined}
            className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${activePage === "import" ? theme.navActive : quiet}`}
          >
            <Download size={16} strokeWidth={1.75} />
            <span className="flex-1 text-left">Import inventory</span>
            {importPending > 0 && (
              <span className="relative flex h-2 w-2" role="img" aria-label={`${importPending} item${importPending === 1 ? "" : "s"} to import`} title={`${importPending} item${importPending === 1 ? "" : "s"} to import`}>
                <span className="absolute inset-0 rounded-full bg-loss opacity-60 motion-safe:animate-ping" />
                <span className="relative h-2 w-2 rounded-full bg-loss" />
              </span>
            )}
          </button>
        )}
      </nav>

      <div className="flex-1" />

      {user?.isAdmin && (
        <nav aria-label="Private pages" className="hidden md:flex flex-col gap-0.5 mb-3">
          <p className={`flex items-center gap-1.5 px-2.5 mb-1 text-[11px] ${theme.subtext}`}>
            <Lock size={11} /> Only you
          </p>
          {PRIVATE_ITEMS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => onNavigate(key)}
              data-nav-target={key}
              aria-current={activePage === key ? "page" : undefined}
              className={`flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors ${activePage === key ? theme.navActive : quiet}`}
            >
              <Icon size={16} strokeWidth={1.75} />
              <span className="flex-1 text-left">{label}</span>
              {key === "watch" && watchWarning && <WarnDot />}
            </button>
          ))}
        </nav>
      )}

      {/* Tools */}
      <div className="flex items-center gap-0.5 md:mb-2 md:px-0.5">
        {user && freshness && (
          <div className="relative" ref={freshRef}>
            <button
              onClick={() => setFreshOpen((o) => !o)}
              title={freshness.summary}
              aria-label={`Data status: ${freshness.summary}`}
              className={`${toolBtn(freshOpen)} flex items-center justify-center`}
            >
              <span className="relative flex w-4 h-4 items-center justify-center">
                {freshness.state !== "ok" && (
                  <span className="absolute inset-0.5 rounded-full opacity-30 motion-safe:animate-ping" style={{ backgroundColor: stateColor(freshness.state) }} />
                )}
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: stateColor(freshness.state) }} />
              </span>
            </button>
            {freshOpen && (
              <div className={`pop-in ${POPOVER_POS} w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border ${theme.panelBorder} ${theme.panel} shadow-2xl p-1.5`}>
                <p className={`px-2.5 pt-1.5 pb-2 text-xs font-medium ${theme.subtext}`}>Data status</p>
                {freshness.rows.map((r) => (
                  <div key={r.id} className="flex items-start gap-2.5 px-2.5 py-1.5">
                    <span className="mt-[5px] w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: stateColor(r.state) }} />
                    <span className={`w-28 shrink-0 text-[13px] ${theme.text}`}>{r.label}</span>
                    <span className={`flex-1 min-w-0 text-[12px] leading-5 break-words ${r.state === "bad" ? "text-loss" : theme.subtext}`}>{r.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="relative" ref={currencyRef}>
          <button
            onClick={() => setCurrencyOpen((o) => !o)}
            title="Currency converter"
            aria-label="Currency converter"
            className={toolBtn(currencyOpen)}
          >
            <ArrowLeftRight size={16} strokeWidth={1.75} />
          </button>
          {currencyOpen && (
            <div className={`pop-in ${POPOVER_POS} w-72 rounded-xl border ${theme.panelBorder} ${theme.panel} shadow-2xl p-4`}>
              <p className={`text-xs font-medium ${theme.subtext} mb-3`}>Currency converter</p>
              <CurrencyConverter theme={theme} {...converter} />
              {lastUpdated && (
                <p className={`text-[10px] ${theme.subtext} mt-2 text-center`}>Rate from: {lastUpdated}</p>
              )}
            </div>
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
            className={`flex items-center gap-2.5 p-1.5 rounded-lg md:w-full transition-colors ${accountOpen ? theme.navActive : quiet}`}
          >
            {avatar}
            <span className={`hidden md:block flex-1 min-w-0 text-left text-[13px] font-medium truncate ${theme.text}`}>
              {user.personaName || "Account"}
            </span>
          </button>

          {accountOpen && (
            <div className={`pop-in ${POPOVER_POS} w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border ${theme.panelBorder} ${theme.panel} shadow-2xl overflow-hidden`}>
              {/* Extension status + pairing */}
              <div className={`p-3 border-b ${theme.panelBorder} space-y-2`}>
                {syncError && (
                  <div className="px-3 py-2 rounded-lg border border-loss/30 bg-loss/5 text-[11px] text-loss flex items-start gap-1.5">
                    <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                    <span>{syncError}</span>
                  </div>
                )}
                <ExtensionPairPanel theme={theme} extension={extension} onChange={onExtensionChange} />
              </div>
              <div className="py-1">
                <button onClick={() => { onNavigate("settings"); setAccountOpen(false); }} className={menuRow}>
                  <Settings size={14} /> Settings
                </button>
                <button onClick={() => { onNavigate("connections"); setAccountOpen(false); }} className={menuRow}>
                  <KeyRound size={14} /> Marketplace connections
                </button>
                {user.isAdmin && (
                  <button onClick={() => { onNavigate("admin"); setAccountOpen(false); }} className={`${menuRow} md:hidden`}>
                    <BarChart3 size={14} /> Site statistics
                  </button>
                )}
                {user.isAdmin && (
                  <button onClick={() => { onNavigate("forum"); setAccountOpen(false); }} className={`${menuRow} md:hidden`}>
                    <MessageSquareText size={14} /> Forum post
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
          className={`flex items-center justify-center gap-2 h-9 px-3 rounded-lg border text-[13px] font-medium transition-colors ${theme.cardBorder} ${theme.text} ${theme.itemHoverBg}`}
        >
          <img src={steamLogo} alt="" className={`h-4 w-4 ${theme.iconOnSurface}`} />
          <span>Sign in<span className="hidden md:inline"> with Steam</span></span>
        </button>
      )}
    </aside>
  );
}

// Bottom tab bar on phones: the four pages, and CSFloat watch for the owner. Add opens from the "+ Add" button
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
    <nav aria-label="Main" className={`md:hidden shrink-0 flex items-stretch border-t ${theme.sidebar} ${theme.panelBorder}`}>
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
