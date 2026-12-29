// Compare markets: one item's lowest listing on many marketplaces, with the
// after-fee price, profit on cost and a link to the item on each market.
// Data from CSMarketAPI through GET /api/items?marketPrices=1 (cached 30 min
// on the server, see api/_lib/market-prices.js); the demo uses made-up rows.
import React, { useEffect, useState } from "react";
import { X, ExternalLink, AlertTriangle } from "lucide-react";
import { PLATFORM_CONFIG } from "./PlatformBadge";
import { Spinner } from "./feedback";
import { panelFrame, panelInset } from "./Panel";
import { PROFIT_COLOR } from "../themes/themes";
import { compareRows } from "../utils/marketCompare";
import { marketLink } from "../utils/referrals";
import AdMark, { AdNote } from "./AdMark";
import { formatAge } from "../utils/sellPrices";
import { sellPriceTarget, displayPhase } from "../shared/dopplerPhase";
import { buildDemoMarketRows } from "../utils/demoPortfolio";
import { useBackCloses } from "../hooks/useBackCloses";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";

const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function MarketName({ market, label, theme }) {
  const icon = PLATFORM_CONFIG[market]?.icon;
  return (
    <span className={`flex items-center gap-2 min-w-0 ${theme.text}`}>
      {icon ? (
        <img src={icon} alt="" className="w-4 h-4 rounded-sm object-contain shrink-0" />
      ) : (
        <span className={`w-4 h-4 rounded-sm shrink-0 grid place-items-center text-[9px] font-semibold bg-zinc-500/15 ${theme.subtext}`}>
          {label.slice(0, 1)}
        </span>
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

export default function MarketCompareModal({ theme, item, demo = false, onClose }) {
  const { name, phase } = sellPriceTarget(item);
  useBackCloses(true, onClose);
  const [state, setState] = useState({ loading: true, error: null, rows: [], fetchedAt: null });

  useEffect(() => {
    let alive = true;
    if (demo) {
      setState({ loading: false, error: null, rows: buildDemoMarketRows(name, phase), fetchedAt: Date.now() - 4 * 60 * 1000 });
      return undefined;
    }
    const q = new URLSearchParams({ marketPrices: "1", name });
    if (phase) q.set("phase", phase);
    fetch(`${BASE}/api/items?${q}`, { credentials: "include" })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
        if (alive) setState({ loading: false, error: null, rows: data.rows || [], fetchedAt: data.fetchedAt || null });
      })
      .catch((e) => alive && setState({ loading: false, error: e.message, rows: [], fetchedAt: null }));
    return () => { alive = false; };
  }, [demo, name, phase]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { rows, best } = compareRows(state.rows, item.purchasePrice, name);
  const phaseText = displayPhase(item);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 backdrop-in" onMouseDown={onClose}>
      {/* The site's box (components/Panel.jsx): a grey frame with the title
          row, around a darker inset that holds the list. No outlines. */}
      <div
        role="dialog"
        aria-label="Compare markets"
        onMouseDown={(e) => e.stopPropagation()}
        className={`pop-in w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl ${panelFrame(theme)}`}
      >
        <div className="flex items-start gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5">
          <div className="min-w-0">
            <h2 className={`text-[13px] font-semibold truncate ${theme.text}`}>{item.itemName}{phaseText ? ` · ${phaseText}` : ""}</h2>
            <p className={`text-[12px] mt-0.5 ${theme.subtext}`}>
              Lowest listing per market. You paid <span className="font-mono">{usd(item.purchasePrice)}</span>.
            </p>
          </div>
          <button onClick={onClose} className={`ml-auto p-1 rounded-md ${theme.subtext} ${theme.textHover}`} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className={`min-h-0 flex flex-col overflow-hidden ${panelInset(theme)}`}>
          {state.loading ? (
            <div className={`p-10 flex items-center justify-center gap-2 text-sm ${theme.subtext}`}>
              <Spinner size={14} /> Checking markets…
            </div>
          ) : state.error ? (
            <p className="p-8 text-sm text-loss flex items-start justify-center gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {state.error}
            </p>
          ) : rows.length === 0 ? (
            <p className={`p-8 text-sm text-center ${theme.subtext}`}>No market lists this item right now.</p>
          ) : (
            <div className="overflow-y-auto p-1.5">
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr className={`text-[11px] ${theme.subtext}`}>
                    <th className="text-left font-medium pl-2.5 pr-2 py-1.5">Market</th>
                    <th className="text-right font-medium px-2 py-1.5">Lowest</th>
                    <th className="text-right font-medium px-2 py-1.5 hidden sm:table-cell">After fee</th>
                    <th className="text-right font-medium px-2 py-1.5">Profit</th>
                    <th className="text-right font-medium px-2 py-1.5 hidden sm:table-cell">Listed</th>
                    <th className="w-8 pr-1.5" aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.market} className={`group/row ${r.priced ? "" : "opacity-50"}`}>
                      <td className="pl-2.5 pr-2 py-2 rounded-l-md group-hover/row:bg-zinc-500/10">
                        <span className="flex items-center gap-2">
                          <MarketName market={r.market} label={r.label} theme={theme} />
                          <AdMark show={marketLink(r.link).ad} className={theme.subtext} />
                          {best === r.market && (
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: PROFIT_COLOR }} title="Pays the most after fees" />
                          )}
                        </span>
                      </td>
                      <td className={`px-2 py-2 text-right font-mono group-hover/row:bg-zinc-500/10 ${theme.text}`}>{r.priced ? usd(r.askUsd) : "—"}</td>
                      <td
                        className={`px-2 py-2 text-right font-mono hidden sm:table-cell group-hover/row:bg-zinc-500/10 ${theme.textSecondary}`}
                        title={r.fee != null ? `${Math.round(r.fee * 1000) / 10}% seller fee` : r.priced ? "Fee not known for this market (set it in Settings)" : undefined}
                      >
                        {r.net != null ? usd(r.net) : r.priced ? <span className={theme.subtext}>?</span> : "—"}
                      </td>
                      <td
                        title={r.net != null ? `${usd(r.net)} after fee` : undefined}
                        className={`px-2 py-2 text-right font-mono group-hover/row:bg-zinc-500/10 ${r.profit == null ? theme.subtext : r.profit >= 0 ? "text-profit" : "text-loss"}`}
                      >
                        {r.profit == null ? "—" : `${r.profit >= 0 ? "+" : "−"}${usd(Math.abs(r.profit))}`}
                      </td>
                      <td className={`px-2 py-2 text-right font-mono hidden sm:table-cell group-hover/row:bg-zinc-500/10 ${theme.subtext}`}>
                        {r.listings != null ? r.listings.toLocaleString("en-US") : "—"}
                      </td>
                      <td className="pr-1.5 py-2 text-right rounded-r-md group-hover/row:bg-zinc-500/10">
                        {r.link && (
                          <a
                            {...marketLink(r.link).attrs}
                            title={`Open on ${r.label}`}
                            className={`inline-flex p-1 rounded-md ${theme.subtext} ${theme.textHover}`}
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p className={`px-3 pt-2 pb-1 text-[11px] ${theme.subtext}`}>
          {demo ? "Example prices. " : ""}
          {state.fetchedAt ? `From CSMarketAPI, checked ${formatAge(Date.now() - state.fetchedAt)}.` : "From CSMarketAPI."}
        </p>
        <AdNote show={rows.some((r) => marketLink(r.link).ad)} className={`px-3 pb-1 text-[11px] ${theme.subtext}`} />
      </div>
    </div>
  );
}
