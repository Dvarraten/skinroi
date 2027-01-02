// Site Statistics for the owner (ADMIN_STEAM_IDS), in four tabs (pages/admin/): Overview,
// Visitors, Accounts and Daily. Numbers come from GET /api/auth/me?stats=1 (daily counters,
// api/_lib/stats.js), the list of who has signed in from ?stats=1&accounts=1.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Bone } from "../components/Skeleton";
import { PageTabs } from "../components/TabsAndSearchbar";
import { Spinner, EmptyState, useFeedback } from "../components/feedback";
import { statsView } from "../utils/statsView";
import { STATS_TABS } from "../utils/subMenus";
import AccountsTab from "./admin/AccountsTab";
import DailyTab from "./admin/DailyTab";
import OverviewTab from "./admin/OverviewTab";
import VisitorsTab from "./admin/VisitorsTab";

async function getJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
  return body;
}

function Loading({ theme }) {
  return (
    <div role="status" aria-label="Loading" className={`motion-safe:animate-pulse r-card p-4 ${theme.card}`}>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }, (_, i) => <Bone key={i} theme={theme} className={`h-16 ${i === 0 ? "col-span-2 lg:col-span-1" : ""}`} />)}
      </div>
      <Bone theme={theme} className="mt-6 h-56 w-full" />
    </div>
  );
}

export default function AdminPage({ theme, tab, onTab }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [accountsError, setAccountsError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useFeedback();

  // Resolves to the error text, or null when both answers came.
  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    const more = refresh ? "&refresh=1" : "";
    const part = async (url, onData, onError) => {
      try {
        onData(await getJson(url));
        onError(null);
        return null;
      } catch (err) {
        const message = err.message || String(err);
        onError(message);
        return message;
      }
    };
    const errors = await Promise.all([
      part(`/api/auth/me?stats=1${more}`, setData, setError),
      part(`/api/auth/me?stats=1&accounts=1${more}`, (body) => setAccounts(body.accounts || []), setAccountsError),
    ]);
    setLoading(false);
    return errors.find(Boolean) || null;
  }, []);

  useEffect(() => { load(); }, [load]);

  const refresh = async () => {
    const failed = await load(true);
    if (failed) toast({ tone: "error", message: `Could not refresh: ${failed}` });
  };

  // "See all" sits far down on Overview: a new tab starts at its top.
  const tabsRef = useRef(null);
  const shownTab = useRef(tab);
  useEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    tabsRef.current?.closest("[data-page-scroll]")?.scrollTo(0, 0);
  }, [tab]);

  const view = useMemo(() => (data ? statsView(data) : null), [data]);
  const updated = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <Page>
      <PageHeader theme={theme} title="Site Statistics" hint="Your own account and visits are left out. Days are in UTC.">
        {updated && <span className={`text-xs ${theme.subtext}`}>Updated {updated}</span>}
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className={`h-9 px-3 inline-flex items-center gap-2 rounded-lg border text-[13px] transition-colors ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg} disabled:opacity-50`}
        >
          {loading ? <Spinner size={14} /> : <RefreshCw size={14} />} Refresh
        </button>
      </PageHeader>

      <div ref={tabsRef} className="mb-4 flex">
        <PageTabs theme={theme} tabs={STATS_TABS} value={tab} onChange={onTab} ariaLabel="Site Statistics view" />
      </div>

      {error && !data && tab !== "accounts" && (
        <EmptyState
          theme={theme}
          title="Could not load statistics"
          text={error}
          action={<button type="button" onClick={refresh} className={`h-9 px-3 rounded-lg text-[13px] font-medium ${theme.soft}`}>Try again</button>}
        />
      )}
      {!data && !error && tab !== "accounts" && <Loading theme={theme} />}
      {data?.enabled === false && (
        <p className={`mb-4 text-[13px] rounded-lg border px-3 py-2 ${theme.cardBorder} ${theme.subtext}`}>
          Counting is off here: it only runs on the production site (or with STATS_ENABLED=1).
        </p>
      )}

      {view && tab === "overview" && (
        <OverviewTab
          theme={theme} view={view} data={data} accounts={accounts} accountsError={accountsError} onTab={onTab}
          onNotes={(notes) => setData((d) => ({ ...d, notes }))}
          onForecast={(forecast) => { setData((d) => ({ ...d, forecast })); load(); }}
        />
      )}
      {view && tab === "visitors" && <VisitorsTab theme={theme} view={view} />}
      {tab === "accounts" && <AccountsTab theme={theme} accounts={accounts} error={accountsError} />}
      {view && tab === "daily" && <DailyTab theme={theme} view={view} notes={data.notes || []} totals={data.totals} />}
    </Page>
  );
}
