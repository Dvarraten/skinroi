// Site Statistics, Overview: how the last week went, each figure a button that draws it per
// day, then the way from visit to account, the best sources and the accounts.
import React, { useMemo, useState } from "react";
import { Bar as ChartBar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, X } from "lucide-react";
import Panel from "../../components/Panel";
import { Input } from "../../components/ui";
import { useFeedback } from "../../components/feedback";
import { accountSteps } from "../../utils/accountList";
import { changePct, fmt, percentOf } from "../../utils/statsView";
import { Aside, Empty, RowsLoading, SeeAll, ShareList, shortDay } from "./parts";

function Change({ theme, now, before }) {
  const pct = changePct(now, before);
  const tone = pct > 0 ? "text-profit" : pct < 0 ? "text-loss" : theme.subtext;
  return (
    <span className={`block mt-1 text-xs whitespace-nowrap ${theme.subtext}`}>
      {pct != null && <span className={`font-mono font-medium tabular-nums ${tone}`}>{pct > 0 ? "+" : pct < 0 ? "−" : ""}{Math.abs(pct)}%</span>}
      {pct != null && " "}from {fmt(before)}
    </span>
  );
}

function MetricButton({ theme, metric, on, onClick, className = "" }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-w-0 px-3 py-2.5 rounded-lg text-left ${on ? theme.rowActive : theme.row} ${className}`}
    >
      <span className={`block text-xs font-medium ${on ? theme.text : theme.subtext}`}>{metric.label}</span>
      <span className={`block mt-1 text-2xl leading-7 font-mono font-medium tracking-tight tabular-nums ${theme.text}`}>{fmt(metric.week)}</span>
      <Change theme={theme} now={metric.week} before={metric.before} />
    </button>
  );
}

function DayTooltip({ active, payload, theme, metricLabel, notes }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div
      className={`max-w-[240px] px-3 py-2 rounded-lg border text-xs ${theme.text}`}
      style={{ backgroundColor: theme.chartTooltipBg, borderColor: theme.chartTooltipBorder }}
    >
      <p className={theme.subtext}>{shortDay(row.day)}{row.today && ", so far"}</p>
      <p className="mt-0.5"><span className="font-mono font-medium tabular-nums">{fmt(payload[0].value)}</span> {metricLabel.toLowerCase()}</p>
      {notes.filter((n) => n.day === row.day).map((n) => <p key={n.id} className={`mt-1 break-words ${theme.textSecondary}`}>{n.text}</p>)}
    </div>
  );
}

function DayChart({ theme, daily, metric, notes }) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = useMemo(() => daily.map((d) => ({ ...d, today: d.day === today })), [daily, today]);
  const marked = [...new Set(notes.map((n) => n.day))].filter((d) => daily.some((x) => x.day === d));
  return (
    <div className="h-56" role="img" aria-label={`${metric.label} per day, last 30 days`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={theme.chartGrid} vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: theme.chartGrid, opacity: 0.6 }} content={<DayTooltip theme={theme} metricLabel={metric.label} notes={notes} />} />
          {marked.map((d) => <ReferenceLine key={d} x={d} stroke={theme.chartAxis} strokeDasharray="3 3" />)}
          <ChartBar dataKey={metric.key} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false}>
            {/* Today isn't over, so its bar is fainter. */}
            {rows.map((r) => <Cell key={r.day} fill={theme.chartLine} fillOpacity={r.today ? 0.5 : 1} />)}
          </ChartBar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Notes on days ("posted on Reddit"), marked in the chart above them.
function Notes({ theme, notes, onChange }) {
  const [adding, setAdding] = useState(false);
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
    if (await send({ day, text })) { setText(""); setAdding(false); }
  };
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3 min-h-8">
        <h3 className={`text-[13px] font-medium ${theme.text}`}>Notes</h3>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className={`tap-y relative inline-flex items-center gap-1.5 h-8 pl-2.5 pr-3 rounded-lg text-xs font-medium ${theme.soft}`}>
            <Plus size={14} /> Add note
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={add} className="mt-2 mb-1 flex flex-wrap gap-2">
          <Input theme={theme} compact type="date" className="w-[150px]" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Day of the note" />
          <Input theme={theme} compact autoFocus className="flex-1 min-w-[180px]" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} placeholder="What happened, like Posted on Reddit" aria-label="Note" />
          <button type="submit" disabled={busy || !text.trim() || !day} className={`h-8 px-3 rounded-lg text-xs font-medium disabled:opacity-40 ${theme.primary}`}>Save</button>
          <button type="button" onClick={() => setAdding(false)} className={`h-8 px-3 rounded-lg text-xs font-medium ${theme.textSecondary} ${theme.itemHoverBg}`}>Cancel</button>
        </form>
      )}
      {notes.length > 0 ? (
        <ul className="mt-1 max-h-40 overflow-y-auto">
          {notes.map((n) => (
            <li key={n.id} className="group flex items-center gap-3 py-1 text-[13px]">
              <span className={`w-14 shrink-0 text-xs ${theme.subtext}`}>{shortDay(n.day)}</span>
              <span className={`min-w-0 break-words ${theme.textSecondary}`}>{n.text}</span>
              <button type="button" disabled={busy} onClick={() => send({ remove: n.id })} aria-label={`Remove the note ${n.text}`} className={`on-hover tap relative ml-auto shrink-0 p-1 rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      ) : !adding && <Empty theme={theme}>Write down what you posted and when, and it is marked in the chart.</Empty>}
    </div>
  );
}

function AccountsPanel({ theme, total, accounts, error, onOpen }) {
  const now = useMemo(() => {
    if (!accounts) return null;
    const paired = accounts.filter((a) => a.extension);
    const weekAgo = Date.now() - 7 * 86400000;
    const stops = accountSteps(accounts, "any").stops.filter((s) => s.value !== "done" && s.count);
    return {
      rows: [
        { key: "items", label: "Have added items", value: accounts.filter((a) => (a.held || 0) + (a.sold || 0) > 0).length },
        { key: "paired", label: "Have the extension", value: paired.length },
        { key: "active", label: "Used the extension in 7 days", value: paired.filter((a) => a.extension.lastSeen > weekAgo).length },
      ],
      stop: stops.sort((a, b) => b.count - a.count)[0],
    };
  }, [accounts]);
  return (
    <Panel theme={theme} title="Accounts" aside={<SeeAll theme={theme} label="See all" onClick={onOpen} />}>
      <p className="mb-5 flex items-baseline gap-2">
        <span className={`text-2xl leading-7 font-mono font-medium tracking-tight tabular-nums ${theme.text}`}>{fmt(total)}</span>
        <span className={`text-xs ${theme.subtext}`}>in total</span>
      </p>
      {!now ? (error ? <Empty theme={theme}>Could not load the accounts: {error}</Empty> : <RowsLoading theme={theme} rows={3} />) : (
        <>
          <ShareList theme={theme} rows={now.rows} total={accounts.length} empty="Nobody has signed in yet" />
          {now.stop && (
            <p className={`mt-auto pt-5 text-[13px] ${theme.textSecondary}`}>
              <span className="font-medium text-warn">Most stop here:</span> {now.stop.label.toLowerCase()} ({percentOf(now.stop.count, accounts.length)}%)
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

const TOP_SOURCES = 5;

export default function OverviewTab({ theme, view, data, accounts, accountsError, onNotes, onTab }) {
  const [picked, setPicked] = useState("visitors");
  const metric = view.metrics.find((m) => m.key === picked);
  const notes = data.notes || [];
  const sources = view.sources.filter((s) => s.visitors).map((s) => ({ ...s, value: s.visitors }));
  return (
    <div className="space-y-4">
      <Panel theme={theme} title="Last 7 days" aside={<Aside theme={theme}>Compared with the week before</Aside>} bodyClassName="p-1.5">
        <div role="group" aria-label="Figure in the chart" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1">
          {view.metrics.map((m, i) => (
            <MetricButton key={m.key} theme={theme} metric={m} on={m.key === picked} onClick={() => setPicked(m.key)} className={i === 0 ? "col-span-2 lg:col-span-1" : ""} />
          ))}
        </div>
        <div className="px-2.5 pt-5 pb-2.5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className={`text-[13px] font-medium ${theme.text}`}>{metric.label} per day</h3>
            <p className={`text-xs ${theme.subtext}`}><span className={`font-mono font-medium tabular-nums ${theme.text}`}>{fmt(metric.month)}</span> in 30 days</p>
          </div>
          <DayChart theme={theme} daily={view.daily} metric={metric} notes={notes} />
          <Notes theme={theme} notes={notes} onChange={onNotes} />
        </div>
      </Panel>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel theme={theme} title="From visit to account" aside={<Aside theme={theme}>30 days</Aside>}>
          <ShareList theme={theme} rows={view.funnel} total={view.funnel[0].value} empty="No visitors yet" />
        </Panel>
        <Panel theme={theme} title="Top sources" aside={<SeeAll theme={theme} label="See all" onClick={() => onTab("visitors")} />}>
          <ShareList theme={theme} rows={sources.slice(0, TOP_SOURCES)} total={sources.reduce((s, r) => s + r.value, 0)} empty="No visitors yet" />
        </Panel>
        <AccountsPanel theme={theme} total={data.totals.accounts} accounts={accounts} error={accountsError} onOpen={() => onTab("accounts")} />
      </div>
    </div>
  );
}
