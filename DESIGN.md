---
name: SkinROI
description: Calm grey trading tool for CS2 skins with one blue accent; numbers first, quiet chrome.
colors:
  bg-base: "#0c0c0d"
  bg-panel: "#151517"
  bg-card: "#202023"
  bg-input: "#2a2a2e"
  bg-hover: "#38383f"
  border: "#323237"
  border-strong: "#4a4a52"
  text: "#f7f7f8"
  text-secondary: "#d6d6da"
  text-muted: "#a0a0a8"
  accent-fill: "#2f6db8"
  accent-line: "#7fb0ee"
  light-bg: "#d3dae3"
  light-sidebar: "#1b2a41"
  light-card: "#f5f7fa"
  light-picture: "#e6ebf1"
  light-selection: "#1f4b82"
  profit: "#22c55e"
  loss: "#ef4444"
  warn: "#f59e0b"
  added: "#3b82f6"
typography:
  body:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
  hint:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
  chip:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 600
  card-title:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  card-title-compact:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  page-title:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    letterSpacing: "-0.02em"
  numbers:
    fontFamily: "Hanken Grotesk Variable, monospace"
    fontSize: "13px"
    fontWeight: 500
rounded:
  md: "7px"
  inner: "8px"
  lg: "10px"
  btn: "12px"
  xl: "14px"
  sheet: "16px"
  page: "20px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-fill}"
    textColor: "#ffffff"
    rounded: "{rounded.btn}"
    height: "36px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.lg}"
    height: "36px"
  input:
    backgroundColor: "{colors.bg-input}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    height: "36px"
  toast:
    backgroundColor: "{colors.bg-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.xl}"
    height: "44px"
  dialog:
    backgroundColor: "{colors.bg-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.sheet}"
    width: "384px"
---

# SkinROI design system

The source of truth for tokens in code is `src/themes/themes.js` (theme
classes and hex constants), `tailwind.config.js` (colours, easing, 160 ms
default duration) and `src/index.css` (focus, selection, motion keyframes).
This file is the vocabulary: what to reach for and why. Use the Impeccable
skill in `.claude/skills/impeccable` (`/impeccable polish`, `audit`,
`animate`, `harden`) against it.

## Overview

A working tool in **Operate** mode: the user completes tasks (check holdings,
log a trade, act on a snipe). Calm by choice: neutral zinc greys in Dark, blue-greys in Light, one
blue accent in both for selection, the main button and chart lines, and other
colours only for data and the skins. Precision and restraint carry the brand;
the skin images are the only decoration.

## Colors

### Neutral
All chrome is zinc. `tailwind.config.js` maps every `slate-*` class to zinc.
Dark is charcoal in steps: `bg-base` (edge and sidebar), `bg-panel` (the page, a
sheet with rounded corners), `bg-card` (cards, panels), `bg-input`, `bg-hover`; item pictures sit
on #111113. Both themes use Hanken Grotesk for text and numbers, squircle corners (see Shapes) and, from
768px, item cards with the picture on the left. Borders are one hairline (`border`); `border-strong` for inputs
and card hover. Light has the same shape in blue-grey: a navy edge and sidebar (#1b2a41), a #d3dae3 page,
cards lightest (#f5f7fa) and pictures on #e6ebf1, so text colour follows the
surface (`tone-dark` / `tone-light`, adjusted by `tone-page`, in `index.css`).

### Data colours (the only colour)
`profit`, `loss`, `warn`, imported in components as `PROFIT_COLOR`,
`LOSS_COLOR`, `WARN_COLOR`. In Trades' Recent activity only a sold item's
profit or loss and the small arrow beside "Added" (`ADDED_COLOR`, blue) are
coloured; the words are plain text. Never use them for decoration, selection or
buttons (a destructive confirm button is the one exception).

### Named rules
- **One accent.** Blue marks what is chosen (`theme.navActive`), the main button
  (`theme.primary`, `theme.action`) and chart lines. Dark's fill is #2f6db8 and its lines
  #7fb0ee; Light's is #1f4b82. Never add a second hue.
- **No hex in components.** Use the theme constants (`.claude/rules/ui.md`).

## Typography

Hanken Grotesk for UI and numbers, with tabular numerals for prices, floats,
counts and other measured values (`font-mono` marks them). The sidebar keeps Inter. Sentence case everywhere; no uppercase
kickers or eyebrows above headings. Body 13px, labels 12px medium, hints 11px.

## Layout

Pages use `Page` and `PageHeader` (`components/PageHeader.jsx`). Left sidebar
on desktop, top bar + bottom tab bar on phones (16px gutters). Cards in
responsive grids; image first on item cards.

Panels (`components/Panel.jsx`, every page) share one shape:
a grey frame (`theme.card`, 14px radius, 6px padding) with a 13px semibold
title row, the main content in an inset (`theme.inset`, 8px radius). No
outlines on either: the two greys carry the shape (`panelFrame`, `panelInset`).
Small choices in a frame are 24px buttons at 11px, the selected one filled
with `theme.navActive` (Analytics periods, Trades markets via `MarketPills`);
a field on a frame is soft (faint grey fill, no outline) so the card isn't
boxes in boxes. Every card fills its grid cell (`h-full`) so a row has
one height and the action buttons line up at the bottom (`mt-auto`). Inside a
card: tight within a group (4–6px: name and its facts, field and its hint
line), generous between groups (16px: title, form, action). Optional hint
lines keep their height even when empty so rows don't jitter.

Item cards look the same on Portfolio and Trades (`components/itemCardParts.jsx`):
a dense grid (cards from 176px) with the compact card title (14px) under the
picture, 12px between columns and 16px between rows.

Tables of numbers (Snipes): every number is one line, centred on the row, so
the numbers share one baseline. A price has its market's logo before it (name on
hover), logos lined up at the column's left edge. Columns have fixed widths so they line up
from row to row, on phones too. Each row is a faint tile of
its own (`theme.row`) 4px from the next, not parted by lines; the header's sort and currency are `plain` (no outline). Only Profit is
large and coloured, ROI beside it is neutral.

Small multiples (the Analytics daily grid) fill their row with even cells
(`grid-cols-[repeat(n,minmax(0,1fr))]` + `aspect-square`) instead of wrapping.

## Elevation & Depth

Flat surfaces separated by hairline borders. Shadows only on things that float
above the page: menus, toasts, dialogs (soft, offset downward, never a glow).

## Shapes

Corners are Apple's continuous ones (squircles), not plain arcs. Fields 10px, filled buttons 12px,
cards, panels and toasts 14px, dialogs and sheets 16px, the page sheet 20px; chips and status dots full.

**Concentric:** what lies against the padding of something rounded gets the outer radius minus that
padding (a picture in a card 14 - 6 = 8, an option in a track 10 - 3 = 7). Use the `--radius-*`
tokens and `rounded-inner`, never px. Browser support is in `.claude/rules/ui.md`, "Corners".

Controls are 36px high (32px compact in headers). On touch screens menu rows, dialog buttons and
sliders are 44px, and smaller controls take the finger over 44px (`tap`, `tap-y`).

## Components

Form controls come from `components/ui.jsx`: `Field`, `Input`, `Select`,
`Segmented`, `Switch`, `Chip`. Feedback comes from
`components/feedback.jsx`: `useFeedback()` returns `{ toast, confirm }`, plus
`Spinner` and `EmptyState`.

### Buttons
- Buttons that add to the portfolio (+ Add, Add to portfolio, Add item,
  Record, Import) use `theme.soft`, a faint tint of the accent; the one in a toolbar
  (+ Add, Add N to portfolio) is filled (`theme.action`).
- One filled primary button per view (`theme.primary`); everything else is
  outline (`theme.cardBorder`) or text.
- Hover changes colour or background only, never position.
- Press: `scale: 0.97` for 160 ms (global in `index.css` for every
  `<button>`, skipped with reduced motion). Links styled as buttons add the
  `press` class. Don't add `active:scale-*` on top; it doubles the shrink.
- Page tabs (`PageTabs`: Holding / Sold, Incoming / Outgoing / Swaps) and segmented
  switches are a filled track (`theme.card`) with a filled selection: no outline, no
  underline. Tabs are 40px, the toolbar beside them 32px.
- Tabs and segmented switches (`Segmented`, the Analytics period, the Portfolio sort and
  view toggles) slide their selection with `useSlideThumb` + `SlideThumb` from
  `ui.jsx` (a spring, 420 ms) instead of jumping.
- Selected chips brighten on hover; switch rows darken the track on hover and
  stretch the knob while pressed; select triggers strengthen their border.
- A button that starts background work shows it: the Snipes refresh icon turns
  while the refresh runs (at least one turn).
- Loading: keep the label and width, put a `Spinner` before it, change the
  text to the ongoing verb ("Checking key…", "Disconnecting…"), disable.

### Feedback (states every action needs)
- **Success:** a toast says what happened in the product's words ("Sold
  AK-47 | Redline", "CSFloat connected"). One line, no exclamation marks.
- **Undo over confirm:** removing or changing portfolio data happens at once
  and the toast offers **Undo** (6 s, paused on hover; 3 s for
  "Added …", `brief`). Do not use
  `window.confirm` anywhere.
- **Confirm dialog** only for steps Undo can't reverse (disconnecting the
  extension, removing an API key): `await confirm({ title, text,
  confirmLabel, danger })`. Title is a question, text says the consequence.
- **Error:** inline next to the control that failed (red text with an icon),
  or a toast with `tone: 'error'` when there is no control to attach it to.
  Name the problem and the way out.
- **Loading:** skeletons (`components/Skeleton.jsx`) for content on its way,
  `Spinner` in buttons. Never show 0 or an empty state while loading.
- **Empty:** `EmptyState` with an icon, a short title and one line on how to
  fill it.

### Toasts
Bottom centre, above the phone tab bar, max 3 stacked. Neutral panel with a
hairline border; a check icon for success, a red alert icon for errors.

### Cards
`theme.panel` + `theme.cardBorder`, hover strengthens the border
(`theme.cardHover`) and nothing moves.

## Motion

- What slides or grows uses a spring without overshoot (`--spring`): tabs, switches, menus,
  toasts, dialogs. Colour feedback is 120-160 ms on `--ease-out`. Exits are faster than entrances.
- What a finger moves follows it exactly, can be caught halfway, keeps the finger's speed when let
  go and gives way softly past its edge (`utils/spring.js`). Only such a release may overshoot a little.
- Things leave the way they came, and menus grow from their button.
- Dialogs are sheets from the bottom edge on phones, to drag or flick away; a box in the middle from
  640px; the Snipes filters a drawer from the right on tablets (`components/Sheet.jsx`). Short confirm
  questions stay in the middle.
- On phones the item detail view swipes between skins.
- Cards that leave a list (Trades) play an exit first (`hooks/useCardExit.js`):
  added or sold = a check pops in, then the card lifts and fades (~520 ms);
  dismissed = quick fade and shrink (200 ms). The other cards glide into place
  (FLIP, 260 ms) instead of jumping.
- On Trades, an added or sold item's picture flies into the top row of
  Recent activity (`hooks/useFlyTo.js`: a fixed copy on a slight arc, 480 ms,
  then a small landing pop) while the card fades. When the list isn't on
  screen (phones, scrolled away) or motion is reduced, the card plays the
  check-and-lift exit instead.
- The Snipes filter panel is the exception that animates size (380 ms): its
  column closes while the panel slides out, so the list widens with it. Rows use
  `content-visibility: auto` to keep that cheap.
- Animate only `transform`, `opacity`, colours, blur and shadows (small knobs and thumbs may change width).
- `prefers-reduced-motion`: movement becomes a short fade; feedback stays.

## Do's and Don'ts

### Do
- Answer every click that changes data with a visible result.
- Reuse `ui.jsx` and `feedback.jsx` before writing a new control.
- Keep numbers in mono with tabular figures.
- Theme browser surfaces (focus ring, selection, caret, scrollbars) from
  `--accent`.

### Don't
- Add a second accent colour, gradient text, glows or decorative glass. Blur belongs to what floats: menus, toasts and the
  page behind a dialog, and turns solid with reduced transparency.
- Move elements on hover, or bounce anything that wasn't thrown by a finger.
- Use native `<select>`, checkboxes or `window.confirm`.
- Put a kicker/eyebrow label above a heading.
- Use a modal for something that doesn't need interruption.

## Landing page (Persuade)

The logged-out landing page (`pages/LandingPage.jsx`) is the one Persuade
surface; it keeps the app's world. Its brief and direction
contract live in `.impeccable/surfaces/src-pages-landingpage-jsx.md`.

- Hero: left-aligned two-line headline (Hanken Grotesk semibold, 2.5rem → 3.5rem →
  3.75rem, -0.035em), the two actions on the right of the same row.
- Guided tour below it, in the panel shape: chapters (Snipes, Portfolio,
  Trades, Analytics) on the left, tabs on phones; the active chapter's
  hairline fills over 7 s, then the tour moves on. Hover, focus or
  scrolling away pauses it; a click stops it; reduced motion turns it off.
  Shots crossfade in 300 ms with a 6px blur settling.
- Screenshots are real demo captures (`npm run landing:shots`, Dark and
  `SHOTS_THEME=light`), cropped to drop the app sidebar; phones crop per
  chapter (`crop` in `CHAPTERS`).
- Steps that carry an order use mono ordinals, not icon tiles. Market logos
  keep their colours (as in `MarketPills`); everything else is grey.
