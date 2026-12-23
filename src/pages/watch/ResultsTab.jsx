// How the alerts turned out: how many sold and how fast, split by score or by
// rule (to tune the percentages), what the owner bought and what got away.
import React, { useMemo, useState } from "react";
import Panel from "../../components/Panel";
import { Segmented } from "../../components/ui";
import { scoreOf } from "../../utils/watchProfit";
import { estimate, groupRows, GROUPINGS, missedFinds, summary } from "../../utils/watchResults";
import { duration, Empty, Figures, ItemLine, moneyColor, Outcome, percent, signed, usd } from "./parts";

const PERIODS = [1, 7, 30].map((d) => ({ value: d, label: d === 1 ? "24 h" : `${d} days` }));
const DAY_MS = 24 * 60 * 60 * 1000;
const itemUrl = (r) => `https://csfloat.com/item/${r.id}`;

export default function ResultsTab({ theme, results: all, days, onDays }) {
  const [by, setBy] = useState("score");
  const results = useMemo(() => all.filter((r) => Date.now() - r.foundAt <= days * DAY_MS), [all, days]);
  const s = summary(results);
  const bought = results.filter((r) => r.boughtUsd);
  const missed = missedFinds(results);
  const missedSum = missed.reduce((sum, r) => sum + estimate(r).profitUsd, 0);

  const groupPicker = <Segmented theme={theme} small plain value={by} onChange={setBy} options={GROUPINGS} ariaLabel="Group by" />;

  return (
    <>
      <div className="mb-3 flex sm:justify-end">
        <Segmented theme={theme} small value={days} onChange={onDays} options={PERIODS} ariaLabel="Period" />
      </div>
      <Figures theme={theme} items={[
        { label: "Alerts", value: s.alerts, note: `${s.sold} sold so far` },
        { label: "Sold within an hour", value: percent(s.withinHour), note: s.medianMs == null ? null : `Half sold in under ${duration(s.medianMs)}` },
        { label: "You bought", value: s.bought, note: bought.length ? `for ${usd(bought.reduce((sum, r) => sum + r.boughtUsd, 0))}` : null },
        { label: "Missed profit", value: signed(missedSum), note: `${missed.length} sold to others, estimated at the alert` },
      ]} />

      <Panel
        theme={theme}
        title="Which alerts sell fast"
        className="mb-4"
        bodyClassName="p-3"
        aside={<span className="hidden sm:block">{groupPicker}</span>}
      >
        <div className="sm:hidden -mx-1.5 mb-2 overflow-x-auto">{groupPicker}</div>
        <div className="overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums" data-amounts-visible>
          <thead>
            <tr className={`text-[11px] text-right ${theme.subtext}`}>
              <th className="font-normal text-left pb-1.5 pr-3">{GROUPINGS.find((g) => g.value === by).label}</th>
              {["Alerts", "Sold in 1 h", "Time to sell", "Est. ROI", "Bought"].map((h) => <th key={h} className="font-normal pb-1.5 pl-3 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {groupRows(results, by).map((g) => (
              <tr key={g.label} className={`text-right ${g.alerts ? theme.text : theme.subtext}`}>
                <td className="text-left py-1.5 pr-3 whitespace-nowrap">{g.label}</td>
                <td className="pl-3">{g.alerts}</td>
                <td className="pl-3">{percent(g.withinHour)}</td>
                <td className="pl-3 whitespace-nowrap">{duration(g.medianMs)}</td>
                <td className="pl-3">{percent(g.roi, 1)}</td>
                <td className="pl-3">{g.bought}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className={`mt-2 text-xs ${theme.subtext}`}>
          Fast sales mean others found the price good too. A row that rarely sells within an hour is a sign to raise that limit.
        </p>
      </Panel>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Panel theme={theme} title="Bought from alerts" bodyClassName="p-1.5">
          {bought.length === 0 ? <Empty theme={theme}>None of these alerts are among your purchases yet.</Empty> : (
            <ul>
              {bought.map((r) => {
                const est = estimate(r);
                const done = r.item?.sold;
                const profit = done ? r.item.profit : est?.profitUsd;
                return (
                  <ItemLine
                    key={r.id} theme={theme} name={r.name} phase={r.phase} seed={r.paintSeed} href={itemUrl(r)}
                    facts={<><span>Bought for {usd(r.boughtUsd)}</span><span>Score {scoreOf(r) ?? "–"}</span></>}
                    value={profit == null ? "–" : signed(profit)}
                    valueStyle={moneyColor(profit)}
                    valueNote={done ? "earned" : "estimated"}
                  />
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel theme={theme} title="Best missed" bodyClassName="p-1.5">
          {missed.length === 0 ? <Empty theme={theme}>Nothing profitable has sold to someone else yet.</Empty> : (
            <ul>{missed.slice(0, 10).map((r) => <MissedLine key={r.id} theme={theme} result={r} />)}</ul>
          )}
        </Panel>
      </div>
    </>
  );
}

export function MissedLine({ theme, result: r }) {
  const est = estimate(r);
  return (
    <ItemLine
      theme={theme} name={r.name} phase={r.phase} seed={r.paintSeed} href={itemUrl(r)}
      facts={<><span>{usd(r.priceUsd)}</span><span>Score {scoreOf(r) ?? "–"}</span><Outcome result={r} theme={theme} /></>}
      value={est ? signed(est.profitUsd) : "–"}
      valueStyle={moneyColor(est?.profitUsd)}
      valueNote={est && `on ${est.label}`}
    />
  );
}
