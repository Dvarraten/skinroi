// CSFloat Watch (owner only, in the navigation): new CSFloat listings that are
// cheap against Buff163, YouPin or the CSFloat buy orders.
// The program on the owner's computer (worker/, `npm run watch`) finds them
// and sends the Discord messages; this page lists them and holds its filters.
import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import Panel from "../components/Panel";
import PageHeader, { Page } from "../components/PageHeader";
import PatternChip from "../components/PatternChip";
import PhaseChip from "../components/PhaseChip";
import { EmptyState, Spinner, useFeedback } from "../components/feedback";
import { parseItemName } from "../components/itemCardParts";
import { WATCH_TABS } from "../utils/subMenus";
import { Chip, Field, Input, SectionTitle, Segmented, Select, Slider, Switch } from "../components/ui";
import { useListingWatch } from "../hooks/useListingWatch";
import { useWatchResults } from "../hooks/useWatchResults";
import { cleanWatchSettings, reasonText, risenTooMuch } from "../shared/listingWatch";
import { LOSS_COLOR, PROFIT_COLOR, WARN_COLOR } from "../themes/themes";
import { useItemImage } from "../utils/itemImages";
import { scoreOf, sortAlerts, watchProfits, WATCH_SORTS } from "../utils/watchProfit";
import { matchPurchases } from "../utils/watchResults";
import DailyTab from "./watch/DailyTab";
import ResultsTab from "./watch/ResultsTab";
import UndercutTab from "./watch/UndercutTab";
import { moneyColor, Outcome, signed, usd } from "./watch/parts";

// The program checks in every 5 min; past this it has stopped.
const RUNNING_MS = 11 * 60 * 1000;
const SORT_KEY = "skinroi-watch-sort";
const FOR_SALE_KEY = "skinroi-watch-for-sale";
// Sold, taken down or bought by the owner: nothing left to act on.
const isOver = (r) => !!r && (r.state === "sold" || r.state === "gone" || !!r.boughtUsd);

function ago(ms, now) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export default function WatchPage({ theme, items, valueHistory, onLimitsSeen, tab, onTab }) {
  const { data, error, load, saveSettings } = useListingWatch();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const [sortBy, setSortBy] = useState(() => {
    try { return localStorage.getItem(SORT_KEY) || "newest"; } catch { return "newest"; }
  });
  const changeSort = (value) => {
    setSortBy(value);
    try { localStorage.setItem(SORT_KEY, value); } catch {}
  };

  const [forSale, setForSale] = useState(() => {
    try { return localStorage.getItem(FOR_SALE_KEY) === "1"; } catch { return false; }
  });
  const toggleForSale = () => {
    setForSale(!forSale);
    try { localStorage.setItem(FOR_SALE_KEY, forSale ? "0" : "1"); } catch {}
  };

  const [days, setDays] = useState(7);
  const { results: raw, error: resultsError, load: loadResults } = useWatchResults(days);
  const results = useMemo(() => raw && matchPurchases(raw, items), [raw, items]);
  const outcomes = useMemo(() => new Map((results || []).map((r) => [r.id, r])), [results]);

  const newestLimit = data?.limits?.[0]?.at;
  useEffect(() => { if (newestLimit) onLimitsSeen(newestLimit); }, [newestLimit, onLimitsSeen]);

  // Earlier alerts outside the liquidity and price rise filters are hidden, not deleted.
  const minLiquidity = data?.settings.minLiquidity || 0;
  const liquid = (data?.alerts || []).filter((a) => (!minLiquidity || a.liquidity >= minLiquidity) && !risenTooMuch(a.trendPct, data.settings));
  const hidden = (data?.alerts.length || 0) - liquid.length;
  const alerts = sortAlerts(forSale ? liquid.filter((a) => !isOver(outcomes.get(a.id))) : liquid, sortBy);
  const over = liquid.length - alerts.length;

  return (
    <Page>
      <PageHeader theme={theme} title="CSFloat Watch" hint="New listings that are cheap right now.">
        {data && (
          <div className="flex items-start justify-between sm:justify-end gap-5">
            <Status theme={theme} status={data.status} on={data.settings.on} now={now} />
            <OnSwitch theme={theme} settings={data.settings} onSave={saveSettings} />
          </div>
        )}
      </PageHeader>

      {error && !data && (
        <EmptyState
          theme={theme}
          title="Could not load the watch"
          text={error}
          action={<button onClick={load} className={`h-9 px-3 rounded-lg text-[13px] font-medium ${theme.soft}`}>Try again</button>}
        />
      )}
      {!data && !error && <div className={`py-24 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>}

      {data && <RateLimits theme={theme} limits={data.limits || []} now={now} />}
      {data && (
        <div className="mb-3">
          <Segmented theme={theme} value={tab} onChange={onTab} options={WATCH_TABS} ariaLabel="CSFloat Watch view" />
        </div>
      )}
      {data && ["results", "daily"].includes(tab) && !results && (resultsError ? (
        <EmptyState
          theme={theme}
          title="Could not load the results"
          text={resultsError}
          action={<button onClick={loadResults} className={`h-9 px-3 rounded-lg text-[13px] font-medium ${theme.soft}`}>Try again</button>}
        />
      ) : <div className={`py-24 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>)}
      {data && tab === "undercut" && <UndercutTab theme={theme} on={data.settings.on} />}
      {data && tab === "results" && results && <ResultsTab theme={theme} results={results} days={days} onDays={setDays} />}
      {data && tab === "daily" && results && <DailyTab theme={theme} results={results} items={items} valueHistory={valueHistory} />}
      {data && tab === "alerts" && (
        <div className="flex flex-col lg:flex-row lg:items-start gap-4">
          <Panel
            theme={theme}
            title="Alerts"
            aside={liquid.length > 1 && (
              <div className="flex items-center gap-1.5">
                <Chip theme={theme} selected={forSale} onClick={toggleForSale}>Still for sale</Chip>
                <Select theme={theme} plain align="right" ariaLabel="Sort alerts by" className="w-[128px]" value={sortBy} onChange={changeSort} options={WATCH_SORTS} />
              </div>
            )}
            className="lg:flex-1"
            bodyClassName="p-1.5"
          >
            {alerts.length === 0 ? (
              <p className={`px-3 py-8 text-[13px] ${theme.subtext}`}>
                {over > 0 ? `All ${over} are sold or taken down.` : hidden > 0 ? "No alerts match your filters yet." : data.status
                  ? "Nothing cheap enough yet."
                  : "The watch has not run yet. Start it with npm run watch in worker/."}
              </p>
            ) : (
              <ul>{alerts.map((a) => <AlertRow key={a.id} alert={a} outcome={outcomes.get(a.id)} theme={theme} now={now} />)}</ul>
            )}
            {over > 0 && alerts.length > 0 && (
              <p className={`px-3 pb-3 pt-1 text-xs ${theme.subtext}`}>{over} sold or taken down hidden</p>
            )}
            {hidden > 0 && (
              <p className={`px-3 pb-3 pt-1 text-xs ${theme.subtext}`}>
                {hidden} earlier {hidden === 1 ? "alert" : "alerts"} outside your filters hidden
              </p>
            )}
          </Panel>
          <SettingsPanel theme={theme} settings={data.settings} onSave={saveSettings} />
        </div>
      )}
    </Page>
  );
}

// Turns the whole watch on or off, saved at once. The program asks for the
// settings every minute.
function OnSwitch({ theme, settings, onSave }) {
  const { toast } = useFeedback();
  const [saving, setSaving] = useState(false);
  const change = async (on) => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave({ ...settings, on });
      toast(on ? "Watch turned on. It starts within 2 minutes if the program is running." : "Watch turned off. It stops within 2 minutes.");
    } catch (err) {
      toast(`Could not save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="shrink-0 -mt-1.5">
      <Switch theme={theme} checked={settings.on} onChange={change} label={settings.on ? "Watch on" : "Watch off"} />
    </div>
  );
}

function Status({ theme, status, on, now }) {
  const running = status && now - status.at < RUNNING_MS;
  const paused = running && status.pausedUntil > now;
  const off = running && !on;
  const color = !on ? undefined : !running ? LOSS_COLOR : paused || status.error ? WARN_COLOR : PROFIT_COLOR;
  const text = !status ? "Not started"
    : off ? (status.off ? "Off, no alerts" : "Turning off")
    : !running ? `Stopped, last seen ${ago(status.at, now)}`
      : status.off ? "Turning on"
      : paused ? `Paused by CSFloat for ${Math.ceil((status.pausedUntil - now) / 60000)} min`
        : `Running, ${status.checked} listings checked`;
  return (
    <div className={`text-xs sm:text-right ${theme.subtext}`}>
      <p className={`flex items-center sm:justify-end gap-2 ${theme.textSecondary}`}>
        <span className="h-2 w-2 rounded-full shrink-0 bg-zinc-500" style={{ backgroundColor: color }} />
        {text}
      </p>
      {running && !status.off && (
        <p className="mt-0.5">
          {status.account ? `CSFloat account: ${status.account}` : "Not signed in to CSFloat"}
          {!status.discord && " · Discord is not set up"}
          {status.skipped > 0 && ` · ${status.skipped} not fully checked in time`}
        </p>
      )}
      {running && !off && status.error && !paused && (
        <p className="mt-0.5 flex items-start sm:justify-end gap-1.5 text-warn">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> <span className="max-w-md">{status.error}</span>
        </p>
      )}
    </div>
  );
}

const CALL_NAMES = { feed: "reading new listings", lowest: "looking up lowest listings", orders: "looking up buy orders", check: "checking a listing", account: "checking the account", trend: "reading price history", trades: "reading your purchases", undercut: "looking for undercuts", stall: "reading your listings" };
const clock = (ms) => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

// Every time CSFloat made the watch stop during the last day, with what is
// needed to fix it: which call, how many came before it, CSFloat's own limit.
function RateLimits({ theme, limits, now }) {
  const recent = limits.filter((l) => now - l.at < 24 * 3600 * 1000);
  if (!recent.length) return null;
  return (
    <Panel theme={theme} title="CSFloat rate limits, last 24 hours" className="mb-4">
      <p className={`flex items-start gap-2 text-[13px] ${theme.text}`}>
        <AlertTriangle size={14} className="mt-[3px] shrink-0 text-warn" />
        <span>
          CSFloat stopped the watch {recent.length === 1 ? "once" : `${recent.length} times`}. It starts again by itself, a little slower. The limit seems to be shared by everything on your connection, so the extension and your own searches on CSFloat count too.
        </span>
      </p>
      <ul className={`mt-2.5 space-y-1 text-xs ${theme.subtext}`}>
        {recent.slice(0, 5).map((l) => (
          <li key={l.at}>
            <span className={theme.textSecondary}>{clock(l.at)}</span>
            {": "}
            {l.kind === "429" ? "refused" : "quota used up"}
            {CALL_NAMES[l.call] && ` while ${CALL_NAMES[l.call]}`}
            {l.until > l.at && `, paused ${Math.max(1, Math.round((l.until - l.at) / 60000))} min`}
            {l.calls10m > 0 && `, ${l.calls10m} calls in the 10 min before`}
            {l.limit > 0 && `, CSFloat's limit ${l.limit}`}
            {l.left > 0 && `, the account itself had ${l.left} left`}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function AlertRow({ alert: a, outcome, theme, now }) {
  const { baseName, wear } = parseItemName(a.name);
  const fallback = useItemImage({ name: a.name });
  const [failed, setFailed] = useState(false);
  const image = (!failed && a.image) || fallback;
  const best = watchProfits(a)[0];
  const score = scoreOf(a);
  return (
    <li className={`flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 px-3 py-3 rounded-lg ${theme.itemHoverBg}`}>
      <span className="w-16 h-12 shrink-0">
        {image && <img src={image} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-contain" />}
      </span>
      <div className="flex-1 min-w-0 basis-[calc(100%-5.5rem)] sm:basis-0">
        <p className={`text-sm font-medium leading-snug break-words ${theme.text}`}>
          {baseName}
          <PhaseChip small name={a.name} phase={a.phase} className="ml-1.5 align-[1px]" />
          <PatternChip small name={a.name} seed={a.paintSeed} className="ml-1.5 align-[1px]" />
        </p>
        <p className={`mt-0.5 flex flex-wrap gap-x-2.5 text-[11px] ${theme.subtext}`}>
          {wear && <span>{wear}</span>}
          {a.float != null && <span className="font-mono" data-amounts-visible>{a.float.toFixed(4)}</span>}
          {a.stickers > 0 && <span>{a.stickers} {a.stickers === 1 ? "sticker" : "stickers"}</span>}
          <span>Liquidity {a.liquidity ?? "?"}</span>
          {a.trendPct != null && <span>Trend {a.trendPct > 0 ? "+" : ""}{a.trendPct}%</span>}
          <span>{ago(a.foundAt, now)}</span>
          <Outcome result={outcome} theme={theme} />
        </p>
        <p className={`mt-1 text-xs ${theme.textSecondary}`}>{a.reasons.map(reasonText).join(" · ")}</p>
      </div>
      <dl className="flex-1 sm:flex-none grid grid-cols-[1fr_1.6fr_auto] sm:grid-cols-[76px_132px_40px] gap-x-3 sm:text-right">
        <div>
          <dt className={`text-[11px] ${theme.subtext}`}>Price</dt>
          <dd className={`text-[13px] font-mono ${theme.text}`}>{usd(a.priceUsd)}</dd>
        </div>
        <div title={watchProfits(a).map((p) => `${p.label} ${usd(p.priceUsd)}: ${signed(p.profitUsd)} after fees`).join("\n") || undefined}>
          <dt className={`text-[11px] ${theme.subtext}`}>{best ? `Sell on ${best.label}` : "Profit"}</dt>
          <dd className={`text-[13px] font-mono ${moneyColor(best?.profitUsd)}`}>
            {best ? `${signed(best.profitUsd)} (${(best.roi * 100).toFixed(1)}%)` : "–"}
          </dd>
        </div>
        <div title="ROI, liquidity and price trend together, 0-100">
          <dt className={`text-[11px] ${theme.subtext}`}>Score</dt>
          <dd className={`text-[13px] font-mono font-semibold ${theme.text}`} data-amounts-visible>{score ?? "–"}</dd>
        </div>
      </dl>
      <a
        href={`https://csfloat.com/item/${a.id}`}
        target="_blank"
        rel="noreferrer"
        className={`press shrink-0 w-14 h-8 flex items-center justify-center rounded-md text-xs font-medium ${theme.soft}`}
      >
        {outcome?.state === "sold" || outcome?.state === "gone" ? "View" : "Buy"}
      </a>
    </li>
  );
}

const toForm = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? String(v) : v]));
const RULES = [
  ["buffOn", "buffPct", "Under Buff163", "At least this far under Buff163's lowest listing"],
  ["youpinOn", "youpinPct", "Under YouPin", "At least this far under YouPin's lowest listing"],
  ["orderOn", "orderPct", "Near buy order", "At most this far over the highest CSFloat buy order"],
];

function SettingsPanel({ theme, settings, onSave }) {
  const { toast } = useFeedback();
  const [form, setForm] = useState(() => toForm(settings));
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const parsed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? parseFloat(v) : v]));
  const valid = Object.values(parsed).every((v) => typeof v === "boolean" || Number.isFinite(v));
  // On / off has its own switch, which may have changed since the form opened.
  const dirty = Object.keys(settings).some((k) => k !== "on" && parsed[k] !== settings[k]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      setForm(toForm(await onSave(cleanWatchSettings({ ...parsed, on: settings.on }))));
      toast("Filters saved. The watch uses them within 5 minutes.");
    } catch (err) {
      toast(`Could not save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const number = (key, props) => (
    <Input theme={theme} type="number" min="0" step="any" value={form[key]} onChange={(e) => set(key)(e.target.value)} {...props} />
  );

  return (
    <Panel theme={theme} title="Filters" className="lg:w-[300px] lg:shrink-0">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field theme={theme} label="Min price">{number("minPrice", { prefix: "$", "aria-label": "Min price" })}</Field>
          <Field theme={theme} label="Max price">{number("maxPrice", { prefix: "$", "aria-label": "Max price" })}</Field>
        </div>
        <Field theme={theme} label="Max float" hint="Normal items, Buy Now only.">
          {number("maxFloat", { max: "1", "aria-label": "Max float" })}
        </Field>
        <div>
          <Slider
            theme={theme}
            label="Min liquidity"
            display={Number(form.minLiquidity) ? `${form.minLiquidity}` : "Any"}
            step={5}
            value={Number(form.minLiquidity)}
            onChange={set("minLiquidity")}
          />
          <p className={`mt-1 text-[11px] ${theme.subtext}`}>Items without a score get no alert.</p>
        </div>
        <div>
          <Switch theme={theme} checked={form.trendOn} onChange={set("trendOn")} label="Skip sudden price rises" hint="No alert when the last 7 days are more than this above the 3 weeks before" />
          {form.trendOn && number("trendMax", { suffix: "%", compact: true, className: "w-24 mt-1", "aria-label": "Highest price rise, percent" })}
        </div>
        <div className="space-y-3">
          <SectionTitle theme={theme}>Alert me when any of these is true</SectionTitle>
          {RULES.map(([on, pct, label, hint]) => (
            <div key={on}>
              <Switch theme={theme} checked={form[on]} onChange={set(on)} label={label} hint={hint} />
              {form[on] && number(pct, { suffix: "%", compact: true, className: "w-24 mt-1", "aria-label": `${label}, percent` })}
              {on === "youpinOn" && form.buffOn && form.youpinOn && (
                <div className="mt-3">
                  <Switch theme={theme} checked={form.bothOn} onChange={set("bothOn")} label="Must be under both" hint="Buff163 and YouPin count as one rule" />
                </div>
              )}
            </div>
          ))}
        </div>
        <button
          type="submit"
          disabled={!dirty || !valid || saving}
          className={`w-full h-9 coarse:h-11 sq-clip rounded-btn text-[13px] font-medium ${theme.primary} disabled:opacity-40`}
        >
          {saving ? "Saving…" : "Save filters"}
        </button>
      </form>
    </Panel>
  );
}
