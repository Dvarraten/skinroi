---
paths:
  - "api/snipes/**"
  - "api/_lib/snipes/**"
  - "src/pages/SnipesPage.jsx"
  - "src/hooks/useSnipes.js"
  - "src/utils/snipe*.js"
  - "src/utils/demoSnipes.js"
  - "src/shared/liquidity.js"
  - "src/components/MarketMenu.jsx"
  - "extension/src/lib/snipelookups.js"
---

# Snipes

## Snipes

`GET /api/snipes` (logged-in only) rescans server-fetched sources
(DMarket) when the last scan is older than 90s, guarded by a Redis lock.
A CSFloat listings push does the same DMarket fetch when it is due, inside
the push's own round (one deal-list write), so DMarket keeps being scanned
while nobody has the page open. The page polls with
`?since=<meta.updatedAt>` and gets `{ unchanged: true }` without the deal list
when nothing changed; on opening it first asks with `?stored=1`, which skips the scan, so a new
visitor doesn't wait for it (the deal list is several hundred KB; see the Redis budget in `api.md`).
Only extensions paired to `SNIPES_FEEDER_STEAM_IDS` (default `ADMIN_STEAM_IDS`)
may push Snipes data; other pushes are answered `{ skipped: true }` and write
nothing. The trades push answers `snipesFeeder` (`snipes/feeder.js`), and only an
extension that got `true` fetches listings for Snipes at all. `?demo=1` with any other query param gets 400 (CDN cache busting).
CSFloat listings come from the extension instead: every poll (5 min) it fetches
`csfloat.com/api/v1/listings?sort_by=most_recent` with the browser session (no
API key) and POSTs the raw rows to `POST /api/snipes`. CSFloat answers 429
"too many IPs" when Vercel fetches them, because functions call out from many
IPs. Both paths price listings against YouPin, Buff163 and CSFloat and store
every listing at least 2% under the best of them, before fees (`SNIPES_MIN_DISCOUNT_PCT`), for 24 h (`SNIPES_DEAL_TTL_HOURS`; only very liquid items, see below),
so the page never opens empty. Every round re-prices kept deals from the
price caches (`repriceKept` in `scan.js`) and drops the ones no longer under
that bar; a listing seen again is updated. The price caches (SteamDT, DMarket
aggregated prices, CSMarketAPI) keep entries 24 h: past their fresh window
(30 min, 30 min, 1 h) they are still used and fetched again, after names
with no entry, whenever that source's gate or credits allow. CSFloat's price is
its cheapest listing of the same item (never CSFloat's appraisal) from CSMarketAPI (below), or
a cheaper one the CSFloat feed has shown since, excluding the listing being priced
(`snipes/csfloat-lowest.js`). The extension looked these up on CSFloat until 2026-12-28; the owner
dropped it since CSFloat's hourly limit is shared with CSFloat Watch. The push answer's
`csfloatLookups` is therefore always empty, and `lib/snipelookups.js` can go in the next extension
release. The feed also keeps an item's sales, Steam volume and Steam price (`skinroi:snipes:csfl:*`). DMarket is a sell
market too: its lowest ask and best buy order per item come from
`POST /marketplace-api/v1/aggregated-prices` (`loadDmarketRefs` in
`snipes/dmarket.js`, 100 titles a call, at most every 30 s, fresh 30 min
and kept 24 h in `skinroi:snipes:dmp:{name}`; no Dopplers, the price isn't per phase). "Item deals" add an
item's lowest YouPin / Buff163 ask when another market pays more; the page
picks buy and sell markets and the best net sell price, and scores the item's
liquidity 0–100 with Pricempire's published steps (`src/shared/liquidity.js`):
YouPin + Buff163 listings (33), best buy order / lowest ask (33) and Steam
sales in 30 days, daily volume × 30 (34); a Buff override counts a 85 %+ gap
as volume over $2000 or when Steam volume is unknown; missing parts get the
lowest step. Fees, ROI and liquidity filters
run in the browser (`src/utils/snipes.js`). DMarket is read from
`/marketplace-api/v2/offers`, which needs `DMARKET_PUBLIC_KEY`/
`DMARKET_SECRET_KEY` (requests are Ed25519-signed). Other env vars:
`STEAMDT_API_KEY` (free SteamDT key: YouPin + Buff163 with listing counts;
the batch endpoint allows one call a minute, so names are fresh 30 min, kept 24 h, and
uncovered ones fall back to csgotrader), `CSPRICEAPI_KEY` (paid, wins if set;
with neither, the free csgotrader.app Buff163 dump is used) and
`SNIPES_MIN_PRICE_CENTS` (default 200). A source that answers 429 pauses 15 min. Dopplers without a known phase
are skipped so phases never get mixed.
Every deal also carries the Steam Community Market price (`refs.steam`):
from CSFloat's feed (`item.scm.price`, kept on the `csfl:` entry),
else SteamDT's `STEAM` platform row. It is only an optional sell market on
the page to compare with (off by default, fee
`1 - 1/1.15`, Steam funds can't be cashed out), but the server never makes a
deal from it (`SELL_MARKETS` in `scan.js` leaves it out) and skips Dopplers.

The page is the deal list and a filter panel that can be hidden. Buy on / Sell on are two
dropdowns (`components/MarketMenu.jsx`), never a button per market.

Deals can be hidden and opened ones say "Seen" (`utils/snipeMarks.js`,
localStorage, per deal and price, 48 h), so a hidden deal comes back when its
price changes.

## Price trend of a deal

The graph icon on a row opens one graph with the lowest listing on the market it is bought on and the one it is
sold on (`components/DealTrend.jsx`, `snipes/trend.js`), from CSMarketAPI's `/v2/listings/history/aggregate`:
the sales history has no YouPin, Buff163 or CSFloat. A call costs 4 credits a market for 30 days and 8 for 90,
so it is made only when a row is opened, 90 days only when picked, with 6,000 credits a day of the shared
`PRO_DAILY_CREDITS`. Each point is the price that stood the middle of its period, or a mispriced listing that
sold in minutes would look like a crash. The demo's example deals have made-up trends; its real deals ask
for a sign-in, since every lookup costs.

## Liquidity prefilter

Liquidity prefilter (`snipes/liquidity.js`): Snipes only keeps very
liquid items (Ludvig's Pricempire habit: liquidity >75 %, no cases, capsules,
stickers, souvenirs or Well-Worn, ROI >5 %). Before any listing is priced,
Souvenir, Well-Worn and Battle-Scarred skins, stickers/graffiti/patches/music
kits/charms, containers (cases, capsules, packages, keys, pins: any name
without " | " that isn't a ★ item) and items with a Steam daily volume under
10 (from CSFloat's feed) are dropped, so they never cost a SteamDT batch slot
or CSMarketAPI credits. After pricing, an item must score at least 75 on the
page's 0–100 liquidity score (`liquidityScore` in `src/shared/liquidity.js`,
used by both the page and the server), or it is dropped; items with no liquidity data are dropped too. An item that
scores under the bar (with real listing counts) is remembered 24 h
(`skinroi:snipes:illiq:{key}`, stores the score so a lower env bar lets it
back in) and skips SteamDT and CSFloat until then. The page's
"Min liquidity" defaults to 40, so the server's bar decides (lower
`SNIPES_MIN_LIQUIDITY` to see more). Tune with `SNIPES_MIN_LIQUIDITY`, `SNIPES_SKIP_WEARS` (comma list),
`SNIPES_KEEP_SOUVENIRS=1` and `SNIPES_MIN_STEAM_VOLUME`.
SteamDT batch calls are 75 s apart (a connection that fails outright is retried
once after 2 s, then paused 5 min; `fetchJson` names the cause instead of
Node's bare "fetch failed"); an answer like 当前接口请求已达到上限
(limit reached) or 429 pauses SteamDT 5 min, doubling to 60 min; names SteamDT
has no price for are cached 6 h.

## CSMarketAPI markets in Snipes

With Pro, Snipes also searches the whole catalogue (`snipes/catalogue.js`): each time the sweep (`prices.md`) has
read an item, every market's lowest ask is held against what the others pay. Before this Snipes only knew the
items in DMarket's newest listings and CSFloat's feed, and was empty for long stretches.
- Buying: all 35 markets but Steam, shops and trade sites too (some ask in their own balance; the page says so).
- Selling: only markets where anyone can list and whose fee is in `platformFees.js` (`SNIPE_SELL_IDS` in
  `src/shared/csmMarkets.js`). Without a known fee the profit would be made up. Steam is only for comparison.
- With this many markets one ask is always far off, so the price limits at the top of the file decide whether a
  deal is real. Loosen them only against real data.
- The page starts with YouPin and Buff163 as sell markets, so deals that pay there (or on CSFloat) are kept first,
  but every buy market has a few places.
- The big markets are read about hourly and the small ones about every 4 h for liquid items, so a deal can be
  gone: the row says how old the price is.
- CSMarketAPI dates its prices in steps of about 2 h, so a page limit ("Sell price within") of 2 h emptied the
  list between readings: on 2027-01-01 the same deals went from 23 to 6 to 0 in 90 min. Keep the default at the
  server's `SELL_MAX_AGE_MS`.
- `seenAt` is when a deal was first found and `readAt` when its price was last read. Age filters use the later one.
- A Doppler is only a deal by phase.
Prices for listings from DMarket and CSFloat also come from the saved prices, and only names they lack or have older than 2 h are
looked up (8 a round, 25,000 credits a day). YouPin, Buff163 and Steam are taken from there too when newer than
SteamDT's, so Snipes also works while SteamDT is down. The deal list in Redis is gzipped (`deal-list.js`).
The limits below are the free plan's.

CSMarketAPI markets in Snipes (`api/_lib/snipes/csmarket.js`, key in
`CSMARKETAPI_KEY` or `CSMARKET_API_KEY`): Skinport, Market.CSGO, Waxpeer and
White.market (`CSMARKETAPI_SNIPES_MARKETS`, their codes) are extra buy and sell
markets, like DMarket's aggregated prices: a sell price for every deal and an
item deal when buying at their lowest ask pays. CSFloat's lowest ask is asked for with them (5 credits an item), only as a price to sell at. 1 credit per market per item
and no bulk call, so each push/scan looks up at most
`CSMARKETAPI_SNIPES_PER_ROUND` (default 4) uncached (then stale) items, the ones whose
cheapest listing is closest under what they sell for, keeps them 24 h (fresh 1 h)
(`skinroi:snipes:csm:{name}`) and stops at `CSMARKETAPI_SNIPES_DAILY_CREDITS`
(default 480 of the day's 640), of which an hour's share is released each hour of the UTC day (`pacedCap`): spent at once, they were gone soon after midnight and the page hid the prices an hour later. A price's age is when CSMarketAPI read the market, up to 6 h before our lookup. Dopplers are skipped. Page filters v6 added
them as buy markets, v7 all the others (`CSMARKET_MARKETS` in `src/utils/snipes.js`); fees in
`platformFees.js` (Market.CSGO 5 %, Waxpeer 6 %, White.market 5 %,
Buff.market and LIS-SKINS 1 %, editable in Settings). Icons in `src/assets/platforms/` (CSMarketAPI's icon set; Waxpeer's
and LIS-SKINS' are their favicons).
