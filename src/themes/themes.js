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

// Two monochrome themes. Colour is kept for data (profit, loss, warnings) and
// for the skins themselves; chrome, selection and primary buttons are neutral.
export const themes = {
  // ── Dark (default) ───────────────────────────────────────────────────────
  dark: {
    name: "Dark",
    dot: "bg-[#111114]",
    dotColor: "#111114",
    accentColor: "#fafafa",
    // Ring and tick on picked cards (Import / Update inventory): softer than accentColor.
    pickedColor: "#71717a",
    pickedTick: "#ffffff",
    bg: "bg-[#111114]",
    // Inside a card or panel frame: darker than the page so cards stand apart.
    inset: "bg-[#0e0e11]",
    // Sidebar / phone tab bar: a shade darker than the page so it reads as its own column.
    sidebar: "bg-[#0c0c0f]",
    card: "bg-[#1a1a1e]",
    cardHover: "hover:border-[#3a3a42]",
    cardBorder: "border-[#27272c]",
    panel: "bg-[#18181b]",
    panelBorder: "border-[#27272c]",
    // Fields are filled, without a border of their own; focus draws one (.field).
    input: "bg-[#202024] border-transparent",
    inputSell: "bg-[#202024] border-transparent",
    tabActive: "bg-white text-black",
    tabInactive: "bg-[#1a1a1e] text-zinc-300 hover:bg-[#222226] border border-[#27272c]",
    accent: "text-white",
    accentBg: "bg-[#3f3f46] hover:bg-[#52525b]",
    // Primary button: the one filled control on a page.
    primary: "bg-white text-black hover:bg-zinc-200",
    // Soft button: a lighter grey that stands out a little without the full
    // contrast of primary (toolbar "+ Add", Trades card actions).
    soft: "bg-zinc-700/70 text-white hover:bg-zinc-600/80",
    // The Steam logo is a white PNG: flip it where it sits on a light surface.
    iconOnPrimary: "invert",
    iconOnSurface: "",
    navActive: "bg-white/[0.07] text-white",
    subtext: "text-zinc-400",
    text: "text-white",
    textSecondary: "text-zinc-300",
    textHover: "hover:text-white",
    itemHoverBg: "hover:bg-white/[0.05]",
    soldCard: "bg-[#1a1a1e] border-[#27272c]",
    sidebarItem: "bg-[#1c1c20] hover:bg-[#232328] border-[#27272c]",
    header: "bg-[#111114] border-b border-[#27272c]",
    chartGrid: "#27272c",
    chartAxis: "#71717a",
    chartTooltipBg: "#1a1a1e",
    chartTooltipBorder: "#34343b",
    chartLine: "#e4e4e7",
    chartMuted: "#52525b",
    // Crosshair lines, and the text on its pills (pill = chartLine or data colour).
    chartCrosshair: "#71717a",
    chartPillText: "#0a0a0c",
    chartOnData: "#09090b",
    chartColors: ["#e4e4e7", PROFIT_COLOR, WARN_COLOR, LOSS_COLOR, SAP_CHART_COLORS[5], SAP_CHART_COLORS[6]],
  },

  // ── Light ────────────────────────────────────────────────────────────────
  light: {
    name: "Light",
    dot: "bg-[#6c757d]",
    dotColor: "#6c757d",
    accentColor: "#212529",
    // Ring and tick on picked cards (Import / Update inventory): softer than accentColor.
    pickedColor: "#343a40",
    pickedTick: "#f8f9fa",
    // Nine greys (coolors.co): #f8f9fa #e9ecef #dee2e6 #ced4da #adb5bd #6c757d
    // #495057 #343a40 #212529. The page is mid grey (light text) and the cards are lighter (dark text), so
    // text can't have one colour: each surface below carries `tone-dark` or
    // `tone-light` (index.css), which sets the --t-* colours for what is on it.
    bg: "tone-dark bg-[#6c757d]",
    inset: "tone-light bg-[#ced4da]",
    sidebar: "tone-dark bg-[#495057]",
    card: "tone-light bg-[#adb5bd]",
    cardHover: "hover:border-[#495057]",
    cardBorder: "border-[color:var(--t-line)]",
    panel: "tone-light bg-[#dee2e6]",
    panelBorder: "border-[color:var(--t-line)]",
    input: "bg-[color:var(--t-field)] border-transparent text-[color:var(--t-text)]",
    inputSell: "bg-[color:var(--t-field)] border-transparent text-[color:var(--t-text)]",
    tabActive: "bg-[color:var(--t-primary)] text-[color:var(--t-on-primary)]",
    tabInactive: "tone-light bg-[#adb5bd] text-[#212529] hover:bg-[#ced4da] border border-[color:var(--t-line)]",
    accent: "text-[color:var(--t-text)]",
    accentBg: "bg-[#495057] hover:bg-[#6c757d]",
    primary: "bg-[color:var(--t-primary)] text-[color:var(--t-on-primary)] hover:bg-[color:var(--t-primary-hover)]",
    soft: "bg-[#e9ecef] text-[#212529] hover:bg-[#f8f9fa]",
    iconOnPrimary: "[filter:var(--t-icon-on-primary)]",
    iconOnSurface: "[filter:var(--t-icon)] [mix-blend-mode:var(--t-icon-blend)]",
    navActive: "bg-[color:var(--t-active)] text-[color:var(--t-text)]",
    subtext: "text-[color:var(--t-subtext)]",
    text: "text-[color:var(--t-text)]",
    textSecondary: "text-[color:var(--t-text-2)]",
    textHover: "hover:text-[color:var(--t-text)]",
    itemHoverBg: "hover:bg-[color:var(--t-hover)]",
    soldCard: "tone-light bg-[#adb5bd] border-[color:var(--t-line)]",
    sidebarItem: "tone-light bg-[#ced4da] hover:bg-[#dee2e6] border-[#adb5bd]",
    header: "tone-dark bg-[#6c757d] border-b border-[color:var(--t-line)]",
    // Charts always sit on a light inset.
    chartGrid: "#adb5bd",
    chartAxis: "#495057",
    chartTooltipBg: "#dee2e6",
    chartTooltipBorder: "#adb5bd",
    chartLine: "#212529",
    chartMuted: "#6c757d",
    chartCrosshair: "#6c757d",
    chartPillText: "#f8f9fa",
    chartOnData: "#212529",
    chartColors: ["#212529", PROFIT_COLOR, WARN_COLOR, LOSS_COLOR, SAP_CHART_COLORS[5], SAP_CHART_COLORS[6]],
  },
};
