// Update inventory, opened from the small button in Portfolio's toolbar:
// compares the portfolio with the public Steam inventory and lists held items
// that are no longer there (utils/inventorySync.js), to mark sold or remove.
// Items in Steam that aren't tracked yet are left to Import inventory, which
// the header links to.
import React, { useMemo } from "react";
import { Download, Lock, RefreshCw } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/feedback";
import { useSteamInventory } from "../hooks/useSteamInventory";
import { useImportDismissed } from "../hooks/useImportDismissed";
import { planMissing } from "../utils/inventorySync";
import { groupInventory } from "../utils/inventoryImport";
import GoneFromSteam from "./GoneFromSteam";

export default function UpdateInventoryPage({ theme, user, demo = false, items, onResolveMissing, onDismissMissing, onOpenImport }) {
  const inv = useSteamInventory(demo);
  const { dismissed: importDismissed } = useImportDismissed(user?.steamId, demo);
  const gone = useMemo(() => planMissing(items, inv.rows), [items, inv.rows]);
  const newCount = useMemo(
    () => groupInventory(inv.rows, items, { dismissed: importDismissed }).reduce((n, g) => n + g.copies.length, 0),
    [inv.rows, items, importDismissed],
  );

  const btn = `inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;

  return (
    <Page>
      <PageHeader
        theme={theme}
        title="Update inventory"
        hint="Items in your portfolio that are no longer in your Steam inventory. Add a price to mark one sold, leave it empty to remove it, or dismiss it to keep it in your portfolio (storage unit items aren't visible to Steam)."
      >
        {!inv.loading && !inv.error && newCount > 0 && onOpenImport && (
          <button onClick={onOpenImport} className={btn} title="Steam items you don't track yet">
            <Download size={13} /> Import {newCount} new
          </button>
        )}
        {!demo && (
          <button onClick={inv.reload} disabled={inv.loading} className={btn}>
            <RefreshCw size={13} className={inv.loading ? "motion-safe:animate-spin" : ""} /> Reload
          </button>
        )}
      </PageHeader>

      {inv.loading ? (
        <div className={`flex items-center justify-center gap-2 py-24 text-sm ${theme.subtext}`}>
          <Spinner /> Reading your Steam inventory…
        </div>
      ) : inv.error ? (
        <EmptyState
          theme={theme}
          icon={Lock}
          title="Couldn't read your Steam inventory"
          text={inv.error}
          action={<button onClick={inv.reload} className={`h-9 px-4 rounded-lg text-sm font-medium ${theme.primary}`}>Try again</button>}
        />
      ) : (
        <GoneFromSteam
          theme={theme}
          btn={btn}
          missing={gone.missing}
          dismissed={gone.dismissed}
          skipped={gone.skipped}
          complete={inv.complete}
          onResolve={onResolveMissing}
          onDismiss={onDismissMissing}
        />
      )}
    </Page>
  );
}
