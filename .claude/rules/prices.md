---
paths:
  - "api/_lib/csm/**"
  - "src/shared/marketShops.js"
  - "api/_lib/{sell-prices,market-prices,connections,csfloat-trades,secret-box}.js"
  - "src/hooks/{useSellPrices,useMarketRows,useCsfloat*,useConnections}.js"
  - "src/utils/{sellPrices,marketCompare,platformFees,platforms,connections,csfloatDetails}.js"
  - "src/components/{MarketCompareModal,MarketPills,StepDrawing}.jsx"
  - "src/pages/ConnectionsPage.jsx"
  - "extension/src/lib/sellprices.js"
---

# Prices, fees and marketplace keys

## Which source may be used where

- YouPin comes from SteamDT on the server. Never use the user's own YouPin session.
- CSFloat listings come from the extension or the worker, since CSFloat answers 429 "too many IPs"
  to Vercel. Every such call goes through the shared queue (`extension.md`).
- The public pages show markets that offer their prices openly themselves, and CSMarketAPI's
  (the owner's decision, `public-pages.md`).
- CSMarketAPI costs credits per lookup. The owner pays for Pro (20 million a month) and has not approved
  usage billing above it, so every call counts against one of the daily limits below.

## Sell prices on Portfolio

Each unsold item shows the better of YouPin and CSFloat after fees; a click lists every market
with a price, best first, with the Compare markets rows fetched when it opens
(`hooks/useMarketRows.js`, 30 min in memory). The server also puts the sweep's YouPin / CSFloat price in place of ours when it is newer (`withSavedPrices`). Those replace our own YouPin / CSFloat price when they are newer or for the exact Doppler phase (`freshestOwnRows`), on the button too. Steam is listed last and never "best".

YouPin comes from SteamDT (`loadSteamDtRows` in `snipes/reference.js`, the same 30 min cache and
call gate as Snipes), added on each site `GET /api/items?sellPrices=1`. CSFloat is fetched by the
extension (`lib/sellprices.js`): `api/v1/listings?market_hash_name=…&sort_by=lowest_price`, at most 3
calls per poll, POSTed to the same URL. Each CSFloat price is cached 48 h
(`SELL_PRICES_REFRESH_AFTER_MS`); new items have no price and go first. The site hides YouPin prices
older than 1 hour and CSFloat prices older than 50 h (`maxAgeMs` in `SELL_PRICE_MARKETS`).

Prices are keyed per Doppler phase (`src/shared/dopplerPhase.js`, used by both
`api/_lib/doppler-phase.js` and `src/utils/sellPrices.js`): phase from the item name ("Doppler
Phase 2") or its paint index; CSFloat filters by `paint_index`. When the phase is unknown (or CSFloat
has nothing for it), and always for YouPin (SteamDT has no per-phase prices), the price is the lowest
of any phase, flagged `anyPhase` and shown with a `*`; nothing is called best then.

## CSMarketAPI: every item, liquid ones most often

`api/_lib/csm/sweep.js` reads all ~33,000 names (a Doppler also per phase) in turn and `csm/store.js` keeps
the answers for Compare markets, Portfolio, Snipes and the public pages. There is no bulk call, and one
round on every market costs about 1.2 million credits, so not everything can be fresh:
- Tier by the Snipes liquidity score: 75 and up, and what anyone holds in Portfolio, about every hour;
  50 to 74 every 8 h; the rest every 2 days; nobody sells it once a week. All of them are stretched or
  shrunk alike (`scaleFor`) so a day costs what the day has. More held items make every tier slower,
  never dearer.
- 12 main markets each time, the other 24 about every 4 h for liquid items (Snipes buys there) and once a week for the rest: they are
  mostly small sites and trade sites.
- Limits: 600,000 a day for the sweep, 38,000 for lookups and Snipes, and 7,000 for the price charts on the public pages
  (`price-trend.js`, a count of its own) stay just under 20 million in 31 days: there is nothing left to hand out.
  A Doppler phase's chart always costs 16 (sales have no phases), a skin's usually 1.
  The day's share also follows what `/v2/account` says is left of the month, so billing is never reached.
- Pro is seen by the sweep from `/v2/account`; nothing is set in Vercel. On the free plan the sweep does
  nothing and the old limits (`CSMARKETAPI_*`) apply.
- Vercel's free plan runs a cron once a day at any minute of its hour, hence 72 of them (of 100 allowed). A full
  run used 2 to 3 s of CPU for 1,344 items in a test; the plan has 4 CPU hours a month and stops the site when they are used up,
  so check Usage in Vercel before making runs longer or more frequent.
- A price is dated when CSMarketAPI read the market, up to 6 h before our call.
- The market order in `csm/markets.js` is part of the saved format: only add at the end.
- `src/shared/marketShops.js`: shops and trade sites, never called lowest or best.
GamerPay is left out (bankrupt).

## Compare markets

Compare markets (Portfolio card / list ⋯ menu, shown when the server has
`CSMARKETAPI_KEY`; `compareMarkets` in the sell-prices answer): one item's lowest
listing on every market CSMarketAPI has (12 on the free plan) (`api/_lib/market-prices.js`,
`GET /api/items?marketPrices=1&name=&phase=`, `src/components/MarketCompareModal.jsx`,
`utils/marketCompare.js`): price, after-fee price and profit where
`platformFees.js` knows the fee, listings, and a link to the item on that
market (CSMarketAPI's `market_link`, else our own search link). It costs 1
credit per market per lookup (free plan 20,000 a month, no card, 429 when used
up), so it uses the sweep's price when that is under 30 min old, else looks up when the user opens it, caches each item 30 min,
stops at `CSMARKETAPI_DAILY_CREDITS` (default 640, shared with Snipes) and pauses after a 429 (1 h when the month's credits are gone, 1 min for the per-minute limit). Only successful answers are charged. With Pro the limit is `PRO_DAILY_CREDITS` and the variable is not used.
`CSMARKETAPI_MARKETS` (comma list of their codes) picks the markets. The demo
shows made-up rows (`buildDemoMarketRows`).

## CSFloat prices (server → CSFloat)

`GET /api/inventory/state` fetches the
user's CSFloat trades (undocumented `GET csfloat.com/api/v1/me/trades`, auth with
the user's linked key, else `CSFLOAT_API_KEY` but only for that key's owner; a 401/403 on a linked key marks
the connection "Needs attention"; cached 5 min in Redis; a failed fetch pauses it 5 min, a 429 15 min) and adds `csfloatPrice` (USD) to pending
items whose `tradeid` equals the trade's `steam_offer.id`, plus the float,
paint seed, phase and stickers from CSFloat's item when the entry lacks them
(the extension's inspect may not have run yet). Trades prefills
the buy/sell price from it. `?csfloatDetails=1` also returns `csfloatBought`
(incoming trades with details); `useCsfloatDetails` (App.js,
`utils/csfloatDetails.js`) fills CSFloat buys in the portfolio that lack a
float, by stored `tradeid`, else only when name + price is unique. See `api/_lib/csfloat-trades.js`.
`useCsfloatAutoSync` (wired in `App.js`, runs once the portfolio has loaded from
the API) then resolves those entries on its own: incoming ones are added at the
CSFloat price, outgoing ones mark an item sold only when exactly one unsold item
is the same copy (same `assetid`, or for items without one: same name, exact
float and paint seed). Everything else stays in Trades for the user.
Items added via Trades store the Steam `assetid` for this matching.

## Fees

`utils/platformFees.js` holds seller fees only (buying is free, so
the Add page shows no fee); `SELL_PLATFORMS` in `utils/platforms.js` adds the
fee label for sell pickers; `PLATFORMS` lists every market the site handles (logos
and names from `PLATFORM_CONFIG`). CS.MONEY is 3% above $1000, Skinport 6% from
$1000 and SkinBaron 2% on expensive items (pass the sale price).

## Marketplace Connections

Users link marketplace API keys on the
Connections page (`src/pages/ConnectionsPage.jsx`, providers and step texts in
`src/utils/connections.js`, step screenshots in `public/connections/{id}-{n}.png`,
a drawing from `components/StepDrawing.jsx` until the file exists). `GET/POST/DELETE /api/items?connections=1`
(`api/_lib/connections.js`) checks a key against the marketplace before saving
(CSFloat: `/api/v1/me` must return the signed-in Steam ID; Skinport:
`/v1/account/transactions?limit=1`), seals it with `secret-box.js` (AES-256-GCM,
key from `CONNECTIONS_SECRET`, else derived from `SESSION_SECRET`; the Steam ID
is bound in so a blob can't move between users) and stores it in
`skinroi:conn:{steamId}`. Keys never go back to the browser, only status and a
`…abcd` hint. Changing the secret makes saved keys unreadable; users then
reconnect. The owner of the server's `CSFLOAT_API_KEY` sees CSFloat as
connected ("Set on the server"). Skinport's trades are not imported yet, so it is
listed as coming soon unless a key is already saved (`importing: false`); DMarket, Waxpeer and BitSkins are listed as coming soon.
