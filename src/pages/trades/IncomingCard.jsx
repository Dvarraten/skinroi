import React, { useState } from 'react';
import { StickyNote } from 'lucide-react';
import { Input } from '../../components/ui';
import { useDefaultTradePlatform, usePriceCurrency } from '../../hooks/useSettings';
import { PLATFORMS } from '../../utils/platforms';
import PriceQuestion, { usePriceCheck } from '../../components/PriceCheck';
import { tradeHoldStatus } from '../../utils/tradeHold';
import { incomingPayload } from './payload';
import { fmtDate, TradeCard, FromCsfloat, PriceRow, usePricePair, useCsfloatPrefill, ActionButton } from './cardParts';

// ─── Incoming ───────────────────────────────────────────────────────────────
export default function IncomingCard({ entries, priceRef, onAddAll, onDismissGroup, theme, exchangeRate, currencySymbol, displayCurrency }) {
  const rep = entries[0];
  const count = entries.length;
  const defaultPlatform = useDefaultTradePlatform();
  const [platform, setPlatform] = useState(defaultPlatform);
  // With the RMB setting on, YouPin / Buff163 switch the price field to ¥.
  const fx = usePriceCurrency(platform, { exchangeRate, currencySymbol, displayCurrency });
  const [notes, setNotes] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const priceCheck = usePriceCheck();
  const [confirming, setConfirming] = useState(false);
  const price = usePricePair(fx.exchangeRate, setPlatform, { pickYoupinOnLocal: fx.pickYoupinOnLocal });
  const fromCsfloat = useCsfloatPrefill(rep.csfloatPrice, fx.exchangeRate, price.usd, price.setUsd, price.setLocal, setPlatform);
  // Steam's 7-day trade protection, counted from when the trade was accepted.
  const hold = tradeHoldStatus(rep.detectedAt);

  const amount = parseFloat(price.usd);
  const question = priceCheck.questionFor(amount);

  const submit = () => {
    if (!(amount > 0)) return;
    // Each item in the group goes in by itself, so its own float, pattern and
    // stickers follow it to the portfolio.
    priceCheck.check(amount, priceRef(rep), () => {
      setConfirming(true);
      onAddAll(entries.map((entry) => incomingPayload(entry, { purchasePrice: amount, platform, notes })));
    });
  };

  return (
    <TradeCard
      theme={theme}
      entry={rep}
      count={count}
      hold={hold}
      onDismiss={() => onDismissGroup(entries.map((e) => e.assetid))}
    >
        <div>
          <PriceRow
            theme={theme}
            price={price}
            platform={platform}
            onPlatform={setPlatform}
            platforms={PLATFORMS}
            exchangeRate={fx.exchangeRate}
            currencySymbol={fx.currencySymbol}
            displayCurrency={fx.displayCurrency}
            localFirst={fx.localFirst}
            joined
            label={count > 1 ? 'Cost each' : 'Cost'}
            source={fromCsfloat ? <FromCsfloat price={price.usd} /> : null}
            // The note, which most trades never need, is only an icon.
            aside={(
              <div className="flex items-center gap-0.5 min-w-0">
                {!notesOpen && (
                  <button
                    type="button"
                    onClick={() => setNotesOpen(true)}
                    title="Add a note"
                    aria-label="Add a note"
                    className={`shrink-0 h-6 w-6 inline-flex items-center justify-center rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
                  >
                    <StickyNote size={13} />
                  </button>
                )}
                <ActionButton
                  small
                  theme={theme}
                  done={confirming}
                  doneLabel="Added"
                  disabled={confirming || !!question || !parseFloat(price.usd)}
                  onClick={submit}
                  title={hold.onHold ? `Add to portfolio, on hold until ${fmtDate(hold.endsAt)}` : 'Add to portfolio'}
                >
                  <span>{count > 1 ? `Add ${count}` : 'Add'}<span className="trade-wide"> to portfolio</span></span>
                </ActionButton>
              </div>
            )}
          />
          {notesOpen && (
            <div className="mt-1.5">
              <Input theme={theme} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note" autoFocus />
            </div>
          )}
        </div>
        {question && <PriceQuestion theme={theme} asked={question} onClose={priceCheck.close} />}
    </TradeCard>
  );
}
