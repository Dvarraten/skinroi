---
version: 1
slug: "src-pages-landingpage-jsx"
primary_target: "src/pages/LandingPage.jsx"
related_targets: []
---

# Landing page (logged-out visitors)

Scope: src/pages/LandingPage.jsx. Mode: Persuade. Audience: active CS2 flippers (CSFloat, YouPin, Buff163). Job: understand SkinROI in one viewport and sign in with Steam or try the demo. Proof: real demo screenshots (public/landing/*.webp from `npm run landing:shots`), no testimonials or user numbers. Constraints: monochrome brand (PRODUCT.md), Dark default, Light must work, CSP self-only.

## Direction contract

THESIS: The page is a guided tour of the working app, not a marketing hero over a static picture. Refuses the centred headline + one screenshot + alternating feature rows.

OWN-WORLD: SkinROI's own zinc greys, white primary button, Inter with JetBrains Mono for figures; app panel shape (grey frame, darker inset, no outlines). Colour only from the skins and profit/loss inside the screenshots.

STORY: Visitor learns SkinROI finds underpriced skins, tracks profit after fees and imports trades by itself; believes it because they see each page working; signs in with Steam or opens the demo.

FIRST VIEWPORT: Slim nav. Left-aligned headline (2 lines) with the two actions on the right at the same baseline row on desktop. Below, filling the rest of the viewport: the tour frame. Left rail: four numbered chapters (Snipes, Portfolio, Trades, Analytics), the active one shows its sentence and a progress hairline; right (~70%): the active screenshot in an app-panel frame. Primary action: "Sign in with Steam" top right of the hero row.

FORM: guided product tour, position 7 on the ordered list (dealt lead), seed:5e70e6687fc5d819. Signature interaction: chapters auto-advance every 7 s with a filling hairline, pause on hover/focus, click or arrow keys to pick; screenshots crossfade 300 ms with a 6px blur settling (scale 1.01 to 1); reduced motion = no auto-advance.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

MOTION (2026-12-26): one authored film (`src/components/flow/`) in the first viewport, right under the headline; Ludvig asked for it on top, so the tour now sits below it under "Your trades, logged in a click". It replaces the three-step list. The same skins carry through sign-in, extension, import, trades, sale, Recent activity, Analytics and the spreadsheet export. Pausable, steps selectable, still pictures with reduced motion.

HEADLINE AND PUBLIC PAGES (2026-12-30): Ludvig chose "You trade. It keeps track." The markets row became "Check a skin before you buy it": Skin Prices with every market's logo, Pattern Checker and Trade Up Calculator with a real example each, and links to the other public pages.

THINGS TO TRY (2027-01-01): Ludvig wants the page very interactive. Film first, then a Karambit Case Hardened with pattern and float sliders (3D on demand), a trade up that five skins fly into and that draws a simulated result, and trades to log with one click, then the tour with one line per page. Pattern Checker and Trade Up Calculator lost their tiles, since those parts show them.
