---
paths:
  - "api/**"
  - "vercel.json"
  - "scripts/restore-backup.js"
---

# API, sign-in and Redis

## Security rules

Every per-user key comes from the session or the extension
secret, never from the request. `withSentry` adds an in-memory per-IP limit
(120/min per route, no Redis cost); claim (10/min), login (20/min) and the
visit beacon (10/min, own Origin only) have tighter ones, and production also
has a Vercel Firewall rate-limit rule on `/api/`. What one account could use up
for everyone has a limit per account too (`accountLimit`, `dataLeft` / `countData`
in `rate-limit.js`): a handler that reads or saves a whole portfolio or state asks
`dataLeft` first, except for the owner. Error answers use
`serverErrorText` (category only, never the raw message; `err.expose = true`
keeps a message). Security headers and the CSP live in `vercel.json`; the CSP
allows scripts from 'self' only, which is why `npm run build` runs
`scripts/build.js` (`INLINE_RUNTIME_CHUNK=false`). A new script, font or API
host needs adding there. API tests use the in-memory Redis
from `api/_lib/tests/helpers.js`, never a real database.

## Functions and errors

Vercel's Hobby plan allows 12 functions, and every file under `api/` outside `_lib/` is one. All 12
are used, so a new route is a method or query parameter on an existing file.

New route files export `withSentry(handler)` (`api/_lib/sentry.js`). Sentry is on when `SENTRY_DSN`
(API) and `REACT_APP_SENTRY_DSN` (site, `src/index.js`) are set.

Vercel follows the imports of all 12 functions one by one in every deployment, so a large package
that a shared `_lib` file imports costs its size 12 times, also behind a lazy `import()`.
`@sentry/node` alone took about 15 s, which is why the API uses `@sentry/core`. Look at the time
between "Compiled successfully" and the end of the build log before adding a package to `api/`.

## Steam login (SkinROI)

`GET /api/auth/steam` sets a 10-min `cs2-login-state`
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

## Steam login in the iPhone app

IOS can show Steam's page in a Safari sheet
without the app's cookies. `/api/auth/steam?app=1` (only when `navigator.standalone`)
marks the state in Redis; a callback for a marked state without the state cookie
signs nobody in but shows a 6-digit code (`api/_lib/app-login.js`), typed in the app
(`components/SignInCode.jsx`) and traded with `POST /api/auth/callback { code }`. That
needs the state cookie of the browser that started, works once, 5 tries, 5 min.
Never let the app finish without the typed code: a link from someone else's sign-in
could then sign them in as you. If iOS comes back into the app, no code is needed.

## Delete account

Delete account (Settings → Account, `components/DeleteAccountDialog.jsx`, type
DELETE to confirm): `DELETE /api/auth/me` (`api/_lib/delete-account.js`) erases every
key of the account in one transaction. A new per-account key must be added to
`accountKeys` there; a test fails otherwise. `skinroi:sess-before:{steamId}` makes
sign-ins and pairing codes from before the deletion invalid, so another open browser
or the extension can't save old data back: requests that write skip the 10 min / 5 min
session and secret caches for that reason. `backup:latest:` copies go at once, the
daily ones after 30 days. The browser forgets everything but the theme
(`utils/deleteAccount.js`). Local `vercel dev` uses the production Redis, so never
try it there on an account that matters.

## Daily backup

a Vercel cron (`vercel.json`, 03:17 UTC) calls
`/api/items?backup=1` (`api/_lib/backup.js`), which copies every
`skinroi:items:*` (and `skinroi:valuehist:*`) to a second Upstash database:
`backup:{day}:…` kept 30 days and `backup:latest:…` (an empty list never
replaces a non-empty one). Needs `CRON_SECRET`, `BACKUP_REDIS_REST_URL`,
`BACKUP_REDIS_REST_TOKEN`; without them it does nothing. Restore locally:

```
npm run backup -- list [steamId]
npm run backup -- restore <steamId> <day|latest> --yes
```

## Reset the pending list

`POST /api/inventory/reset?confirm=yes` wipes tombstones and the processed-trade dedup too.

## Redis budget

Production Redis is Upstash's free plan, which caps commands and bandwidth.
Rules that keep us under it: poll only while the tab is visible (Snipes 30 s
with `?since=`, pending list 60 s, sell prices 5 min); never rewrite a key when
nothing changed (the trades push skips the state write, `touchLastSeen` writes
at most every 10 min); reuse values already read in the same request instead of
reading again; give every cache key a TTL. The Snipes deal list is the biggest
value: every read or write of it costs several hundred KB of bandwidth. The
free plan's 10 GB/month bandwidth runs out long before commands or storage. So it is capped at 250 deals, null ref fields are dropped before
storing, and `readDeals` in `scan.js` reads the small meta key first and reuses
the warm instance's copy when `meta.updatedAt` matches. The extension polls every
5 min (`POLL_INTERVAL_MIN`) because each poll makes several pushes.

## Redis keys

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
| `skinroi:skinprices:2`           | Prices for the public skin pages, gzipped (7 d TTL) |
| `skinroi:skinprices:2:lock`      | One fetch of those prices at a time (60 s TTL)    |
| `skinroi:dmprices:1` / `:lock`   | DMarket's prices for those pages and how far the next round got, gzipped (7 d TTL) / 60 s |
| `skinroi:skinscom:1` / `:lock` | The same for Skins.com |
| `skinroi:pricehist:{market}:{group}:{year}` | Every item's price per day (hash, field `MM-DD`), in the backup database when there is one |
| `skinroi:pricehist:saved`        | Which days each market is saved for, and total bytes (hash) |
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
| `skinroi:snipes:csfl:{key}`      | From CSFloat's feed per item: sales, Steam volume and price, undercutting listings (24 h TTL) |
| `skinroi:snipes:illiq:{key}`     | Score of an item under the liquidity bar (24 h TTL) |
| `skinroi:snipes:dmp:{name}`      | DMarket lowest ask + best buy order (fresh 30 min, kept 24 h) |
| `skinroi:snipes:dmp:gate`        | DMarket price call gate (30 s, 5–15 min after an error) |
| `skinroi:snipes:trend:{days}:{markets}:{name}`, `skinroi:snipes:trend-credits:{day}` | A deal's price trend (3 h TTL) and the credits trends used that day (2 d TTL) |
| `skinroi:watch:cfg:{steamId}`    | CSFloat Watch filters (written by the page)       |
| `skinroi:watch:log:{steamId}`    | CSFloat Watch alerts + status (written by worker, 7 d TTL) |
| `skinroi:watch:day:{steamId}:{day}` | That UTC day's CSFloat Watch alerts with their outcome (hash per listing, 45 d TTL) |
| `skinroi:watch:undercut:{steamId}` | Item keys to send undercut alerts for (written by the page) |
| `skinroi:watch:stall:{steamId}`  | The owner's CSFloat listings + lowest price beside them (written by worker, 7 d TTL) |
| `skinroi:watch:limits:{steamId}` | Last 20 times CSFloat rate limited the watch (30 d TTL) |
| `skinroi:csm:{name}`             | CSMarketAPI prices per item (Dopplers add the phase) for Compare markets (30 min TTL) |
| `skinroi:csm:credits:{day}`      | CSMarketAPI credits used today (2 d TTL)          |
| `skinroi:csm:pause`              | CSMarketAPI paused after a 429 (1 h TTL)          |
| `skinroi:csm:all:{s0..s3,i0,i1}`, `skinroi:csm:index` | Every item's CSMarketAPI prices and when each was read (14 d TTL), about 12 MB, in the backup database when there is one |
| `skinroi:csm:plan`, `:sweep:{day}`, `:sweep:lock` | The key's plan, the sweep's credits that day, one run at a time |
| `skinroi:csm:deals`              | Snipes' best deals from the whole catalogue, gzipped (6 h TTL), with the prices |
| `skinroi:csm:held`               | Item names someone holds, without whose (14 d TTL), so not in `accountKeys` |
| `skinroi:snipes:csm:{name}`      | Skinport / Market.CSGO / Waxpeer / White.market refs for Snipes (fresh 1 h, kept 24 h) |
