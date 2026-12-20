// Snipes page — items to buy on one market and sell on another after fees,
// filtered for liquidity so hard-to-sell items stay hidden.
import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, AlertTriangle, Lock, Sticker, SlidersHorizontal, Search, EyeOff } from "lucide-react";
import { useSnipes } from "../hooks/useSnipes";
import {
  BUY_MARKETS, DEFAULT_SNIPE_FILTERS, SELL_MARKETS, SNIPE_MARKETS, migrateFilters, selectSnipes,
} from "../utils/snipes";
import { PlatformBadge, PLATFORM_CONFIG } from "../components/PlatformBadge";
import { Field, Input, RangeSlider, Segmented, Select, Slider, ToggleGroup } from "../components/ui";
import { useItemImage } from "../utils/itemImages";
import { getPlatformFee } from "../utils/platformFees";
import { CURRENCIES } from "../hooks/useExchangeRate";
import { LOSS_COLOR, PROFIT_COLOR, WARN_COLOR } from "../themes/themes";

const STORAGE_KEY = "skinroi-snipes-filters";
// Snipes has its own currency (USD by default), separate from the site-wide
// display currency, because marketplace prices are compared in dollars.
const CURRENCY_KEY = "skinroi-snipes-currency";
const MARKET_LABELS = { csfloat: "CSFloat", dmarket: "DMarket", youpin: "YouPin", buff163: "Buff163", steam: "Steam" };

// The demo preview only has deals 15+ minutes old and no saved filters, so
// it starts from looser defaults to have something to show.
// Steam pays more on paper, but takes 15 % and its money stays on Steam.
const MARKET_TITLES = { steam: "Steam Market: 15% fee, Steam funds can't be cashed out" };
const DEMO_FILTERS = { ...DEFAULT_SNIPE_FILTERS, sellMarkets: SELL_MARKETS.filter((m) => m !== "steam") };

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c.code, label: c.code }));

function loadFilters(demo) {
  if (demo) return DEMO_FILTERS;
  try {
    const saved = migrateFilters(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"));
    return saved ? { ...DEFAULT_SNIPE_FILTERS, ...saved } : DEFAULT_SNIPE_FILTERS;
  } catch {
    return DEFAULT_SNIPE_FILTERS;
  }
}

function ago(ms, now) {
  if (!ms) return "—";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export default function SnipesPage({ theme, rates, demo = false, onLogin }) {
  const { deals, meta, error, loading, refresh, example } = useSnipes({ demo });
  const [filters, setFilters] = useState(() => loadFilters(demo));
  const [currency, setCurrency] = useState(() => {
    try { return localStorage.getItem(CURRENCY_KEY) || "USD"; } catch { return "USD"; }
  });
  const [now, setNow] = useState(Date.now());
  // Phones show the filters behind a toggle so the deals come first.
  const [filtersOpen, setFiltersOpen] = useState(false);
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
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(filters)); } catch { /* ignore */ }
  }, [filters, demo]);

  useEffect(() => {
    try { localStorage.setItem(CURRENCY_KEY, currency); } catch { /* ignore */ }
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

  const visible = useMemo(
    () => selectSnipes(deals, filters, { rate, now }),
    [deals, filters, rate, now],
  );

  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
  const setMany = (values) => setFilters((f) => ({ ...f, ...values }));

  return (
    <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
      <FilterPanel
        open={filtersOpen}
        theme={theme}
        filters={filters}
        set={set}
        setMany={setMany}
        symbol={symbol}
        rate={rate}
        defaults={demo ? DEMO_FILTERS : DEFAULT_SNIPE_FILTERS}
        onClose={() => setFiltersOpen(false)}
        count={visible.length}
        onReset={() => setFilters(demo ? DEMO_FILTERS : DEFAULT_SNIPE_FILTERS)}
      />

      <div className="md:flex-1 min-w-0 flex flex-col md:overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 md:px-8 pt-6 md:pt-8 pb-4">
          <h1 className={`text-xl font-semibold tracking-tight ${theme.text}`}>Snipes</h1>
          {demo ? (
            <span className="text-[11px] text-warn">{example ? "Example deals" : "Delayed 15+ min preview"}</span>
          ) : (
            <ScanStatus meta={meta} now={now} theme={theme} />
          )}
          <button
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className={`md:hidden ml-auto flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium ${filtersOpen ? `${theme.navActive} border-transparent` : `${theme.cardBorder} ${theme.subtext}`}`}
          >
            <SlidersHorizontal size={13} /> Filters
          </button>
          <div className="md:ml-auto flex items-center gap-2">
            <Segmented
              theme={theme}
              small
              ariaLabel="Sort by"
              value={filters.sortBy}
              onChange={set("sortBy")}
              options={SORT_OPTIONS}
            />
            <Select
              theme={theme}
              toolbar
              align="right"
              ariaLabel="Currency"
              className="w-[72px]"
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_OPTIONS}
            />
          </div>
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

        {demo && (
          <div className={`px-4 md:px-8 py-2.5 text-xs border-y ${theme.panelBorder} flex flex-wrap items-center gap-x-3 gap-y-1.5 ${theme.textSecondary}`}>
            <span>
              {example
                ? "These are example deals to show how Snipes works. Signed-in users see real ones within a minute, with buy links."
                : "These deals were found 15 minutes or more ago and are probably gone. Signed-in users see new ones within a minute, with buy links."}
            </span>
            <button
              onClick={onLogin}
              className={`ml-auto shrink-0 px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${theme.cardBorder} ${theme.text} hover:bg-white/5`}
            >
              Sign in for real time
            </button>
          </div>
        )}

        {!demo && meta?.refProvider === "csgotrader" && (
          <div className={`px-4 md:px-8 py-2 text-xs text-warn border-y ${theme.panelBorder} flex items-center gap-2`}>
            <AlertTriangle size={13} />
            Using free Buff163 prices (no listing counts). Set STEAMDT_API_KEY for YouPin prices and listing counts.
          </div>
        )}

        {/* Column labels, lined up with the rows below */}
        {visible.length > 0 && (
          <div className={`hidden md:flex items-center gap-x-3 pl-8 pr-4 pb-2 text-xs border-b [scrollbar-gutter:stable] overflow-y-hidden ${theme.panelBorder} ${theme.subtext}`}>
            <span className="w-16 shrink-0" />
            <span className="flex-1">Listing</span>
            <span className="w-24 shrink-0 text-center">Buy at</span>
            <span className="w-24 shrink-0 text-center">Sell at</span>
            <span className="w-16 shrink-0 text-center">Liquidity</span>
            <span className="w-20 shrink-0 text-center">Profit</span>
            <span className="w-14 shrink-0 text-center">ROI</span>
            <span className="w-11 shrink-0" />
          </div>
        )}

        <div className="md:flex-1 md:overflow-y-auto [scrollbar-gutter:stable]">
          {error && <p className="px-4 md:px-8 py-6 text-sm text-loss">{error}</p>}
          {!error && loading && <p className={`px-4 md:px-8 py-6 text-sm ${theme.subtext}`}>Scanning markets…</p>}
          {!error && !loading && visible.length === 0 && (
            <p className={`px-4 md:px-8 py-6 text-sm ${theme.subtext}`}>
              {demo
                ? "No delayed deals match these filters right now. Try a lower min ROI or liquidity."
                : "No deals match your filters right now. New listings are checked about every 45 seconds."}
            </p>
          )}
          {visible.map((d) => (
            <SnipeRow key={d.id} deal={d} theme={theme} money={money} now={now} onLogin={demo ? onLogin : null} />
          ))}
        </div>
      </div>
    </div>
  );
}

// CSFloat listings arrive from the browser extension; if none came in for
// this long, the extension is probably not running (Chrome closed, not paired).
// The extension pushes every 5 min; two missed pushes means it has stopped.
const EXTENSION_STALE_MS = 15 * 60 * 1000;

// A source only shows up in the header when something is wrong with it.
function sourceProblem(name, s, now) {
  if (!s || (s.via === "extension" && now - s.lastRun > EXTENSION_STALE_MS)) {
    return name === "csfloat" ? "waiting for the SkinROI extension (is Chrome open?)" : null;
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
  if (!src) return <div className="w-12 h-9 md:w-16 md:h-12 shrink-0" />;
  return (
    <img
      src={src}
      alt=""
      className="w-12 h-9 md:w-16 md:h-12 object-contain shrink-0"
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

// onLogin is set in the demo: deals come without links, so the button asks
// the visitor to sign in instead.
function SnipeRow({ deal: d, theme, money, now, onLogin }) {
  const liq = d.liquidity;
  const pts = liq.points;
  const liquidityDetail = [
    pts && `Listings ${pts.listings}/33${liq.listings != null ? ` (${liq.listings} on YouPin + Buff163)` : ""}`,
    pts && `Buy/sell gap ${pts.gap}/33${liq.bidAsk != null ? ` (${Math.round(liq.bidAsk * 100)}%)` : ""}`,
    pts && `Steam volume ${pts.volume}/34${liq.override ? " (Buff override)" : liq.steam30d != null ? ` (~${liq.steam30d} sold in 30 days)` : ""}`,
  ].filter(Boolean).join(" · ");
  // The Steam Market price, for comparison (also a sell market in Filters).
  const steamPrice = d.refs?.steam?.priceUsd;
  const steamTitle = steamPrice > 0 ? [
    `Steam Community Market ${money(steamPrice)}`,
    `you get ${money(steamPrice * (1 - getPlatformFee("steam")))} after Steam's 15% fee`,
    "Steam funds can't be cashed out",
  ].join(" · ") : undefined;

  return (
    <div className={`flex flex-wrap md:flex-nowrap items-center gap-x-3 gap-y-2 px-4 md:pl-8 md:pr-4 py-3 border-b ${theme.panelBorder} ${theme.itemHoverBg}`}>
      <SnipeImage image={d.image} name={d.name} />

      <div className="flex-1 min-w-0 basis-[calc(100%-4rem)] md:basis-auto">
        <p className={`text-[13px] leading-snug font-medium break-words ${theme.text}`}>
          {d.name}
          {d.phase && <span className={`ml-1.5 ${theme.accent}`}>{d.phase}</span>}
        </p>
        <div className={`flex items-center gap-2 text-[11px] ${theme.subtext}`}>
          {d.itemLevel && <span>Lowest listing</span>}
          {d.float != null && <span>Float {Number(d.float).toFixed(4)}</span>}
          {d.stickers?.length > 0 && (
            <span className="flex items-center gap-0.5" title={d.stickers.map((s) => s.name).join(", ")}>
              <Sticker size={11} /> {d.stickers.length}
              {d.stickerValueUsd > 0 && ` (${money(d.stickerValueUsd)})`}
            </span>
          )}
          {d.tradeLocked && (
            <span className="flex items-center gap-0.5 text-warn"><Lock size={11} /> Trade locked</span>
          )}
          {steamPrice > 0 && d.refMarket !== "steam" && (
            <span title={steamTitle}>Steam {money(steamPrice)}</span>
          )}
          <span>Seen {ago(d.seenAt, now)}</span>
        </div>
      </div>

      <div className="w-24 shrink-0 md:text-center">
        <p className={`text-sm font-mono leading-5 ${theme.text}`}>{money(d.priceUsd)}</p>
        <div className="h-5 flex items-center md:justify-center"><PlatformBadge platform={d.market} size="xs" /></div>
      </div>

      <div className="md:w-24 shrink-0 md:text-center">
        <p className={`text-sm font-mono leading-5 ${theme.textSecondary}`}>{money(d.ref.priceUsd)}</p>
        <div className="h-5 flex items-center md:justify-center"><PlatformBadge platform={d.refMarket} size="xs" /></div>
      </div>

      <div className="w-14 md:w-16 shrink-0 md:text-center" title={liquidityDetail || undefined}>
        <p className={`text-sm font-mono leading-5 ${theme.text}`}>{liq.score ?? "?"}</p>
        <div className="h-5 flex items-center md:justify-center">
          <span className="w-12 h-1 rounded-full bg-zinc-500/25 overflow-hidden" aria-hidden="true">
            <span className="block h-full rounded-full" style={{ width: `${liq.score ?? 0}%`, backgroundColor: liquidityColor(liq.score) }} />
          </span>
        </div>
      </div>

      <div className="ml-auto md:ml-0 md:w-20 shrink-0 text-right md:text-center">
        <p className="text-sm font-mono font-semibold leading-5 text-profit">+{money(d.profitUsd)}</p>
        <p className={`md:hidden h-5 flex items-center justify-end text-[11px] font-mono ${theme.subtext}`}>{(d.roi * 100).toFixed(1)}% ROI</p>
      </div>

      <div className="hidden md:block w-14 shrink-0 text-center">
        <p className="text-sm font-mono leading-5 text-profit">{(d.roi * 100).toFixed(1)}%</p>
      </div>

      {onLogin || !d.url ? (
        <button
          onClick={onLogin || undefined}
          disabled={!onLogin}
          title="Sign in with Steam to get buy links"
          className={`shrink-0 w-11 h-7 flex items-center justify-center gap-1 rounded-md text-[11px] font-medium border transition-colors ${theme.cardBorder} ${theme.subtext} ${theme.itemHoverBg} disabled:opacity-40`}
        >
          Buy
        </button>
      ) : (
        <a
          href={d.url}
          target="_blank"
          rel="noreferrer"
          className={`press shrink-0 w-11 h-7 flex items-center justify-center gap-1 rounded-md text-[11px] font-medium ${theme.primary}`}
        >
          Buy
        </a>
      )}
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

const HIDE_ITEMS = [
  { value: "hideStatTrak", label: "StatTrak" },
  { value: "hideSouvenir", label: "Souvenir" },
  { value: "hideStickered", label: "Stickers" },
  { value: "hideTradeLocked", label: "Locked", title: "Trade locked" },
];
const HIDE_PRICES = [
  { value: "hideUnknownLiquidity", label: "Unknown liquidity" },
  { value: "hideVolatile", label: "Volatile price", title: "Price moved a lot in the last 7 days" },
];

const LISTING_AGES = [5, 15, 30, 60, 360, 1440];
const PRICE_AGES = [15, 30, 60, 120, 240];
// Minute options, plus a saved value that isn't one of them.
const ageOptions = (list, saved) =>
  [...new Set([...list, Number(saved)].filter((n) => n > 0))].sort((a, b) => a - b)
    .map((n) => ({ value: n, label: n >= 60 && n % 60 === 0 ? `${n / 60} h` : `${n} min` }));

function FilterPanel({ open, theme, filters: f, set, setMany, symbol, rate, defaults, onReset, onClose, count }) {
  const dirty = Object.keys(defaults)
    .filter((k) => k !== "version" && k !== "sortBy")
    .some((k) => JSON.stringify(f[k]) !== JSON.stringify(defaults[k]));

  const priceSteps = useMemo(() => toSteps(PRICE_STEPS_USD, rate), [rate]);
  const profitSteps = useMemo(() => toSteps(PROFIT_STEPS_USD, rate), [rate]);
  const cash = (v) => `${symbol}${v}`;

  const markets = (key, list, label) => (
    <Field theme={theme} label={label}>
      <ToggleGroup
        theme={theme}
        ariaLabel={label}
        value={f[key]}
        onChange={set(key)}
        small
        columns={2}
        options={list.map((m) => ({ value: m, label: MARKET_LABELS[m], icon: PLATFORM_CONFIG[m]?.icon, title: MARKET_TITLES[m] }))}
      />
    </Field>
  );

  // A row of on / off filters, each its own boolean key.
  const hideGroup = (options, label) => (
    <ToggleGroup
      theme={theme}
      onIcon={EyeOff}
      ariaLabel={label}
      value={options.filter((o) => f[o.value]).map((o) => o.value)}
      onChange={(on) => setMany(Object.fromEntries(options.map((o) => [o.value, on.includes(o.value)])))}
      options={options}
    />
  );

  const hiddenCount = [...HIDE_ITEMS, ...HIDE_PRICES].filter((o) => f[o.value]).length;
  const minPrice = f.minPrice === "" ? 0 : Number(f.minPrice);
  const maxPrice = f.maxPrice === "" ? Infinity : Number(f.maxPrice);
  const priceText = minPrice === 0 && maxPrice === Infinity
    ? "Any"
    : maxPrice === Infinity ? `${cash(minPrice)}+`
    : minPrice === 0 ? `Up to ${cash(maxPrice)}`
    : `${cash(minPrice)} – ${cash(maxPrice)}`;

  return (
    <aside className={`${open ? '' : 'hidden'} md:block order-first md:order-last w-full md:w-[300px] shrink-0 md:overflow-y-auto [scrollbar-gutter:stable] border-b md:border-b-0 md:border-l ${theme.panelBorder} px-4 py-4 md:px-5 md:pt-8 md:pb-6 space-y-4`}>
      <div className="flex items-center h-7">
        <h2 className={`text-sm font-semibold ${theme.text}`}>Filters</h2>
        <button
          onClick={onReset}
          disabled={!dirty}
          className={`ml-auto flex items-center gap-1 h-7 px-2 -mr-2 rounded-md text-xs ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg} disabled:opacity-0 disabled:pointer-events-none`}
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      <Input
        theme={theme}
        compact
        prefix={<Search size={13} className="translate-y-px" />}
        placeholder="Search, e.g. ak redline"
        aria-label="Search deals"
        value={f.search}
        onChange={(e) => set("search")(e.target.value)}
      />

      {markets("buyMarkets", BUY_MARKETS, "Buy on")}
      {markets("sellMarkets", SELL_MARKETS, "Sell on")}

      <div className={`pt-4 border-t ${theme.panelBorder} space-y-4`}>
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

      <div className={`pt-4 border-t ${theme.panelBorder}`}>
        <Field
          theme={theme}
          label="Hide"
          aside={<span className={`text-[11px] ${theme.subtext}`}>{hiddenCount ? `${hiddenCount} hidden` : "Nothing hidden"}</span>}
          hint="Crossed-out eye = hidden from the list. Click to show or hide."
        >
          <div className="space-y-1.5">
            {hideGroup(HIDE_ITEMS, "Hide items")}
            {hideGroup(HIDE_PRICES, "Hide prices")}
          </div>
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

      {/* Phones: the panel covers the list, so say how to get back to it. */}
      <button
        type="button"
        onClick={onClose}
        className={`md:hidden w-full h-9 rounded-lg text-sm font-medium ${theme.primary}`}
      >
        Show {count} {count === 1 ? "deal" : "deals"}
      </button>
    </aside>
  );
}
