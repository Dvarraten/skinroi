# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

CS2 skin traders who buy and sell on several marketplaces (mainly CSFloat and
YouPin) and want one place to see what they hold, what they made and where to
buy next. The first user is the owner, who trades in volume (hundreds of trades
a week when the market is stable) and uses the site mostly in Dark mode on a
desktop, with the phone for quick checks.

## Product Purpose

SkinROI tracks a skin portfolio (holdings, sales, profit after fees), picks up
Steam trades through a browser extension so they don't have to be typed in, and
finds "snipes": listings priced under other marketplaces in real time.
Success is that the numbers are right without manual work and that a good deal
is seen before someone else buys it.

## Positioning

Trades come in by themselves from the user's own Steam session (extension), and
prices for sell decisions come from the markets the user actually trades on.
It is a working tool, not a price-comparison site.

## Operating Context

- Used next to marketplace tabs (CSFloat, YouPin) while buying and selling.
- Pages: Home (start, from the logo), Portfolio, Trades, Snipes, Analytics; Add from "+ Add",
  About from the ⓘ button, Connections and Settings from the account menu.
- Logged-out visitors see a landing page, a demo with example data, or guest
  mode (local storage only).

## Capabilities and Constraints

- React (CRA) + Tailwind 3 on Vercel, Upstash Redis. No TypeScript, no
  component library; shared controls live in `src/components/ui.jsx`, feedback
  (toasts, confirm dialog, spinner, empty state) in `src/components/feedback.jsx`.
- Product terms: "Holding", "Sold", "Trades", "Snipes", "pending" (on trade
  hold), "Mark received", "Sell".
- See CLAUDE.md for project rules and `.claude/rules/` for data flows.

## Brand Commitments

- Name written "SkinROI" in copy, logo is a monochrome S tile + lowercase
  "skinroi" (`src/components/Logo.jsx`).
- Minimalist by the owner's choice: neutral greys and one blue accent, the same hue
  in Dark and Light. Other colours are only for data (profit, loss, warnings) and the skins.
- Dark is the default theme; Light must also work.

## Evidence on Hand

Demo portfolio, demo trades and example snipes in `src/utils/demo*.js`.
Landing screenshots in `public/landing/`. No testimonials or user numbers:
never invent them.

## Product Principles

1. Numbers first: prices, profit and status are the content; chrome stays quiet.
2. Every action answers: the user always sees that something happened, and can
   undo it when it removed or changed data.
3. Fast over showy: feedback is immediate, motion is short and never blocks.
4. Honest state: show loading, stale or failed data as such, never as zero.

## Accessibility & Inclusion

Visible keyboard focus everywhere, `prefers-reduced-motion` respected, text
contrast at least 4.5:1 in both themes.
