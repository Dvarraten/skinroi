// Home, the start page behind the logo: how today is going, what waits for the user, and the
// best things to sell and buy right now. Each part leads to the page that has the rest.
// It is in the first file the browser gets, so nothing here may import Recharts.
import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight, Crosshair, Download, Inbox, LockOpen, Package, Tag } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import Panel from "../components/Panel";
import OnboardingChecklist from "../components/OnboardingChecklist";
import ItemDetailModal from "../components/ItemDetailModal";
import PhaseChip from "../components/PhaseChip";
import { ProfitBars, useStepHover } from "../components/OverviewFigures";
import { PLATFORM_CONFIG, marketIcon } from "../components/PlatformBadge";
import { Bone } from "../components/Skeleton";
import { EmptyState } from "../components/feedback";
import { AddButton } from "../components/ui";
import { parseItemName } from "../components/itemCardParts";
import { money, shortDay, signed } from "../components/chartParts";
import { MARKET_LABEL } from "../shared/csmMarkets.js";
import { useTopSnipes } from "../hooks/useTopSnipes";
import { periodOverview, periodStats } from "../utils/portfolioStats";
import { anyPriced, bestToSell, latestSales, tradeableToday } from "../utils/home";
import { demoBuyLink } from "../utils/marketCompare";
import { useItemImage } from "../utils/itemImages";

const ROWS = 4;
// Sell prices that haven't come by then are not on their way.
const PRICES_LATE_MS = 12_000;
const toneOf = (n, theme) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : theme.text);
const profitText = (n) => (n === 0 ? "$0.00" : signed(n));
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function SeeAll({ theme, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-0.5 h-7 pl-2 pr-1 rounded-md text-xs font-medium transition-colors ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
    >
      {label} <ChevronRight size={14} aria-hidden="true" />
    </button>
  );
}

function Figure({ theme, label, children }) {
  return (
    <div className="min-w-0">
      <dt className={`text-xs ${theme.subtext}`}>{label}</dt>
      <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-sm font-mono font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function TodayPanel({ theme, items, stats, snapshot, loading, onOpen }) {
  const { today, week, month, steps } = useMemo(() => {
    const { steps: days } = periodOverview(items, 14);
    const since = (n) => periodStats(items, new Date(days[days.length - n].from).getTime());
    return { today: since(1), week: since(7), month: periodOverview(items, 30), steps: days };
  }, [items]);
  const hover = useStepHover(steps.length);
  const day = hover.index != null ? steps[hover.index] : null;
  const worth = snapshot?.priced > 0 ? snapshot : null;
  const shown = day ? day.profit : today.profit;

  return (
    <Panel
      theme={theme}
      title="Today"
      aside={<SeeAll theme={theme} label="Analytics" onClick={() => onOpen("analytics")} />}
      bodyClassName="px-4 pt-2 pb-4"
    >
      {loading ? (
        <div className="motion-safe:animate-pulse space-y-5">
          <Bone theme={theme} className="h-9 w-44" />
          <Bone theme={theme} className="h-16 w-full" />
          <Bone theme={theme} className="h-8 w-full" />
        </div>
      ) : (
        <>
          <p className={`text-4xl leading-none font-mono font-medium tracking-tight tabular-nums ${toneOf(shown, theme)}`}>{profitText(shown)}</p>
          <p className={`mt-2 text-[13px] ${theme.subtext}`}>
            {day
              ? `Profit ${shortDay(day.to)}, ${day.sales} sold`
              : today.soldCount || today.boughtCount
              ? `Profit, ${today.soldCount} sold and ${today.boughtCount} bought`
              : "Nothing bought or sold yet"}
          </p>
          <div className="mt-4 flex-1 min-h-[64px] max-h-[140px]">
            <ProfitBars theme={theme} steps={steps} hover={hover} label="Profit per day, last 14 days" />
          </div>
          <dl className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            <Figure theme={theme} label="Last 7 days"><span className={toneOf(week.profit, theme)}>{profitText(week.profit)}</span></Figure>
            <Figure theme={theme} label="Last 30 days"><span className={toneOf(month.profit, theme)}>{profitText(month.profit)}</span></Figure>
            <Figure theme={theme} label={worth ? "Inventory" : "Inventory, at cost"}>
              <span className={theme.text}>${money(worth ? worth.market : stats.totalActive)}</span>
              {worth && (
                <span title="Value after fees, compared with what the items cost" className={`text-xs ${toneOf(worth.market - worth.cost, theme)}`}>
                  {signed(worth.market - worth.cost)}
                </span>
              )}
            </Figure>
          </dl>
        </>
      )}
    </Panel>
  );
}

function Picture({ theme, src, name, className = "h-12 w-16" }) {
  const url = useItemImage({ directIconUrl: src, name });
  const [failed, setFailed] = useState(null);
  return (
    <span className={`shrink-0 flex items-center justify-center rounded-md ${theme.media} ${className}`}>
      {url && failed !== url && <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} className="max-h-[88%] max-w-[88%] object-contain" />}
    </span>
  );
}

const rowClass = (theme) => `w-full flex items-center gap-3 p-2 pr-3 rounded-lg text-left transition-colors ${theme.row}`;

// Something to do: what it is, pictures of the first skins, and the page that does it.
function WaitingRow({ theme, icon: Icon, title, text, pictures = [], onClick }) {
  return (
    <li>
      <button type="button" onClick={onClick} className={`${rowClass(theme)} min-h-[64px]`}>
        <span className={`shrink-0 h-9 w-9 flex items-center justify-center ${theme.subtext}`}><Icon size={18} strokeWidth={1.75} /></span>
        <span className="flex-1 min-w-0">
          <span className={`block text-sm font-medium ${theme.text}`}>{title}</span>
          <span className={`block text-xs truncate ${theme.subtext}`}>{text}</span>
        </span>
        <span className="hidden sm:flex gap-1">
          {pictures.slice(0, 3).map((p) => <Picture key={p.key} theme={theme} src={p.src} name={p.name} className="h-10 w-12" />)}
        </span>
        <ChevronRight size={16} className={`shrink-0 ${theme.subtext}`} aria-hidden="true" />
      </button>
    </li>
  );
}

const namesOf = (list) => list.slice(0, 2).map((n) => parseItemName(n).baseName).join(", ") + (list.length > 2 ? ` and ${list.length - 2} more` : "");

function WaitingPanel({ theme, items, trades, importPending, loading, signedIn, onOpen }) {
  const free = useMemo(() => tradeableToday(items), [items]);
  const bought = trades.filter((t) => t.type === "incoming").length;
  const nothing = !trades.length && !free.length && !importPending;
  return (
    <Panel theme={theme} title="Waiting for you" className="flex-1" bodyClassName="p-1">
      {loading ? <RowsLoading theme={theme} rows={2} /> : nothing ? (
        <EmptyState
          theme={theme} icon={Inbox} className="flex-1 py-8 px-4"
          title="Nothing right now"
          text={signedIn ? "New trades show up here." : "Sign in and your Steam trades show up here."}
        />
      ) : (
        <ul className="flex flex-col gap-1">
          {trades.length > 0 && (
            <WaitingRow
              theme={theme} icon={Inbox} onClick={() => onOpen("handleItems")}
              title={`${count(trades.length, "skin")} in Trades`}
              text={`${bought} incoming, ${trades.length - bought} outgoing`}
              pictures={trades.map((t, i) => ({ key: `${t.assetid}-${t.type}-${i}`, src: t.iconUrl, name: t.marketHashName }))}
            />
          )}
          {free.length > 0 && (
            <WaitingRow
              theme={theme} icon={LockOpen} onClick={() => onOpen(null)}
              title={`${count(free.length, "skin")} off trade hold today`}
              text={namesOf(free.map((i) => i.itemName))}
              pictures={free.map((i) => ({ key: i.id, src: i.iconUrl, name: i.itemName }))}
            />
          )}
          {importPending > 0 && (
            <WaitingRow
              theme={theme} icon={Download} onClick={() => onOpen("import")}
              title={`${count(importPending, "skin")} to import`}
              text="In your Steam inventory, not in Portfolio"
            />
          )}
        </ul>
      )}
    </Panel>
  );
}

function Market({ id }) {
  const label = PLATFORM_CONFIG[id]?.label || MARKET_LABEL[id] || id;
  if (PLATFORM_CONFIG[id] && !PLATFORM_CONFIG[id].icon) return <span>{label}</span>;
  return <img src={marketIcon(id)} alt={label} title={label} className="h-3.5 w-3.5 rounded-[3px] object-contain" />;
}

// The same row for a skin to sell and one to buy: picture, name, price on its market, profit.
function SkinRow({ theme, name, image, paintIndex, phase, copies = 1, market, toMarket, priceUsd, profit, roi, as: Tag, ...rest }) {
  const { baseName, wear } = parseItemName(name);
  return (
    <li>
      <Tag className={rowClass(theme)} {...rest}>
        <Picture theme={theme} src={image} name={name} />
        <span className="flex-1 min-w-0">
          <span title={name} className={`flex items-center gap-1.5 text-sm font-medium ${theme.text}`}>
            <span className="truncate">{baseName}</span>
            <PhaseChip small name={name} paintIndex={paintIndex} phase={phase} />
          </span>
          <span className={`mt-0.5 flex items-center gap-1.5 text-xs whitespace-nowrap ${theme.subtext}`}>
            {market && <Market id={market} />}
            <span className={`font-mono tabular-nums ${theme.textSecondary}`}>${money(priceUsd)}</span>
            {toMarket && <><span aria-label="sells on">→</span><Market id={toMarket} /></>}
            <span className="truncate">{[wear, copies > 1 && `${copies} copies`].filter(Boolean).join(", ")}</span>
          </span>
        </span>
        <span className="shrink-0 text-right font-mono tabular-nums">
          <span className={`block text-sm font-medium ${toneOf(profit, theme)}`}>{profitText(profit)}</span>
          {roi != null && <span className={`block text-xs ${theme.subtext}`}>{roi < 0 ? "−" : ""}{Math.abs(roi * 100).toFixed(1)}%</span>}
        </span>
      </Tag>
    </li>
  );
}

function RowsLoading({ theme, rows = ROWS }) {
  return (
    <div role="status" aria-label="Loading" className="motion-safe:animate-pulse flex flex-col gap-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-2 h-16">
          <Bone theme={theme} className="h-12 w-16" />
          <div className="flex-1 space-y-2"><Bone theme={theme} className="h-3 w-1/2" /><Bone theme={theme} className="h-2.5 w-1/3" /></div>
          <Bone theme={theme} className="h-3 w-14" />
        </div>
      ))}
    </div>
  );
}

function SoldPanel({ theme, items, loading, onOpen }) {
  const sales = useMemo(() => latestSales(items), [items]);
  if (loading || !sales.length) return null;
  return (
    <Panel theme={theme} title="Latest sales" aside={<SeeAll theme={theme} label="Sold" onClick={() => onOpen("sold")} />} bodyClassName="p-1">
      <ul className="flex flex-col gap-1">
        {sales.map((i) => (
          <SkinRow
            key={i.id} theme={theme} as="button" type="button" onClick={() => onOpen("sold")}
            name={i.itemName} image={i.iconUrl} paintIndex={i.paintIndex}
            market={(i.soldPlatform || i.platform || "").toLowerCase()} priceUsd={i.salePrice ?? 0}
            profit={i.profit ?? 0} roi={i.purchasePrice > 0 ? (i.profit ?? 0) / i.purchasePrice : null}
          />
        ))}
      </ul>
    </Panel>
  );
}

function SellPanel({ theme, items, sellPrices, loading, signedIn, demo, onLogin, onAdd, onOpen }) {
  const [openId, setOpenId] = useState(null);
  const [late, setLate] = useState(false);
  const waiting = !sellPrices && (signedIn || demo);
  useEffect(() => {
    if (!waiting || loading) { setLate(false); return undefined; }
    const id = setTimeout(() => setLate(true), PRICES_LATE_MS);
    return () => clearTimeout(id);
  }, [waiting, loading]);
  const rows = useMemo(() => (sellPrices ? bestToSell(items, sellPrices.prices, { limit: ROWS }) : []), [items, sellPrices]);
  const list = useMemo(() => rows.map((r) => r.item), [rows]);
  const holds = items.some((i) => !i.sold && !i.isTransaction);
  const empty = { theme, icon: Tag, className: "flex-1 py-10 px-4" };
  const button = `press h-8 px-3 rounded-lg text-xs font-medium ${theme.soft}`;

  let body;
  if (loading) body = <RowsLoading theme={theme} />;
  else if (!holds) {
    body = <EmptyState {...empty} icon={Package} title="No skins yet" text="Add skins to see which ones to sell." action={<button type="button" onClick={onAdd} className={button}>Add skins</button>} />;
  } else if (!signedIn && !demo) {
    body = <EmptyState {...empty} title="Sign in for sell prices" text="See what your skins sell for today." action={<button type="button" onClick={onLogin} className={button}>Sign in with Steam</button>} />;
  } else if (waiting && !late) body = <RowsLoading theme={theme} />;
  else if (!sellPrices) body = <EmptyState {...empty} title="Prices couldn't be loaded" text="Reload the page to try again." />;
  else if (!anyPriced(items, sellPrices.prices)) body = <EmptyState {...empty} title="No sell prices yet" text="Connect the extension to get them." />;
  else if (!rows.length) body = <EmptyState {...empty} title="Nothing to sell at a profit" text="Skins that would make money after fees show up here." />;
  else {
    body = (
      <ul className="flex flex-col gap-1">
        {rows.map(({ item, count: copies, ...r }) => (
          <SkinRow
            key={item.id} theme={theme} as="button" type="button" onClick={() => setOpenId(item.id)}
            name={item.itemName} image={item.iconUrl} paintIndex={item.paintIndex} copies={copies} {...r}
          />
        ))}
      </ul>
    );
  }
  return (
    <Panel theme={theme} title="Best to sell now" aside={<SeeAll theme={theme} label="Portfolio" onClick={() => onOpen(null)} />} bodyClassName="p-1">
      {body}
      {openId != null && (
        <ItemDetailModal theme={theme} itemId={openId} list={list} items={items} sellPrices={sellPrices} onPick={setOpenId} onClose={() => setOpenId(null)} />
      )}
    </Panel>
  );
}

function SnipesPanel({ theme, steamId, ready, rates, onOpen }) {
  const { top, error } = useTopSnipes({ steamId, ready, rates, limit: ROWS });
  const empty = { theme, icon: Crosshair, className: "flex-1 py-10 px-4" };
  return (
    <Panel
      theme={theme}
      title={steamId ? "Best snipes now" : <>Snipes <span className="ml-1 text-xs font-normal text-warn">Example deals</span></>}
      aside={<SeeAll theme={theme} label="Snipes" onClick={() => onOpen("snipes")} />}
      bodyClassName="p-1"
    >
      {error ? <EmptyState {...empty} title="Snipes couldn't be loaded" text="Open Snipes to try again." />
        : !top ? <RowsLoading theme={theme} />
        : !top.length ? <EmptyState {...empty} title="No snipes right now" text="No deals match your filters on Snipes." />
        : (
          <ul className="flex flex-col gap-1">
            {top.map((d) => (
              <SkinRow
                key={d.id} theme={theme} as="a" href={steamId ? d.url : demoBuyLink(d)} target="_blank" rel="noreferrer"
                name={d.name} image={d.image} phase={d.phase}
                market={d.market} toMarket={d.refMarket} priceUsd={d.priceUsd} profit={d.profitUsd} roi={d.roi}
              />
            ))}
          </ul>
        )}
    </Panel>
  );
}

export default function HomePage({
  theme, user, demo = false, loading, items, stats, sellPrices, snapshot, trades, importPending,
  extension, rates, onOpen, onLogin,
}) {
  const signedIn = !!user;
  return (
    <Page>
      <PageHeader theme={theme} title="Home"><AddButton theme={theme} onPick={onOpen} /></PageHeader>
      {user && !loading && extension && (
        <div className="mb-4 empty:hidden">
          <OnboardingChecklist
            theme={theme} steamId={user.steamId} extension={extension} items={items}
            onImportSteam={() => onOpen("import")} onAddManually={() => onOpen("add")}
          />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <TodayPanel theme={theme} items={items} stats={stats} snapshot={snapshot} loading={loading} onOpen={onOpen} />
        <div className="min-w-0 flex flex-col gap-4">
          <WaitingPanel theme={theme} items={items} trades={trades} importPending={importPending} loading={loading} signedIn={signedIn || demo} onOpen={onOpen} />
          <SoldPanel theme={theme} items={items} loading={loading} onOpen={onOpen} />
        </div>
        <SellPanel
          theme={theme} items={items} sellPrices={sellPrices} loading={loading} signedIn={signedIn} demo={demo}
          onLogin={onLogin} onAdd={() => onOpen(signedIn || demo ? "import" : "add")} onOpen={onOpen}
        />
        <SnipesPanel theme={theme} steamId={user?.steamId || null} ready={!loading} rates={rates} onOpen={onOpen} />
      </div>
    </Page>
  );
}
