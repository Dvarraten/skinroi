// Shared platform list used by AddItemForm, HandleItemsPage, TransactionPage,
// ItemGrid and AboutPage. PLATFORMS is for buying (no fee: buying is free);
// SELL_PLATFORMS adds each platform's seller fee from platformFees.js.
import { formatPlatformFee } from "./platformFees";
import buff163Icon  from "../assets/platforms/buff163.webp";
import csfloatIcon  from "../assets/platforms/csfloat.webp";
import csmoneyIcon  from "../assets/platforms/csmoney.webp";
import skinswapIcon from "../assets/platforms/skinswap.webp";
import youpinIcon   from "../assets/platforms/youpin.webp";
import dmarketIcon  from "../assets/platforms/dmarket.webp";
import skinsIcon    from "../assets/platforms/skins.webp";

export const PLATFORMS = [
  { value: "buff163",  label: "Buff163",   icon: buff163Icon },
  { value: "csfloat",  label: "CSFloat",   icon: csfloatIcon },
  { value: "csmoney",  label: "CS.MONEY",  icon: csmoneyIcon },
  { value: "skinswap", label: "SkinSwap",  icon: skinswapIcon },
  { value: "dmarket",  label: "DMarket",   icon: dmarketIcon },
  { value: "youpin",   label: "Youpin",    icon: youpinIcon },
  { value: "skins",    label: "Skins.com", icon: skinsIcon },
  { value: "other",    label: "Other",     icon: null, emoji: "🔧" },
];

// `fee` is a getter so an own fee set in Settings shows up straight away.
export const SELL_PLATFORMS = PLATFORMS.map((p) =>
  p.value === "other" ? p : { ...p, get fee() { return formatPlatformFee(p.value); } });
