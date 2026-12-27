// The cash balance across all markets: deposits after their fee, plus what
// sales paid out, minus purchases and withdrawals. `adjust` is what the user
// corrected it by (the balanceAdjust setting), for money that moved before
// they started tracking it here; null when they never have.
import { spentOn } from './swaps';

const cents = (n) => Math.round(n * 100) / 100;
const dayOf = (date) => (date ? String(date).slice(0, 10) : null);

// Every movement as { day: 'YYYY-MM-DD' | null, amount }.
export function cashMoves(items) {
  const moves = [];
  for (const i of items) {
    if (i.isTransaction) {
      const amount = Number(i.transactionAmount) || 0;
      // A withdrawal's fee is taken out of the amount, a deposit's never arrives.
      const change = i.transactionType === 'deposit' ? amount - Math.abs(Number(i.profit) || 0) : -amount;
      moves.push({ day: dayOf(i.dateSold || i.datePurchased), amount: change });
      continue;
    }
    moves.push({ day: dayOf(i.datePurchased), amount: -spentOn(i) });
    // Cash in a swap is counted on the skins received (swapCash).
    if (i.sold && !i.swap) {
      moves.push({ day: dayOf(i.dateSold || i.datePurchased), amount: (Number(i.purchasePrice) || 0) + (Number(i.profit) || 0) });
    }
  }
  return moves;
}

export const cashBalance = (items, adjust = null) => (
  cents(cashMoves(items).reduce((sum, m) => sum + m.amount, adjust || 0))
);

// Without a deposit, a withdrawal or a balance the user set, the sum only says
// what the skins cost, so there is no balance to show.
export const hasBalance = (items, adjust = null) => adjust != null || items.some((i) => i.isTransaction);

// The adjustment that makes the balance `actual` right now.
export const adjustFor = (items, actual) => cents(actual - cashBalance(items));

// The balance at the end of each step ({ to: 'YYYY-MM-DD' }, oldest first).
// Moves without a date came before all of them; one dated tomorrow (time
// zones) counts in the last step, so that one is always today's balance.
export function balanceAtSteps(items, steps, adjust = null) {
  const change = steps.map(() => 0);
  for (const { day, amount } of cashMoves(items)) {
    const at = day == null ? 0 : steps.findIndex((s) => day <= s.to);
    change[at === -1 ? steps.length - 1 : at] += amount;
  }
  let sum = adjust || 0;
  return change.map((c) => cents(sum += c));
}
