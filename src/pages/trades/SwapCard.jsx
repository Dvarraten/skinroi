// A swap on Trades: one Steam trade where skins went both ways. The cost of
// what was given carries over to what was received, plus or minus cash
// (utils/swaps.js). Typing what the received skins are worth is optional and
// shows the profit, which is then counted when the swap is recorded.
import React, { useMemo, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Input, Segmented, Select } from '../../components/ui';
import { panelFrame, panelInset } from '../../components/Panel';
import { WEAR_SHORT, formatShortDate, parseItemName } from '../../components/itemCardParts';
import PhaseChip from '../../components/PhaseChip';
import PatternChip from '../../components/PatternChip';
import RarityLine from '../../components/RarityLine';
import { matchOutgoing } from '../../utils/tradeMatch';
import { splitEven, swapProfit, swapTotals } from '../../utils/swaps';
import { ActionButton, detectedMs, fmtUsd, timeAgo } from './cardParts';
import { entryIcon } from './payload';

const CASH = [
  { value: 'none', label: 'No cash' },
  { value: 'paid', label: 'I paid' },
  { value: 'got', label: 'I got' },
];
const fmtSigned = (v) => `${v < 0 ? '−' : ''}${fmtUsd(v)}`;
const amount = (text) => Math.max(0, parseFloat(text) || 0);

function Skin({ entry, theme, children }) {
  const { baseName, wear } = parseItemName(entry.marketHashName || '');
  const icon = entryIcon(entry);
  const facts = [
    wear && WEAR_SHORT[wear],
    typeof entry.floatValue === 'number' && `Float ${entry.floatValue.toFixed(4)}`,
  ].filter(Boolean).join(' · ');
  return (
    <li className="flex flex-col gap-2">
      <div className={`relative h-24 px-2 flex items-center justify-center rounded-lg ${theme.media}`}>
        <RarityLine name={entry.marketHashName} />
        {icon && <img src={icon} alt="" loading="lazy" className="relative h-[72px] w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]" />}
        <PhaseChip small name={entry.marketHashName} paintIndex={entry.paintIndex} className="absolute bottom-1.5 right-1.5" />
        <PatternChip small name={entry.marketHashName} seed={entry.paintSeed} className="absolute bottom-1.5 right-1.5" />
      </div>
      <div className="min-w-0">
        <p title={entry.marketHashName} className={`text-[13px] font-semibold leading-tight line-clamp-2 ${theme.text}`}>{baseName}</p>
        <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{facts || '\u00a0'}</p>
      </div>
      {children}
    </li>
  );
}

function Side({ title, theme, children }) {
  return (
    <div className={`min-w-0 p-2.5 ${panelInset(theme)}`}>
      <p className={`text-[11px] font-medium ${theme.subtext}`}>{title}</p>
      <ul className="mt-1 flex flex-col gap-4">{children}</ul>
    </div>
  );
}

const Line = ({ label, value, theme, tone }) => (
  <p className={`flex items-baseline justify-between gap-2 text-[12px] ${theme.subtext}`}>
    {label}<span className={`font-mono tabular-nums ${tone || theme.text}`}>{value}</span>
  </p>
);

export default function SwapCard({ swap, items, theme, onRecord, onDismiss }) {
  const { given, received } = swap;
  // Which portfolio item each given skin is: { assetid: item id, or '' for none }.
  const [chosen, setChosen] = useState({});
  const [cashMode, setCashMode] = useState('none');
  const [cashText, setCashText] = useState('');
  // What the received skins are worth, by assetid (the demo fills it in).
  const [values, setValues] = useState(() => Object.fromEntries(
    received.filter((e) => e.demoValue).map((e) => [e.assetid, String(e.demoValue)]),
  ));
  const [done, setDone] = useState(false);

  // The best match for each, never the same item twice.
  const matches = useMemo(() => {
    const taken = new Set(Object.values(chosen).filter(Boolean));
    return given.map((entry) => {
      const { exact, candidates } = matchOutgoing(entry, items);
      const list = exact ? [exact] : candidates.filter((c) => c.matchType === 'name');
      const pick = chosen[entry.assetid];
      const item = pick === '' ? null
        : list.find((c) => String(c.id) === pick) || list.find((c) => !taken.has(String(c.id))) || null;
      if (item) taken.add(String(item.id));
      return { entry, item, exact: !!exact, list };
    });
  }, [given, items, chosen]);

  const cash = cashMode === 'none' ? 0 : amount(cashText) * (cashMode === 'paid' ? 1 : -1);
  const known = matches.every((m) => m.item);
  const givenCosts = matches.map((m) => m.item?.purchasePrice);
  const { cost, total, gain: cashGain } = swapTotals(givenCosts, cash);
  const parts = splitEven(total, received.length);
  const worth = received.map((entry) => amount(values[entry.assetid]));
  const valued = worth.every((v) => v > 0);
  const partly = !valued && worth.some((v) => v > 0);
  // Without the cost of everything given there is no profit to work out.
  const profit = valued && known ? swapProfit(givenCosts, cash, worth) : null;
  const gain = profit ?? cashGain;
  // The cost carries over by itself when it is known; otherwise the value is the cost.
  const ready = valued || (known && !partly);

  const submit = () => {
    setDone(true);
    onRecord({
      given: matches.filter((m) => m.item).map((m) => m.item),
      received: received.map((entry, i) => ({ entry, cost: valued ? worth[i] : parts[i] })),
      cashPaid: Math.max(0, cash),
      gain,
    });
  };

  const ms = detectedMs(given[0]);
  return (
    <article className={`relative group h-full flex flex-col ${panelFrame(theme)}`} style={{ animation: 'fadeSlideIn 0.3s ease both' }}>
      <div className="flex items-center justify-between min-h-[30px] pl-2 pr-1 pb-1">
        <h3 className={`text-[13px] font-semibold ${theme.text}`}>Swap</h3>
        <span className={`ml-auto mr-2 text-[11px] ${theme.subtext}`} title={ms ? new Date(ms).toLocaleString() : undefined}>{timeAgo(ms)}</span>
        <button type="button" onClick={onDismiss} title="Dismiss" aria-label="Dismiss" className={`h-6 w-6 inline-flex items-center justify-center rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
          <X size={13} />
        </button>
      </div>

      <div className="relative grid grid-cols-2 gap-1.5 flex-1">
        <Side title="You gave" theme={theme}>
          {matches.map(({ entry, item, exact, list }) => (
            <Skin key={entry.assetid} entry={entry} theme={theme}>
              {exact || list.length === 0 ? (
                item
                  ? <Line theme={theme} label="Cost" value={fmtUsd(item.purchasePrice)} />
                  : <p className="text-[11px] text-warn">Not in your portfolio</p>
              ) : (
                <Select
                  theme={theme}
                  compact
                  ariaLabel="Portfolio item"
                  value={item ? String(item.id) : ''}
                  onChange={(v) => setChosen((c) => ({ ...c, [entry.assetid]: v }))}
                  options={[
                    ...list.map((c) => ({ value: String(c.id), label: `${fmtUsd(c.purchasePrice)} · ${formatShortDate(c.datePurchased)}` })),
                    { value: '', label: 'Not in my portfolio' },
                  ]}
                />
              )}
            </Skin>
          ))}
        </Side>
        <span className={`absolute top-[68px] left-1/2 -translate-x-1/2 z-10 h-6 w-6 rounded-full inline-flex items-center justify-center ${theme.card} ${theme.subtext}`}>
          <ArrowRight size={13} aria-hidden />
        </span>
        <Side title="You got" theme={theme}>
          {received.map((entry) => (
            <Skin key={entry.assetid} entry={entry} theme={theme}>
              <Input
                theme={theme}
                compact
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                prefix="$"
                placeholder="Value"
                title="What it is worth. Leave it empty to only move the cost over."
                aria-label={`Value of ${entry.marketHashName} in USD`}
                value={values[entry.assetid] || ''}
                onChange={(e) => setValues((v) => ({ ...v, [entry.assetid]: e.target.value }))}
              />
            </Skin>
          ))}
        </Side>
      </div>

      <div className="px-2 pt-2.5 pb-2 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented theme={theme} small ariaLabel="Cash in the swap" value={cashMode} onChange={setCashMode} options={CASH} />
          {cashMode !== 'none' && (
            <Input
              theme={theme}
              compact
              autoFocus
              className="flex-1 min-w-[96px]"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              prefix="$"
              placeholder="Amount"
              aria-label="Cash in USD"
              value={cashText}
              onChange={(e) => setCashText(e.target.value)}
            />
          )}
        </div>
        {known && !partly && (
          <div className="flex flex-col gap-1">
            <Line theme={theme} label={cash ? 'Cost with cash' : 'Cost'} value={fmtSigned(cost + cash)} />
            {profit != null ? (
              <Line
                theme={theme}
                label={profit < 0 ? 'Loss' : 'Profit'}
                value={`${profit > 0 ? '+' : profit < 0 ? '−' : ''}${fmtUsd(profit)}${cost > 0 ? ` (${((Math.abs(profit) / cost) * 100).toFixed(1)}%)` : ''}`}
                tone={profit > 0 ? 'text-profit font-semibold' : profit < 0 ? 'text-loss font-semibold' : ''}
              />
            ) : cashGain > 0 ? (
              <Line theme={theme} label={`Cash over the ${fmtUsd(cost)} cost, counted as profit`} value={fmtUsd(cashGain)} />
            ) : (
              <p className={`text-[11px] ${theme.subtext}`}>Type a value to see the profit.</p>
            )}
          </div>
        )}
        {partly && <p className="text-[12px] text-warn">Type a value for every skin you got.</p>}
        {!known && !valued && !partly && <p className={`text-[11px] ${theme.subtext}`}>Type a value, it becomes the cost.</p>}
        <ActionButton
          theme={theme}
          done={done}
          doneLabel="Recorded"
          disabled={done || !ready}
          onClick={submit}
          title={profit ? 'Counts the profit or loss, and the value becomes the new cost' : 'The cost moves to the new skin. No sale or profit is counted.'}
        >
          Record swap
        </ActionButton>
      </div>
    </article>
  );
}
