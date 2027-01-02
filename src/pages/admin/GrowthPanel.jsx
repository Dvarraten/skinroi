// Site Statistics, Overview: accounts and paired extensions against the prediction.
import React, { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "../../components/Panel";
import { Field, Input } from "../../components/ui";
import { useFeedback } from "../../components/feedback";
import { growthView } from "../../utils/growth";
import { fmt } from "../../utils/statsView";
import { ChartBox, Empty, FigureButton, postStats, RowsLoading, shortDay } from "./parts";

const perWeekText = (n) => `${Number(n.toFixed(1))} a week`;

function Standing({ theme, diff, predicted }) {
  const tone = diff > 0 ? "text-profit" : diff < 0 ? "text-loss" : theme.textSecondary;
  return (
    <>
      <span className={`font-medium ${tone}`}>{diff === 0 ? "On track" : `${fmt(Math.abs(diff))} ${diff > 0 ? "ahead" : "behind"}`}</span>
      , {fmt(predicted)} predicted
    </>
  );
}

const DASH = "5 4";
function LineKey({ theme, dashed, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="18" height="2" aria-hidden="true"><line x1="0" x2="18" y1="1" y2="1" strokeWidth="2" stroke={dashed ? theme.chartAxis : theme.chartLine} strokeDasharray={dashed ? DASH : undefined} /></svg>
      {children}
    </span>
  );
}

function GrowthTooltip({ active, payload, theme }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const line = (label, value) => value != null && (
    <p className="mt-0.5"><span className="font-mono font-medium tabular-nums">{fmt(Math.round(value))}</span> {label}</p>
  );
  return (
    <ChartBox theme={theme}>
      <p className={theme.subtext}>{shortDay(row.day)}</p>
      {line("actual", row.actual)}
      {line("predicted", row.predicted)}
    </ChartBox>
  );
}

function GrowthChart({ theme, view }) {
  const line = { type: "linear", strokeWidth: 2, dot: false, isAnimationActive: false };
  return (
    <div className="h-52" role="img" aria-label={`${view.label}: ${view.now} now, ${view.predicted} predicted`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={view.rows} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={theme.chartGrid} vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
          <YAxis allowDecimals={false} width={32} domain={[0, "auto"]} tick={{ fontSize: 11, fill: theme.chartAxis }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ stroke: theme.chartCrosshair, strokeDasharray: "3 3" }} content={<GrowthTooltip theme={theme} />} />
          <Line {...line} dataKey="predicted" stroke={theme.chartAxis} strokeDasharray={DASH} activeDot={{ r: 4, fill: theme.chartAxis, stroke: "none" }} />
          <Line {...line} dataKey="actual" stroke={theme.chartLine} activeDot={{ r: 4, fill: theme.chartLine, stroke: "none" }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function PaceForm({ theme, forecast, onSaved, onClose }) {
  const [pace, setPace] = useState({ accounts: String(forecast.accounts.perWeek), extension: String(forecast.extension.perWeek) });
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const valid = Object.values(pace).every((v) => v.trim() && Number(v) >= 0);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = await postStats({ forecast: { accounts: Number(pace.accounts), extension: Number(pace.extension) } });
      onSaved(body.forecast);
      onClose();
      toast({ message: "Prediction saved" });
    } catch (err) {
      toast({ tone: "error", message: `Could not save the prediction: ${err.message}` });
      setBusy(false);
    }
  };
  const field = (key, label) => (
    <Field theme={theme} label={label} className="w-[150px]">
      <Input theme={theme} compact type="number" min="0" step="any" inputMode="decimal" value={pace[key]} onChange={(e) => setPace((p) => ({ ...p, [key]: e.target.value }))} aria-label={label} />
    </Field>
  );
  return (
    <form onSubmit={save} className="px-2.5 pt-1.5 pb-4">
      <div className="flex flex-wrap items-end gap-2">
        {field("accounts", "New accounts a week")}
        {field("extension", "New extensions a week")}
        <button type="submit" disabled={busy || !valid} className={`h-8 px-3 rounded-lg text-xs font-medium disabled:opacity-40 ${theme.primary}`}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onClose} className={`h-8 px-3 rounded-lg text-xs font-medium ${theme.textSecondary} ${theme.itemHoverBg}`}>Cancel</button>
      </div>
      <p className={`mt-2 text-[11px] ${theme.subtext}`}>The comparison starts over from today's numbers.</p>
    </form>
  );
}

export default function GrowthPanel({ theme, forecast, daily, accounts, error, onForecast }) {
  const [picked, setPicked] = useState("accounts");
  const [editing, setEditing] = useState(false);
  const views = useMemo(() => (forecast && accounts ? growthView(forecast, daily, accounts) : null), [forecast, daily, accounts]);
  const view = views?.find((v) => v.key === picked);
  return (
    <Panel
      theme={theme}
      title="Growth against prediction"
      aside={views && !editing && (
        <button type="button" onClick={() => setEditing(true)} className={`tap-y relative h-7 px-2 rounded-md text-xs font-medium whitespace-nowrap ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
          Change pace
        </button>
      )}
      bodyClassName="p-1.5"
    >
      {!views ? (
        <div className="px-2.5">
          {error || !forecast ? <Empty theme={theme}>Could not load the prediction. Refresh to try again.</Empty> : <RowsLoading theme={theme} rows={4} />}
        </div>
      ) : (
        <>
          {editing && <PaceForm theme={theme} forecast={forecast} onSaved={onForecast} onClose={() => setEditing(false)} />}
          <div role="group" aria-label="Growth in the chart" className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {views.map((v) => (
              <FigureButton key={v.key} theme={theme} label={v.label} value={v.now} on={v.key === picked} onClick={() => setPicked(v.key)}>
                <Standing theme={theme} diff={v.diff} predicted={v.predicted} />
              </FigureButton>
            ))}
          </div>
          <div className="px-2.5 pt-5 pb-2.5">
            <div className={`mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs ${theme.subtext}`}>
              <div className="flex gap-4">
                <LineKey theme={theme}>Actual</LineKey>
                <LineKey theme={theme} dashed>Predicted, {perWeekText(view.perWeek)}</LineKey>
              </div>
              <p><span className={`font-mono font-medium tabular-nums ${theme.text}`}>{fmt(view.endPredicted)}</span> predicted by {shortDay(view.end)}</p>
            </div>
            <GrowthChart theme={theme} view={view} />
          </div>
        </>
      )}
    </Panel>
  );
}
