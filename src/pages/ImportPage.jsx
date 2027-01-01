// Import Inventory: a page for new users (it sits under the four pages in the
// menu, with a red dot, until the first import or "Hide from menu"). Reads the
// public Steam inventory (GET /api/inventory/state?steamInventory=1, cached
// 10 min on the server; the demo has its own example rows), shows what the
// items are worth on the public pages' markets, lets the user filter and pick
// them, type what each cost, and adds them in one go.
// Dismiss hides picked items from the list (hooks/useImportDismissed.js).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSteamInventory } from "../hooks/useSteamInventory";
import { useImportDismissed } from "../hooks/useImportDismissed";
import { useMarketValues } from "../hooks/useMarketValues";
import { cheapestListing, inventoryValue, priceSource } from "../utils/marketValue";
import { ArrowRight, Check, Download, RefreshCw, Search, PackageOpen, Lock, EyeOff, Puzzle } from "lucide-react";
import { ConnectExtensionButton } from "../components/ConnectExtension";
import { canInstallExtension, extensionMissingHere } from "../utils/extension";
import PageHeader, { Page } from "../components/PageHeader";
import { Input, Segmented } from "../components/ui";
import PlatformPicker from "../components/PlatformPicker";
import { panelFrame, panelInset } from "../components/Panel";
import { CardMedia, CardTitle, CARD_COLUMNS, parseItemName } from "../components/itemCardParts";
import { useFeedback, Spinner, EmptyState } from "../components/feedback";
import { PLATFORMS } from "../utils/platforms";
import { matchesItem } from "../utils/itemSearch";
import { displayPhase } from "../shared/dopplerPhase";
import { useCsfloatBought } from "../hooks/useCsfloatBought";
import { csfloatPaid } from "../utils/paidOnCsfloat";
import { FromCsfloat } from "./trades/cardParts";
import { flyTo } from "../hooks/useFlyTo";
import { groupInventory, itemCategory, CATEGORY_OPTIONS, markImportDone, notWaiting } from "../utils/inventoryImport";

const BUY_PLATFORMS = PLATFORMS.filter((p) => p.value !== "other");

const usd = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// "$1.20", "$1.20 each", or a sum that says what it covers (Doppler phases).
function worthText(copies, feed) {
  const found = copies.map((c) => cheapestListing(c, feed)?.cents).filter(Boolean);
  if (!found.length) return "No listing";
  const sum = usd(found.reduce((a, b) => a + b, 0));
  if (found.length < copies.length) return `${sum} for ${found.length} of ${copies.length}`;
  if (copies.length === 1) return sum;
  return found.every((c) => c === found[0]) ? `${usd(found[0])} each` : `${sum} total`;
}

function ItemCard({ theme, group, picked, price, worth, fromCsfloat, onToggle, onPrice }) {
  const { baseName, wear } = parseItemName(group.name);
  const copies = group.copies.length;
  const first = group.copies[0];
  // Copies of one name can be different Doppler phases: only shown when they agree.
  const samePhase = group.copies.every((c) => c.paintIndex === first?.paintIndex);
  // In the shape Portfolio's card parts read.
  const item = {
    ...first,
    itemName: group.name,
    iconUrl: group.iconUrl,
    paintIndex: samePhase ? first?.paintIndex : null,
    stickers: copies === 1 ? first?.stickers : null,
    keychains: copies === 1 ? first?.keychains : null,
  };
  const toggleKey = (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); onToggle(); }
  };
  return (
    <div
      role="checkbox"
      aria-checked={picked}
      aria-label={group.name}
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={toggleKey}
      className={`item-card ${panelFrame(theme)} flex flex-col cursor-pointer transition-shadow select-none focus-visible:outline-none`}
      style={picked ? { boxShadow: `0 0 0 1.5px ${theme.pickedColor}` } : undefined}
    >
      <div className="relative" data-import-img={group.key}>
        <CardMedia item={item} wear={wear} count={copies} perCopy={copies === 1} theme={theme} />
        <span
          aria-hidden
          className={`absolute top-2 right-2 h-5 w-5 rounded-full inline-flex items-center justify-center transition-colors ${picked ? "" : "border border-zinc-500/50"}`}
          style={picked ? { backgroundColor: theme.pickedColor } : undefined}
        >
          {picked && <Check size={12} strokeWidth={3} style={{ color: theme.pickedTick }} />}
        </span>
      </div>
      <div className="item-facts px-2 pt-3 pb-3 flex-1 min-w-0">
        <CardTitle item={item} baseName={baseName} wear={wear} perCopy={copies === 1} theme={theme} />
        {worth && <p className={`mt-1.5 text-[11px] truncate ${theme.subtext}`}>Market <span className={`font-mono tabular-nums ${theme.text}`}>{worth}</span></p>}
        {group.copies.some((c) => c.tradeHold) && <p className={`mt-1.5 text-[11px] truncate ${theme.subtext}`}>{copies > 1 ? `${group.copies.filter((c) => c.tradeHold).length} on trade hold` : "On trade hold"}</p>}
        {group.maybeTracked && <p className="mt-1.5 text-[11px] text-warn truncate">You track one with this name</p>}
      </div>
      <div className="item-facts px-0.5 pb-0.5" onClick={(e) => e.stopPropagation()}>
        <Input
          theme={theme}
          compact
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          prefix="$"
          placeholder={copies > 1 ? "Paid each" : "What you paid"}
          aria-label={`What you paid for ${group.name}, in USD${copies > 1 ? ", per item" : ""}`}
          suffix={fromCsfloat ? <FromCsfloat price={price} title="Filled in from your CSFloat purchase" /> : null}
          value={price ?? ""}
          onChange={(e) => onPrice(e.target.value)}
        />
      </div>
    </div>
  );
}

// The demo opens with every item picked and priced (`demoPrice` on the rows),
// so visitors see that one click imports the whole inventory.
function demoStart(rows, items) {
  const prices = {};
  const picked = {};
  for (const g of groupInventory(rows, items, { keepOrder: true })) {
    const p = g.copies[0].demoPrice;
    if (p) { prices[g.key] = Number.isInteger(p) ? String(p) : p.toFixed(2); picked[g.key] = true; }
  }
  return { prices, picked };
}

export default function ImportPage({ theme, user, demo = false, items, addItemDirect, extension, waiting, onHide, onDone, onOpenPortfolio }) {
  const { toast } = useFeedback();
  const inv = useSteamInventory(demo);
  const { dismissed, setDismissed } = useImportDismissed(user?.steamId, demo);
  const [start] = useState(() => (demo ? demoStart(inv.rows, items) : { prices: {}, picked: {} }));
  const [prices, setPrices] = useState(start.prices);
  const [picked, setPicked] = useState(start.picked);
  const [justAdded, setJustAdded] = useState(0);
  const [platform, setPlatform] = useState("csfloat");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  // With the items on trade hold, except those Trades is waiting to add.
  const rows = useMemo(() => [...inv.rows, ...notWaiting(inv.held || [], waiting)], [inv.rows, inv.held, waiting]);
  const groups = useMemo(() => groupInventory(rows, items, { keepOrder: demo, dismissed }), [rows, items, demo, dismissed]);
  // Dismissed copies still in Steam and not tracked, for "Show again".
  const hiddenIds = useMemo(() => {
    if (!dismissed.size) return [];
    return groupInventory(rows, items).flatMap((g) => g.copies.map((c) => String(c.assetid))).filter((id) => dismissed.has(id));
  }, [rows, items, dismissed]);

  const feed = useMarketValues(demo, rows);
  // Everything still in the list, whatever is searched for or picked.
  // Not memoised: the user's fees from Settings can change under it.
  const value = feed ? inventoryValue(groups.flatMap((g) => g.copies), feed) : null;

  const counts = useMemo(() => {
    const c = { all: groups.length };
    for (const g of groups) { const k = itemCategory(g.name); c[k] = (c[k] || 0) + 1; }
    return c;
  }, [groups]);
  const categoryOptions = CATEGORY_OPTIONS.filter((o) => o.value === "all" || counts[o.value]);

  const visible = useMemo(() => {
    return groups.filter((g) => (
      (category === "all" || itemCategory(g.name) === category)
      && matchesItem(search, g.name, {
        phase: displayPhase({ itemName: g.name, paintIndex: g.copies[0]?.paintIndex }),
        extra: g.copies.map((c) => c.paintSeed),
      })
    ));
  }, [groups, search, category]);

  // Skins bought on CSFloat: the price is filled in and the skin picked, until
  // the user changes either.
  const bought = useCsfloatBought(!demo && !!user);
  const paid = useMemo(() => csfloatPaid(groups, bought), [groups, bought]);
  const filled = useRef(new Set());
  useEffect(() => {
    const fresh = [...paid].filter(([key]) => !filled.current.has(key));
    if (!fresh.length) return;
    fresh.forEach(([key]) => filled.current.add(key));
    setPrices((p) => ({ ...Object.fromEntries(fresh.map(([key, t]) => [key, t.price.toFixed(2)])), ...p }));
    setPicked((p) => ({ ...Object.fromEntries(fresh.map(([key]) => [key, true])), ...p }));
  }, [paid]);
  // The price in the field is still the CSFloat one.
  const fromCsfloat = (g) => (paid.has(g.key) && prices[g.key] === paid.get(g.key).price.toFixed(2) ? paid.get(g.key) : null);

  const priceOf = (g) => {
    const v = parseFloat(prices[g.key]);
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const chosen = groups.filter((g) => picked[g.key]);
  const ready = chosen.filter((g) => priceOf(g) != null);
  const readyCount = ready.reduce((n, g) => n + g.copies.length, 0);
  const missing = chosen.length - ready.length;
  const allVisiblePicked = visible.length > 0 && visible.every((g) => picked[g.key]);

  const toggleAll = () => setPicked((p) => ({ ...p, ...Object.fromEntries(visible.map((g) => [g.key, !allVisiblePicked])) }));

  // The added items' pictures fly to Portfolio in the menu (desktop sidebar or
  // phone tab bar, whichever is visible), a few at a time, before the cards go.
  const flyToPortfolio = (groupsToFly) => {
    const target = [...document.querySelectorAll('[data-nav-target="portfolio"]')]
      .find((el) => el.getBoundingClientRect().width > 0);
    if (!target) return;
    const flights = groupsToFly.slice(0, 8).map((g, i) => {
      const img = document.querySelector(`[data-import-img="${CSS.escape(g.key)}"] [data-fly-source]`);
      return flyTo(img, target, { duration: 560, delay: i * 70 });
    });
    Promise.all(flights).then((r) => {
      if (r.some(Boolean) && typeof target.animate === "function") {
        target.animate(
          [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }],
          { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    });
  };

  const addNow = () => {
    let added = 0;
    for (const g of ready) {
      for (const c of g.copies) {
        const id = addItemDirect({
          itemName: c.name,
          purchasePrice: priceOf(g),
          platform: fromCsfloat(g) ? 'csfloat' : platform,
          iconUrl: c.iconUrl,
          assetid: c.assetid,
          floatValue: c.floatValue ?? null,
          paintSeed: c.paintSeed ?? null,
          paintIndex: c.paintIndex ?? null,
          stickers: c.stickers ?? null,
          keychains: c.keychains ?? null,
          acquiredAt: c.acquiredAt ?? fromCsfloat(g)?.at ?? null,
          addedVia: 'steam-import',
          importedOnHold: !!c.tradeHold,
        });
        if (id != null) added++;
      }
    }
    if (!added) return;
    flyToPortfolio(ready);
    const keys = new Set(ready.map((g) => g.key));
    setPicked((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.has(k))));
    setPrices((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.has(k))));
    if (!demo) markImportDone(user?.steamId);
    onDone?.();
    setJustAdded((n) => n + added);
    // The demo's tour says it instead, in the same corner on phones.
    if (!demo) toast({ message: `Added ${added} item${added === 1 ? "" : "s"} to your portfolio`, brief: true });
  };

  const dismissPicked = () => {
    if (!chosen.length) return;
    const ids = chosen.flatMap((g) => g.copies.map((c) => c.assetid));
    const keys = new Set(chosen.map((g) => g.key));
    setDismissed(ids, true);
    setPicked((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.has(k))));
    setPrices((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !keys.has(k))));
    const n = ids.length;
    toast({
      message: `Dismissed ${n} item${n === 1 ? "" : "s"}`,
      action: { label: "Undo", onClick: () => setDismissed(ids, false) },
    });
  };
  const showDismissed = () => {
    const ids = hiddenIds;
    setDismissed(ids, false);
    toast(`${ids.length} item${ids.length === 1 ? "" : "s"} back in the list`);
  };

  const dismissedNote = hiddenIds.length > 0 && (
    <p className={`text-xs ${theme.subtext}`}>
      {hiddenIds.length} dismissed item{hiddenIds.length === 1 ? "" : "s"} hidden.{" "}
      <button onClick={showDismissed} className={`underline underline-offset-2 ${theme.textHover}`}>Show again</button>
    </p>
  );

  // Steam often refuses the server: the extension reads the inventory from the
  // user's own browser instead.
  const needsExtension = !demo && ["rate_limited", "steam_error"].includes(inv.code)
    && (extensionMissingHere() || (extension?.connected === false && canInstallExtension()));

  const btn = `inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;

  return (
    <Page>
      <PageHeader
        theme={theme}
        title="Import Inventory"
        hint="Pick the skins you want to track and type what you paid."
      >
        {!demo && (
          <button onClick={inv.reload} disabled={inv.loading} className={btn}>
            <RefreshCw size={13} className={inv.loading ? "motion-safe:animate-spin" : ""} /> Reload
          </button>
        )}
        {onHide && (
          <button onClick={onHide} className={btn} title="You can still import from the Add page">
            <EyeOff size={13} /> Hide from menu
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
          title="Steam isn't answering"
          text="The extension can read your inventory instead."
          action={<ConnectExtensionButton theme={theme} />}
        />
      ) : inv.error ? (
        <EmptyState
          theme={theme}
          icon={Lock}
          title="Couldn't read your Steam inventory"
          text={inv.error}
          action={<button onClick={inv.reload} className={`h-9 coarse:h-11 px-4 sq-clip rounded-btn text-sm font-medium ${theme.primary}`}>Try again</button>}
        />
      ) : groups.length === 0 ? (
        <>
          <EmptyState
            theme={theme}
            icon={PackageOpen}
            title={rows.length ? "Everything is tracked" : "No marketable CS2 items found"}
            text={rows.length
              ? (hiddenIds.length ? "Every item is in your portfolio or dismissed." : "Every item is already in your portfolio.")
              : "Only items you could sell on the Steam market can be imported."}
            action={justAdded > 0 && onOpenPortfolio ? (
              <button onClick={onOpenPortfolio} className={`press inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium transition-colors ${theme.soft}`}>
                Go to Portfolio <ArrowRight size={14} />
              </button>
            ) : null}
          />
          {dismissedNote && <div className="text-center">{dismissedNote}</div>}
        </>
      ) : (
        <>
          {!demo && extension?.connected === false && canInstallExtension() && (
            <div className={`mb-4 p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${panelFrame(theme)}`}>
              <p className={`text-sm flex-1 ${theme.text}`}>Connect the extension and new trades are added automatically.</p>
              <ConnectExtensionButton theme={theme} className="w-full sm:w-auto" />
            </div>
          )}
          {value && value.priced > 0 && (
            <div className={`${panelFrame(theme)} mb-4`}>
              <div className={`${panelInset(theme)} flex flex-wrap items-end gap-x-10 gap-y-2 px-4 py-3`}>
                {[["Market value", usd(value.total)], ["After seller fees", usd(value.net)]].map(([label, text]) => (
                  <div key={label}>
                    <p className={`text-xs ${theme.subtext}`}>{label}</p>
                    <p className={`text-2xl font-semibold font-mono tabular-nums ${theme.text}`}>{text}</p>
                  </div>
                ))}
                <p className={`text-xs ${theme.subtext}`}>{value.priced} of {value.count} items below, {priceSource(feed)}</p>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <Input theme={theme} compact className="w-full sm:w-60" prefix={<Search size={13} />} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search inventory" aria-label="Search inventory" />
            <Segmented theme={theme} small ariaLabel="Type" value={category} onChange={setCategory} options={categoryOptions} />
            <button onClick={toggleAll} className={`${btn} sm:ml-auto`}>
              {allVisiblePicked ? "Clear selection" : `Select all ${visible.length}`}
            </button>
          </div>

          {visible.length === 0 ? (
            <p className={`py-16 text-center text-sm ${theme.subtext}`}>No items match. Try another search or type.</p>
          ) : (
            <div className="card-grid grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: CARD_COLUMNS }}>
              {visible.map((g) => (
                <ItemCard
                  key={g.key}
                  theme={theme}
                  group={g}
                  picked={!!picked[g.key]}
                  price={prices[g.key]}
                  worth={feed ? worthText(g.copies, feed) : null}
                  fromCsfloat={!!fromCsfloat(g)}
                  onToggle={() => setPicked((p) => ({ ...p, [g.key]: !p[g.key] }))}
                  onPrice={(v) => {
                    setPrices((p) => ({ ...p, [g.key]: v }));
                    if (v) setPicked((p) => ({ ...p, [g.key]: true }));
                  }}
                />
              ))}
            </div>
          )}

          {dismissedNote && <div className="mt-4">{dismissedNote}</div>}

          {/* The action bar stays in view while scrolling the grid. */}
          <div className="sticky bottom-3 md:bottom-4 mt-6 z-10">
            <div className={`${panelFrame(theme)} shadow-xl shadow-black/20`}>
              <div className={`${panelInset(theme)} flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5`}>
                <p className={`text-[13px] ${theme.subtext}`} aria-live="polite">
                  {justAdded > 0 && chosen.length === 0 ? (
                    <><span className={`font-mono tabular-nums ${theme.text}`}>{justAdded}</span> added to your portfolio</>
                  ) : (
                    <>
                      <span className={`font-mono tabular-nums ${theme.text}`}>{chosen.length}</span> selected
                      {chosen.length > 0 && (missing > 0
                        ? <> · <span className="text-warn">{missing} without a price</span></>
                        : <> · all priced</>)}
                    </>
                  )}
                </p>
                <div className="flex items-center gap-2 sm:ml-auto">
                  <span className={`text-xs ${theme.subtext}`}>Bought on</span>
                  <div className="w-36">
                    <PlatformPicker value={platform} onChange={setPlatform} theme={theme} platforms={BUY_PLATFORMS} compact hideFee ariaLabel="Bought on" />
                  </div>
                </div>
                <button
                  onClick={dismissPicked}
                  disabled={chosen.length === 0}
                  title="Hide from this list"
                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
                >
                  <EyeOff size={14} /> Dismiss
                </button>
                {justAdded > 0 && readyCount === 0 && onOpenPortfolio ? (
                  <button
                    onClick={onOpenPortfolio}
                    className={`press fade-in inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium transition-colors ${theme.action}`}
                  >
                    Go to Portfolio <ArrowRight size={14} />
                  </button>
                ) : (
                  <button
                    onClick={addNow}
                    data-guide="import-add"
                    disabled={readyCount === 0}
                    className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none ${theme.action}`}
                  >
                    <Download size={14} /> {readyCount > 0 ? `Add ${readyCount} to portfolio` : "Add to portfolio"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
