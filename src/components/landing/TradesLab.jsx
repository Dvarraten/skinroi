// The landing page's trades to log: two buys and a sale wait on the left, one click each puts
// them in the portfolio, and the sums count along. Amounts are examples; the profit is worked out
// the way the app does it (sale price, less the market's fee, less what it cost).
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, RotateCcw } from 'lucide-react';
import { panelFrame, panelInset } from '../Panel';
import { PLATFORM_CONFIG } from '../PlatformBadge';
import { demoImage } from '../../utils/demoImages';
import { getPlatformFee } from '../../utils/platformFees';
import { flyFrom, useCount } from './motion';

const item = (id, name, cost, phase) => ({ id, name: name.replace(/^★ /, '').replace(/ \(.*/, '') + (phase ? ` ${phase}` : ''), image: demoImage(name, phase), cost });
const RUBY = item('ruby', '★ Karambit | Doppler (Factory New)', 4180, 'Ruby');
const OWNED = [RUBY, item('vulcan', 'AK-47 | Vulcan (Minimal Wear)', 231), item('blaze', 'Desert Eagle | Blaze (Factory New)', 412.75)];
const TRADES = [
  { ...item('asiimov', 'AWP | Asiimov (Field-Tested)', 104.9), kind: 'buy', market: 'csfloat', price: 104.9 },
  { ...item('lore', '★ M9 Bayonet | Lore (Field-Tested)', 905), kind: 'buy', market: 'csfloat', price: 905 },
  { ...RUBY, kind: 'sell', market: 'csfloat', price: 4695 },
];
export const profitOf = ({ price, cost, market }) => price - price * getPlatformFee(market, null, price) - cost;

const usd = (v) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function TradesLab({ theme }) {
  const [done, setDone] = useState([]);
  const rows = useRef(new Map());
  const held = useRef(new Map());
  const flight = useRef(null);

  const isDone = (id, kind) => done.includes(`${kind}-${id}`);
  const holding = [...OWNED, ...TRADES.filter((t) => t.kind === 'buy' && isDone(t.id, 'buy'))].filter((i) => !isDone(i.id, 'sell'));
  const value = useCount(holding.reduce((sum, i) => sum + i.cost, 0));
  const profit = useCount(TRADES.filter((t) => t.kind === 'sell' && isDone(t.id, 'sell')).reduce((sum, t) => sum + profitOf(t), 0));
  const allDone = done.length === TRADES.length;

  const log = (trade) => {
    if (trade.kind === 'buy') flight.current = { id: trade.id, from: rows.current.get(trade.id)?.getBoundingClientRect() };
    setDone((now) => [...now, `${trade.kind}-${trade.id}`]);
  };
  useLayoutEffect(() => {
    if (!flight.current) return;
    flyFrom(held.current.get(flight.current.id), flight.current.from);
    flight.current = null;
  }, [done]);

  return (
    <div className={`${panelFrame(theme)} grid grid-cols-1 lg:grid-cols-2 gap-1.5`}>
      <div className={`${panelInset(theme)} min-w-0 p-4 md:p-6`}>
        <div className="flex items-center justify-between gap-3 min-h-[44px]">
          <h3 className={`text-base font-semibold tracking-[-0.01em] ${theme.text}`}>New Steam trades</h3>
          {done.length > 0 && (
            <button type="button" onClick={() => setDone([])} className={`inline-flex items-center gap-1.5 h-11 px-2 -mr-2 rounded-lg text-[13px] font-medium ${theme.subtext} ${theme.textHover}`}>
              <RotateCcw size={14} aria-hidden="true" /> Again
            </button>
          )}
        </div>
        <ul className="mt-2 flex flex-col gap-1.5">
          {TRADES.map((t) => {
            const logged = isDone(t.id, t.kind);
            const sell = t.kind === 'sell';
            const Arrow = sell ? ArrowUpRight : ArrowDownLeft;
            return (
              <li key={t.id} className={`flex items-center gap-2.5 sm:gap-3 rounded-lg p-2 sm:pr-3 ${theme.row}`}>
                <span className={`flex items-center justify-center shrink-0 w-14 h-14 sm:w-20 rounded-md ${theme.media}`}>
                  <img ref={(el) => { rows.current.set(t.id, el); }} src={t.image} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain p-1" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold truncate ${theme.text}`}>{t.name}</span>
                  <span className={`mt-0.5 flex items-center gap-1.5 text-[13px] tabular-nums ${theme.subtext}`}>
                    <Arrow size={13} aria-hidden="true" /> {sell ? 'Sold' : 'Bought'} {usd(t.price)}
                    <img src={PLATFORM_CONFIG[t.market].icon} alt={PLATFORM_CONFIG[t.market].label} className="h-3.5 w-3.5 rounded-[3px] object-contain" />
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => log(t)}
                  disabled={logged}
                  className={`inline-flex items-center justify-center gap-1.5 shrink-0 h-11 w-[5.5rem] rounded-lg text-sm font-medium ${logged ? theme.subtext : theme.soft}`}
                >
                  {logged ? <><Check size={15} aria-hidden="true" /> {sell ? 'Sold' : 'Added'}</> : (sell ? 'Mark sold' : 'Add')}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={`${panelInset(theme)} flex flex-col p-4 md:p-6`}>
        <div className="grid grid-cols-2 gap-4" aria-live="polite">
          <p className={`text-[13px] ${theme.subtext}`}>
            In your portfolio
            <span className={`block mt-1 text-2xl sm:text-3xl font-semibold tracking-[-0.025em] tabular-nums ${theme.text}`}>{usd(value)}</span>
          </p>
          <p className={`text-[13px] ${theme.subtext}`}>
            Profit after fees
            <span className={`block mt-1 text-2xl sm:text-3xl font-semibold tracking-[-0.025em] tabular-nums ${profit > 0 ? 'text-profit' : theme.text}`}>{profit > 0 ? '+' : ''}{usd(profit)}</span>
          </p>
        </div>
        <ul className="mt-6 grid grid-cols-3 gap-1.5 min-h-[12.375rem] content-start">
          {holding.map((i) => (
            <li key={i.id} className={`flex items-center justify-center h-24 rounded-lg ${theme.media}`}>
              <img ref={(el) => { held.current.set(i.id, el); }} src={i.image} alt={i.name} loading="lazy" decoding="async" className="relative w-full h-full object-contain p-2" />
            </li>
          ))}
        </ul>
        <p role="status" className={`mt-3 min-h-[1.25rem] text-[13px] ${theme.subtext}`}>{allDone ? 'Logged. The prices came from CSFloat.' : ''}</p>
      </div>
    </div>
  );
}
