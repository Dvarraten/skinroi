// Compare markets: one item's lowest listing on many marketplaces, with the
// after-fee price, profit on cost and a link to the item on each market.
// Data from CSMarketAPI through GET /api/items?marketPrices=1 (cached 30 min
// on the server, see api/_lib/market-prices.js); the demo uses made-up rows.
import React, { useEffect, useState } from "react";
import { X, ExternalLink, AlertTriangle } from "lucide-react";
import { PLATFORM_CONFIG } from "./PlatformBadge";
import { Spinner } from "./feedback";
import { PROFIT_COLOR } from "../themes/themes";
import { compareRows } from "../utils/marketCompare";
import { formatAge } from "../utils/sellPrices";
import { sellPriceTarget, displayPhase } from "../shared/dopplerPhase";
import { buildDemoMarketRows } from "../utils/demoPortfolio";
import steamIcon from "../assets/platforms/steam.png";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";

const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function MarketName({ market, label, theme }) {
  const icon = market === "steam" ? steamIcon : PLATFORM_CONFIG[market]?.icon;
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
  const [state, setState] = useState({ loading: true, error: null, rows: [], fetchedAt: null });

  useEffect(() => {
    let alive = true;
    if (demo) {
      setState({ loading: false, error: null, rows: buildDemoMarketRows(name), fetchedAt: Date.now() - 4 * 60 * 1000 });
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
      <div
        role="dialog"
        aria-label="Compare markets"
        onMouseDown={(e) => e.stopPropagation()}
        className={`pop-in w-full max-w-xl max-h-[90vh] flex flex-col ${theme.panel} border ${theme.panelBorder} rounded-2xl shadow-2xl overflow-hidden`}
      >
        <div className={`flex items-start gap-3 px-5 py-4 border-b ${theme.panelBorder}`}>
          <div className="min-w-0">
            <h2 className={`font-semibold truncate ${theme.text}`}>{item.itemName}{phaseText ? ` · ${phaseText}` : ""}</h2>
            <p className={`text-xs mt-0.5 ${theme.subtext}`}>
              Lowest listing on each market. After fee is what you get when it sells; profit is against your cost of <span className="font-mono">{usd(item.purchasePrice)}</span>.
            </p>
          </div>
          <button onClick={onClose} className={`ml-auto p-1 rounded-lg ${theme.subtext} ${theme.textHover}`} aria-label="Close">
            <X size={18} />
          </button>
        </div>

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
          <div className="overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={`text-[11px] ${theme.subtext}`}>
                  <th className="text-left font-medium pl-4 sm:pl-5 pr-2 py-2">Market</th>
                  <th className="text-right font-medium px-2 py-2">Lowest</th>
                  <th className="text-right font-medium px-2 py-2 hidden sm:table-cell">After fee</th>
                  <th className="text-right font-medium px-2 py-2">Profit</th>
                  <th className="text-right font-medium px-2 py-2 hidden sm:table-cell">Listed</th>
                  <th className="w-8 pr-3 sm:pr-4" aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.market} className={`border-t ${theme.panelBorder} ${r.priced ? "" : "opacity-50"}`}>
                    <td className="pl-4 sm:pl-5 pr-2 py-2">
                      <span className="flex items-center gap-2">
                        <MarketName market={r.market} label={r.label} theme={theme} />
                        {best === r.market && (
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: PROFIT_COLOR }} title="Pays the most after fees" />
                        )}
                      </span>
                    </td>
                    <td className={`px-2 py-2 text-right font-mono ${theme.text}`}>{r.priced ? usd(r.askUsd) : "—"}</td>
                    <td
                      className={`px-2 py-2 text-right font-mono hidden sm:table-cell ${theme.textSecondary}`}
                      title={r.fee != null ? `${Math.round(r.fee * 1000) / 10}% seller fee` : r.priced ? "Fee not known for this market" : undefined}
                    >
                      {r.net != null ? usd(r.net) : r.priced ? <span className={theme.subtext}>?</span> : "—"}
                    </td>
                    <td title={r.net != null ? `${usd(r.net)} after fee` : undefined} className={`px-2 py-2 text-right font-mono ${r.profit == null ? theme.subtext : r.profit >= 0 ? "text-profit" : "text-loss"}`}>
                      {r.profit == null ? "—" : `${r.profit >= 0 ? "+" : "−"}${usd(Math.abs(r.profit))}`}
                    </td>
                    <td className={`px-2 py-2 text-right font-mono hidden sm:table-cell ${theme.subtext}`}>
                      {r.listings != null ? r.listings.toLocaleString("en-US") : "—"}
                    </td>
                    <td className="pr-3 sm:pr-4 py-2 text-right">
                      {r.link && (
                        <a
                          href={r.link}
                          target="_blank"
                          rel="noopener noreferrer"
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

        <p className={`px-5 py-3 text-[11px] border-t ${theme.panelBorder} ${theme.subtext}`}>
          {demo ? "Example prices. " : ""}
          {state.fetchedAt ? `Prices from CSMarketAPI, checked ${formatAge(Date.now() - state.fetchedAt)}. ` : "Prices from CSMarketAPI. "}
          Markets without a known fee show no after-fee price.
        </p>
      </div>
    </div>
  );
}
