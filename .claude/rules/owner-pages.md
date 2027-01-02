---
paths:
  - "src/pages/{AdminPage,ForumPostPage,DailyRecapPage}.jsx"
  - "src/pages/admin/**"
  - "src/components/ForumPreview.jsx"
  - "src/utils/{siteStats,statsView,growth,accountList,forumPost,bbcode,dayRecap*}.js"
  - "src/hooks/useCanvasActions.js"
  - "api/_lib/{stats,accounts,forecast}.js"
  - "api/auth/me.js"
---

# Owner-only pages

## Site Statistics and privacy

An owner-only page (sidebar → "Site
statistics", `src/pages/AdminPage.jsx` with its four tabs in `src/pages/admin/`, shown when `/api/auth/me` returns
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

The page is in tabs because the owner found one long page hard to read: Overview answers how the last
week went, the other tabs hold the detail. Visitors and active users over a period are
counted by the server as different people, so never add up their days (`METRICS` in `utils/statsView.js`).
The growth prediction (`api/_lib/forecast.js`) is saved with its start and must not be worked out
again from newer numbers, or it can never be wrong; a new pace starts over from today. The owner's
own account is in neither the list nor the growth.
Notes on days are saved with `POST /api/auth/me?stats=1`. "Where new users stop" (`accountSteps` in `utils/accountList.js`) is
worked out in the browser from the account list below, so it costs no Redis and can't disagree with
the list. It shows how things are now, not what once happened: disconnecting the extension moves an
account back. Join dates are kept 60 days, so older accounts only count under Everyone, and opened
pages are only known from Dec 26, 2026. "Who has signed in" (`api/_lib/accounts.js`,
`GET /api/auth/me?stats=1&accounts=1`, same admin check) lists every account with
a Steam profile link, visits (30 min apart), extension, opened pages
(`trackPageOpened` → `POST /api/auth/me?opened=1`) and counts from what it has
saved. Counts only, never item names, prices or the extension secret; the privacy
policy lists exactly what is shown, so update it with any new field.
Names and avatars missing from `skinroi:profile:*` are read from Steam when the list opens
(`fillProfiles`, saved with `at: 0` so it never looks like a visit). Sorting, filters and visits
per week are plain functions in `utils/accountList.js`.

## Forum Post

`ForumPostPage.jsx` turns held items into a post for Steam's CS2 trading forum
(`utils/forumPost.js`). The owner copies, pastes and posts; nothing is posted automatically.

- Items come from the public Steam inventory (`?steamInventory=1`), with cost from the portfolio by
  assetid or name, or from the portfolio with phases filled in. The inventory is read again every
  5 min while the page is visible, on coming back to the tab and with Refresh; copies marked sold
  are left out, and the page says what changed since the last copy.
- Copies with the same name, wear, phase and stickers are grouped. Stickers are named, paint seeds
  are not shown. The trade offer link is the first and last line.
- Steam's column is narrow and a wrapped row falls back to the left edge, so rows are measured
  (`textEm`): a long one puts stickers and charm under the item, or is shortened (`longRows`).
- Steam squashes spaces, so without the [code] box the indent uses no-break spaces. Emoticons don't
  render in [code].
- Icons are the owner's own (emoji per category, Steam emoticons per name rule). The preview
  (`utils/bbcode.js`) is drawn from the same BBCode. Settings are in localStorage.

## Daily Recap

Daily Recap (owner-only, "Only you" → Daily Recap, `/daily-recap`,
`pages/DailyRecapPage.jsx`): a day's trading as a picture to post on X, wide (16:9)
or tall (4:5). Numbers and the post text are in `utils/dayRecap.js` (skins only: no
deposit fees, no plain swaps), the drawing in `utils/dayRecapImage.js` (helpers and
colours shared with the monthly recap, the page's own typeface, always Dark). The
button copies the picture and opens X with the text filled in; the owner pastes and
posts. `hooks/useCanvasActions.js` has Copy / Download / Share for both recaps.
Pictures need `/steam-image` too, so they are missing under `npm start`.
