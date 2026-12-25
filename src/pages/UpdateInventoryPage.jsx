// Update inventory, opened from the small button in Portfolio's toolbar:
// compares the portfolio with the public Steam inventory and lists held items
// that are no longer there (utils/inventorySync.js), to mark sold or remove.
// Items in Steam that aren't tracked yet are left to Import inventory, which
// the header links to.
// Steam often refuses the server, and then only the extension can read the
// inventory. So without it in this browser and without a current inventory,
// the page says so and links to it instead of using another computer's old copy.
import React, { useMemo } from "react";
import { Download, Lock, Puzzle, RefreshCw } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/feedback";
import { useSteamInventory } from "../hooks/useSteamInventory";
import { useImportDismissed } from "../hooks/useImportDismissed";
import { planMissing } from "../utils/inventorySync";
import { groupInventory } from "../utils/inventoryImport";
import { EXTENSION_MIN_VERSION, EXTENSION_PAGE_URL, extensionMissingHere } from "../utils/extension";
import { timeAgo } from "./trades/cardParts";
import GoneFromSteam from "./GoneFromSteam";

// The most items the server and the extension read (3 pages of 2000).
const MAX_READ = 6000;
const OLD_COPY_MS = 2 * 60 * 60 * 1000;

export default function UpdateInventoryPage({ theme, user, demo = false, items, outgoing = [], extension, onResolveMissing, onStorage, onOpenImport }) {
  const inv = useSteamInventory(demo);
  const { dismissed: importDismissed } = useImportDismissed(user?.steamId, demo);
  const gone = useMemo(() => planMissing(items, inv.rows, { now: inv.fetchedAt || Date.now() }), [items, inv.rows, inv.fetchedAt]);
  // The extension's last copy, when Steam refused the server.
  const oldCopy = inv.source === "extension" && Date.now() - inv.fetchedAt > OLD_COPY_MS;
  const noExtension = !demo && extensionMissingHere();
  const needsExtension = noExtension && !inv.loading && (inv.error ? ["rate_limited", "steam_error"].includes(inv.code) : oldCopy || (!inv.complete && !(inv.total > MAX_READ)));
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
        hint="Items in your portfolio that are no longer in your Steam inventory. Pick them and say what happened: sold, moved to a storage unit, or remove them."
      >
        {!inv.loading && !inv.error && !needsExtension && newCount > 0 && onOpenImport && (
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
      ) : needsExtension ? (
        <EmptyState
          theme={theme}
          icon={Puzzle}
          title="The SkinROI extension isn't installed on this computer"
          text={`Steam didn't answer our server, so the extension has to read your inventory. Install it in Chrome or Edge${extension?.connected ? " and pair it here (this disconnects your other computer)" : " and pair it from the account menu"}, then reload this page. Already installed? Update it to ${EXTENSION_MIN_VERSION} or later.`}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <a href={EXTENSION_PAGE_URL} target="_blank" rel="noreferrer" className={`inline-flex items-center h-9 px-4 rounded-lg text-sm font-medium ${theme.primary}`}>Get the extension</a>
              <button onClick={() => window.location.reload()} className={`h-9 px-4 rounded-lg text-sm font-medium ${theme.soft}`}>Reload page</button>
            </div>
          }
        />
      ) : inv.error ? (
        <EmptyState
          theme={theme}
          icon={Lock}
          title="Couldn't read your Steam inventory"
          text={inv.error}
          action={<button onClick={inv.reload} className={`h-9 px-4 rounded-lg text-sm font-medium ${theme.primary}`}>Try again</button>}
        />
      ) : (
        <>
          {noExtension && (
            <p className={`mb-4 text-xs ${theme.subtext}`}>
              The SkinROI extension isn't installed on this computer. It reads your inventory when Steam doesn't answer our server.{" "}
              <a href={EXTENSION_PAGE_URL} target="_blank" rel="noreferrer" className={`underline underline-offset-2 ${theme.textHover}`}>Get the extension</a>
            </p>
          )}
          {oldCopy && (
            <p className={`mb-4 text-xs ${theme.subtext}`}>
              Steam didn't answer our server, so this is your inventory as the extension last sent it, {timeAgo(inv.fetchedAt)}. Items that left Steam after that aren't listed yet.
            </p>
          )}
          <GoneFromSteam
            theme={theme}
            btn={btn}
            missing={gone.missing}
            stored={gone.stored}
            trades={outgoing}
            skipped={gone.skipped}
            complete={inv.complete}
            tooBig={inv.total > MAX_READ}
            onResolve={onResolveMissing}
            onStorage={onStorage}
          />
        </>
      )}
    </Page>
  );
}
