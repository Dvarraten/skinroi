import React, { useMemo, useState } from 'react';
import { Input } from '../../components/ui';
import { useDefaultTradePlatform, usePriceCurrency } from '../../hooks/useSettings';
import PriceQuestion, { usePriceCheck } from '../../components/PriceCheck';
import { SELL_PLATFORMS } from '../../utils/platforms';
import { getPlatformFee } from '../../utils/platformFees';
import { matchOutgoing } from '../../utils/tradeMatch';
import MatchMenu from './MatchMenu';
import { fmtUsd, fmtDate, TradeCard, FromCsfloat, NoteButton, PriceRow, usePricePair, useCsfloatPrefill, ActionButton } from './cardParts';

// ─── Outgoing ───────────────────────────────────────────────────────────────
export default function OutgoingCard({ entry, items, allActiveItems, priceRef, onMatch, onDismiss, theme, exchangeRate, currencySymbol, displayCurrency }) {
  const match = useMemo(() => matchOutgoing(entry, items), [entry, items]);
  const [pickedId, setPickedId] = useState(null);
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

  // The same Steam asset id is certain. Else the item picked, else the first of the
  // same name; one that is only alike in name is never picked by itself.
  const selected = match.exact
    || items.find((it) => it.id === pickedId && !it.sold)
    || match.candidates.find((c) => c.matchType === 'name')
    || null;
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
  const meta = (
    <span className="inline-flex items-baseline gap-2 min-w-0">
      {match.exact ? (
        <span title="Same Steam item id as an item in your portfolio" className={costClass}>{cost}</span>
      ) : (
        <MatchMenu theme={theme} candidates={match.candidates} allActiveItems={allActiveItems} selected={selected} onPick={setPickedId} className={costClass} />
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
                data-guide="trade-sell"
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
