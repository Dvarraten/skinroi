// Shared platform list used by AddItemForm, HandleItemsPage, TransactionPage,
// ItemGrid and AboutPage. PLATFORMS is for buying (no fee: buying is free);
// SELL_PLATFORMS adds each platform's seller fee from platformFees.js.
import { formatPlatformFee } from "./platformFees";
import { PLATFORM_CONFIG } from "../components/PlatformBadge";

// Every market the site handles, the most used first. Labels and logos come
// from PLATFORM_CONFIG, so a market looks the same everywhere.
const ORDER = [
  "csfloat", "youpin", "buff163", "dmarket", "csmoney", "skinport", "buffmarket",
  "lisskins", "marketcsgo", "waxpeer", "whitemarket", "csdeals", "skinbaron",
  "skinswap", "skins", "tradeit", "steam",
];

export const PLATFORMS = [
  ...ORDER.map((value) => ({ value, ...PLATFORM_CONFIG[value] })),
  { value: "other", label: "Other", icon: null, emoji: "🔧" },
];

// `fee` is a getter so an own fee set in Settings shows up straight away.
export const SELL_PLATFORMS = PLATFORMS.map((p) =>
  p.value === "other" ? p : { ...p, get fee() { return formatPlatformFee(p.value); } });
