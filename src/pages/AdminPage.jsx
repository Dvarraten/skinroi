// Site Statistics for the owner (ADMIN_STEAM_IDS): visitors, Steam sign-ins,
// new accounts, demo use and where visitors and new accounts come from
// (utm_source / utm_campaign or the referring site), over the last 30 days.
// Numbers come from GET /api/auth/me?stats=1 (daily counters, api/_lib/stats.js),
// the list of who has signed in from ?stats=1&accounts=1.
import Panel from "../components/Panel";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart, Bar, ReferenceLine, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ArrowDown, ArrowUp, ChevronRight, ExternalLink, RefreshCw, X } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Input, Segmented, Select } from "../components/ui";
import { Spinner, EmptyState, useFeedback } from "../components/feedback";
import { ACCOUNT_FILTERS, NO_FILTERS, accountSteps, accountView, visitsPerWeek } from "../utils/accountList";

const SOURCE_LABELS = {
  direct: "Direct / unknown", x: "X (Twitter)", reddit: "Reddit", google: "Google",
  youtube: "YouTube", discord: "Discord", tiktok: "TikTok", steam: "Steam",
  instagram: "Instagram", twitch: "Twitch", facebook: "Facebook",
  search: "Other search", "skin-page": "Skin price pages", "portfolio-tracker": "Portfolio tracker page", other: "Other sites",
};
const DEVICE_LABELS = { desktop: "Desktop", mobile: "Phone / tablet" };

const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const shortDay = (d) => {
  const [y, m, day] = String(d).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);
const countryName = (code) => {
  if (code === "XX") return "Unknown";
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code; } catch { return code; }
};

// "+25 % vs 12 the week before"; without a base there is no percentage.
function change(now, before) {
  if (!before) return "0 the week before";
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% vs ${fmt(before)} the week before`;
}

function Figure({ theme, label, value, before, hint }) {
  return (
    <div className={`py-3 pr-4 sm:pl-5 sm:first:pl-0 sm:border-l sm:first:border-l-0 ${theme.cardBorder}`}>
      <p className={`text-xs ${theme.subtext}`}>{label}</p>
      <p className={`mt-1 text-lg font-mono font-medium leading-tight ${theme.text}`}>{value == null ? "–" : fmt(value)}</p>
      {before != null && <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{change(value, before)}</p>}
      {hint && <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{hint}</p>}
    </div>
  );
}

// Notes on days ("posted on Reddit"), marked in the chart above them.
function Notes({ theme, notes, onChange }) {
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const send = async (body) => {
    setBusy(true);
    try {
      const r = await fetch("/api/auth/me?stats=1", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const json = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(json.error || `HTTP ${r.status}`);
      onChange(json.notes);
      return true;
    } catch (err) {
      toast({ tone: "error", message: `Could not save the note: ${err.message}` });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async (e) => {
    e.preventDefault();
    if (await send({ day, text })) setText("");
  };
  return (
    <div className={`mt-4 pt-3 border-t ${theme.cardBorder}`}>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <Input theme={theme} compact type="date" className="w-[150px]" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Day of the note" />
        <Input theme={theme} compact className="flex-1 min-w-[180px]" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} placeholder="What happened, like Posted on Reddit" aria-label="Note" />
        <button type="submit" disabled={busy || !text.trim() || !day} className={`h-8 px-3 rounded-lg text-[13px] font-medium disabled:opacity-40 ${theme.soft}`}>Add note</button>
      </form>
      {notes.length > 0 && (
        <ul className="mt-2 max-h-40 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id} className="group flex items-center gap-3 py-1 text-[13px]">
              <span className={`w-14 shrink-0 text-xs ${theme.subtext}`}>{shortDay(n.day)}</span>
              <span className={`min-w-0 break-words ${theme.textSecondary}`}>{n.text}</span>
              <button type="button" disabled={busy} onClick={() => send({ remove: n.id })} aria-label={`Remove the note ${n.text}`} className={`on-hover ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const JOINED_PERIODS = [
  { value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "any", label: "Everyone" },
];

// How far accounts get after signing in, and where the rest stop. A stop opens
// those accounts in "Who has signed in".
function NewUsers({ theme, accounts, error, joined, onPick }) {
  const { total, steps, stops } = useMemo(() => accountSteps(accounts || [], joined), [accounts, joined]);
  if (error && !accounts) return <p className={`text-[13px] ${theme.subtext}`}>Could not load the accounts: {error}</p>;
  if (!accounts) return <div className={`p-6 flex justify-center ${theme.subtext}`}><Spinner size={16} /></div>;
  if (!total) return <p className={`text-[13px] py-2 ${theme.subtext}`}>No new accounts in this period.</p>;
  const pct = (value, of) => Math.round((value / of) * 100);
  const most = Math.max(...stops.filter((s) => s.value !== "done").map((s) => s.count));
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-6">
      <div>
        <h3 className={`mb-1 text-xs font-medium ${theme.subtext}`}>How far they get</h3>
        <ol>
          {steps.map((s) => (
            <li key={s.key} className="py-2">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className={theme.textSecondary}>{s.label}</span>
                <span className={`font-mono tabular-nums whitespace-nowrap ${theme.text}`}>
                  {s.of ? fmt(s.value) : ""}
                  <span className={theme.subtext}>
                    {!s.of ? "Too early" : s.of === total ? ` · ${pct(s.value, s.of)}%` : ` of ${fmt(s.of)} · ${pct(s.value, s.of)}%`}
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.chartGrid }}>
                <div className="h-full rounded-full" style={{ width: `${s.of ? pct(s.value, s.of) : 0}%`, backgroundColor: theme.chartLine }} />
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3 className={`mb-1 text-xs font-medium ${theme.subtext}`}>Where they are now</h3>
        <ul className="-mx-2">
          {stops.map((s) => (
            <li key={s.value}>
              <button
                type="button" disabled={!s.count} onClick={() => onPick(s.value)}
                aria-label={`${s.label}: ${fmt(s.count)}. Show them in the list`}
                className={`w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-left text-[13px] ${s.count ? theme.itemHoverBg : "cursor-default"}`}
              >
                <span className={`min-w-0 ${s.count ? theme.textSecondary : theme.subtext}`}>{s.label}</span>
                {s.value !== "done" && s.count > 0 && s.count === most && (
                  <span className="shrink-0 text-[11px] font-medium text-warn">Most stop here</span>
                )}
                <span className={`ml-auto shrink-0 font-mono tabular-nums ${s.count ? theme.text : theme.subtext}`}>
                  {fmt(s.count)} <span className={theme.subtext}>· {pct(s.count, total)}%</span>
                </span>
                <ChevronRight size={14} className={`shrink-0 ${theme.subtext} ${s.count ? "" : "invisible"}`} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const PAGE_NAMES = {
  sold: "Sold", handleItems: "Trades", snipes: "Snipes", analytics: "Analytics", add: "Add",
  import: "Import", "update-inventory": "Update Inventory", about: "About", settings: "Settings",
  connections: "Connections", collection: "Public Collection",
};
const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

// What an account has used SkinROI for, in words; [] when nothing.
function doneBy(a) {
  return [
    a.imported > 0 && `Imported ${plural(a.imported, "item")} from Steam`,
    a.held + a.sold > a.imported && `added ${plural(a.held + a.sold - a.imported, "item")}`,
    a.sold > 0 && `sold ${fmt(a.sold)}`,
    a.cash > 0 && plural(a.cash, "deposit or withdrawal", "deposits / withdrawals"),
    a.linkedMarket && "linked a marketplace",
    a.collection && "published a collection",
  ].filter(Boolean);
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const ACCOUNT_COLUMNS = [
  ["visits", "Visits"], ["frequency", "Per week"], ["extension", "Extension"], ["seen", "Last visit"], ["joined", "Joined"],
];

// Everyone who has signed in: Steam profile, visits, extension, what they did.
function Accounts({ theme, accounts, error, filters, setFilters }) {
  const [sort, setSort] = useState({ key: "seen", desc: true });
  const shown = useMemo(() => accountView(accounts || [], { filters, sort }), [accounts, filters, sort]);
  if (error && !accounts) return <p className={`text-[13px] p-4 ${theme.subtext}`}>Could not load the list: {error}</p>;
  if (!accounts) return <div className={`p-6 flex justify-center ${theme.subtext}`}><Spinner size={16} /></div>;
  if (!accounts.length) return <p className={`text-[13px] p-4 ${theme.subtext}`}>Nobody has signed in yet.</p>;
  const date = (ts) => (ts ? shortDay(new Date(ts).toISOString().slice(0, 10)) : "–");
  const cols = "xl:grid xl:grid-cols-[minmax(0,210px)_60px_72px_124px_minmax(0,1fr)_76px_64px] xl:gap-x-4";
  // On small screens each value carries its own label.
  const label = (text) => <span className={`xl:hidden mr-1.5 ${theme.subtext}`}>{text}</span>;
  const filtered = Object.values(filters).some((v) => v !== "any");
  const Arrow = sort.desc ? ArrowDown : ArrowUp;
  // A click sorts by that column, highest or newest first; another turns it.
  const head = (key, text, right = true) => {
    const on = sort.key === key;
    return (
      <button
        type="button"
        aria-label={`Sort by ${text.toLowerCase()}${on ? (sort.desc ? ", now highest first" : ", now lowest first") : ""}`}
        onClick={() => setSort({ key, desc: on ? !sort.desc : true })}
        className={`flex items-center gap-1 whitespace-nowrap ${right ? "justify-end" : ""} ${on ? theme.text : theme.textHover}`}
      >
        {on && <Arrow size={11} className="shrink-0" />}{text}
      </button>
    );
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 p-2">
        {Object.entries(ACCOUNT_FILTERS).map(([key, options]) => (
          <Select
            key={key} theme={theme} toolbar options={options} value={filters[key]}
            ariaLabel={`Filter: ${options[0].label}`}
            onChange={(value) => setFilters((f) => ({ ...f, [key]: value }))}
          />
        ))}
        <div className="flex items-center gap-1 xl:hidden">
          <Select
            theme={theme} toolbar ariaLabel="Sort by" value={sort.key}
            options={ACCOUNT_COLUMNS.map(([value, text]) => ({ value, label: `Sort: ${text}` }))}
            onChange={(key) => setSort({ key, desc: true })}
          />
          <button
            type="button" aria-label={sort.desc ? "Highest first" : "Lowest first"}
            onClick={() => setSort((s) => ({ ...s, desc: !s.desc }))}
            className={`h-8 w-8 flex items-center justify-center rounded-lg border ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg}`}
          >
            <Arrow size={13} />
          </button>
        </div>
        {filtered && (
          <span className={`flex items-center gap-2 px-1.5 text-xs ${theme.subtext}`}>
            {fmt(shown.length)} of {fmt(accounts.length)}
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className={`underline underline-offset-2 ${theme.textHover}`}>Clear</button>
          </span>
        )}
      </div>
      <div className="max-h-[560px] min-h-[240px] overflow-y-auto">
        <div className={`hidden ${cols} px-3 py-2 text-xs font-medium ${theme.subtext}`}>
          <span>Steam profile</span>{head("visits", "Visits")}{head("frequency", "Per week")}{head("extension", "Extension", false)}
          <span>What they have done</span>{head("seen", "Last visit")}{head("joined", "Joined")}
        </div>
        {!shown.length && <p className={`text-[13px] px-3 py-4 border-t ${theme.cardBorder} ${theme.subtext}`}>Nobody matches these filters.</p>}
        <ul>
          {shown.map((a) => {
            const perWeek = visitsPerWeek(a);
            const done = doneBy(a);
            const pages = Object.entries(a.pages || {}).sort((x, y) => y[1] - x[1]);
            return (
              <li key={a.steamId} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${cols} px-3 py-2.5 border-t text-[13px] tabular-nums ${theme.cardBorder} ${theme.textSecondary}`}>
                <a
                  href={`https://steamcommunity.com/profiles/${a.steamId}`}
                  target="_blank" rel="noreferrer"
                  className={`w-full flex items-center gap-2.5 min-w-0 hover:underline underline-offset-2 ${theme.text}`}
                >
                  {a.avatarUrl
                    ? <img src={a.avatarUrl} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-md" />
                    : <span className={`h-7 w-7 shrink-0 rounded-md ${theme.card}`} />}
                  <span className="min-w-0">
                    <span className="block truncate">{a.name || "Unknown name"}</span>
                    <span className={`block truncate font-mono text-[11px] ${theme.subtext}`}>{a.steamId}</span>
                  </span>
                  <ExternalLink size={12} className={`shrink-0 ${theme.subtext}`} />
                </a>
                <span className={`xl:text-right ${a.visits ? theme.text : theme.subtext}`}>{label("Visits")}{fmt(a.visits)}</span>
                <span className={`xl:text-right ${a.visits ? theme.text : theme.subtext}`}>{label("Per week")}{perWeek > 0 && perWeek < 0.1 ? "<0.1" : fmt(Math.round(perWeek * 10) / 10)}</span>
                <span className="min-w-0">
                  {label("Extension")}
                  {a.extension ? (
                    <>
                      <span className={theme.text}>Connected</span>
                      <span className={`xl:block text-[11px] ${theme.subtext}`}>
                        {" "}{a.extension.lastSeen ? `last active ${date(a.extension.lastSeen)}` : "never active"}
                      </span>
                    </>
                  ) : <span className={theme.subtext}>Not connected</span>}
                </span>
                <span className="order-last xl:order-none w-full min-w-0 break-words">
                  {done.length > 0 && <span className={`block ${theme.text}`}>{capital(done.join(", "))}</span>}
                  {pages.length > 0 && (
                    <span className={`block text-[11px] leading-relaxed ${theme.subtext}`}>
                      Opened {pages.map(([page, n]) => `${PAGE_NAMES[page] || page} ${fmt(n)}×`).join(", ")}
                    </span>
                  )}
                  {!done.length && !pages.length && <span className={theme.subtext}>Nothing yet</span>}
                </span>
                <span className="xl:text-right whitespace-nowrap">{label("Last visit")}{date(a.seenAt)}</span>
                <span className="xl:text-right whitespace-nowrap">{label("Joined")}{date(a.joinedAt)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className={`px-3 py-2.5 border-t text-[11px] leading-relaxed ${theme.cardBorder} ${theme.subtext}`}>
        Visits and opened pages are counted from Dec 26, 2026; coming back within 30 minutes is the same visit. Join dates are known for
        accounts made since Dec 25, 2026 and kept for 60 days. Per week is the visits
        divided by the weeks since then or since joining, at least one.
      </p>
    </>
  );
}

function Section({ theme, title, aside, children, className = "", bodyClassName }) {
  return (
    <Panel
      theme={theme}
      title={title}
      aside={aside && <span className={`text-xs ${theme.subtext}`}>{aside}</span>}
      className={className}
      bodyClassName={bodyClassName}
    >
      {children}
    </Panel>
  );
}

// A ranked list with a thin bar per row: share of the total.
function Breakdown({ theme, rows, empty = "Nothing yet" }) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (!total) return <p className={`text-[13px] py-2 ${theme.subtext}`}>{empty}</p>;
  return (
    <ul>
      {rows.map((r) => {
        const share = r.value / total;
        return (
          <li key={r.key} className="py-1.5">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className={`truncate ${theme.textSecondary}`}>{r.label}</span>
              <span className={`font-mono tabular-nums ${theme.text}`}>
                {fmt(r.value)} <span className={theme.subtext}>· {Math.round(share * 100)}%</span>
              </span>
            </div>
            <div className="mt-1 h-1 rounded-full overflow-hidden" style={{ backgroundColor: theme.chartGrid }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, share * 100)}%`, backgroundColor: theme.chartLine }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Visitors → landing → demo / guest → sign-in → new account, last 30 days.
function Funnel({ theme, rows }) {
  const base = rows[0]?.value || 0;
  return (
    <ol className={`border-t ${theme.cardBorder}`}>
      {rows.map((r) => (
        <li key={r.label} className={`flex items-baseline justify-between gap-4 py-2.5 border-b text-[13px] ${theme.cardBorder}`}>
          <span className={theme.textSecondary}>{r.label}</span>
          <span className={`font-mono tabular-nums ${theme.text}`}>
            {fmt(r.value)}
            {base > 0 && r !== rows[0] && <span className={`ml-2 ${theme.subtext}`}>{((r.value / base) * 100).toFixed(1)}%</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function AdminPage({ theme }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [accountsError, setAccountsError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [joined, setJoined] = useState("30");
  const [filters, setFilters] = useState(NO_FILTERS);
  const listRef = useRef(null);
  const showStopped = (progress) => {
    setFilters({ ...NO_FILTERS, joined, progress });
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const loadAccounts = useCallback(async (refresh = false) => {
    try {
      const r = await fetch(`/api/auth/me?stats=1&accounts=1${refresh ? "&refresh=1" : ""}`, { cache: "no-store" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
      setAccounts(body.accounts || []);
      setAccountsError(null);
    } catch (err) {
      setAccountsError(err.message || String(err));
    }
  }, []);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/auth/me?stats=1${refresh ? "&refresh=1" : ""}`, { cache: "no-store" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
      setData(body);
      setError(null);
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); loadAccounts(); }, [load, loadAccounts]);

  const view = useMemo(() => {
    if (!data) return null;
    const daily = data.daily || [];
    const last7 = daily.slice(-7);
    const prev7 = daily.slice(-14, -7);
    const toRows = (obj, labels) => Object.entries(obj || {})
      .map(([key, value]) => ({ key, value, label: labels ? labels[key] || key : countryName(key) }))
      .sort((a, b) => b.value - a.value);
    return {
      daily,
      chart: daily.map((d) => ({ ...d, label: shortDay(d.day) })),
      prev: { logins: sum(prev7, "logins"), signups: sum(prev7, "signups"), demo: sum(prev7, "demo") },
      signins7: sum(last7, "logins"),
      signups7: sum(last7, "signups"),
      demo7: sum(last7, "demo"),
      sources: toRows(data.sources, SOURCE_LABELS),
      signupSources: toRows(data.signupSources, SOURCE_LABELS),
      campaigns: [...new Set([...Object.keys(data.campaigns || {}), ...Object.keys(data.signupCampaigns || {})])]
        .map((name) => ({ name, visitors: data.campaigns?.[name] || 0, accounts: data.signupCampaigns?.[name] || 0 }))
        .sort((a, b) => b.accounts - a.accounts || b.visitors - a.visitors)
        .slice(0, 12),
      countries: toRows(data.countries).slice(0, 8),
      devices: toRows(data.devices, DEVICE_LABELS),
      funnel: [
        { label: "Visitors (one per day)", value: sum(daily, "visitors") },
        { label: "Saw the landing page", value: sum(daily, "landing") },
        { label: "Tried the demo", value: sum(daily, "demo") },
        { label: "Continued as guest", value: sum(daily, "guest") },
        { label: "Signed in with Steam", value: sum(daily, "logins") },
        { label: "New accounts", value: sum(daily, "signups") },
      ],
      table: [...daily].reverse(),
    };
  }, [data]);

  // Accounts with the extension paired right now (disconnecting takes one away).
  const paired = useMemo(() => {
    if (!accounts) return null;
    const list = accounts.filter((a) => a.extension);
    const weekAgo = Date.now() - 7 * 86400000;
    return {
      count: list.length,
      share: accounts.length ? Math.round((list.length / accounts.length) * 100) : 0,
      active7: list.filter((a) => a.extension.lastSeen > weekAgo).length,
    };
  }, [accounts]);

  const notes = data?.notes || [];
  const tooltipStyle = {
    background: theme.chartTooltipBg,
    border: `1px solid ${theme.chartTooltipBorder}`,
    borderRadius: 8,
    fontSize: 12,
  };
  const updated = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <Page>
      <PageHeader
        theme={theme}
        title="Site Statistics"
        hint="Only you can see this page. Counted without cookies; your own visits are left out. Days are UTC."
      >
        {updated && <span className={`text-xs ${theme.subtext}`}>Updated {updated}</span>}
        <button
          onClick={() => { load(true); loadAccounts(true); }}
          disabled={loading}
          className={`h-9 px-3 inline-flex items-center gap-2 rounded-lg border text-[13px] transition-colors ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg} disabled:opacity-50`}
        >
          {loading ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
        </button>
      </PageHeader>

      {error && !data && (
        <EmptyState
          theme={theme}
          title="Could not load statistics"
          text={error}
          action={(
            <button onClick={() => load(true)} className={`h-9 px-3 rounded-lg border text-[13px] ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg}`}>
              Try again
            </button>
          )}
        />
      )}
      {!data && !error && <div className={`py-24 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>}

      {view && (
        <div className="space-y-10">
          {data.enabled === false && (
            <p className={`text-[13px] rounded-lg border px-3 py-2 ${theme.cardBorder} ${theme.subtext}`}>
              Counting is off here: it only runs on the production site (or with STATS_ENABLED=1).
            </p>
          )}

          <div className={`grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 border-y ${theme.cardBorder}`}>
            <Figure theme={theme} label="Visitors, 7 days" value={data.totals.visitors7} before={data.totals.visitorsPrev7} hint={`${fmt(data.totals.visitors30)} in 30 days`} />
            <Figure theme={theme} label="Steam sign-ins, 7 days" value={view.signins7} before={view.prev.logins} />
            <Figure theme={theme} label="New accounts, 7 days" value={view.signups7} before={view.prev.signups} />
            <Figure theme={theme} label="Demo starts, 7 days" value={view.demo7} before={view.prev.demo} />
            <Figure theme={theme} label="Active users, 7 days" value={data.totals.active7} before={data.totals.activePrev7} hint={`${fmt(data.totals.active30)} in 30 days`} />
            <Figure theme={theme} label="Accounts in total" value={data.totals.accounts} />
            <Figure theme={theme} label="Extension paired" value={paired?.count} hint={paired && `${paired.share}% of accounts, ${fmt(paired.active7)} active in 7 days`} />
          </div>

          <Panel
            theme={theme}
            title="Where new users stop"
            aside={<Segmented theme={theme} small plain ariaLabel="Joined in" options={JOINED_PERIODS} value={joined} onChange={setJoined} />}
          >
            <NewUsers theme={theme} accounts={accounts} error={accountsError} joined={joined} onPick={showStopped} />
          </Panel>

          <Section theme={theme} title="Visitors per day" aside="Last 30 days">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={view.chart} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: theme.chartGrid, opacity: 0.6 }}
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: theme.chartAxis }}
                    itemStyle={{ color: theme.chartLine }}
                    formatter={(v, name) => [fmt(v), name]}
                    labelFormatter={(label) => [label, ...notes.filter((n) => shortDay(n.day) === label).map((n) => n.text)].join(" · ")}
                  />
                  {/* A dashed line on each day with a note. */}
                  {[...new Set(notes.map((n) => n.day))].filter((d) => view.daily.some((x) => x.day === d)).map((d) => (
                    <ReferenceLine key={d} x={shortDay(d)} stroke={theme.chartAxis} strokeDasharray="3 3" />
                  ))}
                  <Bar dataKey="visitors" name="Visitors" fill={theme.chartLine} radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Notes theme={theme} notes={notes} onChange={(next) => setData((d) => ({ ...d, notes: next }))} />
          </Section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            <Section theme={theme} title="Where visitors come from" aside="30 days">
              <Breakdown theme={theme} rows={view.sources} />
              <p className={`mt-3 text-[11px] leading-relaxed ${theme.subtext}`}>
                Add <span className="font-mono">?utm_source=reddit</span> (and <span className="font-mono">&amp;utm_campaign=name</span>) to links you post so they are counted right.
              </p>
            </Section>
            <Section theme={theme} title="Countries" aside="Top 8, 30 days">
              <Breakdown theme={theme} rows={view.countries} />
            </Section>
            <Section theme={theme} title="From visit to account" aside="30 days">
              <Funnel theme={theme} rows={view.funnel} />
              <div className="mt-6">
                <Breakdown theme={theme} rows={view.devices} />
              </div>
            </Section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            <Section theme={theme} title="Where new accounts come from" aside="30 days">
              <Breakdown theme={theme} rows={view.signupSources} empty="No new accounts yet" />
              <p className={`mt-3 text-[11px] leading-relaxed ${theme.subtext}`}>
                Counted from the visit where they signed in for the first time.
              </p>
            </Section>
            <Section theme={theme} title="Campaigns" aside="utm_campaign, 30 days" className="lg:col-span-2">
              {view.campaigns.length === 0 ? (
                <p className={`text-[13px] py-2 ${theme.subtext}`}>
                  No campaign links used yet. Add <span className="font-mono">&amp;utm_campaign=name</span> to a link to see it here.
                </p>
              ) : (
                <table className="w-full text-[13px] tabular-nums">
                  <thead>
                    <tr className={`text-left text-xs ${theme.subtext}`}>
                      <th className="py-2 pr-3 font-medium">Campaign</th>
                      <th className="py-2 px-3 font-medium text-right">Visitors</th>
                      <th className="py-2 pl-3 font-medium text-right">New accounts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.campaigns.map((c) => (
                      <tr key={c.name} className={`border-t ${theme.cardBorder}`}>
                        <td className={`py-2 pr-3 font-mono truncate max-w-0 w-full ${theme.textSecondary}`}>{c.name}</td>
                        <td className={`py-2 px-3 text-right font-mono ${c.visitors ? theme.text : theme.subtext}`}>{fmt(c.visitors)}</td>
                        <td className={`py-2 pl-3 text-right font-mono ${c.accounts ? theme.text : theme.subtext}`}>{fmt(c.accounts)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </div>

          <div ref={listRef} className="scroll-mt-4">
          <Section
            theme={theme}
            title="Who has signed in"
            aside={accounts ? `${fmt(accounts.length)} ${accounts.length === 1 ? "account" : "accounts"}` : null}
            bodyClassName="p-0"
          >
            <Accounts theme={theme} accounts={accounts} error={accountsError} filters={filters} setFilters={setFilters} />
          </Section>
          </div>

          <Section theme={theme} title="Day by day" bodyClassName="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] tabular-nums">
                <thead>
                  <tr className={`text-left text-xs ${theme.subtext}`}>
                    {["Day", "Visitors", "Page loads", "Landing", "Demo", "Guest", "Sign-ins", "New", "Active"].map((h, i) => (
                      <th key={h} className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.table.map((d) => (
                    <tr key={d.day} className={`border-t ${theme.cardBorder}`}>
                      <td className={`px-3 py-2 whitespace-nowrap ${theme.textSecondary}`}>{shortDay(d.day)}</td>
                      {["visitors", "views", "landing", "demo", "guest", "logins", "signups", "active"].map((k) => (
                        <td key={k} className={`px-3 py-2 text-right font-mono ${d[k] ? theme.text : theme.subtext}`}>{fmt(d[k])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
    </Page>
  );
}
