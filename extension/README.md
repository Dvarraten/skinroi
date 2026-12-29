# SkinROI Sync Extension

Browser extension that detects completed CS2 trades and pushes them to your
SkinROI portfolio's Handle Items queue.

## How it works

- **Background poll**: every 5 minutes the service worker calls Steam's
  `IEconService/GetTradeOffers/v1/` using a session-derived WebAPI token,
  extracts every accepted offer, and pushes new ones to SkinROI.
- **Dedup by tradeofferid**: Steam's canonical trade identifier is the
  dedup key, so a trade can never surface twice — no more "item reappears
  when its 7-day hold expires" bug.
- **Only post-pairing trades**: offers with `time_created < pairedAt` are
  filtered out client-side, so pairing the extension doesn't flood Handle
  Items with years of past trades.
- **Description resolution**: Steam's trade-offer API rarely ships
  descriptions, so the worker also fetches the user's inventory (ctx 2 +
  ctx 16) and maintains a persistent classid → name cache in
  `chrome.storage.local`. Outgoing items still get real names. Both contexts
  go to SkinROI for Import Inventory; ctx 16 is the items on trade hold.

Auth to SkinROI is a per-user secret from a one-time pairing flow (see below).
No Steam credentials leave your browser — the extension uses your existing
Steam session cookies.

## Install

[SkinROI Sync in the Chrome Web Store](https://chromewebstore.google.com/detail/skinroi-sync-cs2-trade-tr/kddpghplmdeckgpkjiholiclliedoede) (Chrome or Edge). It updates by itself.

## Load unpacked (development)

The store version can't talk to localhost, so load this folder instead. Turn
the store version off meanwhile, so the two don't both sync.

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right)
3. Click **Load unpacked** and select this `extension/` directory
4. The SkinROI icon appears in your toolbar

### Firefox

`npm run extension:zip` also writes `build-extension/skinroi-sync-firefox-{version}.zip`,
the same code with Firefox's manifest (140 or later, desktop). To try it, open
`about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and
pick the zip; it is gone again when Firefox closes. It talks to skinroi.com
only. Check it with `npx web-ext lint -s <unzipped folder>`.

## Pair with your SkinROI account

1. Open your SkinROI site (`https://www.skinroi.com`, or your
   dev URL via the popup's settings, the gear icon, under For developers)
2. Sign in via Steam
3. Open the account menu (your avatar), click **Connect the extension** and copy the 8-character code
4. Click the extension icon and paste the code (it connects by itself; a typed code needs **Connect**)
5. The popup switches to "Syncing your trades" and starts polling on the next tick

## Icons

Bundled — rasterised from `public/skinroi-icon.svg` at 16/32/48/128 into
`extension/icons/`. Regenerate any time the source SVG changes:

```bash
npm install --no-save sharp
node -e "const s=require('sharp'),f=require('fs');const svg=f.readFileSync('public/skinroi-icon.svg');[16,32,48,128].forEach(n=>s(svg).resize(n,n).png().toFile('extension/icons/'+n+'.png'));"
```

## Directory layout

```
extension/
├── manifest.json         Manifest V3
├── src/
│   ├── background.js     Service worker — polls Steam every 5 min
│   ├── popup/            Extension popup UI (pairing + activity log)
│   └── lib/
│       ├── access.js     Are Steam and SkinROI allowed in this browser
│       ├── keepalive.js  Keeps the background awake while it works
│       ├── config.js     Endpoints, storage keys
│       ├── skinroi.js    SkinROI API client (Bearer secret auth)
│       ├── steam.js      Session token + GetTradeOffers + normalizer
│       └── storage.js    chrome.storage.local wrapper (pairing, desc cache)
```
