// Site Statistics, Accounts: how far new accounts get, and everyone who has signed in.
import React, { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, ExternalLink } from "lucide-react";
import Panel from "../../components/Panel";
import { Segmented, Select } from "../../components/ui";
import { ACCOUNT_FILTERS, NO_FILTERS, accountSteps, accountView, visitsPerWeek } from "../../utils/accountList";
import { fmt, percentOf } from "../../utils/statsView";
import { Aside, Bar, Empty, RowsLoading, shortDay } from "./parts";

const JOINED_PERIODS = [
  { value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "any", label: "Everyone" },
];

// How far accounts get after signing in, and where the rest stop. A stop opens
// those accounts in "Who has signed in".
function NewUsers({ theme, accounts, error, joined, onPick }) {
  const { total, steps, stops } = useMemo(() => accountSteps(accounts || [], joined), [accounts, joined]);
  if (error && !accounts) return <Empty theme={theme}>Could not load the accounts: {error}</Empty>;
  if (!accounts) return <RowsLoading theme={theme} />;
  if (!total) return <Empty theme={theme}>No new accounts in this period.</Empty>;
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
                    {!s.of ? "Too early" : s.of === total ? ` · ${percentOf(s.value, s.of)}%` : ` of ${fmt(s.of)} · ${percentOf(s.value, s.of)}%`}
                  </span>
                </span>
              </div>
              <div className="mt-1.5"><Bar theme={theme} share={percentOf(s.value, s.of)} /></div>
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
                  {fmt(s.count)} <span className={theme.subtext}>· {percentOf(s.count, total)}%</span>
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

const ROWS = 25;
const ACCOUNT_COLUMNS = [
  ["visits", "Visits"], ["frequency", "Per week"], ["extension", "Extension"], ["seen", "Last visit"], ["joined", "Joined"],
];

// Everyone who has signed in: Steam profile, visits, extension, what they did.
function Accounts({ theme, accounts, error, filters, setFilters }) {
  const [sort, setSort] = useState({ key: "seen", desc: true });
  const [limit, setLimit] = useState(ROWS);
  const shown = useMemo(() => accountView(accounts || [], { filters, sort }), [accounts, filters, sort]);
  if (error && !accounts) return <div className="px-2.5"><Empty theme={theme}>Could not load the list: {error}</Empty></div>;
  if (!accounts) return <div className="px-2.5"><RowsLoading theme={theme} /></div>;
  if (!accounts.length) return <div className="px-2.5"><Empty theme={theme}>Nobody has signed in yet.</Empty></div>;
  const date = (ts) => (ts ? shortDay(new Date(ts).toISOString().slice(0, 10)) : "–");
  const cols = "xl:grid xl:grid-cols-[minmax(0,210px)_60px_72px_124px_minmax(0,1fr)_88px_56px] xl:gap-x-4";
  // "Today", "3 days ago", and the date once it's over a month.
  const ago = (ts) => {
    if (!ts) return "–";
    const days = Math.max(0, Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000));
    return days === 0 ? "Today" : days === 1 ? "Yesterday" : days <= 30 ? `${days} days ago` : date(ts);
  };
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
      <div className="flex flex-wrap items-center gap-1.5 pb-2">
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
      <div className="min-h-[240px]">
        <div className={`hidden ${cols} px-3 py-2 text-xs font-medium ${theme.subtext}`}>
          <span>Steam profile</span>{head("visits", "Visits")}{head("frequency", "Per week")}{head("extension", "Extension", false)}
          <span>What they have done</span>{head("seen", "Last visit")}{head("joined", "Joined")}
        </div>
        {!shown.length && <p className={`text-[13px] px-3 py-4 ${theme.subtext}`}>Nobody matches these filters.</p>}
        <ul className="space-y-1">
          {shown.slice(0, limit).map((a) => {
            const perWeek = visitsPerWeek(a);
            const done = doneBy(a);
            const pages = Object.entries(a.pages || {}).sort((x, y) => y[1] - x[1]);
            return (
              <li key={a.steamId} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${cols} px-3 py-2.5 rounded-lg text-[13px] tabular-nums ${theme.row} ${theme.textSecondary}`}>
                <a
                  href={`https://steamcommunity.com/profiles/${a.steamId}`}
                  target="_blank" rel="noreferrer"
                  className={`w-full flex items-center gap-2.5 min-w-0 hover:underline underline-offset-2 ${theme.text}`}
                >
                  {a.avatarUrl
                    ? <img src={a.avatarUrl} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-md" />
                    : <span className={`h-7 w-7 shrink-0 rounded-md ${theme.media}`} />}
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
                        {" "}{a.extension.lastSeen ? `active ${ago(a.extension.lastSeen).toLowerCase()}` : "never used"}
                      </span>
                    </>
                  ) : <span className={theme.subtext}>No</span>}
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
                <span className="xl:text-right whitespace-nowrap" title={a.seenAt ? date(a.seenAt) : undefined}>{label("Last visit")}{ago(a.seenAt)}</span>
                <span className="xl:text-right whitespace-nowrap">{label("Joined")}{date(a.joinedAt)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(Infinity)} className={`mt-1 h-9 rounded-lg text-[13px] font-medium ${theme.textSecondary} ${theme.itemHoverBg}`}>
          Show all {fmt(shown.length)}
        </button>
      )}
      <p className={`px-3 pt-3 pb-1.5 text-[11px] ${theme.subtext}`}>
        Visits are counted from Dec 26, 2026. Join dates are kept for 60 days.
      </p>
    </>
  );
}

export default function AccountsTab({ theme, accounts, error }) {
  const [joined, setJoined] = useState("30");
  const [filters, setFilters] = useState(NO_FILTERS);
  const listRef = useRef(null);
  const showStopped = (progress) => {
    setFilters({ ...NO_FILTERS, joined, progress });
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="space-y-4">
      <Panel
        theme={theme}
        title="Where new users stop"
        aside={<Segmented theme={theme} small plain ariaLabel="Joined in" options={JOINED_PERIODS} value={joined} onChange={setJoined} />}
      >
        <NewUsers theme={theme} accounts={accounts} error={error} joined={joined} onPick={showStopped} />
      </Panel>
      <div ref={listRef} className="scroll-mt-4">
        <Panel
          theme={theme}
          title="Who has signed in"
          aside={accounts && <Aside theme={theme}>{plural(accounts.length, "account")}</Aside>}
          bodyClassName="p-1.5"
        >
          <Accounts theme={theme} accounts={accounts} error={error} filters={filters} setFilters={setFilters} />
        </Panel>
      </div>
    </div>
  );
}
