// SAP Fiori Morning Horizon chart palette (SAP/theming-base-content)
export const SAP_CHART_COLORS = {
  1:  "#168eff", // blue
  2:  "#c87b00", // orange
  3:  "#75980b", // olive green
  4:  "#df1278", // magenta
  5:  "#8b47d7", // purple
  6:  "#049f9a", // teal
  7:  "#0070f2", // royal blue
  8:  "#cc00dc", // violet
  9:  "#798c77", // muted sage
  10: "#da6c6c", // salmon
  11: "#5d36ff", // indigo
  12: "#a68a5b", // warm tan
  good:     "#30914c",
  bad:      "#f53232",
  critical: "#e26300",
  neutral:  "#758ca4",
};

// Shared semantic color constants — match tailwind.config.js custom colors.
// Use these everywhere instead of hardcoded hex strings.
export const PROFIT_COLOR = '#22c55e';
export const LOSS_COLOR   = '#ef4444';
export const WARN_COLOR   = '#f59e0b';
// The arrow beside "Added" in Trades' Recent activity (an event, not a gain,
// so it isn't green). Data colour only, never chrome.
export const ADDED_COLOR  = '#3b82f6';

// The game's own colour per rarity tier (tier numbers: src/utils/skinFacts.js):
// a faint glow behind the item's picture. Knives and gloves are gold.
export const RARITY_COLORS = [
  '#b0c3d9', '#5e98d9', '#4b69ff', '#8847ff', '#d32ce6', '#eb4b4b', '#e4ae39', '#ffcf40',
];

// The monthly recap image (utils/recapImage.js): always dark, whatever theme
// the user has, so shared pictures look the same.
export const RECAP_COLORS = {
  bg: '#151517', inset: '#202023', text: '#f7f7f8', subtext: '#a0a0a8', line: '#323237', shadow: 'rgba(0,0,0,0.6)',
  // Daily Recap (utils/dayRecapImage.js): its tiles and the large logo behind the skin.
  tile: '#202023', mark: '#1b1b1e',
};

// The item card in the CSFloat Watch's Discord messages (worker/src/card.js):
// the Dark theme's card, picture area and text.
export const CARD_COLORS = {
  card: '#202023', inset: '#111113', chip: 'rgba(0,0,0,0.6)', text: '#f7f7f8', subtext: '#a0a0a8',
};

// The exported spreadsheet (utils/exportSheet.js): darker green and red than on
// the site, since the cells are white.
export const SHEET_COLORS = {
  header: '#1a1a1e', headerText: '#ffffff', total: '#f1f1f3', line: '#e4e4e7',
  text: '#18181b', subtext: '#71717a', profit: '#15803d', loss: '#b91c1c',
};

// Colours of each Doppler phase, picked from the Steam pictures: the two that
// dominate the blade (from, to) and a lighter one for text on a dark chip.
// Phase 1-4 look different on Doppler and Gamma Doppler. See PhaseChip.jsx.
export const DOPPLER_PHASE_COLORS = {
  Doppler: {
    'Phase 1':     { from: '#e0457b', to: '#5b6fd6', text: '#c9a0f0' },
    'Phase 2':     { from: '#ff8ac4', to: '#d92a68', text: '#ff8fc0' },
    'Phase 3':     { from: '#1f9c8c', to: '#3a3fd0', text: '#6fc3e0' },
    'Phase 4':     { from: '#5b7cff', to: '#2c35b8', text: '#86a2ff' },
    Ruby:          { from: '#ff5a62', to: '#c4122a', text: '#ff6f76' },
    Sapphire:      { from: '#4b62ff', to: '#2417c9', text: '#7f8cff' },
    'Black Pearl': { from: '#6a5aa8', to: '#1b1636', text: '#b9aee2' },
  },
  'Gamma Doppler': {
    'Phase 1':     { from: '#1fa866', to: '#7f95e0', text: '#9dc0ee' },
    'Phase 2':     { from: '#4ff0c8', to: '#1c9a78', text: '#55e6c1' },
    'Phase 3':     { from: '#3fb648', to: '#35b0cc', text: '#74d6a0' },
    'Phase 4':     { from: '#b4d23c', to: '#35cfd8', text: '#6fdfe2' },
    Emerald:       { from: '#2df57c', to: '#0a8f3c', text: '#3fe880' },
  },
};

// Fade % and blue % on Fade / Case Hardened / Heat Treated pictures: the skin's
// own colours for the gem and one for the text. See PatternChip.jsx.
export const PATTERN_COLORS = {
  fade: { from: '#f7c744', via: '#e0508f', to: '#7b52d6', text: '#ffb48f' },
  blue: { from: '#6fb1ff', via: '#2f6df0', to: '#1a3fb0', text: '#8fc0ff' },
};

// Two calm themes with one accent, the same blue in both: navy on Light's blue-greys, a lighter
// shade of it on Dark's charcoal. It marks what is chosen, the main button and chart lines.
// Every other colour is data (profit, loss, warnings) or the skins themselves.
export const themes = {
  // ── Dark (default) ───────────────────────────────────────────────────────
  dark: {
    name: "Dark",
    dot: "bg-[#151517]",
    dotColor: "#151517",
    // The accent has two shades: #2f6db8 for surfaces with white text on them, and #7fb0ee for
    // what has to show on a dark card by itself (lines, text, icons, focus).
    accentColor: "#7fb0ee",
    // Ring and tick on picked cards (Import / Update Inventory): softer than accentColor.
    pickedColor: "#2f6db8",
    pickedTick: "#ffffff",
    // Charcoal in three steps: the app's edge and sidebar darkest (#0c0c0d), the page a
    // sheet with rounded corners on it (#151517), cards and panels lighter (#202023).
    shell: "bg-[#0c0c0d]",
    sheet: "bg-[#151517] md:my-3 md:mr-3 md:rounded-page md:overflow-hidden",
    bg: "bg-[#151517]",
    // Panels are one surface: the inset has the frame's colour.
    inset: "bg-[#202023]",
    // The picture area of an item card: darker, so the skin stands out.
    media: "bg-[#111113]",
    sidebar: "bg-[#0c0c0d]",
    sidebarBorder: "border-[#323237] md:border-transparent",
    card: "bg-[#202023]",
    cardHover: "hover:border-[#4a4a52]",
    cardBorder: "border-[#323237]",
    panel: "bg-[#2a2a2e]",
    // The same, a little see-through: menus and toasts, which float above the page.
    material: "bg-[rgb(42_42_46_/_var(--material))] backdrop-blur-xl backdrop-saturate-150",
    panelBorder: "border-[#3a3a40]",
    // Fields are filled, without a border of their own; focus draws one (.field).
    input: "bg-[#2a2a2e] border-transparent",
    inputSell: "bg-[#2a2a2e] border-transparent",
    tabActive: "bg-[#2f6db8] text-white",
    tabInactive: "bg-[#202023] text-[#d6d6da] hover:bg-[#2a2a2e] border border-[#323237]",
    accent: "text-[#f7f7f8]",
    accentBg: "bg-[#414148] hover:bg-[#51515a]",
    // Primary button: the one filled control on a page.
    primary: "bg-[#2f6db8] text-white hover:bg-[#2a62a6]",
    // The main button of a toolbar (+ Add, Hide filters, Add N to portfolio).
    action: "bg-[#2f6db8] text-white hover:bg-[#2a62a6]",
    // Soft button: a faint tint of the accent, for what stands beside a primary button or
    // on every card and row (Buy, Trades card actions), where a filled one would be too much.
    soft: "bg-[rgb(47_109_184_/_0.24)] text-[#a9cbf6] hover:bg-[rgb(47_109_184_/_0.4)]",
    navActive: "bg-[#2f6db8] text-white",
    // Small text beside the label on navActive.
    navActiveSub: "text-white/80",
    // The chosen row of a menu and the market on a card: grey, since they hold
    // logos and small grey text, and every card has one.
    rowActive: "bg-[#36363c] text-white",
    // The open page in the sidebar: quieter than navActive, on a darker surface.
    navCurrent: "bg-[rgb(47_109_184_/_0.22)] text-white shadow-[inset_3px_0_0_#7fb0ee] [&_svg]:text-[#7fb0ee]",
    subtext: "text-[#a0a0a8]",
    text: "text-[#f7f7f8]",
    textSecondary: "text-[#d6d6da]",
    textHover: "hover:text-[#f7f7f8]",
    itemHoverBg: "hover:bg-white/[0.06]",
    // A list row's own faint surface on an inset; rows sit a small gap apart.
    row: "bg-white/[0.03] hover:bg-white/[0.06]",
    soldCard: "bg-[#202023] border-[#323237]",
    sidebarItem: "bg-[#202023] hover:bg-[#2a2a2e] border-[#323237]",
    header: "bg-[#151517] border-b border-[#323237]",
    chartGrid: "#323237",
    chartAxis: "#a0a0a8",
    chartTooltipBg: "#2a2a2e",
    chartTooltipBorder: "#3a3a40",
    chartLine: "#7fb0ee",
    chartMuted: "#5c5c65",
    // Crosshair lines, and the text on its pills (pill = chartLine or data colour).
    chartCrosshair: "#85858f",
    chartPillText: "#111113",
    chartOnData: "#09090b",
    chartColors: ["#7fb0ee", PROFIT_COLOR, WARN_COLOR, LOSS_COLOR, SAP_CHART_COLORS[5], SAP_CHART_COLORS[6]],
  },

  // ── Light ────────────────────────────────────────────────────────────────
  light: {
    name: "Light",
    dot: "bg-[#e6ebf1]",
    dotColor: "#e6ebf1",
    accentColor: "#1f4b82",
    // Ring and tick on picked cards (Import / Update Inventory): softer than accentColor.
    pickedColor: "#1f4b82",
    pickedTick: "#ffffff",
    // Built like Dark: a navy edge and sidebar (#1b2a41), the page a sheet with rounded
    // corners on it (#d3dae3), cards and panels lightest (#f5f7fa), pictures on #e6ebf1.
    // Accents (selection, primary button, chart lines) are navy blue. Each surface
    // carries tone classes (index.css) that set the --t-* colours for what is on it.
    bg: "tone-light tone-page bg-[#d3dae3]",
    shell: "bg-[#1b2a41]",
    sheet: "tone-light tone-page bg-[#d3dae3] md:my-3 md:mr-3 md:rounded-page md:overflow-hidden",
    inset: "tone-light bg-[#f5f7fa]",
    media: "tone-light bg-[#e6ebf1]",
    sidebar: "tone-dark bg-[#1b2a41]",
    sidebarBorder: "border-[color:var(--t-line)] md:border-transparent",
    card: "tone-light bg-[#f5f7fa]",
    cardHover: "hover:border-[#8297b1]",
    cardBorder: "border-[color:var(--t-line)]",
    panel: "tone-light bg-[#f5f7fa]",
    material: "tone-light bg-[rgb(245_247_250_/_var(--material))] backdrop-blur-xl backdrop-saturate-150",
    panelBorder: "border-[color:var(--t-line)]",
    input: "bg-[color:var(--t-field)] border-transparent text-[color:var(--t-text)]",
    inputSell: "bg-[color:var(--t-field)] border-transparent text-[color:var(--t-text)]",
    tabActive: "bg-[color:var(--t-primary)] text-[color:var(--t-on-primary)]",
    tabInactive: "tone-light bg-[#f5f7fa] text-[#142033] hover:bg-[#ffffff] border border-[color:var(--t-line)]",
    accent: "text-[color:var(--t-text)]",
    accentBg: "bg-[#1f4b82] hover:bg-[#2a5d9e]",
    primary: "bg-[color:var(--t-primary)] text-[color:var(--t-on-primary)] hover:bg-[color:var(--t-primary-hover)]",
    action: "bg-[color:var(--t-soft)] text-[color:var(--t-text)] hover:bg-[color:var(--t-soft-hover)]",
    soft: "bg-[color:var(--t-soft)] text-[color:var(--t-text)] hover:bg-[color:var(--t-soft-hover)]",
    navActive: "bg-[color:var(--t-active)] text-[color:var(--t-text)]",
    navActiveSub: "text-[color:var(--t-subtext)]",
    rowActive: "bg-[color:var(--t-active)] text-[color:var(--t-text)]",
    navCurrent: "bg-white/[0.1] text-[color:var(--t-text)]",
    subtext: "text-[color:var(--t-subtext)]",
    text: "text-[color:var(--t-text)]",
    textSecondary: "text-[color:var(--t-text-2)]",
    row: "bg-[color:var(--t-row)] hover:bg-[color:var(--t-hover)]",
    textHover: "hover:text-[color:var(--t-text)]",
    itemHoverBg: "hover:bg-[color:var(--t-hover)]",
    soldCard: "tone-light bg-[#f5f7fa] border-[color:var(--t-line)]",
    sidebarItem: "tone-light bg-[#f5f7fa] hover:bg-[#ffffff] border-[#e6ebf1]",
    header: "tone-light tone-page bg-[#d3dae3] border-b border-[color:var(--t-line)]",
    // Charts always sit on a light inset.
    chartGrid: "#d5dde7",
    chartAxis: "#475569",
    chartTooltipBg: "#f5f7fa",
    chartTooltipBorder: "#e6ebf1",
    chartLine: "#1f4b82",
    chartMuted: "#8297b1",
    chartCrosshair: "#8297b1",
    chartPillText: "#ffffff",
    chartOnData: "#142033",
    chartColors: ["#1f4b82", PROFIT_COLOR, WARN_COLOR, LOSS_COLOR, SAP_CHART_COLORS[5], SAP_CHART_COLORS[6]],
  },
};
