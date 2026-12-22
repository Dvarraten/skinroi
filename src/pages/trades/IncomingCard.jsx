import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Input } from '../../components/ui';
import { useDefaultTradePlatform, usePriceCurrency } from '../../hooks/useSettings';
import { PLATFORMS } from '../../utils/platforms';
import { tradeHoldStatus, tradeHoldEndsAt } from '../../utils/tradeHold';
import { STEAM_IMG_BASE, detectedMs, fmtDate, CardMedia, CardTitle, Card, PriceRow, usePricePair, useCsfloatPrefill, ActionButton } from './cardParts';

// ─── Incoming ───────────────────────────────────────────────────────────────
export default function IncomingCard({ entries, onAddAll, onDismissGroup, theme, exchangeRate, currencySymbol, displayCurrency }) {
  const rep = entries[0];
  const count = entries.length;
  const defaultPlatform = useDefaultTradePlatform();
  const [platform, setPlatform] = useState(defaultPlatform);
  // With the RMB setting on, YouPin / Buff163 switch the price field to ¥.
  const fx = usePriceCurrency(platform, { exchangeRate, currencySymbol, displayCurrency });
  const [notes, setNotes] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const price = usePricePair(fx.exchangeRate, setPlatform, { pickYoupinOnLocal: fx.pickYoupinOnLocal });
  const fromCsfloat = useCsfloatPrefill(rep.csfloatPrice, fx.exchangeRate, price.usd, price.setUsd, price.setLocal, setPlatform);
  // Steam's 7-day trade protection, counted from when the trade was accepted.
  const hold = tradeHoldStatus(rep.detectedAt);

  const submit = () => {
    const v = parseFloat(price.usd);
    if (!v || v <= 0) return;
    setConfirming(true);
    // Add each item in the group individually so per-item inspect data
    // (float, paint seed, stickers) rides through to the portfolio row.
    // Items still under trade protection go in as on hold until it ends;
    // App promotes them by itself once expectedDelivery has passed.
    onAddAll(entries.map((entry) => {
      const h = tradeHoldStatus(entry.detectedAt);
      return {
        itemName: entry.marketHashName,
        purchasePrice: v,
        acquiredAt: detectedMs(entry) || null,
        addedVia: 'trades',
        platform,
        pending: h.onHold,
        expectedDelivery: h.onHold ? tradeHoldEndsAt(entry.detectedAt) : null,
        notes,
        iconUrl: entry.iconUrl ? `${STEAM_IMG_BASE}${entry.iconUrl}/96fx96f` : null,
        floatValue: entry.floatValue,
        paintSeed: entry.paintSeed,
        paintIndex: entry.paintIndex,
        defIndex: entry.defIndex,
        stickers: entry.stickers,
        keychains: entry.keychains,
        assetid: entry.assetid,
        tradeid: entry.tradeid,
      };
    }));
  };

  return (
    <Card theme={theme}>
      <CardTitle entry={rep} theme={theme} />
      <CardMedia theme={theme} entry={rep} count={count} hold={hold} onDismiss={() => onDismissGroup(entries.map((e) => e.assetid))} />
      <div className="flex-1 flex flex-col gap-3 px-1.5 pt-3 pb-1">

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
            source={fromCsfloat ? 'Auto-filled from CSFloat' : null}
            // The note, which most trades never need, is a text link.
            aside={!notesOpen && (
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className={`shrink-0 h-6 -my-1 px-1 -mr-1 inline-flex items-center gap-0.5 rounded-md font-sans ${theme.textHover}`}
              >
                <Plus size={11} /> Note
              </button>
            )}
          />
          {notesOpen && (
            <div className="mt-1.5">
              <Input theme={theme} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note" autoFocus />
            </div>
          )}
        </div>

        <div className="mt-auto">
          <ActionButton
            theme={theme}
            done={confirming}
            doneLabel="Added"
            disabled={confirming || !parseFloat(price.usd)}
            onClick={submit}
            title={hold.onHold ? `Added as on hold until ${fmtDate(hold.endsAt)}` : undefined}
          >
            {count > 1 ? `Add ${count} to portfolio` : 'Add to portfolio'}
          </ActionButton>
        </div>
      </div>
    </Card>
  );
}
