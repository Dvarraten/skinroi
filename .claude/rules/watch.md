---
paths:
  - "worker/**"
  - "src/pages/WatchPage.jsx"
  - "src/pages/watch/**"
  - "src/shared/listingWatch.js"
  - "src/utils/watch*.js"
  - "src/hooks/{useWatch*,useListingWatch}.js"
  - "api/_lib/snipes/watch.js"
---

# CSFloat Watch and the home worker

## The home worker

`worker/` (Node + Playwright, `worker/README.md`) does the extension's CSFloat work (Snipes feed,
lookups, sell prices) without Chrome open, with the same endpoints, Bearer secret and rate limit.
CSFloat Watch is a program of its own in the same folder.

## CSFloat Watch

CSFloat Watch (owner only, in the sidebar's private group / phone tab bar,
`src/pages/WatchPage.jsx`): `npm run watch` in `worker/` (`src/watch.js`,
wired up in `watch-main.js`) runs on the owner's PC (own browser
profile `.profile-watch`, own gate state, 15 s gap, spread out
after the `X-RateLimit` headers). Every 20 s it reads the newest listings with
the page's filters and alerts when one is ≥ 5 % under Buff163, ≥ 7 % under YouPin (off by default; `bothOn` requires both) or ≤ 3 % over the top CSFloat buy order
(`GET /api/v1/listings/{id}/buy-orders`, undocumented). The alert goes out the
moment a rule hits; what is known later (the buy order) is edited in; until then the DM shows the last
one read for that item and float range with its age (kept 48 h, never triggers the rule). CSFloat
counts each endpoint by itself, so each has its own gate: `/listings` about 200 an
hour (the feed), `/listings/{id}/buy-orders` 20 a minute, `/listings/{id}` 50000 (a listing that waited must still say `state: 'listed'`;
buy-orders answers 200 for sold ones too). Only the feed may use `/listings`.
Each account has its 200, but calls are also refused while an account has some left: a second count
seems to be shared by the connection (watch + extension + own browsing; not in the headers). So the feed's
gate has `pace`: after a refusal it works out the calls an hour that fit beside the others and keeps an
even speed, and tries 4 more an hour after each hour without one. `WATCH_SECONDS` is only the fastest it goes.
Prices are not compared per float range: the owner dropped that rule since a range often has
only a few copies. Buy orders per float on Buff163 / YouPin would be better, but need a paid API
(CSPriceAPI's top plan) or the user's own login. Rules and defaults are
in `src/shared/listingWatch.js` (`minLiquidity`, 0 = any: items under the
score, or without one, get no alert and no CSFloat lookup), profit after fees in `utils/watchProfit.js`.
`on` in the settings is the page's switch for the whole watch: the program asks for the settings every
minute (`isOn`, a check-in without news, one small read), and while it is off it closes the CSFloat browser,
makes no CSFloat calls and sends nothing (`rest`, status `off`).
Alerts go out as Discord DMs from the owner's own bot (`worker/src/discord.js`;
later lookups edit the message). The message shows a SkinROI item card (Dark), drawn by
`worker/src/card.js` in a headless browser of its own (HTML → PNG, about 0.2 s, colours from
`CARD_COLORS`). It imitates `itemCardParts.jsx`, so a new chip or line there goes in the card
too. A message waits at most 1.5 s for its card, then goes out as text and gets the card
edited in. If that browser fails, the card is drawn in a page beside the csfloat.com tab;
if that fails too, the text message stays. `/api/snipes?watch=1`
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
(`GET /api/v1/history/{name}/graph`, 500 calls a day, kept 24 h per item) is edited in, unless
`trendOn` (default): then it is read before the message, at most 8 s, and an item up more than
`trendMax` % (last 7 days against the 3 weeks before) gets no alert. Unknown trend = alerted.
How alerts turned out: `worker/src/followup.js` asks about each one for a week
(`state`, `sold_at`), reads `/me/trades` in its own profile after one has sold
(`contract_id` = listing id) and sends the records with the 5 min status to
`skinroi:watch:day:*`. `GET ?watch=1&results={days}` adds buys from the
server's CSFloat trades; the page also matches portfolio items by name + float
(`utils/watchResults.js`). The page's Results tab shows how fast alerts sell per score / rule,
its Daily tab a day's profit, buys, inventory value and best missed (`pages/watch/`).
Follow-up and trend calls run beside the lookups and must never make the feed or a DM late.
Undercut alerts (`worker/src/undercut.js`, tab `pages/watch/UndercutTab.jsx`): every 2 min the program reads the
owner's own public stall (`GET /api/v1/users/{steamId}/stall`, limit 50000; the Steam ID comes with the check-in) and, for
the skins picked on the page, `GET /api/v1/listings/{id}/similar` (the 10 cheapest copies without that listing, same as a
lowest-price search in 6 of 6 tries on 2027-01-01, 20 a minute). Never use a `/listings?market_hash_name=` search here: it
takes from the feed's budget. A DM goes out when a picked skin stops being the cheapest, and for a still lower price at most
once an hour. Already undercut when picked, or after the owner changed their price, gives no DM. Any float counts,
only the Doppler phase must match. It keeps running while CSFloat has paused the feed.
