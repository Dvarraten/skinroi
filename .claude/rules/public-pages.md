---
paths:
  - "src/pages/{LandingPage,PrivacyPage,CollectionPage,PublicCollectionPage,AboutPage}.jsx"
  - "src/components/{DemoGuide,ShowcaseCard,FreePages}.jsx"
  - "src/components/flow/**"
  - "src/components/landing/**"
  - "src/utils/demo*.js"
  - "src/utils/legal.js"
  - "src/hooks/useCollection.js"
  - "src/shared/collectionName.js"
  - "api/_lib/collection.js"
  - "api/_lib/skin-pages/**"
  - "public/skin-pages/**"
  - "api/_lib/pattern-pages/**"
  - "api/_lib/trade-up/**"
  - "public/trade-up/**"
  - "src/shared/tradeUp.js"
  - "scripts/build-trade-up.js"
  - "public/pattern-tools/**"
  - "src/shared/inspectLink.js"
  - "public/landing/**"
  - "scripts/{landing-screenshots,flow-video,build-skin-pages,build-item-pages,share-image}.js"
  - "public/index.html"
---

# Landing, demo and public pages

## Landing, demo and guest

Logged-out visitors get `LandingPage` (screenshots
in `public/landing/`). "Try the demo" sets `sessionStorage['skinroi-demo']`;
`useItems(steamId, { demo })` then loads `utils/demoPortfolio.js` (sold history only:
the Holding tab starts empty and links to Import Inventory, whose demo rows
are the held demo skins and more, all picked and priced so it shows that the whole inventory comes in
at once, then "Go to Portfolio"; skins from the incoming demo trades stay out of them, or they could be added twice; the gloves carry the asset id of the demo's swap) and never
writes to localStorage or `/api/items` (production Redis is shared with local
dev). The demo is all local data and shows instantly (no skeletons):
`useSteamSync({ demo })` serves example incoming/outgoing trades
(`utils/demoTrades.js`) and never calls
the API, Portfolio gets made-up sell prices (`buildDemoSellPrices`), and every
demo item's image is built in (`utils/demoImages.js`, copied from items.json;
add a line there when adding a demo item). Every price in the demo is filled in (the owner's wish), also in
Portfolio's sell form (`demoListing`). Trades has three buys, and each one's sale shows under Outgoing
first when the skin is added (`demoTradesToShow`): 3, 10 and 10 % profit after CSFloat's fee, bought more
than 7 days ago so none is on trade hold when sold. The Glock-18 with four stickers has no market price
on purpose, since the site doesn't price stickers. Logged-out Snipes starts with example
deals (`utils/demoSnipes.js`, labelled "Example deals") and swaps them for
`GET /api/snipes?demo=1` once that has any: deals first seen 15+ min ago,
without the listings' links, CDN-cached 60 s, never rescans (`api/_lib/snipes/demo.js`).
The examples stay until some of those pass `DEMO_SNIPE_FILTERS` (every buy
market, selling on YouPin, Buff163 or CSFloat).
Buy in the demo opens the skin on the deal's market (`demoBuyLink`), never the sign-in: being sent there looked
suspicious (the owner).
The demo opens with its own tour (`components/DemoGuide.jsx`, steps and texts in `utils/demoGuide.js`):
a small box beside what it explains (`about`), while the button to press (`target`, found by `data-guide` / `data-nav-target`)
is ringed and moves a little. Every step marks a button, never a card or panel (the owner's wish): a step that only
explains a page marks the next page in the menu. It follows what the visitor does (importing,
adding and selling the three skins, and opening a page move it on), never blocks the page, and is off for the tab once closed (`skinroi-demo-guide-done`;
"Show tour" in the demo strip brings it back). "Skip demo" (the strip and the tour's box) opens `StartChoice.jsx`: sign in with Steam or continue as guest. Scripts that film or photograph the demo set that key.
Under the animation (below) come three things to try (`components/landing/`): a Karambit Case Hardened at any pattern
and float, a trade up that fills itself with five skins once, and trades to log (the owner wants the page very interactive
and with little text). The Karambit starts as five pictures taken from the 3D view, in the view's own 8:5 shape so it
takes over without a jump; the view itself (18 MB) loads on a click or a drag, never by itself. The pictures keep the
view's mark, which its terms put on every picture. The trade up draws a
simulated result by the real odds (the owner asked for it; still no case opening, nothing to pay or win). `WearSlider.jsx` is the
skin pages' float slider made for the app: change both.
Then the landing page has a guided tour (chapters Import, Trades, Portfolio, Sold,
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
The headline "You trade. It keeps track." is the owner's own slogan; one about profit after fees was turned
down. The desktop Trades shots (`trades.webp`, `trades-light.webp`) are from when the demo had more trades: a new run
gives a nearly empty page, so leave those two out. Under the tour, `components/FreePages.jsx` shows the public pages. It holds no prices, since they would
be made up. The trade up's odds are real (`tradeUpSample.js`, a test compares them). A new market in
`csm/markets.js` needs its id there too, and a logo (a test compares them).

## Link preview

The tags in `public/index.html` are what Discord, X and iMessage show for every address that gets
`index.html`. Those apps don't run JavaScript, so the tags can't differ per page. `/u/{name}` and
`/skins` answer with tags of their own. The picture is `public/share-1.png`, made by
`scripts/share-image.js`; apps cache it by address, so a changed picture needs a new file name.

## How the pages look on Google

- Picture: `/skin-images/{square|wide}/{slug}.jpg` (`skin-pages/share-image.js`, drawn with `sharp`). Google cuts its
  thumbnail to a square, and Steam's 512 x 384 picture fills its width, so both ends of a gun were lost on plain white.
  No text or logo in it (Google's advice). Google keeps pictures by address: a new look needs a new path to be seen soon.
- Logo: Google draws the icon 18 px wide inside a white circle, so `icons/favicon-96.png` and `favicon.ico` are an S that
  fills them, without the dark tile. Browser tabs use `skinroi-icon.svg`. Google doesn't say which icon it picks, so a change goes in
  both, and it takes days to weeks to show.
- Site name: the `WebSite` data in `index.html`. Google reads it on the start page only.

## Public skin pages

Public skin pages (`api/_lib/skin-pages/`, made for Google): `/skins`, `/skins/{weapon}`
and `/skins/{skin}` are finished HTML from `/api/items?skinPage=` (rewrites in `vercel.json`),
not React; look and the only script are in `public/skin-pages/` (copies of the site's
surface colours, so change them with the themes). `/sitemap.xml` lists them all.
Every wear of a skin, StatTrak™, Souvenir and each Doppler phase apart, has a page of its own: `/skins/{skin}/{version}`
(`versionPage`, "field-tested", "stattrak-field-tested", "ruby-factory-new"). A knife without wear only has one for StatTrak™:
its skin page is the normal version's. The skin page lists the markets of its cheapest version. All of them have the parts of a
charm's or agent's page, in the same order (`priceBody`, the owner's wish): no table per wear or phase, those are the small links beside the picture.
A Doppler's pages without a phase count every phase together. Phase pictures are in `phase-pictures.js`, written by `npm run items:update`.
That is about 20,000 addresses, of which only the ones for sale are in the
sitemap and indexed.
The `Product` data for Google is one version only (the skin page: its cheapest), with
a price range across the markets: Google does not allow `AggregateOffer` across variants.
The skins are in `catalog.js`, written by `npm run items:update`
(`scripts/build-skin-pages.js`, stops if two pages would share an address).
`/finishes/{finish}` lists one finish across weapons (only the names in `FINISHES`).
A skin with no listing is `noindex, follow` and left out of the sitemap, but only while
every market's prices are there, so an outage can't drop the pages from Google. Titles stay
within 60 characters and name no price: Google shows a title for days or weeks, so it would be wrong. The number of
markets is rounded down ("30+") so that it doesn't change daily. Filters on list pages work in the browser and have no addresses,
so Google sees one page per list.
Any skin can be Souvenir since the Souvenir-O-Matic (2026), so versions without a
listing get no table. `www.skinroi.com` is the main address (`APP_URL`, `robots.txt`, Search Console);
`skinroi.com` only redirects there.
Prices are public there, so only the owner adds a source. In use: CSMarketAPI's 36 markets (`csm/public.js`; the
owner approved showing all of them on 2026-12-30), and read from the markets themselves, which wins where both have a price: Skinport's public API, White.market's partner export, LIS-SKINS' price file
(`market_export_json/csgo.json`), DMarket's API with the site's own keys and Skins.com's API, whose docs offer
the listings without a key. LIS-SKINS, DMarket and Skins.com were added because the owner asked; nobody has
confirmed that they allow public display. YouPin and Buff163 only come from CSMarketAPI, never
from SteamDT. Looked at as sources of their own in December 2026 and left out:
- CSFloat: `api/v1/listings/price-list` answers without a key but isn't in their docs, and their terms forbid
  automated collection and using their data for a competing service.
- Avan.market, Buff.market: an API, but it needs an account's key (Avan: after $10 spent; Buff.market:
  also fixed IP addresses, which Vercel doesn't have).
- PirateSwap: no API of its own to use, and its terms forbid public display. CS.MONEY, SkinSwap, Skin.land: no
  public API found, and they block servers.
- Skin.place: its API is for shops that let users sell to it, needs a key and has no market prices.
DMarket and Skins.com have no file with every price, so theirs are read in parts of 14 to 20 s, at least five minutes apart, started by page visits and by every run of the CSMarketAPI sweep
(`slow-prices.js`), and only shown when they agree with the other markets. Skins.com is about 340 calls a round;
above 120 a minute it bans the address for a minute.
The others are one file for all items, fetched at most every 6 h (30 min, then ever longer,
when one failed; its old prices stay 48 h) and served as `?skinPrices=1`, which the
CDN keeps and the pages read; Redis (`skinroi:skinprices:2`) is only read when the CDN
has none. Pages stay 12 h in the CDN, so crawlers cost no Redis. Every deploy empties the CDN and each region has its own, so
visitors often get a page that has to be made: nothing there may wait for a marketplace. Saved prices are shown while new ones are
fetched (`inBackground`), and the sweep's cron keeps the two price answers ready. Chrome and Edge fetch a public page while its link is
pointed at, in the app too (`public/skin-pages/speculation-rules.json`, sent as a header by `vercel.json`): a new section needs its
address there. `<link rel="prefetch">` doesn't work for these pages: they have `max-age=0`, so the click asked for the page a second time. After a deploy to production
`.github/workflows/open-after-deploy.yml` opens four pages, so a visitor isn't the first; more would cost Vercel CPU for little. A market without
prices gets no column. CSMarketAPI's part is six answers (`?skinPrices=csm-s0…`, 3 MB each: Vercel stops at 4.5 MB), kept 4 h.
The owner
wants price pages short: no "Seller gets" and no time the prices were read, though some are up to a week old. `npm start` has no rewrites: use `vercel dev`. A preview deployment asks the markets
itself, under its own keys (`skinroi:preview:…`); for DMarket and Skins.com, open `/api/items?skinPrices=dmarket` and
`=skins` on it once, which reload until the round is read.

`/armory` (`skin-pages/armory.js`) is one more of these pages. Its rewards are a snapshot in
`armory-data.js`: when Valve changes the Armory, run `node scripts/build-armory.js` and update the
heading, notice and stale date in that script. Valve publishes no Armory odds, so the value per credit assumes each
rarity is 5 times rarer than the one below; say so wherever the figure is shown.
When too little of a reward is for sale (common for its stickers) the figure is a minimum, with
unlisted items as $0: always marked "min.", and never ranked among or named as a full value.

`/markets` and `/markets/{market}` (`skin-pages/markets.js`) show facts from
`markets-data.js`, not prices. Each value must come from the marketplace's own page, listed as a
source; unconfirmed ones stay `null`, and a source shows its own date or "undated", never the day
someone looked. The fee calculator was removed (the owner: no use for it); its address leads to `/markets`. The
fees there are separate from `utils/platformFees.js`, which the app uses; a test compares the base
rates. No verdicts, gambling sites or closed sites (GamerPay, BitSkins).

The pages' CSS and JS (`public/skin-pages/`, `public/pattern-tools/`) are sent with
`must-revalidate` (`vercel.json`). With a day's browser cache, new page HTML met old styles after a
deploy and the Armory table fell apart.

Lists on these pages are whole in the HTML, for Google and visitors without scripts; `page.js` shows the
first part and a button for the rest (`data-first` = how many, `data-rows` = how many rows, `data-list` = the
one the filter form works on). A capsule has over 1,000 stickers, 148,000 px on a phone. The logos in
`public/skin-pages/markets/` are smaller copies of `src/assets/platforms`: add one with a new marketplace, or
its slug to `NO_LOGO` in `markets.js`.

`/best…` and `/loadouts…` (`skin-pages/lists.js`) are built from the same prices: an item's price is
its cheapest wear, never StatTrak™ or Souvenir, and pages say so. The data has no colours, so
`colors.js` is our own pick
(look at the pictures before adding one). A weapon with no skin of a colour is left out of that loadout.
The one-weapon lists stay short, have a by-wear table and link `/skins/{weapon}`, whose title does not
say cheapest, so the two don't compete. One page per colour holds all its budgets, since separate pages per
budget would be near copies. `/loadouts` shows each colour's most expensive set (the owner's wish). A list under 3 items, or a loadout missing a slot, is noindex.

`/cases`, `/collections`, `/stickers`, `/charms` and `/agents`, with a page for each of their items, are these pages too
(`skin-pages/items.js`). A sticker and a sticker set have the same kind of address (`/stickers/{slug}`); the set wins.
Every place that shows a sticker, charm or agent links its own page, never a market (the owner's wish). Their names are a snapshot in `items-data.js`: run
`node scripts/build-item-pages.js` when Valve adds a case, collection, sticker or charm. It also asks the 3D view's
own lists which items it has and which charms look different per pattern; an item it lacks gets no 3D button until the next run. Cases, stickers,
charms and agents have their own price answer (`?skinPrices=items`, `skinroi:itemprices:1`): the skins'
answer alone was 3.4 MB in Dec 2026 and Vercel stops a response at 4.5 MB. A link to a case, collection
or sticker set shows its most expensive item (the owner's wish). Those pictures' prices are not shown on the lists
(the owner's wish). `roi()` in `render.js` is the coloured ROI of cases and trade ups: what comes back against the cost, minus 100%. The case return is an estimate
(Valve's odds published for China, even floats), said on the page. No case opening or gambling features.

These pages have the app's sidebar (`skin-pages/sidebar.js`, a copy of `Sidebar.jsx` without React: change
both; the links are one list, `src/shared/siteMenus.js`). The app's own links ("Track your profit") and the phone's tab bar only show for someone who has signed in, which
you do from the landing page; others get "Sign in with Steam" (`SIGN_IN_LINK`, lands on Import Inventory), in the sidebar and in the `TRACK` panel, which
is hidden once signed in. In the installed iPhone app `page.js` sends those buttons to the landing page, since the sign-in needs its code box there. `LANDING_LINK` ("See how it works") opens the landing page also for
visitors in the demo or guest mode. The app itself always shows its links, since the demo and guests need them. The CDN gives everybody the same page, so theme, name, picture and the
owner's links are filled in by `page.js` from localStorage, never by asking the server on each view. The account button opens a menu with Sign out (the owner
expected to sign out there, not to land on Settings); signing out stays on the page. `SUB_MENUS` has the
buttons under the open link; a page without a button of its own says which one to mark with `sub` in `layout()`.
From 768px the sheet scrolls, not the document, like the app, so the scrollbar looks the same and sits in the same place on
every page (the owner saw the difference). `page.js` therefore gives the sheet focus, for the keyboard, and restores its place on Back. The sidebar takes
224px from 768px up, so a layout that needs width must count that in its media query.
CPU is the tight budget here (4 h a month on Vercel's free plan, and the site is paused above it). Crawlers read
these pages at up to 80 a minute (measured 2 January 2027), and every deploy empties the CDN, so what one page costs is paid tens of
thousands of times a month: a millisecond a page is about half a minute per full crawl. So no `toLocaleString` (`num()` and `usd()` keep their
formatter), look prices up with `bestOf()` and `fromPrice()`, which remember them, and do no work when a file loads that only some pages
need. Measure with `process.cpuUsage()` over a few hundred pages. `robots.txt` asks crawlers for 10 s between pages and turns
away the ones that only collect link data or AI training text. Of 73,800 requests in a day, 34,100 came from Meta's network (AS 32934), mostly
under ordinary browser names, which `robots.txt` can't reach: that takes a rule in Vercel's firewall.
Changing `page.css` or `page.js` means a higher `?v=` in `render.js`.

## Portfolio tracker and inventory value

`/portfolio-tracker` (`skin-pages/portfolio.js`) is what Google can read about the app. Its button signs
in through Steam and lands on Import Inventory, which shows what the inventory is worth
(`utils/marketValue.js`). A paste-your-inventory tool without sign-in was tried and dropped: copying a
Steam ID and JSON was too much work (the owner). The values come from `?skinPrices=all`: every item, not
only the skins with a page, so cases and stickers count too. It has its own Redis key and is only
fetched when someone opens Import. They are Skinport, White.market and LIS-SKINS listings, so they differ from
Portfolio's sell prices.

## Price history

Three Vercel crons a day call `/api/items?savePrices=1` (`api/_lib/price-history.js`), which saves every
item's lowest price and number of listings on Skinport and White.market, cases and stickers too, not
only the skins with a page: a day that was missed can't be fetched afterwards. The first run that gets a
market saves it, the later ones only ask for markets still missing that UTC day. Needs `CRON_SECRET`.
It is kept in the backup database, since a full free database refuses writes and the main one holds
the portfolios; only without a backup database does it go to the main one, with a much lower limit. If a backup database is
added later, move `skinroi:pricehist:*` there. Saving stops at the
limit, and from 70% of it every run logs an error (and tells Sentry).
Keys are per market so one market's prices can be removed if it says no. Pages that show
the history must read it through the CDN, one weapon at a time, never per page view.

The chart "Price trend" on a skin's, case's, sticker's, charm's or agent's page does not use it, since it only began in
December 2026: it is CSMarketAPI's sales history (`api/_lib/price-trend.js`, credits in `prices.md`). Sales come from six markets
(Skinport, DMarket, White.market, Market.CSGO, CS.DEALS, SkinBaron), not CSFloat, YouPin or Buff163, and have no Doppler phases: a phase's page shows its lowest listing on Skinport and CSFloat instead.
The browser asks when the chart comes into view, and `robots.txt` keeps crawlers from it: with the prices in
the HTML, one crawl of the 30,000 pages would use up several days' credits.

## Public pattern pages

`/tools/pattern-checker`, `/patterns` and `/patterns/{skin}` (`api/_lib/pattern-pages/`,
`/api/items?patternPage=`) reuse the skin pages' shell. Only fade and blue gem skins get a page:
Doppler phases are on the skin pages, and a page without a number of its own is thin to Google.
The 3D view after a check is cstema.lt's free embed (`public/pattern-tools/viewer.js`): it gets the
link by message, so the privacy policy names it. The standard picture is there until the view has loaded, and stays if it fails. Portfolio's Create picture uses the same file.
A checked item is drawn like the top of a skin's page. Its rarity and lowest price are read out of that page's HTML
(`fromSkinPage` in `checker.js`: `.summary .kind`, `.summary .price`), so a change to `summaryPanel()` shows there too, or breaks it.
A Doppler's are its phase's page; without a float it gets no price, since the skin page's is the cheapest phase's. The view's blue is not exact, and the page says so for blue skins.
Rendering it ourselves would mean hosting about 12 GB of Valve's game files.
The checker reads the inspect link in the browser (`src/shared/inspectLink.js`), so Steam is never
asked; old S…A…D links can't be read at all. The link's checksum is not compared, since real links
don't all match the published formula. Fade skins with identical rankings share one canonical page.
Anything `scripts/build.js` requires needs its own exception in `.vercelignore`. The browser runs a copy of `src/shared` made before
`npm start` / `npm run build` (`scripts/copy-pattern-lib.js`, not committed). `/patterns` is sorted by the skins' own lowest price; no
allowed source prices single patterns.
The float preview on a skin's pages (`skin-pages/float-preview.js`, `public/skin-pages/float-preview.js`) is the same
view in the place of the skin's picture, with a slider under it (`cs3d:set`): one picture of the item, not two (the owner). It loads on a click or a drag, never by itself, since a first gun is up to 45 MB for the
visitor. The view's catalogue lacks the skins in `NOT_IN_VIEW`; a new skin may be missing there for a while, and then the panel
says that the view did not load. The owner wants no text about its maker beside it (its logo is in the view), and the facts
beside the picture as figures and cards in a panel, not as sentences (`summary()` in `render.js`; every other public page the same way with `pageHead()` or `topWith()` and `summaryPanel()`). Narrow wears are drawn wider than they are, so the slider isn't one even scale.
The same view, without float, is on sticker, charm and agent pages (`item-preview.js`): a charm has a slider for its pattern (0 to
100,000), a sticker one for how scraped it is, since stickers have no pattern. Both share `view-3d.js`, with the sign shown while it loads.
An item described by hand is written as inspect data (`encodeInspectItem`), which is how the 3D view gets its float.

## Trade up calculator

`/tools/trade-up-calculator`. The rules and their sources are written at the top of
`src/shared/tradeUp.js`: the recipes are from the game's `items_game.txt`; the float formula
(changed 22 October 2025) is measured by players, not published by Valve. Assumed, because
nobody knows: every knife finish is equally likely and a Doppler is worth its cheapest phase.
The page says so; keep it saying so.
The contract is after the `#` in the address, so a shared one is no new page for the CDN or
Google. An outcome nobody sells counts as $0 and the average is then marked "min.": a guessed
price could promise a profit that isn't there. Prices are the skin pages' sources.

## Public Collection

Public Collection (account menu, `pages/CollectionPage.jsx`): the user picks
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

## Privacy policy

`/privacy` and `/cookies` render `PrivacyPage.jsx` outside the app; name and contact come from
`REACT_APP_LEGAL_NAME` / `REACT_APP_CONTACT_EMAIL`. The site has no cookie banner because it only
sets its two sign-in cookies, counts visits without cookies and bundles its fonts. A new cookie,
tracker, or service that sees user data, or a new field in the owner's account list, means the
policy has to change with it.
