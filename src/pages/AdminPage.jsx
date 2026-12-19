// Site statistics for the owner (ADMIN_STEAM_IDS): visitors, Steam sign-ins,
// new accounts, demo use and where visitors and new accounts come from
// (utm_source / utm_campaign or the referring site), over the last 30 days.
// Numbers come from GET /api/auth/me?stats=1 (daily counters, api/_lib/stats.js).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { RefreshCw } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/feedback";

const SOURCE_LABELS = {
  direct: "Direct / unknown", x: "X (Twitter)", reddit: "Reddit", google: "Google",
  youtube: "YouTube", discord: "Discord", tiktok: "TikTok", steam: "Steam",
  instagram: "Instagram", twitch: "Twitch", facebook: "Facebook",
  search: "Other search", other: "Other sites",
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

function Figure({ theme, label, value, hint }) {
  return (
    <div className={`py-3 pr-4 sm:pl-5 sm:first:pl-0 sm:border-l sm:first:border-l-0 ${theme.cardBorder}`}>
      <p className={`text-xs ${theme.subtext}`}>{label}</p>
      <p className={`mt-1 text-lg font-mono font-medium leading-tight ${theme.text}`}>{value}</p>
      {hint && <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{hint}</p>}
    </div>
  );
}

function Section({ theme, title, aside, children, className = "" }) {
  return (
    <section className={className}>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className={`text-sm font-semibold ${theme.text}`}>{title}</h2>
        {aside && <span className={`text-xs ${theme.subtext}`}>{aside}</span>}
      </div>
      {children}
    </section>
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
  const [loading, setLoading] = useState(false);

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

  useEffect(() => { load(); }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const daily = data.daily || [];
    const last7 = daily.slice(-7);
    const toRows = (obj, labels) => Object.entries(obj || {})
      .map(([key, value]) => ({ key, value, label: labels ? labels[key] || key : countryName(key) }))
      .sort((a, b) => b.value - a.value);
    return {
      daily,
      chart: daily.map((d) => ({ ...d, label: shortDay(d.day) })),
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
        title="Site statistics"
        hint="Only you can see this page. Counted without cookies; your own visits are left out. Days are UTC."
      >
        {updated && <span className={`text-xs ${theme.subtext}`}>Updated {updated}</span>}
        <button
          onClick={() => load(true)}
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

          <div className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-y ${theme.cardBorder}`}>
            <Figure theme={theme} label="Visitors, 7 days" value={fmt(data.totals.visitors7)} hint={`${fmt(data.totals.visitors30)} in 30 days`} />
            <Figure theme={theme} label="Steam sign-ins, 7 days" value={fmt(view.signins7)} />
            <Figure theme={theme} label="New accounts, 7 days" value={fmt(view.signups7)} />
            <Figure theme={theme} label="Demo starts, 7 days" value={fmt(view.demo7)} />
            <Figure theme={theme} label="Active users, 7 days" value={fmt(data.totals.active7)} hint={`${fmt(data.totals.active30)} in 30 days`} />
            <Figure theme={theme} label="Accounts in total" value={fmt(data.totals.accounts)} />
          </div>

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
                  />
                  <Bar dataKey="visitors" name="Visitors" fill={theme.chartLine} radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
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

          <Section theme={theme} title="Day by day">
            <div className={`overflow-x-auto border rounded-xl ${theme.cardBorder}`}>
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
