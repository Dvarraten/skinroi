---
paths:
  - "src/App.js"
  - "src/index.*"
  - "src/components/**"
  - "src/pages/**"
  - "src/themes/**"
  - "tailwind.config.js"
  - "DESIGN.md"
  - "public/manifest.json"
---

# Site UI

## Pages and navigation

Home (`HomePage.jsx`, `/`) is the start page and opens from the logo, with no link of its own in the
menu: the owner asked for it there. In code it is `'home'`, while `null` is Portfolio (`/portfolio`).
It shows what to act on today and leads to the page with the rest, so don't rebuild Portfolio's or
Analytics' charts there. Its snipes are read at most every 10 min (`useTopSnipes.js`, Redis budget) and
follow the filters saved on Snipes. "Best to sell now" leaves out what can't be sold yet.

Portfolio, Trades (`HandleItemsPage.jsx`), Snipes and Analytics are in the
navigation. Add opens from the "+ Add" menu (`ADD_CHOICES`) on Portfolio and Trades; its three
tabs have an address each (`/add`, `/deposit`, `/withdrawal`). About opens from the ⓘ button;
Connections, Settings and Public Collection from the account menu. The owner's private pages
are `PRIVATE_ITEMS` in `Sidebar.jsx`; on phones CSFloat Watch is a tab and the others are in the
account menu. Page names have a capital on every word (Import Inventory).

The sidebar shows the open page's tabs under its link (`utils/subMenus.js`), indented without lines: the owner turned down a drawn tree. So the open tab of Trades,
CSFloat Watch and Site Statistics is held in App.js. The public pages have the same sidebar (`public-pages.md`).

Every page has its own path. The addresses are in `src/shared/pagePaths.js`, since the server
reads them for the sign-in, and the state is in `hooks/usePageRoute.js`. A new page needs a path
there, a rewrite in `vercel.json` (`routes.test.js` checks it) and an entry in
`pages/lazyPages.js`. Code changes page with `openPage(name)` in App.js.

Back closes an open popup before it leaves the page: every dialog, menu and popover calls
`useBackCloses(open, close)`, which `useDialog` does for you. It puts one history entry per popup
on top of the page's (`utils/overlayHistory.js`), so nothing else may call `history.pushState`.

A crash shows `components/ErrorBoundary.jsx` in place of the page and reports to Sentry when it is
on; the menu keeps working.

A strip above Home, Portfolio, Trades and Analytics (`components/SetupNotice.jsx`, when: `utils/setupNotice.js`) asks guests to
sign in and signed-in users to connect the extension (the owner wants both clearly visible). It stays away where the page
already asks (Get started, an empty Trades), on phones for the extension, and for a week once closed.

## Building blocks

- `Page` and `PageHeader` (`components/PageHeader.jsx`) give the shared gutters and title row.
- Help texts (page hints, field hints, empty states) are one short line about what to do. Ludvig finds
  fine print a bother: how things work behind the scenes belongs on About, if anywhere. Keep what
  protects people: what can't be undone, what is public, what isn't saved.
- Form controls come from `components/ui.jsx` (`Field`, `Input`, `Select`, `Segmented`, `Switch`,
  `Chip`) instead of native `<select>` and checkboxes; platform dropdowns use `PlatformPicker`.
- iPhones zoom in on fields under 16px, so `index.css` gives fields 16px there only.
- `useFeedback()` (`components/feedback.jsx`) gives `{ toast, confirm }`. Actions that change the
  portfolio answer with a toast. Deleting and selling happen at once with Undo in the toast
  (wrappers in `App.js`). `confirm()` is only for steps Undo can't reverse (disconnect the
  extension, remove an API key), and `window.confirm` is not used.
- Hover-only controls use `.on-hover` (`index.css`) so touch screens always show them.
- Name search everywhere is `matchesItem` in `utils/itemSearch.js`: every query word must match a
  name word, in any order, with short forms (fn, st, p2, bfk).
- Hide amounts blurs `.font-mono` and `.tabular-nums`, so put money in one of them;
  `data-amounts-visible` opts out.

- Every dialog is a `Sheet` (`components/Sheet.jsx`): a bottom sheet to drag on phones, a box or drawer
  from 640px. Its motion is our own spring (`utils/spring.js`), since a CSS transition can't be caught
  halfway with the finger's speed kept. Closing is unmounting: a copy of the node plays the way out.
- Dropdowns use `useAnchoredMenu` and a portal to `<body>`. One placed inside a panel gets cut off by
  it (Snipes' two age filters could not be used on a phone). React still bubbles a portal's events to
  the sheet it was opened from, so compare targets before treating a click as "outside".

## Corners

Squircles (`corner-shape`) work in Chrome and Edge 139+ only. The same radius looks sharper as a
squircle, so `--sq` in `index.css` (and in `public/skin-pages/page.css`) enlarges every `--radius-*`:
use those, not px. Safari, so every iPhone browser, gets the curve through `clip-path: shape()` on
`.sq-clip`. That also cuts shadows and whatever sticks out, so it is only on pictures and filled buttons.
Inner radius = outer - padding: inside `.r-card`, `.r-menu` and a sheet, `rounded-inner` is that value.

## Themes and colours

`themes/themes.js` has the tokens for Dark ("Kol") and Light ("Bank"). Both have the same shape,
only colours differ. `DESIGN.md` is the design vocabulary, `PRODUCT.md` the product context.

- The page is a sheet (`theme.sheet` on `<main>`) on a darker edge (`theme.shell`, the sidebar's
  colour). Cards and panels are one surface: `theme.card`, with `theme.inset` inside it in the same
  colour. Picture areas are darker (`theme.media`).
- Light's surface tokens carry `tone-dark` / `tone-light` / `tone-page` (`index.css`), which set the
  `--t-*` colours that text, borders, fields and `text-profit` / `text-loss` read. So put text in
  theme tokens, not in a fixed grey: only the sidebar has light text in Light.
- A line that can sit on the page uses `var(--accent)`, not `theme.accentColor`.
- One accent, a blue, for what is chosen, the main button, chart lines and focus; every other colour is
  data (profit, loss, warnings) or the skins. Dark uses two shades: #2f6db8 under white text, #7fb0ee for
  lines and text. Light's own #1f4b82 is only 1.9:1 on a dark card, so don't swap it in.
  `PROFIT_COLOR`, `LOSS_COLOR` and `WARN_COLOR` are the values behind `text-profit`, `text-loss` and
  `text-warn`; `SAP_CHART_COLORS` is for chart series. `data-theme` on `<html>` holds Dark's own
  profit and loss colours.
- `theme.primary` is the one filled primary button and `theme.action` a toolbar's main button (+ Add,
  Hide filters, Add N to portfolio). `theme.soft` is the faint one: beside a primary button, and on every
  card or row (Buy, Trades' Add), where a filled one is too much in a grid.
- `theme.navCurrent` is the sidebar's open page, `theme.navActive` a chosen tab, period or filter.
  `theme.rowActive` stays grey: chosen menu rows and the market on a card, which hold logos and grey text.
- The public pages have the same colours as variables in `public/skin-pages/page.css` (`--primary`,
  `--chosen`, `--button`, `--side-open`): change both.
- `tailwind.config.js` maps every `slate-*` class to zinc and reads the corner sizes from
  `--radius-*` in `index.css`. There is no safelist, so a class name put together at run time is
  never generated: write class names out in full, or use an inline style for a computed colour.
- The sidebar keeps Inter and its own corners (`.app-sidebar`); the rest is Hanken Grotesk.

From 768px item cards lie on their side, picture left and facts right. An item grid needs
`card-grid`, its cards `item-card`, and what is beside the picture `item-facts` (`CardMedia` has
`item-media`).

The Impeccable design skill is in `.claude/skills/impeccable`: `/impeccable polish <page>`, `audit`,
`animate` or `harden`. Its hooks are not installed.

## Loading speed

Home and Portfolio are what people open first and must not wait for the rest of the site:
- Every other page is its own file (`pages/lazyPages.js`, `lazyPage` in
  `utils/lazyPage.js`), fetched when the browser is idle after the first one is up.
  A new page goes there, not as a plain import in App.js. Recharts is a third of
  the code, so Home never uses it and Portfolio only reaches it through the lazy `InventoryValueChart`:
  never import it (or `ChartCrosshair`) from something either of them uses.
- `index.js` sends `/api/auth/me`, `/api/items` and the sell prices at once
  (`utils/earlyFetch.js`) when localStorage `skinroi-signed-in` says someone was
  signed in; the hooks pick those answers up with `earlyFetch(url)`.
- A list that was just loaded is not saved back (`skipSaveRef` in `useItems`),
  unless `GET /api/items` says `changed`. An error answer is never treated as
  an empty portfolio.
- `ItemCard`, `StackedCard` and `ListRow` are `memo()`: pass them stable props
  (handlers go through `hooks/useStableHandlers.js`).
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
