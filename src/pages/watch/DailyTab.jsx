// One day at a time: profit, purchases, what the inventory is worth, the
// alerts of the day and the best ones that got away.
import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Panel from "../../components/Panel";
import { localDay } from "../../utils/portfolioValue";
import { sortAlerts } from "../../utils/watchProfit";
import { daySummary, missedFinds, summary } from "../../utils/watchResults";
import { MissedLine } from "./ResultsTab";
import { duration, Empty, Figures, ItemLine, moneyColor, percent, signed, usd } from "./parts";

// Results are always loaded for at least this many days.
const DAYS_BACK = 6;
const shift = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n).getTime());
};
const dayName = (day, today) => {
  if (day === today) return "Today";
  if (day === shift(today, -1)) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
};

export default function DailyTab({ theme, results, items, valueHistory }) {
  const today = localDay();
  const [day, setDay] = useState(today);
  const d = daySummary({ day, results, items, valueHistory });
  const s = summary(d.alerts);
  const missed = missedFinds(d.alerts);
  const open = sortAlerts(d.alerts.filter((r) => r.state === "listed"), "score");
  const arrow = `h-8 w-8 flex items-center justify-center rounded-lg ${theme.soft} disabled:opacity-40`;

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <button aria-label="Day before" className={arrow} disabled={day <= shift(today, -DAYS_BACK)} onClick={() => setDay(shift(day, -1))}><ChevronLeft size={15} /></button>
        <button aria-label="Day after" className={arrow} disabled={day >= today} onClick={() => setDay(shift(day, 1))}><ChevronRight size={15} /></button>
        <h2 className={`ml-1 text-[15px] font-semibold ${theme.text}`}>{dayName(day, today)}</h2>
      </div>

      <Figures theme={theme} items={[
        { label: "Profit", value: signed(d.profit), style: moneyColor(d.profit), note: d.sold.length ? `${d.sold.length} sold, ${percent(d.roi, 1)} ROI` : "Nothing sold" },
        { label: "Bought", value: usd(d.spent), note: `${d.bought.length} ${d.bought.length === 1 ? "item" : "items"}` },
        {
          label: "Inventory value", value: usd(d.value),
          note: d.value == null ? "Saved when you open Portfolio" : d.valueChange == null ? "After fees" : `${signed(d.valueChange)} since ${dayName(d.valueSince, today).replace("Yesterday", "yesterday")}`,
        },
        { label: "Alerts", value: s.alerts, note: s.sold ? `${s.sold} sold, half in under ${duration(s.medianMs)}` : "None sold yet" },
      ]} />

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Panel theme={theme} title="Best missed" bodyClassName="p-1.5">
          {missed.length === 0 ? <Empty theme={theme}>No profitable alert sold to someone else.</Empty> : (
            <ul>{missed.slice(0, 5).map((r) => <MissedLine key={r.id} theme={theme} result={r} />)}</ul>
          )}
        </Panel>
        <Panel theme={theme} title="Still for sale, best score first" bodyClassName="p-1.5">
          {open.length === 0 ? <Empty theme={theme}>None of the day's alerts are still up.</Empty> : (
            <ul>{open.slice(0, 5).map((r) => <MissedLine key={r.id} theme={theme} result={r} />)}</ul>
          )}
        </Panel>
        <Trades theme={theme} title="Sold" items={d.sold} empty="Nothing sold." line={(i) => ({ value: signed(i.profit), valueStyle: moneyColor(i.profit), facts: <span>Cost {usd(i.purchasePrice)}</span> })} />
        <Trades theme={theme} title="Bought" items={d.bought} empty="Nothing bought." line={(i) => ({ value: usd(i.purchasePrice) })} />
      </div>
    </>
  );
}

function Trades({ theme, title, items, empty, line }) {
  return (
    <Panel theme={theme} title={title} bodyClassName="p-1.5">
      {items.length === 0 ? <Empty theme={theme}>{empty}</Empty> : (
        <ul className="max-h-[340px] overflow-y-auto">
          {items.map((i) => <ItemLine key={i.id} theme={theme} name={i.itemName} seed={i.paintSeed} {...line(i)} />)}
        </ul>
      )}
    </Panel>
  );
}
