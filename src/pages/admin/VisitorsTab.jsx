// Site Statistics, Visitors: which sources and campaigns bring visitors, and which of them
// bring accounts.
import React from "react";
import Panel from "../../components/Panel";
import { fmt } from "../../utils/statsView";
import { Aside, Bar, Empty, ShareList } from "./parts";

// rows: [{ key, label, visitors, accounts }]. The bar compares visitors with the largest row.
function SourceTable({ theme, rows, name }) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  const cols = "grid grid-cols-[minmax(0,1fr)_60px_84px] sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)_60px_84px] items-center gap-x-4 px-2.5";
  const number = (n) => <span role="cell" className={`text-right font-mono font-medium tabular-nums ${n ? theme.text : theme.subtext}`}>{fmt(n)}</span>;
  return (
    <div role="table" aria-label={name}>
      <div role="row" className={`${cols} pb-2 text-xs font-medium ${theme.subtext}`}>
        <span role="columnheader">{name}</span>
        <span className="hidden sm:block" aria-hidden="true" />
        <span role="columnheader" className="text-right">Visitors</span>
        <span role="columnheader" className="text-right whitespace-nowrap">New accounts</span>
      </div>
      <div role="rowgroup" className="space-y-1">
        {rows.map((r) => (
          <div key={r.key} role="row" className={`${cols} h-9 rounded-lg text-[13px] ${theme.row}`}>
            <span role="cell" title={r.label} className={`truncate ${theme.textSecondary}`}>{r.label}</span>
            <span className="hidden sm:block" aria-hidden="true"><Bar theme={theme} share={(r.visitors / max) * 100} /></span>
            {number(r.visitors)}
            {number(r.accounts)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VisitorsTab({ theme, view }) {
  const aside = <Aside theme={theme}>30 days</Aside>;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:items-start">
      <div className="lg:col-span-2 min-w-0 space-y-4">
        <Panel theme={theme} title="Where they come from" aside={aside} bodyClassName="p-1.5 pt-2">
          {view.sources.length ? <SourceTable theme={theme} rows={view.sources} name="Source" /> : <div className="px-2.5"><Empty theme={theme}>No visitors yet</Empty></div>}
        </Panel>
        <Panel theme={theme} title="Campaigns" aside={aside} bodyClassName="p-1.5 pt-2">
          {view.campaigns.length > 0 && <SourceTable theme={theme} rows={view.campaigns} name="Campaign" />}
          <p className={`px-2.5 pt-3 pb-1.5 text-xs leading-relaxed ${theme.subtext}`}>
            Add <span className="font-mono break-all">?utm_source=reddit&amp;utm_campaign=name</span> to links you post.
          </p>
        </Panel>
      </div>
      <div className="min-w-0 space-y-4">
        <Panel theme={theme} title="Countries" aside={<Aside theme={theme}>Top 8, 30 days</Aside>}>
          <ShareList theme={theme} rows={view.countries} total={view.countriesTotal} />
        </Panel>
        <Panel theme={theme} title="Devices" aside={aside}>
          <ShareList theme={theme} rows={view.devices} total={view.devices.reduce((s, r) => s + r.value, 0)} />
        </Panel>
      </div>
    </div>
  );
}
