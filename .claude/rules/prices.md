---
paths:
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
- The public skin pages may only show Skinport and White.market prices (`public-pages.md`).
- CSMarketAPI costs credits per lookup, so it is only asked when the user opens something, or
  within the Snipes budget (`snipes.md`).

## Sell prices on Portfolio

Each unsold item shows the better of YouPin and CSFloat after fees; a click lists every market
with a price, best first, with the Compare markets rows fetched when it opens
(`hooks/useMarketRows.js`, 30 min in memory). Steam is listed last and never "best".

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

## Compare markets

Compare markets (Portfolio card / list ⋯ menu, shown when the server has
`CSMARKETAPI_KEY`; `compareMarkets` in the sell-prices answer): one item's lowest
listing on 12 markets from CSMarketAPI (`api/_lib/market-prices.js`,
`GET /api/items?marketPrices=1&name=&phase=`, `src/components/MarketCompareModal.jsx`,
`utils/marketCompare.js`): price, after-fee price and profit where
`platformFees.js` knows the fee, listings, and a link to the item on that
market (CSMarketAPI's `market_link`, else our own search link). It costs 1
credit per market per lookup (free plan 20,000 a month, no card, 429 when used
up), so it only looks up when the user opens it, caches each item 30 min,
stops at `CSMARKETAPI_DAILY_CREDITS` (default 640, shared with Snipes) and pauses 1 h after a 429.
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
and names from `PLATFORM_CONFIG`). CS.MONEY is 3% above $1000 and SkinBaron 2% on
expensive items (pass the sale price).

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

## Referral links

`utils/referrals.js` holds SkinROI's referral code per market. Every link to a market on the site
goes through `marketLink(url)`, which adds the code and `rel="sponsored"` and says whether the link
is an ad; an ad always shows `AdMark` ("Ad", `components/AdMark.jsx`). The owner's account gets plain
links (`setReferralsOff` in App.js), since the programs forbid using your own code. A new market is
one line in `CODES`. The public skin pages (`api/_lib/skin-pages/render.js`) have no codes yet; if one
of their markets gets one, add the mark there too. The privacy policy describes these links.
