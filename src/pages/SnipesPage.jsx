// Snipes page — items to buy on one market and sell on another after fees,
// filtered for liquidity so hard-to-sell items stay hidden.
import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, AlertTriangle, Lock, Sticker, SlidersHorizontal, Search, EyeOff, Eye, Check, ChartLine } from "lucide-react";
import { useSnipes } from "../hooks/useSnipes";
import {
  BUY_MARKETS, DEFAULT_SNIPE_FILTERS, DEMO_SNIPE_FILTERS, SELL_MARKETS, SNIPE_MARKETS,
  SNIPE_CURRENCY_KEY, SNIPE_FILTERS_KEY, loadSnipeFilters, selectSnipes, snipeCurrency,
} from "../utils/snipes";
import { dealKey, loadMarks, NO_MARKS, saveMarks, withMark } from "../utils/snipeMarks";
import { demoBuyLink } from "../utils/marketCompare";
import { useFeedback } from "../components/feedback";
import { marketIcon } from "../components/PlatformBadge";
import { MARKET_LABEL } from "../shared/csmMarkets.js";
import { SHOP_IDS } from "../shared/marketShops.js";
import { panelFrame, panelInset } from "../components/Panel";
import Sheet, { SheetHeader } from "../components/Sheet";
import { useDialog } from "../hooks/useDialog";
import { parseItemName } from "../components/itemCardParts";
import DealTrend from "../components/DealTrend";
import MarketMenu from "../components/MarketMenu";
import PatternChip from "../components/PatternChip";
import PhaseChip from "../components/PhaseChip";
import { Field, Input, RangeSlider, Segmented, Select, Slider, ToggleGroup } from "../components/ui";
import { useItemImage } from "../utils/itemImages";
import { CURRENCIES } from "../hooks/useExchangeRate";
import { LOSS_COLOR, PROFIT_COLOR, WARN_COLOR } from "../themes/themes";

// "0" when the user has hidden the filters beside the list (wide screens).
const FILTERS_KEY = "skinroi-snipes-filters-open";
// Column widths, shared by the labels and the rows so they line up.
const COL = {
  image: "w-14 min-[1400px]:w-[72px] shrink-0",
  price: "lg:w-[84px] min-[1400px]:w-[92px] shrink-0",
  liquidity: "lg:w-16 shrink-0 lg:text-center",
  profit: "lg:w-20 shrink-0 lg:text-center",
  roi: "w-12 shrink-0 text-center",
  buy: "w-14 shrink-0",
  hide: "w-7 shrink-0",
  trend: "w-7 shrink-0",
};
const MARKET_LABELS = { ...MARKET_LABEL, youpin: "YouPin" };

const MARKET_TITLES = {
  steam: "Steam Market: 15% fee, Steam funds can't be cashed out",
  ...Object.fromEntries([...SHOP_IDS].map((m) => [m, "Shop or trade site: the price may be in the site's own balance"])),
};

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c.code, label: c.code }));

function ago(ms, now) {
  if (!ms) return "—";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export default function SnipesPage({ theme, rates, demo = false, onLogin }) {
  const { deals, meta, error, loading, refresh, example } = useSnipes({ demo });
  const [filters, setFilters] = useState(() => (demo ? DEMO_SNIPE_FILTERS : loadSnipeFilters()));
  // Snipes has its own currency (USD by default), separate from the site-wide
  // display currency, because marketplace prices are compared in dollars.
  const [currency, setCurrency] = useState(snipeCurrency);
  const [now, setNow] = useState(Date.now());
  // Wide screens have the filters beside the list and remember if they were
  // hidden. Smaller ones open them in a sheet over it.
  const [sideOpen, setSideOpen] = useState(() => {
    try { return localStorage.getItem(FILTERS_KEY) !== "0"; } catch { return true; }
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const wide = useWide();
  const filtersOpen = wide ? sideOpen : sheetOpen;
  const toggleFilters = () => {
    if (!wide) { setSheetOpen(!sheetOpen); return; }
    setSideOpen(!sideOpen);
    try { localStorage.setItem(FILTERS_KEY, sideOpen ? "0" : "1"); } catch { /* ignore */ }
  };
  // The refresh icon turns while a manual refresh runs, at least one turn.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    const minTurn = new Promise((r) => setTimeout(r, 600));
    try { await refresh(); } finally { await minTurn; setRefreshing(false); }
  };

  useEffect(() => {
    if (demo) return;
    try { localStorage.setItem(SNIPE_FILTERS_KEY, JSON.stringify(filters)); } catch { /* ignore */ }
  }, [filters, demo]);

  useEffect(() => {
    try { localStorage.setItem(SNIPE_CURRENCY_KEY, currency); } catch { /* ignore */ }
  }, [currency]);

  // Re-render every 10s so "seen 2m ago" and age filters stay current.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(id);
  }, []);

  // Until the rates have loaded, show dollars rather than a wrong conversion.
  const liveRate = currency === "USD" ? 1 : rates?.[currency];
  const rate = liveRate || 1;
  const symbol = liveRate ? CURRENCIES.find((c) => c.code === currency)?.symbol || currency : "$";
  const money = (usd) => `${symbol}${(usd * rate).toFixed(2)}`;

  const matching = useMemo(
    () => selectSnipes(deals, filters, { rate, now }),
    [deals, filters, rate, now],
  );
  // Deals opened or hidden on this browser. The demo remembers nothing.
  const { toast } = useFeedback();
  const [marks, setMarks] = useState(() => (demo ? NO_MARKS : loadMarks()));
  useEffect(() => { if (!demo) saveMarks(marks); }, [marks, demo]);
  const [showHidden, setShowHidden] = useState(false);
  const mark = (kind, deal, on = true) => setMarks((m) => withMark(m, kind, dealKey(deal), on));
  const hideDeal = (deal) => {
    mark("hidden", deal);
    toast({ message: `Hid ${parseItemName(deal.name).baseName}`, action: { label: "Undo", onClick: () => mark("hidden", deal, false) } });
  };
  const isHidden = (d) => !!marks.hidden[dealKey(d)];
  const hiddenCount = matching.filter(isHidden).length;
  const visible = showHidden ? matching : matching.filter((d) => !isHidden(d));

  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
  const setMany = (values) => setFilters((f) => ({ ...f, ...values }));

  const defaults = demo ? DEMO_SNIPE_FILTERS : DEFAULT_SNIPE_FILTERS;
  const message = `px-3 py-6 text-sm ${theme.subtext}`;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto xl:overflow-hidden">
      <div className="w-full max-w-[1400px] mx-auto px-4 md:px-8 pt-6 md:pt-8 pb-6 xl:h-full flex flex-col">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-5">
          <h1 className={`text-xl font-semibold tracking-tight ${theme.text}`}>Snipes</h1>
          {demo ? (
            <span className="text-[11px] text-warn">{example ? "Example deals" : "Delayed 15+ min preview"}</span>
          ) : (
            <ScanStatus meta={meta} now={now} theme={theme} />
          )}
          <div className="order-2 sm:order-none w-full sm:w-auto -ml-2.5 sm:ml-auto flex items-center gap-x-1">
            <Segmented
              theme={theme}
              small
              plain
              ariaLabel="Sort by"
              value={filters.sortBy}
              onChange={set("sortBy")}
              options={SORT_OPTIONS}
            />
            <Select
              theme={theme}
              plain
              align="right"
              ariaLabel="Currency"
              className="w-[76px]"
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_OPTIONS}
            />
            <button
              onClick={onRefresh}
              title="Refresh"
              aria-label={refreshing ? "Refreshing" : "Refresh"}
              aria-busy={refreshing}
              className={`h-8 w-8 flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
            >
              <RefreshCw size={15} className={refreshing ? "motion-safe:animate-[spin_600ms_linear_infinite]" : ""} />
            </button>
          </div>
          <button
            type="button"
            onClick={toggleFilters}
            aria-expanded={filtersOpen}
            aria-controls="snipes-filters"
            className={`tap-y relative ml-auto sm:ml-0 shrink-0 w-[116px] flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap ${theme.action}`}
          >
            <SlidersHorizontal size={13} /> {wide && filtersOpen ? "Hide filters" : "Show filters"}
          </button>
        </header>

        {demo && (
          <div className={`mb-5 text-xs flex flex-wrap items-center gap-x-3 gap-y-2 ${theme.subtext}`}>
            {!example && <span>These deals are at least 15 minutes old and probably gone.</span>}
            <button
              onClick={onLogin}
              className={`shrink-0 font-medium underline underline-offset-4 decoration-zinc-500/50 ${theme.text}`}
            >
              Sign in for real time
            </button>
          </div>
        )}

        {!demo && meta?.refProvider === "csgotrader" && (
          <p className="mb-5 text-xs text-warn flex items-center gap-2">
            <AlertTriangle size={13} className="shrink-0" />
            Using free Buff163 prices (no listing counts). Set STEAMDT_API_KEY for YouPin prices and listing counts.
          </p>
        )}

        <div className="flex flex-col xl:flex-row xl:flex-1 xl:min-h-0">
          <FilterPanel
            open={filtersOpen}
            wide={wide}
            theme={theme}
            filters={filters}
            set={set}
            setMany={setMany}
            symbol={symbol}
            rate={rate}
            defaults={defaults}
            onClose={toggleFilters}
            count={visible.length}
            onReset={() => setFilters(defaults)}
          />

          <section aria-label="Deals" className={`min-w-0 xl:flex-1 xl:min-h-0 xl:self-stretch flex flex-col ${panelFrame(theme)}`}>
            {/* Column labels on the frame, lined up with the rows below */}
            {visible.length > 0 && (
              <div className={`hidden lg:flex items-center shrink-0 gap-x-3 h-8 px-4 pb-1 text-xs xl:[scrollbar-gutter:stable] overflow-y-hidden ${theme.subtext}`}>
                <span className={COL.image} />
                <span className="flex-1">Listing</span>
                <span className={COL.price}>Buy at</span>
                <span className={COL.price}>Sell at</span>
                <span className={COL.liquidity}>Liquidity</span>
                <span className={COL.profit}>Profit</span>
                <span className={COL.roi}>ROI</span>
                <span className={COL.buy} />
                <span className={COL.hide} />
                <span className={COL.trend} />
              </div>
            )}

            <div className={`xl:flex-1 xl:min-h-0 xl:overflow-y-auto [scrollbar-gutter:stable] ${panelInset(theme)}`}>
              {error && <p className="px-3 py-6 text-sm text-loss">{error}</p>}
              {!error && loading && visible.length === 0 && <p className={message}>Scanning markets…</p>}
              {!error && !loading && visible.length === 0 && (
                <p className={message}>
                  {!filters.buyMarkets.length || !filters.sellMarkets.length
                    ? "Pick at least one market to buy on and one to sell on."
                    : hiddenCount > 0
                    ? "You have hidden every deal that matches."
                    : demo
                    ? "No deals match your filters. Try a lower min ROI or liquidity."
                    : "No deals match your filters right now."}
                </p>
              )}
              {/* Each deal is its own faint tile: the gap between them parts the rows */}
              {visible.length > 0 && <div className="flex flex-col gap-1 p-1">{visible.map((d) => (
                <SnipeRow
                  key={d.id} deal={d} theme={theme} money={money} now={now} url={demo ? demoBuyLink(d) : d.url}
                  opened={!!marks.opened[dealKey(d)]} onOpen={() => mark("opened", d)}
                  hidden={isHidden(d)} onHide={() => hideDeal(d)} onUnhide={() => mark("hidden", d, false)}
                  symbol={symbol} rate={rate} trendLocked={demo && !d.example} onLogin={onLogin}
                />
              ))}</div>}
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHidden(!showHidden)}
                  className={`w-full h-10 rounded-lg text-xs ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
                >
                  {showHidden ? "Put hidden deals away" : `Show ${hiddenCount} hidden ${hiddenCount === 1 ? "deal" : "deals"}`}
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// True from Tailwind's `xl`, where the filters fit beside the list.
const WIDE_QUERY = "(min-width: 1280px)";
function useWide() {
  const [wide, setWide] = useState(() => !!window.matchMedia?.(WIDE_QUERY)?.matches);
  useEffect(() => {
    const mq = window.matchMedia?.(WIDE_QUERY);
    if (!mq) return undefined;
    const onChange = () => setWide(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return wide;
}

// CSFloat listings arrive from the browser extension; if none came in for
// this long, the extension is probably not running (browser closed, not paired).
// The extension pushes every 5 min; two missed pushes means it has stopped.
const EXTENSION_STALE_MS = 15 * 60 * 1000;

// A source only shows up in the header when something is wrong with it.
function sourceProblem(name, s, now) {
  if (!s || (s.via === "extension" && now - s.lastRun > EXTENSION_STALE_MS)) {
    return name === "csfloat" ? "waiting for the SkinROI extension (is your browser open?)" : null;
  }
  if (s.ok) return null;
  if (s.pausedUntil && s.pausedUntil > now) {
    return `rate limited, retrying in ${Math.ceil((s.pausedUntil - now) / 60000)}m`;
  }
  return `failed: ${s.error}`;
}

function ScanStatus({ meta, now, theme }) {
  if (!meta) return null;
  const sources = meta.sources || {};
  const problems = SNIPE_MARKETS
    .map((name) => [name, sourceProblem(name, sources[name], now)])
    .filter(([, p]) => p);
  return (
    <span className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0 text-[11px] ${theme.subtext}`}>
      <span>Scanned {ago(meta.lastScan, now)}</span>
      {problems.map(([name, p]) => (
        <span key={name} title={p} className="max-w-xs truncate text-warn">
          {MARKET_LABELS[name] || name} · {p}
        </span>
      ))}
      {meta.refError && (
        <span className="max-w-xs truncate text-loss" title={meta.refError}>Reference prices · {meta.refError}</span>
      )}
    </span>
  );
}

// The listing's own image is missing on some CSFloat/DMarket rows, and some
// of the URLs they send don't load. Fall back to the items.json picture for
// the same name, then to an empty box.
function SnipeImage({ image, name }) {
  const fallback = useItemImage({ name });
  const [failed, setFailed] = useState([]);
  const src = [image, fallback].find((u) => u && !failed.includes(u));
  if (!src) return <div className="w-14 h-10 min-[1400px]:w-[72px] min-[1400px]:h-12 shrink-0" />;
  // Steam's pictures are square with air over and under the skin, so the picture
  // reaches into the row's padding: bigger skins without taller rows.
  return (
    <img
      src={src}
      alt=""
      className="w-14 h-14 -my-2 min-[1400px]:w-[72px] min-[1400px]:h-[68px] min-[1400px]:-my-2.5 object-contain shrink-0"
      loading="lazy"
      onError={() => setFailed((f) => [...f, src])}
    />
  );
}

// Liquidity bar colour: green when it sells easily, amber around the
// middle, red when it's hard to sell.
function liquidityColor(score) {
  if (score == null) return LOSS_COLOR;
  if (score >= 70) return PROFIT_COLOR;
  if (score >= 40) return WARN_COLOR;
  return LOSS_COLOR;
}

// `url`: where Buy leads. The demo's deals have no listing, so there it is the skin on that market.
// `opened`: its Buy link was used before, so the button says so. Hiding takes
// the deal off the list until its price changes. The graph icon opens the price trend on both markets.
function SnipeRow({ deal: d, theme, money, now, url, opened, onOpen, hidden, onHide, onUnhide, symbol, rate, trendLocked, onLogin }) {
  const [trendOpen, setTrendOpen] = useState(false);
  const trendId = `trend-${d.id}`;
  const trendButton = {
    type: "button",
    onClick: () => setTrendOpen(!trendOpen),
    "aria-expanded": trendOpen,
    "aria-controls": trendId,
  };
  // Lit while the graph is open, since the icon itself doesn't turn.
  const trendLook = trendOpen ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`;
  const liq = d.liquidity;
  const pts = liq.points;
  const liquidityDetail = [
    pts && `Listings ${pts.listings}/33${liq.listings != null ? ` (${liq.listings} on YouPin + Buff163)` : ""}`,
    pts && `Buy/sell gap ${pts.gap}/33${liq.bidAsk != null ? ` (${Math.round(liq.bidAsk * 100)}%)` : ""}`,
    pts && `Steam volume ${pts.volume}/34${liq.override ? " (Buff override)" : liq.steam30d != null ? ` (~${liq.steam30d} sold in 30 days)` : ""}`,
  ].filter(Boolean).join(" · ");

  // The wear goes with the float on the second line, so names stay short.
  const { baseName, wear } = parseItemName(d.name);
  const buyClass = "shrink-0 w-14 h-7 order-1 lg:order-none flex items-center justify-center rounded-md text-[11px] font-medium";

  return (
    <div className={`snipe-row group rounded-md ${theme.row} ${hidden ? "opacity-50" : ""}`}>
    <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-3 gap-y-2 px-3 py-3.5">
      <SnipeImage image={d.image} name={d.name} />

      <div className="flex-1 min-w-0 basis-[calc(100%-11.5rem)] lg:basis-0">
        <p className={`text-sm leading-snug font-medium break-words ${theme.text}`}>
          {baseName}
          <PhaseChip small name={d.name} phase={d.phase} className="ml-1.5 align-[1px]" />
        </p>
        <div className={`mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] ${theme.subtext}`}>
          {wear && <span>{wear}</span>}
          {d.itemLevel && <span>Lowest listing</span>}
          {d.float != null && <span className="font-mono" title="Float" data-amounts-visible>{Number(d.float).toFixed(4)}</span>}
          <PatternChip small name={d.name} seed={d.paintSeed} />
          {d.stickers?.length > 0 && (
            <span className="flex items-center gap-0.5" title={d.stickers.map((s) => s.name).join(", ")}>
              <Sticker size={11} /> {d.stickers.length}
              {d.stickerValueUsd > 0 && ` (${money(d.stickerValueUsd)})`}
            </span>
          )}
          {d.tradeLocked && (
            <span className="flex items-center gap-0.5 text-warn"><Lock size={11} /> Trade locked</span>
          )}
          <span title={d.readAt ? "When the market's price was read" : "Seen"}>{ago(d.readAt || d.seenAt, now)}</span>
        </div>
      </div>

      {/* Phones: the numbers go on their own line under the name. */}
      <div className="order-2 lg:order-none w-full lg:w-auto flex justify-between lg:justify-start gap-x-3">
        <PriceCell theme={theme} price={money(d.priceUsd)} market={d.market} title={MARKET_TITLES[d.market]} />
        <PriceCell theme={theme} price={money(d.ref.priceUsd)} market={d.refMarket} />

        <div className={`${COL.liquidity} flex items-center lg:justify-center gap-1.5`} title={liquidityDetail || undefined}>
          <span className={`text-[13px] font-mono leading-5 ${theme.textSecondary}`}>{liq.score ?? "?"}</span>
          <span className="w-6 h-[3px] rounded-full bg-zinc-500/25 overflow-hidden" aria-hidden="true">
            <span className="block h-full rounded-full" style={{ width: `${liq.score ?? 0}%`, backgroundColor: liquidityColor(liq.score) }} />
          </span>
        </div>

        <div className={`${COL.profit} text-right lg:self-center`}>
          <p className="text-[15px] font-mono font-semibold leading-5 text-profit">+{money(d.profitUsd)}</p>
          <p className={`lg:hidden h-5 flex items-center justify-end text-[11px] font-mono ${theme.subtext}`}>{(d.roi * 100).toFixed(1)}% ROI</p>
        </div>

        <div className={`hidden lg:block lg:self-center ${COL.roi}`}>
          <p className={`text-[13px] font-mono leading-5 ${theme.textSecondary}`}>{(d.roi * 100).toFixed(1)}%</p>
        </div>
      </div>

      {!url ? (
        <button
          disabled
          className={`${buyClass} ${theme.soft} disabled:opacity-40`}
        >
          Buy
        </button>
      ) : (
        <a
          href={url} target="_blank" rel="noreferrer"
          onClick={onOpen}
          onAuxClick={(e) => { if (e.button === 1) onOpen(); }}
          title={opened ? "You have opened this deal" : undefined}
          className={`press ${buyClass} ${opened ? `${theme.subtext} ${theme.itemHoverBg}` : theme.soft}`}
        >
          {opened ? <><Check size={11} className="mr-0.5" />Seen</> : "Buy"}
        </a>
      )}
      <button
        type="button"
        onClick={hidden ? onUnhide : onHide}
        title={hidden ? "Show this deal again" : "Hide this deal"}
        aria-label={hidden ? "Show this deal again" : "Hide this deal"}
        className={`${hidden ? "" : "on-hover"} order-1 lg:order-none h-7 inline-flex items-center justify-center rounded-md ${COL.hide} ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
      >
        {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
      <button
        {...trendButton}
        title={trendOpen ? "Hide the price trend" : "Show the price trend"}
        aria-label={trendOpen ? "Hide the price trend" : "Show the price trend"}
        className={`hidden lg:inline-flex h-7 items-center justify-center rounded-md ${COL.trend} ${trendLook}`}
      >
        <ChartLine size={15} />
      </button>
      {/* Phones: no room for one more icon, and a word says what it opens. */}
      <button
        {...trendButton}
        className={`lg:hidden order-3 w-full h-9 -my-1 flex items-center justify-center gap-1.5 rounded-md text-xs ${trendOpen ? theme.soft : trendLook}`}
      >
        <ChartLine size={14} /> Price trend
      </button>
    </div>
    {trendOpen && (
      <DealTrend id={trendId} deal={d} theme={theme} symbol={symbol} rate={rate} labels={MARKET_LABELS} locked={trendLocked} onLogin={onLogin} />
    )}
    </div>
  );
}

// A price after the logo of the market it's on (name on hover). Logos start at
// the column's left edge, so they line up from row to row.
function PriceCell({ theme, price, market, title }) {
  const label = MARKET_LABELS[market] || market;
  return (
    <div className={`${COL.price} flex items-center gap-1 min-[1400px]:gap-1.5 whitespace-nowrap`} title={title ? `${label}. ${title}` : label}>
      <img src={marketIcon(market)} alt={label} className="w-4 h-4 rounded-sm object-contain shrink-0" />
      <span className={`text-[13px] font-mono leading-5 ${theme.text}`}>{price}</span>
    </div>
  );
}

// Short labels: they sit side by side in the header ("Sort by" is the
// control's accessible name).
const SORT_OPTIONS = [
  { value: "roi", label: "ROI" },
  { value: "profit", label: "Profit" },
  { value: "newest", label: "Newest" },
  { value: "price", label: "Price" },
];

// Steps for the price sliders, in USD; turned into the display currency and
// rounded to two digits so they read as round numbers in any currency.
const PRICE_STEPS_USD = [0, 1, 2, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000, Infinity];
const PROFIT_STEPS_USD = [0, 0.5, 1, 2, 3, 5, 10, 20, 50, 100];
const toSteps = (usd, rate) => usd.map((v) => (v === 0 || v === Infinity ? v : Number((v * rate).toPrecision(2))));

// Shown two to a row so every label fits in full next to its eye icon.
const HIDE_OPTIONS = [
  { value: "hideStatTrak", label: "StatTrak", title: "Hide StatTrak™ items" },
  { value: "hideSouvenir", label: "Souvenir", title: "Hide Souvenir items" },
  { value: "hideStickered", label: "Stickers", title: "Hide items with stickers" },
  { value: "hideTradeLocked", label: "Trade locked", title: "Hide items that can't be traded yet" },
  { value: "hideUnknownLiquidity", label: "No liquidity", title: "Hide items without liquidity data" },
  { value: "hideVolatile", label: "Volatile price", title: "Hide items whose price moved a lot in the last 7 days" },
];

const LISTING_AGES = [5, 15, 30, 60, 360, 1440];
const PRICE_AGES = [15, 30, 60, 120, 240];
// Minute options, plus a saved value that isn't one of them.
const ageOptions = (list, saved) =>
  [...new Set([...list, Number(saved)].filter((n) => n > 0))].sort((a, b) => a - b)
    .map((n) => ({ value: n, label: n >= 60 && n % 60 === 0 ? `${n / 60} h` : `${n} min` }));

function FilterPanel({ open, wide, theme, filters: f, set, setMany, symbol, rate, defaults, onReset, onClose, count }) {
  const dirty = Object.keys(defaults)
    .filter((k) => k !== "version" && k !== "sortBy")
    .some((k) => JSON.stringify(f[k]) !== JSON.stringify(defaults[k]));

  const priceSteps = useMemo(() => toSteps(PRICE_STEPS_USD, rate), [rate]);
  const profitSteps = useMemo(() => toSteps(PROFIT_STEPS_USD, rate), [rate]);
  const cash = (v) => `${symbol}${v}`;

  const markets = (key, list, label) => (
    <Field theme={theme} label={label}>
      <MarketMenu
        theme={theme}
        label={label}
        value={f[key]}
        onChange={set(key)}
        options={list.map((m) => ({ value: m, label: MARKET_LABELS[m], icon: marketIcon(m), title: MARKET_TITLES[m] }))}
      />
    </Field>
  );

  const hiddenCount = HIDE_OPTIONS.filter((o) => f[o.value]).length;
  const minPrice = f.minPrice === "" ? 0 : Number(f.minPrice);
  const maxPrice = f.maxPrice === "" ? Infinity : Number(f.maxPrice);
  const priceText = minPrice === 0 && maxPrice === Infinity
    ? "Any"
    : maxPrice === Infinity ? `${cash(minPrice)}+`
    : minPrice === 0 ? `Up to ${cash(maxPrice)}`
    : `${cash(minPrice)} – ${cash(maxPrice)}`;

  const reset = (
    <button
      type="button"
      onClick={onReset}
      disabled={!dirty}
      className={`tap-y relative flex items-center gap-1 h-6 px-2 rounded-md text-[11px] ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg} disabled:opacity-0 disabled:pointer-events-none`}
    >
      <RotateCcw size={11} /> Reset
    </button>
  );
  const fields = (
    <>
      <Input
        theme={theme}
        compact
        prefix={<Search size={13} className="translate-y-px" />}
        placeholder="Search, e.g. ak redline"
        aria-label="Search deals"
        value={f.search}
        onChange={(e) => set("search")(e.target.value)}
      />

      <div className="grid grid-cols-2 gap-2">
        {markets("buyMarkets", BUY_MARKETS, "Buy on")}
        {markets("sellMarkets", SELL_MARKETS, "Sell on")}
      </div>

      <div className="pt-1 space-y-4">
        <Slider
          theme={theme}
          label="Min ROI"
          display={`${Number(f.minRoi) || 0}%`}
          min={0}
          max={30}
          value={Number(f.minRoi) || 0}
          onChange={set("minRoi")}
        />
        <Slider
          theme={theme}
          label="Min profit"
          display={cash(Number(f.minProfit) || 0)}
          steps={profitSteps}
          value={Number(f.minProfit) || 0}
          onChange={set("minProfit")}
        />
        <RangeSlider
          theme={theme}
          label="Buy price"
          display={priceText}
          steps={priceSteps}
          low={minPrice}
          high={maxPrice}
          onChange={(lo, hi) => setMany({ minPrice: lo === 0 ? "" : lo, maxPrice: hi === Infinity ? "" : hi })}
        />
        <Slider
          theme={theme}
          label="Min liquidity"
          display={Number(f.minLiquidity) || 0}
          step={5}
          value={Number(f.minLiquidity) || 0}
          onChange={set("minLiquidity")}
        />
      </div>

      <div className="pt-1">
        <Field
          theme={theme}
          label="Hide"
          aside={<span className={`text-[11px] ${theme.subtext}`}>{hiddenCount ? `${hiddenCount} hidden` : "Nothing hidden"}</span>}
          hint="Crossed-out eye = hidden"
        >
          <ToggleGroup
            theme={theme}
            plain
            onIcon={EyeOff}
            ariaLabel="Hide"
            columns={2}
            value={HIDE_OPTIONS.filter((o) => f[o.value]).map((o) => o.value)}
            onChange={(on) => setMany(Object.fromEntries(HIDE_OPTIONS.map((o) => [o.value, on.includes(o.value)])))}
            options={HIDE_OPTIONS}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field theme={theme} label="Listing seen within">
          <Select theme={theme} compact value={Number(f.maxAgeMin)} onChange={set("maxAgeMin")} options={ageOptions(LISTING_AGES, f.maxAgeMin)} ariaLabel="Listing seen within" />
        </Field>
        <Field theme={theme} label="Sell price within">
          <Select theme={theme} compact align="right" value={Number(f.maxRefAgeMin)} onChange={set("maxRefAgeMin")} options={ageOptions(PRICE_AGES, f.maxRefAgeMin)} ariaLabel="Sell price within" />
        </Field>
      </div>
    </>
  );

  // Smaller screens: a sheet from the bottom on phones, a drawer from the right on tablets.
  if (!wide) return open && <FilterSheet theme={theme} reset={reset} fields={fields} count={count} onClose={onClose} />;

  return (
    <div id="snipes-filters" className="snipe-filters order-last" data-open={open} inert={!open}>
      <div className="snipe-filters-clip">
        <aside aria-label="Filters" className={`snipe-filters-panel flex flex-col max-h-full ${panelFrame(theme)}`}>
          <div className="flex items-center justify-between shrink-0 h-8 pl-3 pr-1 pb-1">
            <h2 className={`text-[13px] font-semibold ${theme.text}`}>Filters</h2>
            {reset}
          </div>
          <div className={`min-h-0 overflow-y-auto p-3 space-y-5 ${panelInset(theme)}`}>{fields}</div>
        </aside>
      </div>
    </div>
  );
}

function FilterSheet({ theme, reset, fields, count, onClose }) {
  const dialogRef = useDialog(onClose);
  useEffect(() => { dialogRef.current?.focus({ preventScroll: true }); }, [dialogRef]);
  return (
    <Sheet theme={theme} id="snipes-filters" side="right" size="" dialogRef={dialogRef} onClose={onClose} aria-labelledby="snipes-filters-title">
      <SheetHeader theme={theme} id="snipes-filters-title" title="Filters" aside={reset} onClose={onClose} />
      <div className={`flex-1 min-h-0 overflow-y-auto p-3 space-y-5 ${panelInset(theme)}`}>{fields}</div>
      <button
        type="button"
        onClick={onClose}
        className={`sq-clip shrink-0 mt-1.5 w-full h-11 rounded-btn text-sm font-medium ${theme.primary}`}
      >
        Show {count} {count === 1 ? "deal" : "deals"}
      </button>
    </Sheet>
  );
}
