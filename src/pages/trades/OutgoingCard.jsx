import React, { useEffect, useMemo, useState } from 'react';
import { X, Search } from 'lucide-react';
import { Input, Select } from '../../components/ui';
import { useBlueTable } from '../../hooks/useBlueTable';
import { useDefaultTradePlatform, usePriceCurrency } from '../../hooks/useSettings';
import { patternKind, patternPercent } from '../../shared/patternPercent';
import PriceQuestion, { usePriceCheck } from '../../components/PriceCheck';
import { SELL_PLATFORMS } from '../../utils/platforms';
import { getPlatformFee } from '../../utils/platformFees';
import { matchesItem } from '../../utils/itemSearch';
import { displayPhase } from '../../shared/dopplerPhase';
import { matchOutgoing } from '../../utils/tradeMatch';
import { splitName, fmtUsd, fmtDate, TradeCard, FromCsfloat, NoteButton, PriceRow, usePricePair, useCsfloatPrefill, ActionButton } from './cardParts';

// ─── Outgoing ───────────────────────────────────────────────────────────────
// Same-name copies leave the name out: the card is narrow, and the price,
// date and fade / blue % are what tells them apart.
function candidateLabel(c, blueTable) {
  const parts = [`$${c.purchasePrice.toFixed(2)}`];
  if (c.matchType !== 'name') parts.unshift(splitName(c.itemName).base);
  if (c.datePurchased) parts.push(fmtDate(c.datePurchased));
  const pattern = patternPercent(c.itemName, c.paintSeed, blueTable);
  if (pattern) parts.push(pattern.text);
  if (c.matchType === 'fuzzy' && typeof c.matchScore === 'number') parts.push(`${Math.round(c.matchScore * 100)}% match`);
  return parts.join(' · ');
}

// The portfolio item this trade sold, when it is known: the same Steam assetid,
// or the only one with that name (almost always the one; "Change" opens the picker).
const onlyCandidate = ({ exact, candidates }) => (
  !exact && candidates.length === 1 && candidates[0].matchType === 'name' ? candidates[0] : null
);

// Otherwise the user picks from same-name items or searches everything they hold.
// Draws nothing for a `known` item, so the card is the same as an incoming one.
function MatchPicker({ match, allActiveItems, selectedId, setSelectedId, known, theme }) {
  const { exact, candidates } = match;
  const [searching, setSearching] = useState(!exact && candidates.length === 0);
  const [query, setQuery] = useState('');

  const options = useMemo(() => {
    if (!searching) return candidates;
    if (!query.trim()) return [];
    return allActiveItems
      .filter((it) => matchesItem(query, it.itemName, { phase: displayPhase(it), extra: [it.paintSeed] }))
      .slice(0, 30);
  }, [searching, query, candidates, allActiveItems]);

  useEffect(() => {
    if (exact) { setSelectedId(String(exact.id)); return; }
    if (options.length === 0) { setSelectedId(''); return; }
    if (!options.some((c) => String(c.id) === selectedId)) setSelectedId(String(options[0].id));
  }, [exact, options, selectedId, setSelectedId]);

  const blueTable = useBlueTable(options.some((c) => patternKind(c.itemName) === 'blue'));

  if (known) return null;

  const fuzzyOnly = !searching && candidates.length > 0 && candidates.every((c) => c.matchType === 'fuzzy');
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className={`text-[11px] font-medium ${theme.subtext}`}>Which item?</span>
        {candidates.length > 0 && (
          <button
            type="button"
            onClick={() => { setSearching((s) => !s); setQuery(''); }}
            className={`text-[11px] inline-flex items-center gap-1 ${theme.subtext} ${theme.textHover}`}
          >
            {searching ? <><X size={11} /> Back</> : <><Search size={11} /> Search all</>}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {searching && (
          <Input theme={theme} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search items" prefix={<Search size={13} />} />
        )}
        {options.length > 0 && (
          <Select
            theme={theme}
            value={selectedId}
            onChange={setSelectedId}
            ariaLabel="Portfolio item"
            options={options.map((c) => ({ value: String(c.id), label: candidateLabel(c, blueTable) }))}
          />
        )}
        {searching && query.trim() && options.length === 0 && (
          <p className={`text-[11px] ${theme.subtext}`}>None of your items match.</p>
        )}
        {fuzzyOnly && <p className="text-[11px] text-warn">Only similar names found. Check it is the right item.</p>}
      </div>
    </div>
  );
}

export default function OutgoingCard({ entry, items, allActiveItems, priceRef, onMatch, onDismiss, theme, exchangeRate, currencySymbol, displayCurrency }) {
  const match = useMemo(() => matchOutgoing(entry, items), [entry, items]);
  const [selectedId, setSelectedId] = useState(match.exact ? String(match.exact.id) : '');
  const [picking, setPicking] = useState(false);
  const single = onlyCandidate(match);
  const known = match.exact || (picking ? null : single);
  const [notes, setNotes] = useState(null); // null: the field is closed
  const defaultPlatform = useDefaultTradePlatform();
  const [platform, setPlatform] = useState(defaultPlatform);
  // With the RMB setting on, YouPin / Buff163 switch the price field to ¥.
  const fx = usePriceCurrency(platform, { exchangeRate, currencySymbol, displayCurrency });
  const [customFee, setCustomFee] = useState('');
  const priceCheck = usePriceCheck();
  const [confirming, setConfirming] = useState(false);
  const price = usePricePair(fx.exchangeRate, setPlatform, { pickYoupinOnLocal: fx.pickYoupinOnLocal });
  const fromCsfloat = useCsfloatPrefill(entry.csfloatPrice, fx.exchangeRate, price.usd, price.setUsd, price.setLocal, setPlatform);

  const selected = match.exact || items.find((it) => String(it.id) === selectedId) || null;
  const saleAmt = parseFloat(price.usd);
  const fee = getPlatformFee(platform, customFee || undefined, saleAmt);
  const estProfit = selected && saleAmt > 0
    ? Math.round((saleAmt * (1 - fee) - selected.purchasePrice) * 100) / 100
    : null;
  const estPct = estProfit !== null && selected.purchasePrice > 0 ? (estProfit / selected.purchasePrice) * 100 : null;

  const submit = () => {
    if (!selected || !(saleAmt > 0)) return;
    // The item's own cost says most here, unless today's price is known.
    const cost = selected.purchasePrice > 0 ? { usd: selected.purchasePrice, from: 'cost' } : null;
    const known = priceRef(entry);
    const ref = known && !(known instanceof Promise) ? known : cost || known;
    priceCheck.check(saleAmt, ref, () => {
      setConfirming(true);
      onMatch({ trackedId: selected.id, salePrice: saleAmt, platform, customFee: customFee || undefined, assetid: entry.assetid, notes });
    });
  };
  const question = priceCheck.questionFor(saleAmt);

  // On the label's line: what it cost, and with a price what the sale makes (fee
  // and percentage on hover). In a narrow card the profit takes the cost's place.
  const cost = selected && `Cost ${fmtUsd(selected.purchasePrice)}`;
  const costClass = estProfit !== null ? 'trade-cost' : '';
  const meta = selected && (
    <span className="inline-flex items-baseline gap-2 min-w-0">
      {single && !picking ? (
        <button type="button" onClick={() => setPicking(true)} title="The only item with this name in your portfolio. Click to pick another." className={`${costClass} underline underline-offset-2 decoration-zinc-500/50 ${theme.textHover}`}>{cost}</button>
      ) : (
        <span title={match.exact ? 'Same Steam item id as an item in your portfolio' : undefined} className={costClass}>{cost}</span>
      )}
      {estProfit !== null && (
        <span
          className={`font-mono font-semibold ${estProfit >= 0 ? 'text-profit' : 'text-loss'}`}
          title={`${cost}. ${estProfit >= 0 ? 'Profit' : 'Loss'} after ${Math.round(fee * 1000) / 10}% fee${estPct !== null ? `, ${estPct >= 0 ? '+' : ''}${estPct.toFixed(1)}% on cost` : ''}`}
        >
          {estProfit >= 0 ? '+' : '−'}{fmtUsd(estProfit)}
        </span>
      )}
    </span>
  );

  if (match.sold) {
    return (
      <TradeCard theme={theme} entry={entry} onDismiss={() => onDismiss(entry.assetid, 'outgoing')}>
        <p className={`text-[12px] leading-snug ${theme.textSecondary}`}>
          Already sold in your portfolio for <span className={`font-mono ${theme.text}`}>{fmtUsd(match.sold.salePrice || 0)}</span> on {fmtDate(match.sold.dateSold)}.
        </p>
        <ActionButton theme={theme} onClick={() => onDismiss(entry.assetid, 'outgoing')}>Clear trade</ActionButton>
      </TradeCard>
    );
  }

  return (
    <TradeCard theme={theme} entry={entry} onDismiss={() => onDismiss(entry.assetid, 'outgoing')}>
        <MatchPicker match={match} allActiveItems={allActiveItems} selectedId={selectedId} setSelectedId={setSelectedId} known={known} theme={theme} />

        <div>
          <PriceRow
            theme={theme}
            price={price}
            platform={platform}
            onPlatform={(val) => { setPlatform(val); setCustomFee(val === 'other' ? '0' : ''); }}
            platforms={SELL_PLATFORMS}
            exchangeRate={fx.exchangeRate}
            currencySymbol={fx.currencySymbol}
            displayCurrency={fx.displayCurrency}
            localFirst={fx.localFirst}
            joined
            label="Sold for"
            meta={meta}
            aside={notes === null && <NoteButton theme={theme} onClick={() => setNotes(selected?.notes || '')} />}
            action={!question && (
              <ActionButton
                theme={theme}
                done={confirming}
                doneLabel="Sold"
                disabled={confirming || !(saleAmt > 0) || !selected}
                onClick={submit}
              >
                Mark sold
              </ActionButton>
            )}
            source={fromCsfloat ? <FromCsfloat /> : null}
          />
          {notes !== null && (
            <div className="mt-1.5">
              <Input theme={theme} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note" autoFocus />
            </div>
          )}
          {platform === 'other' && (
            <div className="mt-2">
              <Input theme={theme} type="number" min="0" max="100" step="0.1" prefix="Fee" suffix="%" value={customFee} onChange={(e) => setCustomFee(e.target.value)} />
            </div>
          )}
        </div>

        {question && <PriceQuestion theme={theme} asked={question} onClose={priceCheck.close} confirmLabel="Sell anyway" />}
    </TradeCard>
  );
}
