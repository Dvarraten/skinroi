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
// Trades' Recent activity: an item added to the portfolio (an event, not a
// gain or loss, so it isn't green). Data colour only, never chrome.
export const ADDED_COLOR  = '#3b82f6';

// Two monochrome themes. Colour is kept for data (profit, loss, warnings) and
// for the skins themselves; chrome, selection and primary buttons are neutral.
export const themes = {
  // ── Dark (default) ───────────────────────────────────────────────────────
  dark: {
    name: "Dark",
    dot: "bg-[#111114]",
    dotColor: "#111114",
    accentColor: "#fafafa",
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
    dot: "bg-[#c8c9ce]",
    dotColor: "#c8c9ce",
    accentColor: "#18181b",
    bg: "bg-[#c8c9ce]",
    inset: "bg-[#dadbdf]",
    sidebar: "bg-[#bfc0c6]",
    card: "bg-[#eeeef0]",
    cardHover: "hover:border-zinc-500",
    cardBorder: "border-[#c4c5cb]",
    panel: "bg-[#f1f1f3]",
    panelBorder: "border-[#b3b4bb]",
    input: "bg-black/[0.045] border-transparent text-zinc-900 placeholder-zinc-400",
    inputSell: "bg-black/[0.045] border-transparent text-zinc-900 placeholder-zinc-400",
    tabActive: "bg-zinc-900 text-white",
    tabInactive: "bg-[#eeeef0] text-zinc-700 hover:bg-[#e3e3e7] border border-[#b3b4bb]",
    accent: "text-zinc-900",
    accentBg: "bg-zinc-600 hover:bg-zinc-500",
    primary: "bg-zinc-900 text-white hover:bg-zinc-700",
    soft: "bg-[#d0d1d6] text-zinc-900 hover:bg-[#c3c4ca]",
    iconOnPrimary: "",
    iconOnSurface: "invert",
    navActive: "bg-black/[0.06] text-zinc-900",
    subtext: "text-zinc-600",
    text: "text-zinc-900",
    textSecondary: "text-zinc-700",
    textHover: "hover:text-zinc-900",
    itemHoverBg: "hover:bg-black/[0.05]",
    soldCard: "bg-[#e3e3e7] border-[#c4c5cb]",
    sidebarItem: "bg-[#d3d4d9] hover:bg-[#c9cacf] border-[#b3b4bb]",
    header: "bg-[#c8c9ce] border-b border-[#b3b4bb]",
    chartGrid: "#c4c5cb",
    chartAxis: "#71717a",
    chartTooltipBg: "#f1f1f3",
    chartTooltipBorder: "#b8b8c0",
    chartLine: "#18181b",
    chartMuted: "#a1a1aa",
    chartCrosshair: "#a1a1aa",
    chartPillText: "#ffffff",
    chartOnData: "#09090b",
    chartColors: ["#18181b", PROFIT_COLOR, WARN_COLOR, LOSS_COLOR, SAP_CHART_COLORS[5], SAP_CHART_COLORS[6]],
  },
};
