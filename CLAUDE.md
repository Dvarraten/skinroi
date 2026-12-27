# SkinROI — Claude Code Guide

Personal CS2 skin investment tracker. React CRA frontend deployed on Vercel
with file-based serverless API functions and Upstash Redis for persistence.
Trade detection is done by a browser extension that pushes changes to the
backend — the server never talks to Steam.

## Architecture

```
skinroi/
├── api/                  Vercel serverless functions (production backend)
│   ├── _lib/             Shared server-side utilities (not exposed as routes)
│   │   ├── auth.js             HMAC session cookie for logged-in SkinROI users
│   │   ├── profile.js          Steam display name + avatar (Redis, refreshed after 24h)
│   │   ├── redis.js            Shared Upstash Redis client factory
│   │   ├── state.js            Read/write per-user pending list + tombstones
│   │   ├── extension-store.js  Pairing codes + long-lived extension secrets
│   │   ├── connections.js      Per-user marketplace API keys (Connections page)
│   │   ├── skin-pages/         Public price pages at /skins (HTML, prices, sitemap)
│   │   ├── secret-box.js       AES-256-GCM sealing for stored keys
│   │   └── snipes/             Snipes scanner: csfloat.js, dmarket.js (listings),
│   │                           reference.js (YouPin/Buff163 prices), scan.js
│   ├── auth/             Steam OpenID login + session
│   │   ├── steam.js       Initiates OpenID redirect
│   │   ├── callback.js    Validates OpenID response, sets session cookie
│   │   │   ├── me.js          Returns current session user; DELETE erases the account
│   │   └── logout.js      Clears session cookie
│   ├── extension/        Extension pairing + trade ingestion
│   │   ├── pair.js        GET/POST/DELETE — logged-in user manages pairing
│   │   ├── claim.js       POST — extension exchanges code for Bearer secret
│   │   └── trades.js      POST — extension pushes detected trades
│   ├── inventory/        Pending-list endpoints
│   │   ├── state.js       GET — returns pending list + extension status
│   │   ├── dismiss.js     POST — removes a pending item + tombstones its assetid
│   │   └── reset.js       POST — wipes pending state
│   ├── items/
│   │   └── index.js       GET/POST — load and save the tracked item portfolio
│   └── snipes/
│       └── index.js       GET — deals below YouPin/Buff163 (rescans lazily, ~90s);
│                          POST — extension pushes raw CSFloat listings (Bearer secret)
├── extension/            Chrome extension (Manifest V3, load unpacked)
│   ├── manifest.json
│   └── src/
│       ├── background.js  Service worker — polls GetTradeOffers every 5 min
│       ├── popup/         Popup UI in the site's look (panels, bundled Inter):
│       │                  connect steps, status, last 7 days, recent trades
│       │                  with what became of each (waiting / added / sold
│       │                  + profit), settings
│       ├── content/present.js  Tells SkinROI's pages the extension is here
│       └── lib/
│           ├── config.js  Endpoints, storage keys
│           ├── storage.js chrome.storage.local wrapper (pairing, desc cache)
│           ├── skinroi.js SkinROI API client (uses Bearer secret)
│           └── steam.js   Session token + GetTradeOffers + normalizer
├── src/                  React CRA frontend
│   ├── App.js            Root component
│   ├── pages/            Pages: Portfolio (start page), Add (AddItemPage +
│   │                     TransactionPage as tabs), HandleItems ("Trades" in
│   │                     the UI; its cards in pages/trades/), Analytics,
│   │                     Snipes, About, Connections, Landing
│   ├── components/Sidebar.jsx  Navigation: left sidebar on desktop, top bar +
│   │                     bottom tab bar (MobileTabBar) on phones; account menu
│   │                     with pairing, currency converter, Dark/Light toggle
│   ├── components/       UI components
│   │   └── ExtensionPairPanel.jsx  Connection status in the account menu
│   ├── hooks/            Custom React hooks
│   │   ├── useAuth.js         Steam session state + login/logout
│   │   ├── useItems.js        Portfolio CRUD + form state + persistence
│   │   ├── useExchangeRate.js Live USD/CNY rate + linked input handlers
│   │   ├── useChartData.js    Derives chart series from sold items
│   │   └── useSteamSync.js    Reads pending list + extension status (read-only)
│   ├── utils/            Helpers (itemImages, fees, CSV import/export, etc.)
│   ├── shared/           Plain JS used by both the site and api/ (liquidity
│   │                     score, Doppler phase). No imports, no JSX
│   └── themes/themes.js  Theme tokens (Dark, Light) and semantic colours
├── worker/               Optional home worker (Node + Playwright, prototype):
│                         does the extension's CSFloat work (Snipes feed +
│                         lookups, sell prices) without Chrome open; same
│                         endpoints, Bearer secret and rate limit. worker/README.md
└── scripts/
    └── fetch-items.js    Pulls latest CS2 skin list → public/items.json
```

## UI structure

Four pages in the navigation: **Portfolio** (start page: holding
value, Overview, Holding / Sold tabs), **Trades** (`HandleItemsPage`,
called "Handle Items" in the data-flow notes below), **Snipes**, **Analytics**
(profit curve, figures, heatmap, activity, latest sales). **Add** is not in the navigation: the lighter grey
"+ Add" button (`theme.soft`, `AddButton` in `components/ui.jsx`) at the right of the
Portfolio and Trades toolbars opens a menu with Item, Deposit and Withdrawal
(`ADD_CHOICES`), the page's three tabs with an address each (`/add`, `/deposit`,
`/withdrawal`). Every button that adds to the portfolio (+ Add,
Add to portfolio on Trades and Import, Add item, Record, Import Inventory /
Import from Steam), and Update Inventory's "Update N items", uses that same `theme.soft`; `theme.primary` (white) is
left for other actions. About opens from the ⓘ button, Connections from the
account menu ("Marketplace Connections"). The owner's private pages (CSFloat
watch, Daily Recap, Forum Post, Site Statistics; `PRIVATE_ITEMS` in `Sidebar.jsx`) are an
"Only you" group above the sidebar's tool buttons; on phones CSFloat Watch is a
tab and the others are in the account menu.
Settings (`pages/SettingsPage.jsx`, account menu) holds switches kept in
localStorage `skinroi-settings` (`hooks/useSettings.js`, shared through
`SettingsContext` with the live rates; App reads them early via
`useSettingsState`): theme (Dark / Light / System, `cs2-theme`) and display
currency, Hide amounts (`hide-amounts` class on `<html>` blurs `.font-mono` /
`.tabular-nums` and hides chart value labels, `index.css`; `data-amounts-visible`
opts out), YouPin / Buff163 price fields in ¥ CNY (`usePriceCurrency`, used by
Trades cards, Portfolio sell and Add item), own seller fees per market
(`setFeeOverrides` in `utils/platformFees.js`, so every `getPlatformFee` caller
uses them), CSFloat auto-sync on/off, YouPin as the Trades cards' default
market, Portfolio's default sell market, and CSV export / import. Pages use `Page` and
`PageHeader` from `components/PageHeader.jsx` for the same gutters and title row.
Add item's name field (`components/ItemAutoComplete.jsx`) is one plain input;
the ranking is `utils/itemSearch.js` (every query word must match a name word,
any order; fn / st / p2 / bfk style short forms; Doppler phases are own
results; StatTrak™ / Souvenir only first when asked for).
Form controls come from `components/ui.jsx` (`Field`, `Input`, `Select`,
`Segmented`, `Switch`, `Chip`): 36px high, one border, focus on the border.
Use them instead of native `<select>` and checkboxes; platform dropdowns use
`PlatformPicker`.

Addresses: every page has its own path (`utils/routes.js`, state in
`hooks/usePageRoute.js`: Back / Forward, reload, scroll position on Back, tab title
with the number of waiting trades). Portfolio's Sold tab is `/sold`. A new page
needs a path there and a rewrite in `vercel.json` (`routes.test.js` checks it).
`openPage(name)` in App.js is still how code changes page. The addresses themselves
are in `src/shared/pagePaths.js`, since the server reads them for the sign-in.
Back closes an open popup before it leaves the page: every dialog, menu and
popover calls `useBackCloses(open, close)` (`useDialog` does it for you), which
puts one history entry per popup on top of the page's (`utils/overlayHistory.js`).
A new popup needs that line, and nothing else may call `history.pushState`.
A crash shows `components/ErrorBoundary.jsx` in place of the page (the menu keeps
working) and reports to Sentry when it is on. iPhones zoom in on fields under
16px, so `index.css` gives fields 16px there only.

Portfolio's list: search, filters, sorting and totals are plain functions in
`utils/portfolioFilter.js` + `hooks/usePortfolioView.js`; the menus and the totals
line (shown while a search or filter narrows the list) are
`components/PortfolioFilters.jsx`. Portfolio, Trades and Snipes search with
`matchesItem` (`utils/itemSearch.js`), the same short forms as Add item. The ⋯ menu
(`itemActions` in `ItemGrid.jsx`) has Edit (`EditItemModal.jsx`,
`utils/editItem.js`: only changed fields are saved, a sold item's profit is
worked out again with the fee it sold with) and, for sold items, Move back to
Holding and Delete. Hover-only controls use `.on-hover` (`index.css`) so touch
screens always show them.

Visual feedback follows `DESIGN.md` (the design vocabulary; `PRODUCT.md` has
the product context). `components/feedback.jsx` gives `useFeedback()` →
`{ toast, confirm }`, `Spinner` and `EmptyState`. Actions that change the
portfolio answer with a toast; deleting or selling happens at once with
**Undo** in the toast (wrappers in `App.js`), never `window.confirm`. Only
steps Undo can't reverse (disconnect extension, remove an API key) use
`confirm()`. The Impeccable design skill is committed in
`.claude/skills/impeccable` (Apache 2.0): run `/impeccable polish <page>`,
`audit`, `animate` or `harden` for design work. Its hooks are not installed.

Surfaces: the page is a sheet with rounded corners (`theme.sheet` on `<main>`) on a darker
edge (`theme.shell` on the app's root, the same colour as `theme.sidebar`). Cards and panels
are one surface (`theme.card`, `theme.inset` inside them has the same colour), and picture areas
are darker than the card (`theme.media`). Dark ("Kol"): edge #0c0c0d, page #151517, card
#202023, picture #111113. Light ("Bank"): edge #1b2a41, page #d3dae3, card #f5f7fa, picture
#e6ebf1; only the sidebar has light text. Light's surface tokens carry `tone-dark` /
`tone-light` (plus `tone-page`, `index.css`), which set the `--t-*`
colours that `theme.text`, `theme.subtext`, borders, fields and `text-profit` /
`text-loss` read. So put text in theme tokens, never in a fixed grey, and use
`var(--accent)` (not `theme.accentColor`) for a line that can sit on the page.
Both themes have the same shape, only colours differ: Hanken Grotesk for text and numbers,
corner sizes (`--radius-*` in `index.css`, read by `tailwind.config.js`) and, from 768px, item
cards on their side (picture left, facts right). An item grid therefore
needs `card-grid`, its cards `item-card`, and what is beside the picture `item-facts`
(`CardMedia` has `item-media`). `data-theme` on `<html>` (`index.js`, then `App.js`) holds Dark's
profit and loss colours. The sidebar's open page is `theme.navCurrent`; `theme.navActive`
is for every other selection. The sidebar keeps Inter and its own corners
(`.app-sidebar`).
The look is calm: neutral greys in Dark, blue-greys in Light, white (Dark) or navy blue (Light) for
selection and the one primary button (`theme.primary`), and colour only for
data (profit, loss, warnings) and the skins. `tailwind.config.js` maps every
`slate-*` class to zinc so older components stay neutral.

## Loading speed

Portfolio is the start page and must not wait for the rest of the site:
- Every other page is its own file (`pages/lazyPages.js`, `lazyPage` in
  `utils/lazyPage.js`), fetched when the browser is idle after Portfolio is up.
  A new page goes there, not as a plain import in App.js. Recharts is a third of
  the code, so Portfolio only reaches it through the lazy `InventoryValueChart`:
  never import it (or `ChartCrosshair`) from something Portfolio uses.
- `index.js` sends `/api/auth/me`, `/api/items` and the sell prices at once
  (`utils/earlyFetch.js`) when localStorage `skinroi-signed-in` says someone was
  signed in; the hooks pick those answers up with `earlyFetch(url)`.
- A list that was just loaded is not saved back (`skipSaveRef` in `useItems`),
  unless `GET /api/items` says `changed`. An error answer is never treated as
  an empty portfolio.
- `ItemCard`, `StackedCard` and `ListRow` are `memo()`: pass them stable props
  (handlers go through `hooks/useStableHandlers.js`).
- No Tailwind safelist: write class names out in full.
- `items.json`, `skins.json` and `stickers/` are cached a day in the browser
  (`vercel.json`).

## Installed app (phones)

The site installs to the home screen (`public/manifest.json`, `public/icons/`,
"Install App" in the account menu on phones: `components/InstallApp.jsx`,
`utils/installedApp.js`). There is no service worker on purpose: neither iPhone nor
Android needs one to install, and a cached page or portfolio could show old code or
save old data over new. Don't add one for offline use. The app has no reload button,
so when it comes back on screen `utils/newVersion.js` compares the main script's name
with a fresh index.html (at most every 10 min) and offers Reload in a toast.
`viewport-fit=cover` is on: whatever touches the bottom edge needs
`env(safe-area-inset-bottom)`. App.js sets `theme-color` (the status bar) from the
colour of `[data-top-bar]`, so a new theme follows by itself.

## Key Data Flows

**Steam login (SkinROI)**: `GET /api/auth/steam` sets a 10-min `cs2-login-state`
cookie and puts the same state in `return_to` → Steam OpenID → `GET /api/auth/callback`
checks mode, `op_endpoint`, `return_to` (exact, with this browser's state),
claimed_id, the signed field list and nonce age before asking Steam
(`check_authentication`), then claims the nonce with SET NX
(`skinroi:openid-nonce:*`, 10 min) so a response works once → sets the
`cs2-session` HMAC cookie `{steamId}.{issuedAt}.{sid}.{hmac}` and goes back to the page
the sign-in started on (`next`, kept in the state cookie; only addresses in
`pagePaths.js`, else `/`). Logout puts the
sid on a deny list (`skinroi:sess-deny:{sid}`) so a copied cookie stops working;
`getSessionSteamId` is async and caches that check 10 min per instance.

**Steam login in the iPhone app**: iOS can show Steam's page in a Safari sheet
without the app's cookies. `/api/auth/steam?app=1` (only when `navigator.standalone`)
marks the state in Redis; a callback for a marked state without the state cookie
signs nobody in but shows a 6-digit code (`api/_lib/app-login.js`), typed in the app
(`components/SignInCode.jsx`) and traded with `POST /api/auth/callback { code }`. That
needs the state cookie of the browser that started, works once, 5 tries, 5 min.
Never let the app finish without the typed code: a link from someone else's sign-in
could then sign them in as you. If iOS comes back into the app, no code is needed.

**Security rules**: every per-user key comes from the session or the extension
secret, never from the request. `withSentry` adds an in-memory per-IP limit
(120/min per route, no Redis cost); claim (10/min), login (20/min) and the
visit beacon (10/min, own Origin only) have tighter ones, and production also
has a Vercel Firewall rate-limit rule on `/api/`. Error answers use
`serverErrorText` (category only, never the raw message; `err.expose = true`
keeps a message). Security headers and the CSP live in `vercel.json`; the CSP
allows scripts from 'self' only, which is why `npm run build` runs
`scripts/build.js` (`INLINE_RUNTIME_CHUNK=false`). A new script, font or API
host needs adding there. API tests: `npm run test:api` (node:test, in-memory
Redis from `api/_lib/tests/helpers.js`, never a real database).

**Extension pairing**:
1. "Install / Connect the extension" (Update Inventory, Trades, Get started, account menu)
   opens one popup, `components/ConnectExtension.jsx` (provider in App.js,
   `useConnectExtension().open`), whose steps tick themselves off
2. Install: Chrome runs a new extension only in tabs loaded after it, so coming back from
   the store reloads the page (`skinroi-installing-extension` in sessionStorage reopens the
   popup) and `utils/extension.js` sees it
3. Copy: `POST /api/extension/pair` → 8-char code (10 min TTL)
4. Paste: the extension's `POST /api/extension/claim` → long-lived Bearer secret, kept in
   `chrome.storage.local`; the popup polls the code until `pending.claimed` (an account can
   already be connected on another computer, so `connected` says nothing). It ends with a
   button to Import Inventory; `useSteamInventory` then waits for the extension's first read

Page names are written with a capital on every word (Import Inventory).

**Trade detection (extension → server)**:
- Extension pulls a session-derived WebAPI token from
  `steamcommunity.com/pointssummary/ajaxgetasyncconfig` (falls back to the
  `data-loyalty_webapi_token` embedded in `/my/home/` HTML)
- Every 5 minutes calls `IEconService/GetTradeOffers/v1/` across three filter
  modes to catch all state 3 (Accepted) trades, plus
  `IEconService/GetTradeHistory/v1/` — merged and deduped by `tradeofferid`
- The extension sends every accepted trade; the backend applies the cutoff:
  trades accepted before `pairedAt` (minus 60 s grace) are only recorded in
  `processedTradeIds` and never surface in Handle Items. `time_updated` is
  unreliable because Steam bumps it when trade holds expire
- Item descriptions are sparse in offer responses, so the worker also pulls
  the user's inventory (ctx 2 + ctx 16) and keeps a persistent
  `classid_instanceid → { market_hash_name, icon_url }` cache in
  `chrome.storage.local`; still-missing ones fall back to
  `GetAssetClassInfo` / `GetTradeStatus`
- Pushes `{ offers: [{tradeofferid, items[]}], extVersion }` to
  `POST /api/extension/trades` authenticated by `Authorization: Bearer {secret}`
- Backend dedupes by `tradeofferid` in `processedTradeIds`; respects
  `dismissedAssetIds` tombstones for user-dismissed items
- The push answer's `newItems` (type, assetid, name, icon, float) are kept in
  the extension (`skinroi_recentTrades`, 30). The popup POSTs
  `{ status: [{ type, assetid, name, detectedAt }] }` to the same route
  (`api/_lib/trade-status.js`, read-only, at most every 30 s while open) and
  shows per item: waiting in Trades, added (cost, CSFloat value after fee,
  hold), sold (profit, ROI; by assetid, else same name sold after the trade),
  skipped or not in SkinROI, plus waiting count, 7-day profit and holding
  count. Its rows link to `/?page=trades` (App reads `?page=` once)

**Marketplace Connections**: users link marketplace API keys on the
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

**CSFloat prices (server → CSFloat)**: `GET /api/inventory/state` fetches the
user's CSFloat trades (undocumented `GET csfloat.com/api/v1/me/trades`, auth with
the user's linked key, else `CSFLOAT_API_KEY` but only for that key's owner; a 401/403 on a linked key marks
the connection "Needs attention"; cached 5 min in Redis; a failed fetch pauses it 5 min, a 429 15 min) and adds `csfloatPrice` (USD) to pending
items whose `tradeid` equals the trade's `steam_offer.id`, plus the float,
paint seed, phase and stickers from CSFloat's item when the entry lacks them
(the extension's inspect may not have run yet). Handle Items prefills
the buy/sell price from it. `?csfloatDetails=1` also returns `csfloatBought`
(incoming trades with details); `useCsfloatDetails` (App.js,
`utils/csfloatDetails.js`) fills CSFloat buys in the portfolio that lack a
float, by stored `tradeid`, else only when name + price is unique. See `api/_lib/csfloat-trades.js`.
`useCsfloatAutoSync` (wired in `App.js`, runs once the portfolio has loaded from
the API) then resolves those entries on its own: incoming ones are added at the
CSFloat price, outgoing ones mark an item sold only when exactly one unsold item
is the same copy (same `assetid`, or for items without one: same name, exact
float and paint seed). Everything else stays in Handle Items for the user.
Items added via Handle Items store the Steam `assetid` for this matching.

**Trades page** (`HandleItemsPage.jsx`): image-first cards, no list view.
Trade hold is not asked for: an incoming item is on hold for 7 days from the
trade's `detectedAt` (`utils/tradeHold.js`), shown as a chip, and is added as
`pending` with `expectedDelivery` = hold end (App promotes it when that
passes). Outgoing entries match a portfolio item by `assetid` first
(`utils/tradeMatch.js`, Steam import and Trades both store it); only without
an id match is there a small button on the card's label line (`pages/trades/MatchMenu.jsx`, a popover,
so the card never grows): the first same-name item (no-assetid ones first) is picked, near names and
search are the user's pick. The page has no title row; a "Recent activity"
column (`pages/trades/RecentPanel.jsx`, newest 12 of what was added or sold on
this page or by `useCsfloatAutoSync`, both tabs in one list; the log is
`utils/recentActivity.js`, localStorage, sessionStorage in the demo, merged with
portfolio items marked `addedVia` / `soldVia` or added from a trade, so other
browsers and older auto-adds show too) sits
beside the cards in the same frame + inset as they have: picture with a
wear chip, then three lines that never wrap (name, cut with … if too long;
price, market logo and a ⚡ for automatic ones; float and time). The right edge
has a sold row's profit and ROI, or a blue arrow (`ADDED_COLOR`) + "Added";
nothing else is coloured. Cards (`TradeCard` in `pages/trades/cardParts.jsx`) lie
on their side as Portfolio's do, but on phones too: only the picture with its chips
and stickers on the left, everything else on the right. At most three to a row, one on phones
(`.trade-grid` / `.trade-card` in `index.css`; the page is wider than the others for that, 1760px).
Incoming and outgoing cards have the same rows and height: under name and float a label line ("Cost", or
"Sold for" with the item's cost and the profit after fee), the soft price field ("⚡ CSFloat" in it when
filled in from the CSFloat trade, else the converted amount), then the market as small logo
buttons (`components/MarketPills.jsx`: CSFloat, Youpin, Buff163 and a ⋯ menu with every other market)
with a note icon (`PriceRow joined`), and the action beside it, or under it below 385px card width (`.trade-actions`). `.trade-wide` text (the time)
shows from 330px card width.
The action (Add / Mark sold, `ActionButton`) is faint until the card is ready, then
the lighter grey `theme.soft` (white is too much contrast in a grid). The
toolbar is a compact search and a small segmented sort, as on Portfolio and
Snipes. Added cards fly their picture to Portfolio in the navigation
(`data-fly-target="nav-portfolio"` on the sidebar and tab bar icons, which
bump on landing), sold cards into their Recent activity row
(`hooks/useFlyTo.js`).
Adding, selling and dismissing all offer Undo: `dismissWithUndo` in
`useSteamSync.js` takes the trade off the list at once but tells the server first
when the toast is gone (`onGone` in `feedback.jsx`) or the tab closes.

**Snipes**: `GET /api/snipes` (logged-in only) rescans server-fetched sources
(DMarket) when the last scan is older than 90s, guarded by a Redis lock.
A CSFloat listings push does the same DMarket fetch when it is due, inside
the push's own round (one deal-list write), so DMarket keeps being scanned
while nobody has the page open. The page polls with
`?since=<meta.updatedAt>` and gets `{ unchanged: true }` without the deal list
when nothing changed (the deal list is several hundred KB; see Redis budget).
Only extensions paired to `SNIPES_FEEDER_STEAM_IDS` (default `ADMIN_STEAM_IDS`)
may push Snipes data; other pushes are answered `{ skipped: true }` and write
nothing. The trades push answers `snipesFeeder` (`snipes/feeder.js`), and only an
extension that got `true` fetches listings and lookups for Snipes at all. `?demo=1` with any other query param gets 400 (CDN cache busting).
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
its cheapest listing of the same item (never CSFloat's appraisal), excluding
the listing being priced (`snipes/csfloat-lowest.js`). The server can't look
it up, so each listings push answers with up to 2 `csfloatLookups` (items with
no known price, ranked by appraisal or YouPin/Buff price over the buy price);
the extension (`lib/snipelookups.js`) fetches each one's 3 cheapest listings and POSTs `{ market: 'csfloat', lowest: [{ name, rows }] }`. Results
are cached 24 h (an item seen again in a feed is looked up anew once its
entry is an hour old, in case the cheapest sold), the listings that waited on them are priced again, and a
cheaper listing in the feed updates the cache straight away. DMarket is a sell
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
from CSFloat's feed (`item.scm.price`, kept on the `csfl:` lookup entry),
else SteamDT's `STEAM` platform row. It is only an optional sell market on
the page to compare with (off by default, fee
`1 - 1/1.15`, Steam funds can't be cashed out), but the server never makes a
deal from it (`SELL_MARKETS` in `scan.js` leaves it out) and skips Dopplers.

The page is two panels without lines: the deal list (column labels on the
frame, rows on the inset, each a faint tile (`theme.row`); wear on the second
line; prices with only the market's logo before them) and the filters. "Hide
filters" slides the filter panel away (`.snipe-filters` in `index.css`): beside
the list from `xl` (remembered in `skinroi-snipes-filters-open`), above it and
closed at first on smaller screens. Buy on / Sell on are two dropdowns side by
side (`components/MarketMenu.jsx`), never a button per market.

Deals can be hidden and opened ones say "Seen" (`utils/snipeMarks.js`,
localStorage, per deal and price, 48 h), so a hidden deal comes back when its
price changes.

**Liquidity prefilter** (`snipes/liquidity.js`): Snipes only keeps very
liquid items (Ludvig's Pricempire habit: liquidity >75 %, no cases, capsules,
stickers, souvenirs or Well-Worn, ROI >5 %). Before any listing is priced,
Souvenir, Well-Worn and Battle-Scarred skins, stickers/graffiti/patches/music
kits/charms, containers (cases, capsules, packages, keys, pins: any name
without " | " that isn't a ★ item) and items with a Steam daily volume under
10 (from CSFloat's feed) are dropped, so they never cost a SteamDT batch slot
or a CSFloat lookup. After pricing, an item must score at least 75 on the
page's 0–100 liquidity score (`liquidityScore` in `src/shared/liquidity.js`,
used by both the page and the server), or it is dropped and
never looked up; items with no liquidity data are dropped too. An item that
scores under the bar (with real listing counts) is remembered 24 h
(`skinroi:snipes:illiq:{key}`, stores the score so a lower env bar lets it
back in) and skips SteamDT and CSFloat until then. The page's
"Min liquidity" defaults to 40, so the server's bar decides (lower
`SNIPES_MIN_LIQUIDITY` to see more). CSFloat lookups also skip items with
under 20 YouPin/Buff163 listings and items that can't sell above their buy
price. Tune with `SNIPES_MIN_LIQUIDITY`, `SNIPES_SKIP_WEARS` (comma list),
`SNIPES_KEEP_SOUVENIRS=1` and `SNIPES_MIN_STEAM_VOLUME`.
SteamDT batch calls are 75 s apart (a connection that fails outright is retried
once after 2 s, then paused 5 min; `fetchJson` names the cause instead of
Node's bare "fetch failed"); an answer like 当前接口请求已达到上限
(limit reached) or 429 pauses SteamDT 5 min, doubling to 60 min; names SteamDT
has no price for are cached 6 h.

**CSFloat rate limit**: CSFloat publishes no numbers; community notes put
`/v1/listings` at about 5 requests a minute (it sends `X-RateLimit-*`
headers). Every extension call to it goes through `extension/src/lib/csfloat.js`:
one queue, 18 s apart (at most 3 a minute, leaving room for the user's own
csfloat.com browsing), and after a 429 every CSFloat call pauses
until `Retry-After`/`X-RateLimit-Reset`, else 10 min doubling to 60 min. Per
5-min poll that is at most 1 feed + 2 lookups + 3 sell-price calls. CSFloat
inspect (`api.csfloat.com`, `lib/inspect.js`) only looks at items from trades
since pairing, at most 5 per poll, and caches failures for 24 h. Never add a
CSFloat call that bypasses `csfloatFetch` (in `worker/`: `gate.fetch`, same
rules, state in `worker/.state/`; it skips its round while the user's Chrome
is open so the two don't double up).

**CSFloat Watch** (owner only, in the sidebar's private group / phone tab bar,
`src/pages/WatchPage.jsx`): `npm run watch` in `worker/` (`src/watch.js`,
wired up in `watch-main.js`) runs on the owner's PC with a second CSFloat
account (own profile `.profile-watch`, own gate state, 15 s gap, spread out
after the `X-RateLimit` headers). Every 20 s it reads the newest listings with
the page's filters and alerts when one is ≥ 5 % under Buff163, ≥ 5 % under the
next cheapest CSFloat listing in its float range (`floatRange`) or ≤ 3 % over the top buy order
(`GET /api/v1/listings/{id}/buy-orders`, undocumented). The alert goes out the
moment a rule hits; what is known later (the buy order) is edited in; until then the DM shows the last
one read for that item and float range with its age (kept 48 h, never triggers the rule). CSFloat
counts each endpoint by itself, so each has its own gate: `/listings` about 200 an
hour (the feed), `/listings/{id}/similar` (next lowest) and `.../buy-orders` 20 a minute
each, `/listings/{id}` 50000 (a listing that waited must still say `state: 'listed'`;
buy-orders answers 200 for sold ones too). When similar has no copy in the float
range that rule is skipped: only the feed may use `/listings`. Rules and defaults are
in `src/shared/listingWatch.js` (`minLiquidity`, 0 = any: items under the
score, or without one, get no alert and no CSFloat lookup), profit after fees in `utils/watchProfit.js`.
Alerts go out as Discord DMs from the owner's own bot (`worker/src/discord.js`;
later lookups edit the message). The message shows a SkinROI item card (Dark), drawn by
`worker/src/card.js` in a headless browser of its own (HTML → PNG, about 0.2 s, colours from
`CARD_COLORS`). It imitates `itemCardParts.jsx`, so a new chip or line there goes in the card
too. A message waits at most 1.5 s for its card, then goes out as text and gets the card
edited in; a card that fails leaves the text message. `/api/snipes?watch=1`
(`api/_lib/snipes/watch.js`, admin only, 404 for others) gives the program
Buff163 / YouPin prices from the Snipes caches (at most every 75 s) and stores
settings, the last 100 alerts and status. Every rate limit (429 or quota used
up, `onLimit` in `gate.js`) is reported at once and kept in
`skinroi:watch:limits:*`; `useWatchLimits` (App.js, one small read per 5 min,
owner only) shows a toast and a dot on the page's nav item, and the page lists
them. `npm run watch:autostart` puts a launcher in Windows' Startup folder that
runs `watch-loop.cmd` (restarts after a crash; a second copy stops itself).
Every alert has a score 0-100 (`alertScore` in `utils/watchProfit.js`: ROI after fees
50, liquidity 30, price trend 20), in the DM's first line at once; the trend
(`GET /api/v1/history/{name}/graph`, 500 calls a day, kept 24 h per item) is edited in.
How alerts turned out: `worker/src/followup.js` asks about each one for a week
(`state`, `sold_at`), reads the watch account's own `/me/trades` after one has sold
(`contract_id` = listing id) and sends the records with the 5 min status to
`skinroi:watch:day:*`. `GET ?watch=1&results={days}` adds buys from the main
account's CSFloat trades; the page also matches portfolio items by name + float
(`utils/watchResults.js`). The page's Results tab shows how fast alerts sell per score / rule,
its Daily tab a day's profit, buys, inventory value and best missed (`pages/watch/`).
Follow-up and trend calls run beside the lookups and must never make the feed or a DM late.

**Sell prices on Portfolio**: each unsold item shows the lowest YouPin and
CSFloat listing (YouPin at most 1 hour old, CSFloat at most 50 h). On cards it is one button laid out like
the cost row: "Sell price", the price on the market of the two that pays more, its
name and "+$50 profit" after its fee; a click
lists every market with a price, best after fees first: YouPin / CSFloat plus,
with `CSMARKETAPI_KEY`, the Compare markets rows fetched when the card opens
(`hooks/useMarketRows.js`, 30 min in memory; each new item costs credits).
Steam is listed last and never "best".
The list view (`ListRow` in `ItemGrid.jsx`) shows the same facts as the cards and
reuses their parts (`SellPriceRow`, `SellForm`, `StickerRow`, `PhaseChip`, `HoldChip`):
anything added to a card goes in the row too. Below `lg` its columns fold in
under the name.
Cards show the name on two lines that never wrap, weapon small over skin
(`splitSkinName` in `src/shared/skinName.js`), so the float row sits at the same
height on every card, and the paint seed as "#123" on the right of the float line. YouPin comes from SteamDT on the server (`loadSteamDtRows` in
`snipes/reference.js`, same 30 min cache and 1-call-a-minute gate as Snipes),
added on each site `GET /api/items?sellPrices=1`; never use the user's own
YouPin session. CSFloat is fetched by the extension (`lib/sellprices.js`):
`api/v1/listings?market_hash_name=…&sort_by=lowest_price`, at most 3 calls per
poll, POSTed to the same URL. Each CSFloat price is cached 48 h
(`SELL_PRICES_REFRESH_AFTER_MS`); new items have no price and go first. The
site hides YouPin prices older than 1 hour and CSFloat prices older than 50 h
(`maxAgeMs` in `SELL_PRICE_MARKETS`). Prices are keyed per Doppler phase (`src/shared/dopplerPhase.js`, used by
both `api/_lib/doppler-phase.js` and `src/utils/sellPrices.js`): phase from the item name ("Doppler
Phase 2") or its paint index; CSFloat filters by `paint_index`. When the
phase is unknown (or CSFloat has nothing for it), and always for YouPin
(SteamDT has no per-phase prices), the price is the lowest of any phase,
flagged `anyPhase` and shown with a `*`; no "best" dot then.

**CSMarketAPI markets in Snipes** (`api/_lib/snipes/csmarket.js`, key in
`CSMARKETAPI_KEY` or `CSMARKET_API_KEY`): Skinport, Market.CSGO, Waxpeer and
White.market (`CSMARKETAPI_SNIPES_MARKETS`, their codes) are extra buy and sell
markets, like DMarket's aggregated prices: a sell price for every deal and an
item deal when buying at their lowest ask pays. 1 credit per market per item
and no bulk call, so each push/scan looks up at most
`CSMARKETAPI_SNIPES_PER_ROUND` (default 4) uncached (then stale) items, the ones whose
cheapest listing is closest under what they sell for, keeps them 24 h (fresh 1 h)
(`skinroi:snipes:csm:{name}`) and stops at `CSMARKETAPI_SNIPES_DAILY_CREDITS`
(default 480 of the day's 640). Dopplers are skipped. Page filters v6 add
them as buy markets (`CSMARKET_MARKETS` in `src/utils/snipes.js`); fees in
`platformFees.js` (Market.CSGO 5 %, Waxpeer 6 %, White.market 5 %,
Buff.market and LIS-SKINS 1 %, editable in Settings). Icons in `src/assets/platforms/` (CSMarketAPI's icon set; Waxpeer's
and LIS-SKINS' are their favicons).

**Compare markets** (Portfolio card / list ⋯ menu, shown when the server has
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

**Stickers and charms on cards**: Trades and Portfolio cards show the
actual sticker / charm images (`components/StickerRow.jsx`); hovering or
tapping one opens a preview (big image, name, tournament, scrape) in
`components/HoverCard.jsx`. Stickers from
the extension (CSFloat inspect) carry `stickerId` = def_index; their images
come from `public/stickers/s{id % 32}.json` and `k.json` (charms), written by
`npm run stickers:update` (`scripts/fetch-stickers.js`, ByMykel/CSGO-API) and
loaded lazily per shard (`utils/stickers.js`). Steam import reads stickers
from the description HTML (`sticker_info` / `keychain_info`) with their
image URLs.

**Fees**: `utils/platformFees.js` holds seller fees only (buying is free, so
the Add page shows no fee); `SELL_PLATFORMS` in `utils/platforms.js` adds the
fee label for sell pickers; `PLATFORMS` lists every market the site handles (logos
and names from `PLATFORM_CONFIG`). CS.MONEY is 3% above $1000 and SkinBaron 2% on
expensive items (pass the sale price).

**Inventory value** (`components/PortfolioHero.jsx`): the headline and the
one line are market value after fees (value history + today's snapshot; days without one are
left out). Until two days have a value the line is what the held items cost, labelled "Cost".

**Listed for sale and storage units** (`utils/listing.js`): an item's ⋯ menu sets
`listed: { platform, price, at }` (chip with the price, amber when that market's
lowest listing is under it, `undercutBy`; the sell form starts on it) and
`inStorage`. Both are Status filters, and `withoutHeldNotes` drops them when the
item is sold or swapped.

**Swaps** (`utils/swaps.js`, `pages/trades/SwapCard.jsx`): incoming and outgoing
entries of one Steam offer without CSFloat prices are one card on Trades' Swaps
tab. What the given skins cost, plus or minus cash, is split over the ones
received; the given ones are closed at cost with `swap: true`, so a plain swap
gives no profit and is left out of sales figures (`isPlainSwap`). Each received skin has
an optional Value field: with every value typed the card shows the profit (`swapProfit`), the values
become the new costs and the given skins are closed with that profit or loss.

**Price check** (`utils/priceCheck.js`, `components/PriceCheck.jsx`): only on the
click on Add / Mark sold, a price far from the known one asks "Is this right?".
The reference is the sell price or an own earlier copy, else
`GET /api/items?sellPrices=1&ref={name}` (cached SteamDT row only, never a fetch).

**Spreadsheet export** (Settings, `utils/exportSheet.js`): an .xlsx with Summary,
Holding, Sold and Transactions sheets for Google Sheets / Excel. Real numbers and dates,
so it reads right in every locale; totals are formulas that follow the filters.
`utils/xlsx.js` is our own small file writer (no package), loaded on the click. It can't be
imported back; that is what the CSV is for. Text is always written as text cells, never
as formulas.

**Period to export** (`utils/exportPeriod.js`): Settings picks a period for both exports.
Sold items and transactions count on their sale day, held ones on the purchase day.
`onExportCSV()` without arguments always exports everything.

**CSV** (`exportCSV.js`, `importCSV.js`): the last column holds the whole item as
JSON, so an export imports back without loss; items already there are skipped.

**Settings sync** (`hooks/useSettingsSync.js`, `api/_lib/settings.js`): settings
and currency come with `GET /api/items` and are saved with
`POST /api/items?settings=1`, 1.5 s after a change. The account's win over the
browser's. Theme and Hide amounts stay per browser. A new synced setting needs a
line in `SYNCED` and in `cleanSettings`.

**Portfolio Overview** (`components/OverviewFigures.jsx`, numbers from
`periodOverview` in `utils/portfolioStats.js`): only Profit, ROI, Bought and
Sold (plus Balance, below), no descriptive lines. Profit is one bar per step of the period (max 30
steps, a day each up to 30d), ROI the running return ending at the headline
number, Bought / Sold two bars on one scale. Hovering a chart shows that step's
number and date in the headline.

**Balance** (`utils/balance.js`): deposits after fee plus sales, minus purchases
and withdrawals, over all markets. It is a fifth row in Overview (a line through
the period) only for users with a deposit or withdrawal or who have set it
(`hasBalance`). "Set balance" on the Deposit and Withdrawal pages
(`components/BalancePanel.jsx`) stores the difference as the synced setting
`balanceAdjust`, so later trades keep moving it. A swap counts only its cash. The
demo can't set one.

**Portfolio value history**: Portfolio works out today's market value (best
fresh YouPin/CSFloat price after fees per held item, cost for unpriced ones,
`utils/portfolioValue.js`) and `useValueHistory` posts it to
`/api/items?history=1` (`api/_lib/value-history.js`) the first time each day,
then at most every 6 h if it moved. Analytics draws the market value alone
(7 / 30 / 90 days or all time; the demo makes snapshots up with
`buildDemoValueHistory`).

**Delete account** (Settings → Account, `components/DeleteAccountDialog.jsx`, type
DELETE to confirm): `DELETE /api/auth/me` (`api/_lib/delete-account.js`) erases every
key of the account in one transaction. A new per-account key must be added to
`accountKeys` there; a test fails otherwise. `skinroi:sess-before:{steamId}` makes
sign-ins and pairing codes from before the deletion invalid, so another open browser
or the extension can't save old data back: requests that write skip the 10 min / 5 min
session and secret caches for that reason. `backup:latest:` copies go at once, the
daily ones after 30 days. The browser forgets everything but the theme
(`utils/deleteAccount.js`). Local `vercel dev` uses the production Redis, so never
try it there on an account that matters.

**Site Statistics and privacy**: an owner-only page (sidebar → "Site
statistics", `src/pages/AdminPage.jsx`, shown when `/api/auth/me` returns
`isAdmin`, i.e. the Steam ID is in `ADMIN_STEAM_IDS`, comma list) reads
`GET /api/auth/me?stats=1` (404 for everyone else). Counting is cookieless and
stores nothing in the browser: `src/utils/siteStats.js` POSTs
`/api/auth/me?track=1` once per page load (plus `demo` / `guest` events,
never on localhost, never for the admin), and `api/_lib/stats.js` keeps only
daily aggregates: a HyperLogLog of sha256(daily salt + IP + UA) for unique
visitors, a hash of counters (views, landing, demo, guest, logins, signups,
source, `cmp:{utm_campaign}`, country from `x-vercel-ip-country`, device)
and a HyperLogLog of signed-in Steam IDs (from `GET /api/auth/me`). Sign-ups
per source: `siteStats.js` remembers the page load's utm_source / utm_campaign /
referrer origin in memory and `steamLoginUrl()` passes them to
`/api/auth/steam?src=&cmp=&from=`, which keeps a label in the login-state
cookie (`{state}.{src}.{cmp}.{next}`); the callback adds `su:{source}` /
`suc:{campaign}` on a first sign-in. Vercel Web Analytics is loaded from
`/_vercel/insights/script.js` (same origin, no npm package: adding one hits
an old typescript peer conflict) once enabled in the Vercel dashboard. Logins and sign-ups are counted
in `auth/callback.js` (`skinroi:stats:users`, seeded once from existing
`skinroi:items:*` / `ext-info:*` keys). Writes only when
`VERCEL_ENV=production` (or `STATS_ENABLED=1`), a repeat view costs 2
commands, a new visitor of the day ~6; the summary is cached 10 min.
`/privacy` (and `/cookies`, rewrites in `vercel.json`) renders
`src/pages/PrivacyPage.jsx` on its own, outside the app; name and contact come
from `REACT_APP_LEGAL_NAME` / `REACT_APP_CONTACT_EMAIL` (`src/utils/legal.js`).
Fonts are bundled with `@fontsource` (no Google Fonts request). If you add a
cookie, a tracker or a service that sees user data, update the policy too:
the "no cookie banner" promise depends on it.

Site Statistics also has the week before, the owner's notes on days
(`POST /api/auth/me?stats=1`) and how far accounts of the last 60 days get
(`readRetention`: paired, first item, back after a week; two sorted sets of
new accounts only). "Who has signed in" (`api/_lib/accounts.js`,
`GET /api/auth/me?stats=1&accounts=1`, same admin check) lists every account with
a Steam profile link, visits (30 min apart), extension, opened pages
(`trackPageOpened` → `POST /api/auth/me?opened=1`) and counts from what it has
saved. Counts only, never item names, prices or the extension secret; the privacy
policy lists exactly what is shown, so update it with any new field.

**Forum Post** (owner-only, sidebar → "Forum Post", same `isAdmin`
gate as Site Statistics): `src/pages/ForumPostPage.jsx` turns held items into
a Steam CS2 trading forum post (`src/utils/forumPost.js`: short titles like
"🔥 Butterfly EMERALD + Karambit RUBY 💎 $20K INV", six styles behind the
shuffle button, each with its own emotes from the `titles` icon list; BBCode body with a directory
tree, sections knives / gloves / skins). Copies with the same name, wear,
Doppler phase and stickers are grouped ("2x"), stickers are named
("(4x Hellraisers (Holo) Katowice 2015)"), no paint seed; the trade offer link
(localStorage, `cleanTradeUrl`) is the first and last line; items under a $ limit (default 5, listing
price else cost) left out. Icons are the owner's: emoji per category and
Steam emoticons per name rule (`Gamma Doppler Emerald = :emeraldgem:`).
Rows are measured (`textEm`) against Steam's column, since a wrapped row falls
back to the left edge: one that is too long puts stickers and charm on their
own rows under the item, or is shortened to one row (`longRows`: `below` /
`short`, picked on the page).
Without the optional [code] box the tree indent uses no-break spaces, since
Steam squashes spaces and emoticons don't render in [code]. Read-only,
settings in localStorage. The preview (`components/ForumPreview.jsx`,
`utils/bbcode.js`) is drawn from the same BBCode, and single skins can be left out
(`excluded`). Items come from the public Steam inventory by
default (`?steamInventory=1`, float, stickers and Doppler phase from the icon;
cost from the portfolio by assetid or name), or from the portfolio with
phases filled in from the inventory. The inventory is read again every 5 min
while the page is visible, on coming back to the tab and with Refresh; copies
marked sold (by assetid) are left out, and the page says what changed since the
post was last copied. "Copy post & open forum" copies the body and opens the trading forum; the
owner pastes and posts. No extension part (removed in 0.7.1).

**Item persistence**: Logged-in users → `GET/POST /api/items` backed by Redis.
Saves carry `baseVersion`; the server bumps `skinroi:items-ver:{steamId}` on
each save and answers 409 when another tab saved in between, so the stale tab
reloads instead of overwriting (`useItems`, chip in `SaveStatusChip`). A failed
save retries 5 s doubling to 60 s and shows "Not saved". The sidebar's data
status dot (`utils/freshness.js`) sums up extension, sync, sell prices and saving.
Its popover (`components/DataStatus.jsx`) and the currency converter's
(`CurrencyConverter.jsx`) use the panel shape (`Panel.jsx`: frame + inset) with a
border and shadow because they float.
Guest users → `localStorage` key `cs2-trading-items`. Demo mode → nothing is
saved anywhere (see below).

**Landing, demo and guest**: logged-out visitors get `LandingPage` (screenshots
in `public/landing/`). "Try the demo" sets `sessionStorage['skinroi-demo']`;
`useItems(steamId, { demo })` then loads `utils/demoPortfolio.js` (sold history only:
the Holding tab starts empty and links to Import Inventory, whose demo rows
are the held demo skins plus Rubys / Emeralds, the first seven picked and priced, then "Go to
Portfolio"; four carry the outgoing demo trades' asset ids) and never
writes to localStorage or `/api/items` (production Redis is shared with local
dev). The demo is all local data and shows instantly (no skeletons):
`useSteamSync({ demo })` serves example incoming/outgoing trades
(`utils/demoTrades.js`, outgoing ones match held demo items) and never calls
the API, Portfolio gets made-up sell prices (`buildDemoSellPrices`), and every
demo item's image is built in (`utils/demoImages.js`, copied from items.json;
add a line there when adding a demo item). Logged-out Snipes starts with example
deals (`utils/demoSnipes.js`, labelled "Example deals") and swaps them for
`GET /api/snipes?demo=1` once that has any: deals first seen 15+ min ago,
without buy links, CDN-cached 60 s, never rescans (`api/_lib/snipes/demo.js`).
The examples stay until some of those pass `DEMO_SNIPE_FILTERS` (every buy
market, every sell market but Steam).
The demo opens with its own tour (`components/DemoGuide.jsx`, steps and texts in `utils/demoGuide.js`):
a small box that points at Import Inventory, the Add button, Portfolio, Trades (both tabs), Snipes and
Analytics, found by `data-guide` / `data-nav-target`. It follows what the visitor does (importing and
opening a page move it on), never blocks the page, and is off for the tab once closed (`skinroi-demo-guide-done`;
"Show tour" in the demo strip brings it back). Scripts that film or photograph the demo set that key.
Under the animation (below), the landing page has a guided tour (chapters Import, Trades, Portfolio, Sold,
Analytics, Snipes beside a screenshot that changes every 7 s). Its screenshots
(`public/landing/{import,snipes,portfolio,sold,trades,analytics}.webp`, `-light` for
Light) are taken from the demo with
`npm run landing:shots` (and `SHOTS_THEME=light`; `-phone` files are the same pages at phone size, used under 640 px) (`scripts/landing-screenshots.js`, Playwright, needs
`npm start` running and access to Steam's image CDN). At the top, right under the headline,
`components/flow/FlowAnimation.jsx` shows the way from Steam sign-in to a sold skin, Analytics and the spreadsheet export
as a 32 s loop: the app's own card parts moved by `flow/timeline.jsx` (one Web
Animation per part, all as long as the film), so it follows the theme; a wide and a
phone layout, paused off screen, no autoplay with reduced motion. A change to the
cards shows there by itself. `npm run landing:video` films it to an MP4. "Continue without an account" is guest mode
(`localStorage['cs2-auth-dismissed']`).

**Onboarding + Steam import**: `OnboardingChecklist` on Portfolio (connect the
extension, first item) for signed-in users until done or closed
(`skinroi-onboarding-done-{steamId}`). Every link to the extension uses
`EXTENSION_PAGE_URL` (`utils/extension.js`, its Chrome Web Store page). "Import Inventory" (`pages/ImportPage.jsx`, opened from the Add page and
the checklist, and listed under the four pages in the sidebar for new users until their first
import or "Hide from menu", `skinroi-import-done-{steamId}`; its red dot only
shows while Steam has copies not in the portfolio and not dismissed
(`countUnhandled`, `hooks/useImportBadge.js`, one inventory read per page load); the demo shows example rows from
`buildDemoInventory` in `utils/inventoryImport.js`; the Add page also shows a
red "Import your Steam inventory" notice until then, `utils/steamImport.js`,
and imports set `addedVia: 'steam-import'`; Dismiss hides picked Steam items
from the list by assetid, per account in this browser, `hooks/useImportDismissed.js`,
also left out of Update Inventory's "Import N new") reads
`GET /api/inventory/state?steamInventory=1`: Steam's public
inventory endpoint (inventory must be public), marketable items only, cached
10 min per user (`api/_lib/steam-inventory.js`). Steam answers Vercel's
shared IPs with 429 most of the time, so the extension also POSTs the ctx 2
inventory it reads each poll (`{ inventory: { pages, complete } }` to
`/api/extension/trades`, slimmed by `slimInventoryPage`, only when the asset
ids changed or hourly) into `skinroi:steaminv-ext:{steamId}` (7 d): used first
while under 15 min old, else as the fallback when Steam refuses (Update
inventory then says how old the copy is and counts "bought in the last 8 days"
from its `fetchedAt`, so nothing bought since looks gone; a read cut short
never replaces a whole copy). The extension's content script
(`extension/src/content/present.js`, only on SkinROI's own pages, from 0.8.2)
puts its version on `<html data-skinroi-extension>`; `utils/extension.js` reads
it, so Update Inventory can say that the extension is missing in this browser
and link to it (never on phones). Without it an old copy isn't used there.
"Update Inventory" (`pages/UpdateInventoryPage.jsx` + `GoneFromSteam.jsx`,
opened by the small button of that name in Portfolio's toolbar, not in the
menu) reads the same inventory (`hooks/useSteamInventory.js`, shared with
Import) and lists held items with no copy left in it
(`planMissing` in `utils/inventorySync.js`: assetid, else same name + float,
else same name with the closest float (assetids change when trade protection
ends, typed floats have 4 decimals), so only a shortfall of copies counts;
each copy claimed once; items bought in the last 8 days or pending
are skipped since Steam hides trade-protected items; nothing is listed when
the inventory had more than 3 pages, `complete` in the API answer). Mark sold
takes the picked items with a price (`soldVia: 'steam-sync'`), Remove all picked, with one Undo (`resolveMissing` in App.js). "In storage unit" keeps
picked items and leaves them out of the list (`inStorage`; `syncDismissed` is the
older mark). An item that left in a trade still waiting on Trades says "Traded",
has its CSFloat price filled in, and the trade is cleared with it. Its header links to
Import when Steam has untracked items.
`useInventoryDetails` (App.js) uses the same request to fill in float, paint
seed, Doppler phase and stickers on unsold items that lack them (by assetid,
or by name only when exactly one item and one free copy share it; never
overwrites), at most every 6 h per account (`utils/inventoryDetails.js`).

**Doppler phase**: Steam names every phase alike, but each has its own icon.
`api/_lib/doppler-icons.js` (written by `npm run items:update` from
ByMykel's `skins_not_grouped.json`) maps icon → paint index;
`paintIndexFromIcon` sets `paintIndex` on Steam inventory rows and on trades
the extension pushes (and on older pending entries in the state response).
`GET /api/items` does the same for saved items with an assetid but no phase
(`withPortfolioPhase`). Item pictures show the phase bottom right in its own
colours (`components/PhaseChip.jsx`, `DOPPLER_PHASE_COLORS` in `themes.js`). Manually added items carry the items.json
picture, which is one arbitrary phase, so the phase is never read from a
stored item's `iconUrl` on the site.

**Rarity and float range** (`utils/skinFacts.js`, rules in `src/shared/skinFacts.js`): `public/skins.json` (18 KB
zipped, written by `npm run items:update` through `scripts/build-skin-facts.js`)
has one row per skin: rarity tier and lowest / highest float. `RarityLine` is a
2px line under the picture in the tier's colour, the only coloured line on a card (a sold one shows its profit as the figure) (`RARITY_COLORS`, knives and gloves gold) and
`FloatBar` shows where the float sits from FN to BS, the copy's own wear coloured by how good
the float is for it (`floatStep` / `floatColor`: green for 0.15-0.18 in FT, then a step per 0.03 over
amber to red, the same shares in the other wears; the Discord card has it too); both are in the shared card
parts, so Portfolio, Trades and Import have them, and in Portfolio's list view.

**Item detail view** (`components/ItemDetailModal.jsx`): a click on an item's
picture or name on Portfolio opens it large, with float, stickers by name, sell
prices after fee and every copy of that skin the user has had
(`utils/itemHistory.js`). ← → step through the list as filtered. It reads only
prices already loaded: Compare markets costs credits, so it stays its own button.
Dialogs share their keyboard handling in `hooks/useDialog.js`.

**Monthly recap image** (Analytics → Share a month, `MonthRecapModal.jsx`):
numbers from `utils/monthRecap.js` (counted like Overview), drawn on a canvas by
`utils/recapImage.js`; Share / Copy / Download, amounts can be left out. Steam's
image CDN sends no CORS header, so the canvas loads pictures through our own
`/steam-image/…` rewrite in `vercel.json`; `npm start` has no rewrite, so the
picture is missing there.

**Daily Recap** (owner-only, "Only you" → Daily Recap, `/daily-recap`,
`pages/DailyRecapPage.jsx`): a day's trading as a picture to post on X, wide (16:9)
or tall (4:5). Numbers and the post text are in `utils/dayRecap.js` (skins only: no
deposit fees, no plain swaps), the drawing in `utils/dayRecapImage.js` (helpers and
colours shared with the monthly recap, the page's own typeface, always Dark). The
button copies the picture and opens X with the text filled in; the owner pastes and
posts. `hooks/useCanvasActions.js` has Copy / Download / Share for both recaps.
Pictures need `/steam-image` too, so they are missing under `npm start`.

**Public Collection** (account menu, `pages/CollectionPage.jsx`): the user picks
held items to show at `/u/{name}` (`pages/PublicCollectionPage.jsx`, rendered
outside the app in `index.js` like /privacy; `X-Robots-Tag: noindex`). Off until
Publish; new purchases never appear by themselves and sold ones drop out.
`api/_lib/collection.js`: `GET/POST /api/items?collection=1` for the owner,
`GET /api/items?publicCollection={name}` for visitors (CDN 60 s, Redis 5 min, no
other query params). `publicItem` lists every field that may leave the server:
never add prices, dates, markets, notes, asset ids or the Steam ID there. Name
rules are in `src/shared/collectionName.js`; a name stays its owner's while the
page is off. `ShowcaseCard` draws the items in both places. Discord and other apps that
preview links get a small page with title, text and the first picked skin's picture
instead (`handleCollectionPreview`; `vercel.json` picks them out by user agent).

**Public skin pages** (`api/_lib/skin-pages/`, made for Google): `/skins`, `/skins/{weapon}`
and `/skins/{skin}` are finished HTML from `/api/items?skinPage=` (rewrites in `vercel.json`),
not React; look and the only script are in `public/skin-pages/` (copies of the site's
surface colours, so change them with the themes). `/sitemap.xml` lists them all.
The skins are in `catalog.js`, written by `npm run items:update`
(`scripts/build-skin-pages.js`, stops if two pages would share an address).
Prices are public there, so only sources that hand them out for other sites may be
used: Skinport's public API and White.market's partner export. Never CSFloat, YouPin,
Buff163, SteamDT or CSMarketAPI. Each is one file for all items, fetched at most every 6 h (30 min
when one failed; its old prices stay 48 h) and served as `?skinPrices=1`, which the
CDN keeps and the pages read; Redis (`skinroi:skinprices`) is only read when the CDN
has none. Pages stay 12 h in the CDN, so crawlers cost no Redis. A market without
prices gets no column. `npm start` has no rewrites: use `vercel dev`.

**Fade % and blue %** (`src/shared/patternPercent.js`): Fade, Amber Fade and
Acid Fade get a fade % computed from the paint seed (80-100 %, the open-source
calculation CSFloat and Skinport use; Buff163 measures pictures and can
differ). Case Hardened and Heat Treated get a blue % from `blueTable.js` (90 KB,
written by `npm run patterns:update`; the site loads it only when a blue item is
on screen, `hooks/useBlueTable.js`). The number is the playside (AK-47: the top),
the other side is on hover. Gloves have no known percentage. `PatternChip` shows
it wherever `PhaseChip` shows a Doppler phase, so add both together; stacks show
none (every copy has its own seed). Also in the watch's Discord messages, the
forum post, the "Which item?" picker on Trades and the extension popup
(`pattern` in `api/_lib/trade-status.js`). Items without a seed get it from the
Steam inventory or CSFloat history backfill (`lacksPattern`).

## Development

Install Vercel CLI once (needed for `vercel dev` to serve `api/` functions):

```bash
npm i -g vercel
vercel link                 # first time only — connect to the Vercel project
vercel env pull .env.local  # pulls SESSION_SECRET, UPSTASH_REDIS_*, etc.
```

Then:

```bash
npm install
vercel dev                  # serves CRA frontend + api/ functions on :3000
npm run items:update        # refresh public/items.json from ByMykel/CSGO-API
```

Load the extension for development (users get it from the Chrome Web Store;
turn that one off meanwhile): open `chrome://extensions`, enable Developer mode, click
**Load unpacked**, and select the `extension/` directory. Open the popup and
use its settings (gear icon, For developers) to set the SkinROI address to `http://localhost:3000` during
development.

## Common Operations

**Pair the extension with your account:**

1. Sign in on the site via Steam
2. Open the account menu (your avatar) → **Install the extension** and follow the steps

**Reset the pending list** (wipes tombstones + processed-trade dedup):

```
POST /api/inventory/reset?confirm=yes
```

**Daily backup**: a Vercel cron (`vercel.json`, 03:17 UTC) calls
`/api/items?backup=1` (`api/_lib/backup.js`), which copies every
`skinroi:items:*` (and `skinroi:valuehist:*`) to a second Upstash database:
`backup:{day}:…` kept 30 days and `backup:latest:…` (an empty list never
replaces a non-empty one). Needs `CRON_SECRET`, `BACKUP_REDIS_REST_URL`,
`BACKUP_REDIS_REST_TOKEN`; without them it does nothing. Restore locally:

```
npm run backup -- list [steamId]
npm run backup -- restore <steamId> <day|latest> --yes
```

**Store versions**: `npm run extension:zip` writes
`build-extension/skinroi-sync-{version}.zip` (Chrome Web Store) and
`skinroi-sync-firefox-{version}.zip` (Firefox Add-ons; same code, `firefoxManifest`
in `scripts/build-extension.js` makes the background an event page and declares the
data sent, so update that list when the extension sends something new): the
manifest without the localhost / Vercel addresses, which also hides the popup's
address setting. `npm run extension:images` draws the store pictures from the
landing screenshots and the real popup. Raise `version` in the manifest before
every upload; a new permission or host needs a reason in the store's Privacy tab.

**Revoke the extension** (frontend does this via the Disconnect button):

```
DELETE /api/extension/pair
```

**Update the skin autocomplete list:**

```bash
npm run items:update
```

## Redis Key Namespace

| Key                              | Contents                                          |
| -------------------------------- | ------------------------------------------------- |
| `skinroi:items:{steamId}`        | Portfolio item array                              |
| `skinroi:items-ver:{steamId}`    | Portfolio version, bumped on every save (409 guard) |
| `skinroi:sync:{steamId}:state`   | Pending list, tombstones, processed-trade dedup   |
| `skinroi:profile:{steamId}`      | Steam display name + avatar (refreshed after 24 h, 30 d TTL) |
| `skinroi:ext-pair:{code}`        | Short-lived pairing code (10 min TTL)             |
| `skinroi:ext-secret:{secret}`    | Reverse lookup: Bearer secret → steamId           |
| `skinroi:ext-info:{steamId}`     | Extension version, pairedAt, lastSeen             |
| `skinroi:ext-pair-claim:{code}`  | Single-use claim marker for a pairing code (10 min TTL) |
| `skinroi:openid-nonce:{hash}`    | Used Steam login responses (10 min TTL)           |
| `skinroi:app-login:{state}`      | Sign-in from the iPhone app waiting for its code (10 / 5 min TTL) |
| `skinroi:app-login-tries:{state}` | Wrong codes for it (10 min TTL)                  |
| `skinroi:sess-deny:{sid}`        | Logged-out sessions (TTL = rest of the 30 days)   |
| `skinroi:sess-before:{steamId}`  | Time an account was deleted; older sign-ins are refused (30 d TTL) |
| `skinroi:backup-forget`          | Deleted accounts whose `backup:latest:` copies are still to be removed (set) |
| `skinroi:sellprices:{steamId}`   | CSFloat sell prices for owned items (from extension) |
| `skinroi:valuehist:{steamId}`   | Daily portfolio cost + market value snapshots (max 730) |
| `skinroi:csfloat:trades:{steamId}` | Slim CSFloat trades for price prefill (5 min TTL) |
| `skinroi:csfloat:trades-fail:{steamId}` | /me/trades failed: don't retry (5 min, 15 after 429) |
| `skinroi:csfloat:trades-info:{steamId}` | When /me/trades last worked and how many trades (30 d TTL) |
| `skinroi:pub:{steamId}`          | Public Collection: name, picked item ids, on / off |
| `skinroi:pub-name:{name}`        | Public Collection name → steamId                  |
| `skinroi:pub-page:{name}`        | What visitors get, ready made (5 min TTL)         |
| `skinroi:skinprices`             | Prices for the public skin pages, gzipped (7 d TTL) |
| `skinroi:skinprices:lock`        | One fetch of those prices at a time (60 s TTL)    |
| `skinroi:settings:{steamId}`     | Settings page values that follow the account      |
| `skinroi:conn:{steamId}`         | Sealed marketplace API keys + status per provider |
| `skinroi:conn:csfloat-env-owner` | Steam ID behind the server's CSFLOAT_API_KEY (24h TTL) |
| `skinroi:steaminv:{steamId}`     | Public Steam inventory for import (10 min TTL)   |
| `skinroi:steaminv-ext:{steamId}` | Inventory as the extension read it (7 d TTL)    |
| `skinroi:stats:d:{day}`         | Daily site counters (hash, 400 d TTL)            |
| `skinroi:stats:uv:{day}` / `au:{day}` | Unique visitors / active users, HyperLogLog (100 d TTL) |
| `skinroi:stats:users`            | Every Steam ID that has signed in (sign-up count) |
| `skinroi:stats:joined` / `seen` | Accounts of the last 60 days by sign-up / last visit (sorted sets) |
| `skinroi:stats:acct:{steamId}`   | Visits, last visit and opened pages per account (hash, 180 d TTL) |
| `skinroi:stats:visit:{steamId}`  | A visit is under way (30 min TTL)                 |
| `skinroi:stats:portfolios`       | Item counts per account, by portfolio version (hash) |
| `skinroi:stats:accounts-cache`   | The owner's account list (10 min TTL)             |
| `skinroi:stats:notes`            | The owner's notes on days                         |
| `skinroi:stats:cache`            | Admin stats summary (10 min TTL)                 |
| `skinroi:snipes:deals`           | Current snipe candidates (24 h window, max 250)   |
| `skinroi:snipes:meta`            | Last scan time + per-source status                |
| `skinroi:snipes:lock`            | Scan lock (25s TTL)                               |
| `skinroi:snipes:ref:{name}`      | Cached CSPriceAPI row per item (5 min TTL)        |
| `skinroi:snipes:sdt:{name}`      | SteamDT YouPin/Buff163 row (fresh 30 min, kept 24 h) |
| `skinroi:snipes:steamdt:gate`    | SteamDT call gate (75s, longer after a limit answer) |
| `skinroi:snipes:steamdt:strikes` | SteamDT limit answers in a row (backoff)          |
| `skinroi:snipes:csfl:{key}`      | Cheapest CSFloat listings per item (24 h TTL, rechecked after 1 h) |
| `skinroi:snipes:illiq:{key}`     | Score of an item under the liquidity bar (24 h TTL) |
| `skinroi:snipes:csfwant`         | Items waiting for an extension CSFloat lookup     |
| `skinroi:snipes:dmp:{name}`      | DMarket lowest ask + best buy order (fresh 30 min, kept 24 h) |
| `skinroi:snipes:dmp:gate`        | DMarket price call gate (30 s, 5–15 min after an error) |
| `skinroi:watch:cfg:{steamId}`    | CSFloat Watch filters (written by the page)       |
| `skinroi:watch:log:{steamId}`    | CSFloat Watch alerts + status (written by worker, 7 d TTL) |
| `skinroi:watch:day:{steamId}:{day}` | That UTC day's CSFloat Watch alerts with their outcome (hash per listing, 45 d TTL) |
| `skinroi:watch:limits:{steamId}` | Last 20 times CSFloat rate limited the watch (30 d TTL) |
| `skinroi:csm:{name}`             | CSMarketAPI prices per item (Dopplers add the phase) for Compare markets (30 min TTL) |
| `skinroi:csm:credits:{day}`      | CSMarketAPI credits used today (2 d TTL)          |
| `skinroi:csm:pause`              | CSMarketAPI paused after a 429 (1 h TTL)          |
| `skinroi:snipes:csm:{name}`      | Skinport / Market.CSGO / Waxpeer / White.market refs for Snipes (fresh 1 h, kept 24 h) |

## Redis budget

Production Redis is Upstash's free plan, which caps commands and bandwidth.
Rules that keep us under it: poll only while the tab is visible (Snipes 30 s
with `?since=`, pending list 60 s, sell prices 5 min); never rewrite a key when
nothing changed (the trades push skips the state write, `touchLastSeen` writes
at most every 10 min); reuse values already read in the same request instead of
reading again; give every cache key a TTL. The Snipes deal list is the biggest
value: every read or write of it costs several hundred KB of bandwidth. The
free plan's 10 GB/month bandwidth (not commands or storage) is what ran out in
Nov 2026. So it is capped at 250 deals, null ref fields are dropped before
storing, and `readDeals` in `scan.js` reads the small meta key first and reuses
the warm instance's copy when `meta.updatedAt` matches. The extension polls every
5 min (`POLL_INTERVAL_MIN`, was 2) because each poll makes several pushes.

## Hard Project Rules

Never commit secrets. Always pass linting before committing or pushing. Run:

```bash
npx eslint src/ --max-warnings=0
```

Fix every error and warning before proceeding. CI treats warnings as errors
(`CI=true`), so a clean local lint means a clean Vercel build.

Never hardcode color hex strings in components. Use the exported constants
from `src/themes/themes.js` instead:

- `PROFIT_COLOR` — green (`#22c55e`), matches Tailwind `text-profit`
- `LOSS_COLOR`   — red (`#ef4444`), matches Tailwind `text-loss`
- `WARN_COLOR`   — amber (`#f59e0b`), matches Tailwind `text-warn`
- `theme.accentColor` — the active theme's selection colour as hex (use for inline `style={{ backgroundColor }}`)
- `theme.pickedColor` / `theme.pickedTick` — ring and tick on picked cards on Import / Update Inventory (a mid grey, full white was too much contrast in a grid)
- `theme.primary` — classes for the filled primary button; `theme.navActive` for a selected nav / segment
- `SAP_CHART_COLORS` — named chart palette (use for chart series, not UI chrome)

## Known Caveats & Gotchas

### 1. Tailwind JIT — never use dynamic theme class strings for colors
Dynamic template literals like `` className={`${theme.dot}`} `` are not reliably
picked up by the Tailwind JIT compiler; the CSS class may never be generated.

**Wrong:**
```jsx
<span className={`h-2 w-2 rounded-full ${theme.dot}`} />
```

**Right — use inline style with the hex value:**
```jsx
<span className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.dotColor }} />
```

This applies to any color-bearing theme token used dynamically (backgrounds,
borders, text). Static strings like `className="bg-blue-500"` are fine.

### 2. Theme system — two color fields per theme
Every theme in `src/themes/themes.js` has two representations of its accent color:

- `dot` — a Tailwind bg-class string (e.g. `"bg-amber-500"`). Only safe to use
  in static/predictable class positions where Tailwind will detect it at build time.
- `dotColor` — the raw hex string (e.g. `"#f59e0b"`). Use this for all dynamic
  or conditional color application via `style={{ backgroundColor: dotColor }}`.

When adding a new theme, always set both fields.

### 3. Deployment
The Vercel Hobby plan allows at most 12 serverless functions (every file under
`api/` outside `_lib/`). A 13th fails the deploy, so add new routes as methods
on an existing function instead of new files.

Pushing to `main` triggers an automatic Vercel production deploy — no manual
step required. To deploy manually:

```bash
vercel --prod
```

Error reporting: set `SENTRY_DSN` (API functions, wrapped with `withSentry`
from `api/_lib/sentry.js`) and `REACT_APP_SENTRY_DSN` (site, loaded in
`src/index.js`) to turn on Sentry; both are off without them. New route
files export `withSentry(handler)`.

Environment variables (Redis, session secret) live in the Vercel project
settings and are never committed. Pull them locally with `vercel env pull`.

### 4. Extension trade detection reads Steam's trade offers
The extension reads accepted trades from `GetTradeOffers` and `GetTradeHistory`
with the session-derived token (no API key). There is no inventory diff or
baseline seed: the backend uses `pairedAt` to keep trades from before pairing
out of Handle Items, and `processedTradeIds` so a trade is only added once.
Re-installing or re-pairing the extension therefore doesn't lose or duplicate
trades.

### 5. Steam ID mismatch guard
The extension refuses to push if the Steam ID in the current browser session
(`steamLoginSecure` cookie) doesn't match the SkinROI-paired Steam ID. This
prevents pushing another user's inventory into the account if the user is
signed in to two Steam accounts across profiles.
