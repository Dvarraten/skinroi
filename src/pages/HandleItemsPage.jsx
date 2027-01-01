import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Puzzle, Check } from 'lucide-react';
import { PageTabs } from '../components/TabsAndSearchbar';
import { Page } from '../components/PageHeader';
import { AddButton, Input, Segmented } from '../components/ui';
import SteamIcon from '../components/SteamIcon';
import { ConnectExtensionButton } from '../components/ConnectExtension';
import { EmptyState, useFeedback } from '../components/feedback';
import { SORT_OPTIONS, detectedMs, fmtUsd } from './trades/cardParts';
import IncomingCard from './trades/IncomingCard';
import { useCardExit, useFlip } from '../hooks/useCardExit';
import { canFly, flyTo, pulse, visibleTarget } from '../hooks/useFlyTo';
import OutgoingCard from './trades/OutgoingCard';
import SwapCard from './trades/SwapCard';
import { incomingPayload } from './trades/payload';
import RecentPanel, { useRecentLog } from './trades/RecentPanel';
import { STEAM_IMG_BASE } from './trades/cardParts';
import { removeRecent } from '../utils/recentActivity';
import { groupSwaps } from '../utils/swaps';
import { priceReference } from '../utils/priceCheck';
import { matchesItem } from '../utils/itemSearch';
import { displayPhase } from '../shared/dopplerPhase';
import { getPlatformFee } from '../utils/platformFees';

// Cost and profit (after the sell fee) for a sold row in Recent activity, worked out
// the same way as sellItemDirect. cost null = no buy price entered.
function soldSnapshot(item, salePrice, platform, customFee) {
  const price = parseFloat(salePrice);
  const cost = Number(item?.purchasePrice);
  if (!(cost > 0)) return { cost: null, profit: null };
  const profit = price * (1 - getPlatformFee(platform, customFee, price)) - cost;
  return { cost, profit, profitPercent: (profit / cost) * 100 };
}

// Trades: Steam trades the extension found, as image-first cards. Incoming
// cards become portfolio items once the user enters what they paid; outgoing
// cards mark the matching portfolio item sold; swaps move the cost over.
// The cards live in ./trades/.

// Grid cell around a trade card: plays the card's exit (index.css,
// .card-done / .card-exit) and carries the key the grid's FLIP reads.
function ExitWrap({ flipKey, kind, theme, children }) {
  return (
    <div
      data-flip-key={flipKey}
      className={`relative h-full ${kind === 'done' ? 'card-done' : kind === 'dismiss' || kind === 'fly' ? 'card-exit' : ''}`}
      aria-hidden={kind ? true : undefined}
    >
      {children}
      {kind === 'done' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className={`card-done-badge h-12 w-12 rounded-full inline-flex items-center justify-center shadow-lg ${theme.primary}`}>
            <Check size={22} strokeWidth={2.5} />
          </span>
        </div>
      )}
    </div>
  );
}

// No extension paired: nothing will ever show up here, so say how to fix that
// instead of "You're all caught up". Pairing needs an account, so guests sign in first.
function NotPairedState({ theme, signedIn, onLogin }) {
  return (
    <EmptyState
      theme={theme}
      icon={Puzzle}
      title="Your Steam trades show up here"
      text={signedIn ? "They come from the SkinROI extension." : "Sign in, then connect the SkinROI extension."}
      action={signedIn ? <ConnectExtensionButton theme={theme} /> : (
        <button type="button" onClick={onLogin} className={`press inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-xl text-[15px] font-semibold ${theme.primary}`}>
          <SteamIcon className="h-5 w-5" /> Sign in with Steam
        </button>
      )}
    />
  );
}

const NONE = [];
const EMPTY = {
  incoming: { icon: ArrowDownLeft, title: 'No new items', text: "You're all caught up." },
  outgoing: { icon: ArrowUpRight, title: 'Nothing sent', text: 'Items that leave your inventory in a trade show up here.' },
  swaps: { icon: ArrowLeftRight, title: 'No swaps', text: 'Trades with skins both ways show up here.' },
};

// ─── Main page ──────────────────────────────────────────────────────────────
export default function HandleItemsPage({
  theme,
  pending = NONE,
  ignored = NONE,
  ignoredUnder,
  ignoredBy,
  dismissWithUndo,
  items = [],
  addItemDirect,
  sellItemDirect,
  swapOutItems,
  sellPrices = null,
  signedIn = false,
  onLogin,
  removeItems,
  restoreItem,
  exchangeRate,
  currencySymbol = '¥',
  displayCurrency = 'CNY',
  extension = null,
  refreshState,
  onAdd,
  // The open tab is App's, since the sidebar has the same tabs. null = not chosen yet.
  tab: picked = null,
  onTab: setTab,
}) {
  // Trades under the limit in Settings are left out until the user asks for them.
  const [showIgnored, setShowIgnored] = useState(false);
  const [allIncoming, allOutgoing] = useMemo(() => {
    const all = showIgnored ? [...pending, ...ignored] : pending;
    return [all.filter((e) => e.type === 'incoming'), all.filter((e) => e.type === 'outgoing')];
  }, [pending, ignored, showIgnored]);
  // Trades with skins both ways are shown as one card, on their own tab.
  const { swaps, incoming, outgoing } = useMemo(
    () => groupSwaps(allIncoming, allOutgoing), [allIncoming, allOutgoing],
  );
  // Opens on the first tab with something waiting. The trades can arrive after
  // the page has opened, so the choice is made once there are any.
  const firstWaiting = incoming.length ? 'incoming' : outgoing.length ? 'outgoing' : swaps.length ? 'swaps' : null;
  useEffect(() => {
    if (!picked && firstWaiting) setTab(firstWaiting);
  }, [picked, firstWaiting, setTab]);
  const tab = picked || firstWaiting || 'incoming';
  const { toast } = useFeedback();
  const { leaving, exit } = useCardExit();
  const gridRef = useRef(null);
  const recent = useRecentLog();
  const [justLanded, setJustLanded] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState(() => {
    try {
      const saved = localStorage.getItem('skinroi-handle-sort');
      return SORT_OPTIONS.some((o) => o.value === saved) ? saved : 'date-new';
    } catch { return 'date-new'; }
  });
  useEffect(() => {
    try { localStorage.setItem('skinroi-handle-sort', sortBy); } catch {}
  }, [sortBy]);

  useEffect(() => { setSearchTerm(''); }, [tab]);

  const activeItems = useMemo(
    () => items
      .filter((it) => !it.sold && !it.isTransaction)
      .sort((a, b) => (a.itemName || '').localeCompare(b.itemName || '')),
    [items]
  );

  const byQuery = (list) => {
    return searchTerm.trim()
      ? list.filter((e) => matchesItem(searchTerm, e.marketHashName, {
        phase: displayPhase({ itemName: e.marketHashName, paintIndex: e.paintIndex }), extra: [e.paintSeed],
      }))
      : list;
  };
  const compare = (x, y) => {
    switch (sortBy) {
      case 'date-old': return detectedMs(x) - detectedMs(y);
      case 'name-az': return (x.marketHashName || '').localeCompare(y.marketHashName || '') || detectedMs(y) - detectedMs(x);
      case 'date-new':
      default: return detectedMs(y) - detectedMs(x);
    }
  };

  const visibleIncomingGroups = useMemo(() => {
    // Group by name + paintSeed + sticker fingerprint. Items with distinct
    // inspect data (float bucket, stickers) don't get lumped — otherwise
    // the card would show only the rep's float even though the group's
    // items differ. Items without inspect data (capsules, agents, keys)
    // still group by name.
    const inspectKey = (e) => {
      const seed = e.paintSeed != null ? `p${e.paintSeed}` : '';
      const stickers = Array.isArray(e.stickers) && e.stickers.length
        ? 's' + e.stickers.map((s) => s.stickerId).sort((a, b) => a - b).join(',')
        : '';
      const keychains = Array.isArray(e.keychains) && e.keychains.length
        ? 'k' + e.keychains.map((s) => s.stickerId).sort((a, b) => a - b).join(',')
        : '';
      // Different CSFloat prices must not collapse into one card with one price.
      const price = e.csfloatPrice != null ? `c${e.csfloatPrice}` : '';
      // Different trade days have different hold end times.
      const day = e.detectedAt ? String(e.detectedAt).slice(0, 10) : '';
      return `${seed}|${stickers}|${keychains}|${price}|${day}`;
    };
    const groups = [];
    const seen = new Map();
    for (const entry of byQuery(incoming)) {
      const k = `${entry.marketHashName}::${inspectKey(entry)}`;
      if (!seen.has(k)) { seen.set(k, []); groups.push(seen.get(k)); }
      seen.get(k).push(entry);
    }
    return groups.sort((a, b) => compare(a[0], b[0]));
  }, [incoming, searchTerm, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleSwaps = useMemo(() => {
    const kept = new Set(byQuery(swaps.flatMap((s) => [...s.received, ...s.given])));
    return swaps
      .filter((s) => [...s.received, ...s.given].some((e) => kept.has(e)))
      .sort((a, b) => compare(a.received[0], b.received[0]));
  }, [swaps, searchTerm, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleOutgoing = useMemo(
    () => [...byQuery(outgoing)].sort(compare),
    [outgoing, searchTerm, sortBy] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Value of everything waiting to be handled, at the CSFloat trade price.
  // Trades that did not go through CSFloat have no price and are left out.
  const pendingValue = useMemo(() => {
    const all = [...allIncoming, ...allOutgoing];
    const priced = all.filter((e) => typeof e.csfloatPrice === 'number');
    return { value: priced.reduce((sum, e) => sum + e.csfloatPrice, 0), priced: priced.length, total: all.length };
  }, [allIncoming, allOutgoing]);

  const list = { incoming, outgoing, swaps }[tab];
  const shown = { incoming: visibleIncomingGroups, outgoing: visibleOutgoing, swaps: visibleSwaps }[tab];
  // Where the other trades are, for a tab that is empty.
  const elsewhere = [
    ['incoming', incoming.length, 'incoming'], ['outgoing', outgoing.length, 'outgoing'], ['swaps', swaps.length, swaps.length === 1 ? 'swap' : 'swaps'],
  ].filter(([key, count]) => key !== tab && count > 0);

  // What a skin usually costs, to catch a mistyped price on Add / Mark sold.
  const priceRef = (entry) => (entry.csfloatPrice != null
    ? { usd: entry.csfloatPrice, from: 'market' }
    : priceReference({ itemName: entry.marketHashName, paintIndex: entry.paintIndex }, { items, prices: sellPrices?.prices, online: signedIn }));
  const gridProps = { ref: gridRef, className: 'trade-grid' };

  // Cards glide into place when one leaves (or the list is filtered).
  useFlip(gridRef, [tab, visibleIncomingGroups, visibleOutgoing, visibleSwaps]);

  // Add or sell from a card: the row goes on top of Recent activity and the
  // card fades; `commit` saves once the card is gone. An added item's picture
  // flies to Portfolio in the navigation (where it now lives), a sold one's
  // into its Recent activity row. When the target isn't on screen (phones,
  // scrolled) or motion is reduced, the card plays its usual check-and-lift
  // exit instead.
  // Every outcome on this page can be undone from its toast, which puts the
  // trade back among the cards (`revert` undoes the portfolio side).
  const settle = (assetids, type, message, revert, brief = false) => {
    settleAll([dismissWithUndo(assetids, type)], message, revert, brief);
  };
  const settleAll = (parts, message, revert, brief = false) => toast({
    message,
    brief,
    action: { label: 'Undo', onClick: () => { if (parts.map((p) => p.undo()).some(Boolean)) revert?.(); } },
    onGone: () => parts.forEach((p) => p.commit()),
  });
  const dismissIgnored = () => settleAll(['incoming', 'outgoing'].map((type) => (
    dismissWithUndo(ignored.filter((e) => e.type === type).map((e) => e.assetid), type)
  )), `Dismissed ${ignored.length} ignored item${ignored.length === 1 ? '' : 's'}`);
  // Both sides of a swap leave the list, and come back, together.
  const settleSwap = (swap, message, revert) => settleAll([
    dismissWithUndo(swap.received.map((e) => e.assetid), 'incoming'),
    dismissWithUndo(swap.given.map((e) => e.assetid), 'outgoing'),
  ], message, revert);

  const recordSwap = (swap, { given, received, cashPaid, gain }) => {
    const ids = given.map((i) => i.id);
    const share = Math.round((cashPaid / received.length) * 100) / 100;
    swapOutItems(ids, gain);
    const added = received
      // An item needs a cost to be saved, so one that ended up free costs a cent.
      .map(({ entry, cost }) => addItemDirect(incomingPayload(entry, {
        purchasePrice: Math.max(0.01, cost), platform: 'other', addedVia: 'swap', swapCash: given.length ? share : null,
      })))
      .filter((id) => id != null);
    settleSwap(swap, gain ? `Swap recorded, ${gain > 0 ? '+' : '−'}${fmtUsd(gain)} ${gain > 0 ? 'profit' : 'loss'}` : 'Swap recorded, the cost moved over', () => {
      removeItems(added);
      given.forEach(restoreItem);
    });
  };

  const handOff = (key, row, commit) => {
    const src = gridRef.current
      ?.querySelector(`[data-flip-key="${key}"]`)
      ?.querySelector('[data-fly-source]');
    const toPortfolio = row.kind === 'added';
    recent.push(row, { arriving: !toPortfolio });
    requestAnimationFrame(() => {
      const target = toPortfolio
        ? visibleTarget('[data-fly-target="nav-portfolio"]')
        : document.querySelector(`[data-fly-target="${row.key}"]`);
      if (!canFly(src, target)) {
        recent.land(row.key);
        exit(key, 'done', commit);
        return;
      }
      exit(key, 'fly', commit);
      src.style.visibility = 'hidden';
      flyTo(src, target).then(() => {
        if (toPortfolio) { pulse(target); return; }
        recent.land(row.key);
        setJustLanded(row.key);
      });
    });
  };

  return (
    // Wider than the other pages: three cards to a row and Recent activity far right.
    <Page width="max-w-[1760px]">
      {/* No title row: the sidebar already says Trades, so the page opens
          with the cards and Recent activity beside them. */}
      <h1 className="sr-only">Trades</h1>

      {/* Cards left, Recent activity right (under the cards on smaller screens). */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_240px] xl:gap-5 min-[1700px]:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0">
        {/* Tabs left, search + sort right, on one line above the cards. */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-4">
          <PageTabs
            theme={theme}
            ariaLabel="Trades to show"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'incoming', label: 'Incoming', count: incoming.length, guide: 'trades-incoming' },
              { value: 'outgoing', label: 'Outgoing', count: outgoing.length, guide: 'trades-outgoing' },
              ...(swaps.length > 0 || tab === 'swaps' ? [{ value: 'swaps', label: 'Swaps', count: swaps.length }] : []),
            ]}
          />
          {(list.length > 0 || onAdd) && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {list.length > 0 && pendingValue.priced > 0 && (
                <p
                  className={`hidden ${swaps.length ? '2xl:block' : 'lg:block'} mr-2 text-[12px] whitespace-nowrap ${theme.subtext}`}
                  title={pendingValue.priced < pendingValue.total ? `${pendingValue.priced} of ${pendingValue.total} trades have a CSFloat price` : 'Value of the waiting trades at their CSFloat price'}
                >
                  Waiting <span className={`font-mono tabular-nums font-medium ${theme.text}`}>≈ {pendingValue.value >= 1000 ? `$${Math.round(pendingValue.value).toLocaleString('en-US')}` : fmtUsd(pendingValue.value)}</span>
                </p>
              )}
              {/* Same toolbar parts as Portfolio and Snipes: compact search and
                  a small segmented sort instead of a dropdown, then + Add. */}
              {list.length > 0 && (<>
              <Input
                theme={theme}
                compact
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search"
                aria-label="Search trades"
                prefix={<Search size={13} className="translate-y-px" />}
                className="flex-1 sm:flex-none sm:w-48"
              />
              <Segmented theme={theme} small ariaLabel="Sort" value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />
              </>)}
              {onAdd && <AddButton theme={theme} onPick={onAdd} className="ml-auto sm:ml-0" />}
            </div>
          )}
        </div>

        {list.length === 0 && extension && !extension.connected ? (
          <NotPairedState theme={theme} signedIn={signedIn} onLogin={onLogin} />
        ) : list.length === 0 ? (
          <EmptyState
            theme={theme}
            {...EMPTY[tab]}
            text={elsewhere.length ? `But ${elsewhere.map(([, count, label]) => `${count} ${label}`).join(' and ')} still waiting.` : EMPTY[tab].text}
            action={elsewhere.length > 0 && (
              <button type="button" onClick={() => setTab(elsewhere[0][0])} className={`h-8 px-3 rounded-lg text-xs font-medium ${theme.soft}`}>
                Show {elsewhere[0][2]}
              </button>
            )}
          />
        ) : shown.length === 0 ? (
          <EmptyState theme={theme} icon={Search} title={`Nothing matches "${searchTerm}"`} />
        ) : tab === 'swaps' ? (
          <div ref={gridRef} className="grid gap-3 grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]">
            {visibleSwaps.map((swap) => {
              const key = `swap-${swap.tradeid}`;
              return (
                <ExitWrap key={key} flipKey={key} kind={leaving[key]} theme={theme}>
                  <SwapCard
                    swap={swap}
                    items={items}
                    theme={theme}
                    onRecord={(result) => exit(key, 'done', () => recordSwap(swap, result))}
                    onDismiss={() => exit(key, 'dismiss', () => settleSwap(swap, 'Dismissed the swap'))}
                  />
                </ExitWrap>
              );
            })}
          </div>
        ) : tab === 'incoming' ? (
          <div {...gridProps}>
            {visibleIncomingGroups.map((group) => {
              const key = `in-${group[0].assetid}`;
              return (
              <ExitWrap key={key} flipKey={key} kind={leaving[key]} theme={theme}>
              <IncomingCard
                priceRef={priceRef}
                entries={group}
                theme={theme}
                exchangeRate={exchangeRate}
                currencySymbol={currencySymbol}
                displayCurrency={displayCurrency}
                onAddAll={(payloads) => {
                  const logKey = `${key}-${Date.now()}`;
                  handOff(key, {
                    key: logKey,
                    kind: 'added',
                    name: group[0].marketHashName,
                    iconUrl: group[0].iconUrl ? `${STEAM_IMG_BASE}${group[0].iconUrl}/96fx96f` : null,
                    price: payloads.reduce((sum, p) => sum + (parseFloat(p.purchasePrice) || 0), 0),
                    count: payloads.length,
                    platform: payloads[0]?.platform,
                    floatValue: payloads.length === 1 ? payloads[0].floatValue : undefined,
                    paintIndex: payloads.length === 1 ? payloads[0].paintIndex : undefined,
                    paintSeed: payloads.length === 1 ? payloads[0].paintSeed : undefined,
                  }, () => {
                    const added = payloads.map(addItemDirect).filter((id) => id != null);
                    settle(
                      group.map((e) => e.assetid), 'incoming',
                      added.length > 1 ? `Added ${added.length} items to your portfolio` : 'Added to your portfolio',
                      () => { removeItems(added); removeRecent(logKey); },
                      true,
                    );
                  });
                }}
                onDismissGroup={(ids) => exit(key, 'dismiss', () => settle(
                  ids, 'incoming', ids.length > 1 ? `Dismissed ${ids.length} trades` : 'Dismissed the trade',
                ))}
              />
              </ExitWrap>
              );
            })}
          </div>
        ) : (
          <div {...gridProps}>
            {visibleOutgoing.map((entry) => {
              const key = `out-${entry.assetid}`;
              return (
              <ExitWrap key={key} flipKey={key} kind={leaving[key]} theme={theme}>
              <OutgoingCard
                priceRef={priceRef}
                entry={entry}
                items={items}
                allActiveItems={activeItems}
                theme={theme}
                exchangeRate={exchangeRate}
                currencySymbol={currencySymbol}
                displayCurrency={displayCurrency}
                onMatch={({ trackedId, salePrice, platform, customFee, assetid, notes }) => {
                  if (!(parseFloat(salePrice) > 0)) return;
                  const tracked = items.find((i) => i.id === trackedId);
                  const sold = soldSnapshot(tracked, salePrice, platform, customFee);
                  const logKey = `${key}-${Date.now()}`;
                  handOff(key, {
                    key: logKey,
                    kind: 'sold',
                    name: entry.marketHashName,
                    iconUrl: entry.iconUrl ? `${STEAM_IMG_BASE}${entry.iconUrl}/96fx96f` : null,
                    price: parseFloat(salePrice),
                    count: 1,
                    platform,
                    floatValue: entry.floatValue,
                    paintIndex: entry.paintIndex,
                    paintSeed: entry.paintSeed ?? tracked?.paintSeed,
                    itemId: trackedId,
                    ...sold,
                  }, () => {
                    const ok = sellItemDirect(trackedId, salePrice, platform, customFee, 'trades', notes);
                    if (ok) {
                      settle(assetid, 'outgoing', 'Marked as sold', () => {
                        restoreItem(tracked);
                        removeRecent(logKey);
                      });
                    }
                  });
                }}
                onDismiss={(id, type) => exit(key, 'dismiss', () => settle(id, type, 'Dismissed the trade'))}
              />
              </ExitWrap>
              );
            })}
          </div>
        )}
        {ignored.length > 0 && (
          <div className={`mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] ${theme.subtext}`}>
            <span>
              {ignored.length} item{ignored.length === 1 ? '' : 's'} {ignoredBy === 'trade' ? 'from trades ' : ''}under <span className="font-mono tabular-nums">{fmtUsd(ignoredUnder)}</span> ignored
            </span>
            <button type="button" aria-pressed={showIgnored} onClick={() => setShowIgnored((v) => !v)} className={`py-1 font-medium ${theme.textSecondary} ${theme.textHover}`}>
              {showIgnored ? 'Hide' : 'Show'}
            </button>
            <button type="button" onClick={dismissIgnored} className={`py-1 font-medium ${theme.textSecondary} ${theme.textHover}`}>
              Dismiss all
            </button>
          </div>
        )}
        </div>
        <div className="mt-10 xl:mt-0 xl:sticky xl:top-0 xl:self-start">
          <RecentPanel theme={theme} rows={recent.rows} landing={recent.landing} justLanded={justLanded} items={items} />
        </div>
      </div>
    </Page>
  );
}
