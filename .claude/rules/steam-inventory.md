---
paths:
  - "src/pages/{ImportPage,UpdateInventoryPage,GoneFromSteam}.jsx"
  - "src/hooks/{useSteamInventory,useInventoryDetails,useImportBadge,useImportDismissed,useBlueTable}.js"
  - "src/utils/{inventory*,steamImport,skinFacts,stickers}.js"
  - "src/shared/{skinFacts,patternPercent,dopplerPhase,blueTable}.js"
  - "src/components/{PhaseChip,StickerRow,HoverCard,OnboardingChecklist,itemCardParts}.jsx"
  - "api/_lib/{steam-inventory,doppler-*}.js"
  - "scripts/{fetch-*,build-skin-facts,build-blue-table}.js"
---

# Steam inventory and item facts

## Onboarding + Steam import

`OnboardingChecklist` on Portfolio (connect the
extension, first item) for signed-in users until done or closed
(`skinroi-onboarding-done-{steamId}`). Every link to the extension uses
`shared/extensionStores.js` (Chrome Web Store and Firefox Add-ons; `extensionStore()` picks this browser's). "Import Inventory" (`pages/ImportPage.jsx`, opened from the Add page and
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
From 0.9.4 it also sends ctx 16, the items on trade hold (`protected`, read in the same poll already, so no
extra Steam request). Only the owner's own browser can read those. The server answers them apart, as
`held` (added to a server read while the copy is under 70 min old). Only Import lists them and the detail
backfill reads them; the badge and the forum post don't count them. Update Inventory counts an item
found among them as skipped, not gone. Their asset id
changes when the hold ends: items imported while locked are marked `importedOnHold` and claim the released
copy by name and float. The same claim covers items added from Trades, whose entry can carry the sender's asset id. Import leaves out locked items that are waiting on Trades. Imported ones carry no
hold date, since Steam's isn't read. The extension's copy is used first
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
seed, Doppler phase and stickers on unsold items that lack them, held ones included (by assetid,
or by name only when exactly one item and one free copy share it; never
overwrites), at most every 6 h per account, 30 min while a new skin lacks its float
(`utils/inventoryDetails.js`).

A trade offer names an item by the sender's asset id, but Steam gives it a new one in our inventory and
another when the hold ends, so an item from Trades rarely matches by assetid. Steam's trade history
has both ids: from 0.9.5 the extension sends the pairs (`tradedFrom`), rows carry the sender's as
`fromAssetid`, and that tells equal copies of a stack apart. It only works during the hold. New entries
on Trades get their details from the same copy on the server (`withInventoryDetails`, one Redis read of
the whole inventory, so only while a skin from the last 30 min has no float).

`asset_properties` also has the item's inspect data, as hex text. It is found by its shape, not by its property number.

## Doppler phase

Steam names every phase alike, but each has its own icon.
`api/_lib/doppler-icons.js` (written by `npm run items:update` from
ByMykel's `skins_not_grouped.json`) maps icon → paint index;
`paintIndexFromIcon` sets `paintIndex` on Steam inventory rows and on trades
the extension pushes (and on older pending entries in the state response).
`GET /api/items` does the same for saved items with an assetid but no phase
(`withPortfolioPhase`). Item pictures show the phase bottom right in its own
colours (`components/PhaseChip.jsx`, `DOPPLER_PHASE_COLORS` in `themes.js`). Manually added items carry the items.json
picture, which is one arbitrary phase, so the phase is never read from a
stored item's `iconUrl` on the site.

## Rarity and float range

Rarity and float range (`utils/skinFacts.js`, rules in `src/shared/skinFacts.js`): `public/skins.json` (18 KB
zipped, written by `npm run items:update` through `scripts/build-skin-facts.js`)
has one row per skin: rarity tier and lowest / highest float. `RarityLine` is a
2px line under the picture in the tier's colour, the only coloured line on a card (a sold one shows its profit as the figure) (`RARITY_COLORS`, knives and gloves gold) and
`FloatBar` shows where the float sits from FN to BS, the copy's own wear coloured by how good
the float is for it (`floatStep` / `floatColor`: green for 0.15-0.18 in FT, then a step per 0.03 over
amber to red, the same shares in the other wears; the Discord card has it too); both are in the shared card
parts, so Portfolio, Trades and Import have them, and in Portfolio's list view.

## Fade % and blue %

Fade % and blue % (`src/shared/patternPercent.js`): Fade, Amber Fade and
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

## Stickers and charms on cards

Trades and Portfolio cards show the
actual sticker / charm images (`components/StickerRow.jsx`); hovering or
tapping one opens a preview (big image, name, tournament, scrape) in
`components/HoverCard.jsx`. Stickers from
the extension (CSFloat inspect) carry `stickerId` = def_index; their images
come from `public/stickers/s{id % 32}.json` and `k.json` (charms), written by
`npm run stickers:update` (`scripts/fetch-stickers.js`, ByMykel/CSGO-API) and
loaded lazily per shard (`utils/stickers.js`). Steam import reads stickers
from the description HTML (`sticker_info` / `keychain_info`) with their
image URLs. Around 700 sticker names contain a comma ("(Gold, Champion)"), so the number of images
decides how many stickers there are. Older saved items can still hold empty rows from
that; read the lists through `realApplied` (`utils/stickers.js`).
