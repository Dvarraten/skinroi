// The cash balance on the Deposit and Withdrawal pages, with a field to set it
// to what the markets really show. Only the difference is stored (the
// balanceAdjust setting), so later trades keep moving it.
import React, { useState } from "react";
import Panel from "./Panel";
import { Input } from "./ui";
import { money } from "./chartParts";
import { adjustFor, cashBalance, hasBalance } from "../utils/balance";

export const balanceText = (n) => `${n < 0 ? "−" : ""}$${money(Math.abs(n))}`;

export default function BalancePanel({ theme, items, adjust = null, onAdjust }) {
  const [draft, setDraft] = useState(null); // the field's text while it is open
  const known = hasBalance(items, adjust);
  const balance = cashBalance(items, adjust);
  const actual = parseFloat(draft);
  const button = `h-8 px-3 rounded-lg text-xs font-medium transition-colors`;

  const save = (e) => {
    e.preventDefault();
    if (!Number.isFinite(actual)) return;
    onAdjust(adjustFor(items, actual));
    setDraft(null);
  };

  return (
    <Panel theme={theme} title="Balance" bodyClassName="px-5 py-4">
      {draft == null ? (
        <div className="flex items-center justify-between gap-3">
          <p className={`text-xl leading-8 font-mono font-medium tracking-tight tabular-nums truncate ${known ? theme.text : theme.subtext}`}>
            {known ? balanceText(balance) : "–"}
          </p>
          {onAdjust && (
            <button type="button" onClick={() => setDraft(known ? balance.toFixed(2) : "")} className={`${button} shrink-0 ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
              Set balance
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={save} onKeyDown={(e) => { if (e.key === "Escape") setDraft(null); }} className="flex items-center gap-2">
          <Input
            theme={theme} compact type="number" step="0.01" prefix="$" autoFocus
            aria-label="Your balance on all markets together"
            value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="0.00" className="flex-1 min-w-0"
          />
          <button type="submit" disabled={!Number.isFinite(actual)} className={`${button} disabled:opacity-40 disabled:cursor-not-allowed ${theme.soft}`}>Save</button>
          <button type="button" onClick={() => setDraft(null)} className={`${button} ${theme.subtext} ${theme.textHover}`}>Cancel</button>
        </form>
      )}
      <p className={`mt-1.5 text-xs leading-relaxed ${theme.subtext}`}>
        {draft != null ? "What you have right now on all markets together."
          : known && balance < 0 && onAdjust ? "Below zero, so some deposits are missing. Set it to what you have now."
          : "Deposits and sales, minus purchases and withdrawals."}
      </p>
    </Panel>
  );
}
