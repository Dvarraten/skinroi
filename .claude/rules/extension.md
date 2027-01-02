---
paths:
  - "extension/**"
  - "api/extension/**"
  - "api/_lib/{extension-store,trade-status,state}.js"
  - "api/inventory/**"
  - "src/components/{ConnectExtension,ExtensionPairPanel}.jsx"
  - "src/utils/extension.js"
  - "scripts/{build-extension,store-images}.js"
---

# Browser extension and trade detection

## Extension pairing

1. "Install / Connect the extension" (Update Inventory, Trades, Get started, account menu)
   opens one popup, `components/ConnectExtension.jsx` (provider in App.js,
   `useConnectExtension().open`), whose steps tick themselves off
2. Install (the store for the browser, Chrome's or Firefox's): Chrome runs a new extension only in tabs loaded after it, so coming back from
   the store reloads the page (`skinroi-installing-extension` in sessionStorage reopens the
   popup) and `utils/extension.js` sees it
3. Connect, by itself from 0.9.7: `POST /api/extension/pair` → 8-char code (10 min TTL), which the page
   hands to the extension (`handOverCode` → `content/present.js` → `lib/connect.js` in the background).
   It asks first when another computer is connected, since that one is then disconnected, and waits
   until the server has said so. The page only hears ok or not, never the secret
4. The extension's `POST /api/extension/claim` → long-lived Bearer secret, kept in
   `chrome.storage.local`; the popup polls the code until `pending.claimed` (an account can
   already be connected on another computer, so `connected` says nothing). It ends with a
   button to Import Inventory; `useSteamInventory` then waits for the extension's first read

Older extensions, or one that doesn't answer (updated while the page was open), get the code to copy
and paste instead. Keep that way: the stores can take days to let a new version out.
Phones can't install it, so there the step comes last and offers to send the link to the computer.

## Trade detection (extension → server)

- Extension pulls a session-derived WebAPI token from
  `steamcommunity.com/pointssummary/ajaxgetasyncconfig` (falls back to the
  `data-loyalty_webapi_token` embedded in `/my/home/` HTML)
- Every 5 minutes calls `IEconService/GetTradeOffers/v1/` across three filter
  modes to catch all state 3 (Accepted) trades, plus
  `IEconService/GetTradeHistory/v1/` — merged and deduped by `tradeofferid`
- The extension sends every accepted trade; the backend applies the cutoff:
  trades accepted before `pairedAt` (minus 60 s grace) are only recorded in
  `processedTradeIds` and never surface in Trades. `time_updated` is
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

## Guards

The extension reads trades with the session's own token, no API key, and there is no inventory
diff or baseline: `pairedAt` keeps trades from before pairing out of Trades, and `processedTradeIds`
lets a trade in only once. So re-installing or re-pairing neither loses nor duplicates trades.

It refuses to push when the Steam ID in the browser (`steamLoginSecure`) isn't the paired one, so
that a second Steam account's items never end up in the wrong portfolio.

## CSFloat rate limit

CSFloat publishes no numbers; community notes put
`/v1/listings` at about 5 requests a minute (it sends `X-RateLimit-*`
headers). Every extension call to it goes through `extension/src/lib/csfloat.js`:
one queue, 18 s apart (at most 3 a minute, leaving room for the user's own
csfloat.com browsing), and after a 429 every CSFloat call pauses
until `Retry-After`/`X-RateLimit-Reset`, else 10 min doubling to 60 min. Per
5-min poll that is at most 1 feed + 3 sell-price calls. CSFloat
inspect (`api.csfloat.com`, `lib/inspect.js`) only looks at items from trades
since pairing, at most 5 per poll, and caches failures for 24 h. Never add a
CSFloat call that bypasses `csfloatFetch` (in `worker/`: `gate.fetch`, same
rules, state in `worker/.state/`; it skips its round while the user's Chrome
is open so the two don't double up).

## Store versions

`npm run extension:zip` writes
`build-extension/skinroi-sync-{version}.zip` (Chrome Web Store) and
`skinroi-sync-firefox-{version}.zip` (Firefox Add-ons; same code, `firefoxManifest`
in `scripts/build-extension.js` makes the background an event page and declares the
data sent, so update that list when the extension sends something new): the
manifest without the localhost / Vercel addresses, which also hides the popup's
address setting. `npm run extension:images` draws the store pictures from the
landing screenshots and the real popup. Raise `version` in the manifest before
every upload; a new permission or host needs a reason in the store's Privacy tab.
