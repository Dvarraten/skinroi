# SkinROI

CS2 skin portfolio and trading tool, live at skinroi.com with real users. React (CRA) and
Tailwind 3 on Vercel, serverless functions in `api/`, Upstash Redis for storage. A browser
extension reads Steam trades and CSFloat prices from the user's own session and pushes them to
the backend. `PRODUCT.md` says who it is for, `DESIGN.md` how it should look.

## Where things are

- `src/` site: `pages/`, `components/`, `hooks/`, `utils/`, `themes/themes.js`
- `src/shared/` plain JS used by both the site and `api/`: no JSX and nothing browser-only
- `api/` serverless routes, shared server code in `api/_lib/`
- `extension/` Chrome and Firefox extension (Manifest V3)
- `worker/` optional program on the owner's PC: CSFloat feed and CSFloat Watch (`worker/README.md`)
- `scripts/` data updates, store builds, screenshots, backup

## Area notes

These load by themselves when you open a matching file. Read the one for your area before you
plan a change, also when you have only searched so far.

| File in `.claude/rules/` | Read it for |
| --- | --- |
| `ui.md` | navigation, pages, form controls, themes, popups, loading speed, the installed app |
| `portfolio-trades.md` | item cards, Trades, swaps, balance, settings sync, saving, CSV and spreadsheet |
| `steam-inventory.md` | Import and Update Inventory, float, rarity, pattern, Doppler phase, stickers |
| `prices.md` | sell prices, Compare markets, fees, CSFloat trades, which sources may be used where |
| `snipes.md` | Snipes sources, liquidity filter, caches, call budgets |
| `extension.md` | pairing, trade detection, CSFloat rate limit, store versions |
| `watch.md` | CSFloat Watch and the home worker |
| `api.md` | sign-in, security, Redis keys and budget, backup, account deletion |
| `public-pages.md` | landing, demo and its tour, `/skins`, Public Collection, privacy policy |
| `owner-pages.md` | Site Statistics, account list, Forum Post, Daily Recap |

## Checks

Run what covers your change before you push. All of these are quick, except the build (about 25 s).

```bash
npm ci                                # a fresh checkout has no node_modules
npx eslint src/ --max-warnings=0      # Vercel's build fails on warnings
CI=true npm test                      # site; without CI=true it waits for input
npm run test:api                      # API, with an in-memory Redis
npm run build
npm test --prefix worker              # when worker/ changed (run npm ci there first)
```

For a visual change, run `npm start`, open the demo ("Try the demo" on the landing page) and look
at it on desktop and phone width, in Dark and Light. The demo needs no sign-in and saves nothing.
`npm start` has no `api/` functions and no rewrites; `vercel dev` has both
(set-up in `README.md`).

Signed-in pages, the extension in a real browser and live marketplace calls can't be tested from
the cloud. Say in the pull request what was not tested.

## Rules that protect data, money and accounts

- `vercel dev` and preview deployments use the production Redis, and the site saves the whole
  portfolio on every change. Never edit, reset or delete anything there on a real account.
- A push to `main` is a production deploy.
- Never commit secrets. They live in the Vercel project settings (`vercel env pull` gets them).
- Per-user Redis keys come from the session or the extension secret, never from the request. A
  new per-account key also goes in `accountKeys` in `api/_lib/delete-account.js`.
- Every CSFloat call goes through the shared queue (`csfloatFetch` in the extension, `gate.fetch`
  in `worker/`). A call outside it can get the user rate limited.
- Never use a user's own YouPin session. There is money in that account.
- Public pages only show prices from sources that allow it (`prices.md`).
- Redis is on a free plan where bandwidth runs out first: poll only while the tab is visible,
  don't rewrite a key that hasn't changed, and give every cache key a TTL.
- A new cookie, tracker or service that sees user data means the privacy policy
  (`PrivacyPage.jsx`) changes in the same pull request.

## Conventions that are easy to miss

- Vercel's Hobby plan allows 12 functions and all 12 are used. Add a route as a method or a query
  parameter on an existing file in `api/`; a 13th file fails the deploy.
- New route files export `withSentry(handler)`. Error answers use `serverErrorText`.
- A new page needs a path in `src/shared/pagePaths.js`, a rewrite in `vercel.json`, and lazy
  loading through `pages/lazyPages.js`.
- Security headers and the CSP are in `vercel.json`; a new outside host has to be added there.
- Colours come from `themes.js` or the theme tokens, not hex values in components. Write Tailwind
  class names out in full, since there is no safelist.
- Use the controls in `components/ui.jsx`, and `useFeedback()` for toasts and confirmation.
  Deleting and selling happen at once with Undo; `confirm()` is for what Undo can't reverse.

## Keeping these files right

Write down what the code can't show: why something is the way it is, limits of outside services,
and what breaks if it is changed. Leave out layouts, file lists and what a component looks like.
Put it in the area file and correct the old text there instead of adding beside it. This file is
only for what matters in nearly every task.
