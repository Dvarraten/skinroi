// Manual item entry: the form, the Steam import shortcut and what was added
// lately. Rendered as a tab of the Add page.
import React, { useMemo, useState } from "react";
import { Download, X } from "lucide-react";
import AddItemForm from "../components/AddItemForm";
import Panel from "../components/Panel";
import { PlatformBadge } from "../components/PlatformBadge";
import { useItemImage } from "../utils/itemImages";
import { hasImportedInventory } from "../utils/steamImport";
import { importDone } from "../utils/inventoryImport";
import { LOSS_COLOR, PROFIT_COLOR, WARN_COLOR } from "../themes/themes";

const readFlag = (key) => { try { return !!localStorage.getItem(key); } catch { return false; } };
const writeFlag = (key) => { try { localStorage.setItem(key, "1"); } catch { /* ignore */ } };

// Red notice for signed-in users who haven't imported their Steam inventory
// yet. Gone once an import has added items (or ImportPage marked it done),
// or when closed (per account).
function ImportNotice({ theme, onImport, onClose }) {
  return (
    <div
      role="status"
      className="relative rounded-xl border p-4 pr-10"
      style={{ borderColor: `${LOSS_COLOR}59`, backgroundColor: `${LOSS_COLOR}14` }}
    >
      <div className="flex items-start gap-3">
        <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: LOSS_COLOR }} />
        <div className="min-w-0">
          <p className={`text-[13px] font-semibold ${theme.text}`}>Import your Steam inventory</p>
          <p className={`mt-1 text-xs leading-relaxed ${theme.textSecondary}`}>
            You haven't imported your inventory yet. Add every skin you own in one go
            instead of typing them in one by one. Your Steam inventory needs to be public.
          </p>
          <button
            type="button"
            onClick={onImport}
            className="mt-3 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium text-white hover:opacity-90"
            style={{ backgroundColor: LOSS_COLOR }}
          >
            <Download size={14} />
            Import inventory
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Hide this notice"
        className={`absolute top-2.5 right-2.5 p-1 rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
      >
        <X size={14} />
      </button>
    </div>
  );
}

function HistoryThumb({ item }) {
  const url = useItemImage({ directIconUrl: item.iconUrl, name: item.itemName });
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <div className="w-10 h-8 shrink-0" />;
  return (
    <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="w-10 h-8 object-contain shrink-0" />
  );
}

// Holding, on hold or sold: a dot and a word, colour only on the dot.
function Status({ item, theme }) {
  const [text, color] = item.sold
    ? ["Sold", null]
    : item.pending ? ["On hold", WARN_COLOR] : ["Holding", PROFIT_COLOR];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${theme.subtext}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${color ? "" : "bg-zinc-500"}`} style={color ? { backgroundColor: color } : undefined} />
      {text}
    </span>
  );
}

const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

export default function AddItemPage({
  formData, setFormData, handleAddItem, theme,
  exchangeRate, currencySymbol, displayCurrency, priceRef,
  items,
  canImport = false, onImportSteam, onLogin, demo = false, steamId = null, itemsReady = true,
}) {
  const hideKey = `skinroi-import-notice-hidden-${steamId}`;
  // The demo shows the notice too (its portfolio starts empty) but never
  // writes the closed state to localStorage.
  const [noticeHidden, setNoticeHidden] = useState(() => !demo && readFlag(hideKey));
  const showNotice = canImport && itemsReady && !noticeHidden
    && !importDone(steamId) && !hasImportedInventory(items);
  const trackedItems = useMemo(() => items.filter(i => !i.isTransaction), [items]);
  const recent = useMemo(
    () => [...trackedItems].sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 30),
    [trackedItems]
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
      <div className="md:col-span-2 space-y-4">
        {showNotice && (
          <ImportNotice
            theme={theme}
            onImport={onImportSteam}
            onClose={() => { if (!demo) writeFlag(hideKey); setNoticeHidden(true); }}
          />
        )}
        <Panel theme={theme} title="Add item" bodyClassName="p-5">
          <AddItemForm
            formData={formData} setFormData={setFormData}
            handleAddItem={handleAddItem} theme={theme}
            exchangeRate={exchangeRate} currencySymbol={currencySymbol} displayCurrency={displayCurrency}
            priceRef={priceRef}
          />
        </Panel>

        {/* Steam inventory import (the red notice above takes its place
            until the first import) */}
        {!showNotice && (
          <Panel theme={theme} title="Have many items already?">
            <p className={`text-xs ${theme.subtext}`}>
              {canImport
                ? "Pick items from your CS2 inventory and add them all at once. Your inventory needs to be public on Steam."
                : demo
                  ? "Not available in the demo. Sign in with Steam to import your own inventory."
                  : "Sign in with Steam to import your whole CS2 inventory at once."}
            </p>
            <button
              onClick={canImport ? onImportSteam : onLogin}
              className={`mt-3 self-start flex items-center gap-1.5 h-9 px-3 rounded-lg text-[13px] font-medium transition-colors ${canImport ? theme.soft : `border ${theme.cardBorder} ${theme.text} ${theme.itemHoverBg}`}`}
            >
              <Download size={14} />
              {canImport ? "Import from Steam" : "Sign in with Steam"}
            </button>
          </Panel>
        )}
      </div>

      {/* Recently added */}
      <Panel
        theme={theme}
        className="md:col-span-3"
        bodyClassName="p-0 overflow-hidden"
        title="Recently added"
        aside={trackedItems.length > 0 && (
          <span className={`text-xs ${theme.subtext}`}>{recent.length} of {trackedItems.length}</span>
        )}
      >

        {recent.length === 0 ? (
          <p className={`px-5 py-10 text-center text-[13px] ${theme.subtext}`}>
            Nothing here yet. Items you add show up in this list.
          </p>
        ) : (
          <ul className="overflow-y-auto max-h-[560px]">
            {recent.map(item => (
              <li key={item.id} className={`flex items-center gap-3 px-5 py-2.5 border-b last:border-b-0 ${theme.panelBorder}`}>
                <HistoryThumb item={item} />
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] font-medium truncate ${theme.text}`} title={item.itemName}>{item.itemName}</p>
                  <div className={`flex items-center gap-2 text-xs ${theme.subtext}`}>
                    <Status item={item} theme={theme} />
                    {item.datePurchased && <span>{shortDate(item.datePurchased)}</span>}
                  </div>
                </div>
                {item.platform && (
                  <span className={`hidden sm:block ${theme.textSecondary}`}><PlatformBadge platform={item.platform} size="xs" /></span>
                )}
                <span className={`w-20 text-right font-mono text-[13px] ${theme.text}`}>
                  ${item.purchasePrice?.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
