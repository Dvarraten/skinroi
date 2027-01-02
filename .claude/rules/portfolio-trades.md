---
paths:
  - "src/pages/PortfolioPage.jsx"
  - "src/pages/HandleItemsPage.jsx"
  - "src/pages/AnalyticsPage.jsx"
  - "src/pages/AddPage.jsx"
  - "src/pages/AddItemPage.jsx"
  - "src/pages/TransactionPage.jsx"
  - "src/pages/SettingsPage.jsx"
  - "src/pages/trades/**"
  - "src/components/{ItemGrid,PortfolioHero,PortfolioFilters,OverviewFigures,BalancePanel,EditItemModal,ItemDetailModal,PriceCheck,MonthRecapModal}.jsx"
  - "src/hooks/{useItems,useSteamSync,useCsfloatAutoSync,usePortfolioView,useSettings,useSettingsSync,useValueHistory,useFlyTo,useTradePrices}.js"
  - "src/utils/{portfolio*,trade*,ignoredTrades,swaps,balance,listing,priceCheck,recentActivity,export*,import*,xlsx,editItem,itemHistory,monthRecap,recapImage}.js"
  - "api/items/**"
  - "api/_lib/{settings,value-history}.js"
---

# Portfolio, Trades and Analytics

## Item persistence

Logged-in users → `GET/POST /api/items` backed by Redis.
Saves carry `baseVersion`; the server bumps `skinroi:items-ver:{steamId}` on
each save and answers 409 when another tab saved in between, so the stale tab
reloads instead of overwriting (`useItems`, chip in `SaveStatusChip`). A failed
save retries 5 s doubling to 60 s and shows "Not saved". The sidebar's data
status dot (`utils/freshness.js`) sums up extension, sync, sell prices and saving.
Guest users → `localStorage` key `cs2-trading-items`. Demo mode → nothing is
saved anywhere (see `public-pages.md`).

## Portfolio's list

Search, filters, sorting and totals are plain functions in `utils/portfolioFilter.js` with
`hooks/usePortfolioView.js`. The ⋯ menu is `itemActions` in `ItemGrid.jsx`. Edit
(`utils/editItem.js`) saves only changed fields, and a sold item's profit is worked out again with
the fee it sold with.

The list view (`ListRow`) shows the same facts as the cards and reuses their parts
(`SellPriceRow`, `SellForm`, `StickerRow`, `PhaseChip`, `HoldChip`): anything added to a card goes
in the row too. Names are split by `splitSkinName` (`src/shared/skinName.js`) into two lines that
never wrap, so the float row sits at the same height on every card.

## Trades page

`HandleItemsPage.jsx`, cards in `pages/trades/`. Cards only, no list view.

- Trade hold is not asked for: an incoming item is on hold for 7 days from the trade's
  `detectedAt` (`utils/tradeHold.js`) and is added as `pending` with `expectedDelivery` = hold end.
  App promotes it when that passes.
- Outgoing entries match a portfolio item by `assetid` first (`utils/tradeMatch.js`; Steam import
  and Trades both store it). Only without an id match is there a button on the card
  (`MatchMenu.jsx`, a popover, so the card never grows): the first same-name item is picked, ones
  without an assetid first. Near names and search are the user's own pick.
- "Recent activity" (`RecentPanel.jsx`) shows the newest 12 added or sold here or by
  `useCsfloatAutoSync`. Its log is `utils/recentActivity.js` (localStorage, sessionStorage in the
  demo), merged with portfolio items marked `addedVia` / `soldVia` or added from a trade, so other
  browsers and older automatic ones show too.
- `TradeCard` (`cardParts.jsx`) lies on its side on phones too. Incoming and outgoing cards have the
  same rows and height, and text lines never wrap. Widths are set by container size in `index.css`
  (`.trade-grid`, `.trade-card`, `.trade-actions`, `.trade-wide`); this page is wider than the others.
- The action button is faint until the card is ready, then `theme.soft`.
- Added cards fly to `data-fly-target="nav-portfolio"`, sold ones to their Recent activity row
  (`hooks/useFlyTo.js`).
- Adding, selling and dismissing offer Undo. `dismissWithUndo` in `useSteamSync.js` takes the trade
  off the list at once but tells the server first when the toast is gone (`onGone` in
  `feedback.jsx`) or the tab closes.

## Swaps

Swaps (`utils/swaps.js`, `pages/trades/SwapCard.jsx`): incoming and outgoing
entries of one Steam offer without CSFloat prices are one card on Trades' Swaps
tab. What the given skins cost, plus or minus cash, is split over the ones
received; the given ones are closed at cost with `swap: true`, so a plain swap
gives no profit and is left out of sales figures (`isPlainSwap`). Each received skin has
an optional Value field: with every value typed the card shows the profit (`swapProfit`), the values
become the new costs and the given skins are closed with that profit or loss.

Dismissing trades goes through one queue (`utils/dismissQueue.js`): the server rewrites the whole
pending list, so two dismisses at once bring one side back. `useClearHandledTrades` clears entries
the portfolio already shows as recorded from that trade.

## Ignored trades

"Ignore trades under" in Settings (`minTradeUsd`, `utils/ignoredTrades.js`) hides what is worth less
from Trades, its count and `useCsfloatAutoSync`, per item or by the whole trade (`minTradeBy`; the side
worth the most counts). Nothing is dismissed, so a lower limit brings them back, and a line under the
cards shows or dismisses them.

The price is always Buff163's lowest, also for CSFloat trades (Ludvig's choice), from csgotrader's free
file (`?sellPrices=1&refs=`, `hooks/useTradePrices.js`, a day in localStorage). Auto-sync therefore
waits for that price while a limit is set (`settled`), or it would add items that should be ignored;
when the file can't be reached those trades wait on the page. No price (all Dopplers) is never ignored,
nor a sent item the portfolio still holds, which would stay unsold there; a swap goes whole or not at
all. `tradeItems` on a pending entry is how many came in the same trade, so the rest of a partly
handled one doesn't fall under the limit. The server stores no price for a trade, so the extension
popup's waiting count still includes ignored ones.

## Price check

Price check (`utils/priceCheck.js`, `components/PriceCheck.jsx`): only on the
click on Add / Mark sold, a price far from the known one asks "Is this right?".
The reference is the sell price or an own earlier copy, else
`GET /api/items?sellPrices=1&ref={name}` (cached SteamDT row only, never a fetch).

## Listed for sale and storage units

Listed for sale and storage units (`utils/listing.js`): an item's ⋯ menu sets
`listed: { platform, price, at }` (chip with the price, amber when that market's
lowest listing is under it, `undercutBy`; the sell form starts on it) and
`inStorage`. Both are Status filters, and `withoutHeldNotes` drops them when the
item is sold or swapped.

## Portfolio Overview

`components/OverviewFigures.jsx`, numbers from `periodOverview` in `utils/portfolioStats.js`. Only
Profit, ROI, Bought and Sold (plus Balance, below), with no descriptive lines: the owner wants
numbers only. A period has at most 30 steps, and ROI is the running return ending at the headline
number.

## Balance

Balance (`utils/balance.js`): deposits after fee plus sales, minus purchases
and withdrawals, over all markets. It is a fifth row in Overview (a line through
the period) only for users with a deposit or withdrawal or who have set it
(`hasBalance`). "Set balance" on the Deposit and Withdrawal pages
(`components/BalancePanel.jsx`) stores the difference as the synced setting
`balanceAdjust`, so later trades keep moving it. A swap counts only its cash. The
demo can't set one.

## Inventory value

Inventory value (`components/PortfolioHero.jsx`): the headline and the
one line are market value after fees (value history + today's snapshot; days without one are
left out). Until two days have a value the line is what the held items cost, labelled "Cost".

## Portfolio value history

Portfolio works out today's market value (best
fresh YouPin/CSFloat price after fees per held item, cost for unpriced ones,
`utils/portfolioValue.js`) and `useValueHistory` posts it to
`/api/items?history=1` (`api/_lib/value-history.js`) the first time each day,
then at most every 6 h if it moved. Analytics draws the market value alone
(7 / 30 / 90 days or all time; the demo makes snapshots up with
`buildDemoValueHistory`).

## Settings

`hooks/useSettings.js` keeps the switches in localStorage `skinroi-settings` and shares them through
`SettingsContext`; App reads them early with `useSettingsState`. Own seller fees go through
`setFeeOverrides` in `utils/platformFees.js`, so every `getPlatformFee` caller gets them. YouPin and
Buff163 price fields can be in ¥ CNY: use `usePriceCurrency` wherever such a price is typed. The
theme is in `cs2-theme`.

## Settings sync

Settings sync (`hooks/useSettingsSync.js`, `api/_lib/settings.js`): settings
and currency come with `GET /api/items` and are saved with
`POST /api/items?settings=1`, 1.5 s after a change. The account's win over the
browser's. Theme and Hide amounts stay per browser. A new synced setting needs a
line in `SYNCED` and in `cleanSettings`.

## CSV

CSV (`exportCSV.js`, `importCSV.js`): the last column holds the whole item as
JSON, so an export imports back without loss; items already there are skipped.

## Spreadsheet export

Spreadsheet export (Settings, `utils/exportSheet.js`): an .xlsx with Summary,
Holding, Sold and Transactions sheets for Google Sheets / Excel. Real numbers and dates,
so it reads right in every locale; totals are formulas that follow the filters.
`utils/xlsx.js` is our own small file writer (no package), loaded on the click. It can't be
imported back; that is what the CSV is for. Text is always written as text cells, never
as formulas.

## Period to export

Period to export (`utils/exportPeriod.js`): Settings picks a period for both exports.
Sold items and transactions count on their sale day, held ones on the purchase day.
`onExportCSV()` without arguments always exports everything.

## Item detail view

Item detail view (`components/ItemDetailModal.jsx`): a click on an item's
picture or name on Portfolio opens it large, with float, stickers by name, sell
prices after fee and every copy of that skin the user has had
(`utils/itemHistory.js`). ← → step through the list as filtered. It reads only
prices already loaded: Compare markets costs credits, so it stays its own button.
Dialogs share their keyboard handling in `hooks/useDialog.js`.

## Picture of an item

Create picture (an item's ⋯ menu and its detail view; `components/ItemPictureModal.jsx`, `utils/itemPicture.js`)
draws the user's own copy, front and back, with cstema.lt's 3D view (`public/pattern-tools/viewer.js`, see
`public-pages.md`) in the user's browser: free, no key, and nothing of ours renders. Their mark is part of both pictures
and must stay, so draw them whole. The frame has to be on screen: browsers stop drawing one that isn't, which is why
it lies see-through behind the standard picture.

Steam's inspect data (`inspect` on an inventory row) has everything, also where stickers were moved to, and wins. Rows
carry it only with stickers, a charm or StatTrak™ (the count), to keep the list small in Redis, and from the extension only from 0.9.6. It
is looked up on the click, not stored on the item. Without it the data is written from what the item has: stickers
then sit in their standard places, which the popup says. No float or no Doppler phase means no picture, never a guess.

Once made, it is kept (`utils/savedPictures.js`) and shows instead of the standard picture on the item's card, list row
and detail view (the front only). It lives in the browser's IndexedDB, not on our server, which has no CPU, Redis space
or bandwidth to spare for it: another device and Public Collection show the standard picture, and Safari drops it after
a week without a visit. It is found by what the copy is (name, float, pattern, stickers), so it survives a sale or a new
id, and a scraped sticker asks for a new one. It is kept both under what the portfolio knew and what Steam added, since
the next sync writes the latter to the item. The demo keeps it in memory only.

## Monthly recap image

Monthly recap image (Analytics → Share a month, `MonthRecapModal.jsx`):
numbers from `utils/monthRecap.js` (counted like Overview), drawn on a canvas by
`utils/recapImage.js`; Share / Copy / Download, amounts can be left out. Steam's
image CDN sends no CORS header, so the canvas loads pictures through our own
`/steam-image/…` rewrite in `vercel.json`; `npm start` has no rewrite, so the
picture is missing there.
