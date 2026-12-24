// PlatformBadge  — colored pill (icon + label) for a buy/sell platform.
// PlatformConfig — shared color + icon map used by PlatformBadge and callers
//                  that need raw config (e.g. building dropdown options).
import React from "react";

import buff163Icon  from "../assets/platforms/buff163.webp";
import csfloatIcon  from "../assets/platforms/csfloat.webp";
import csmoneyIcon  from "../assets/platforms/csmoney.webp";

import skinswapIcon from "../assets/platforms/skinswap.webp";
import youpinIcon   from "../assets/platforms/youpin.webp";
import dmarketIcon  from "../assets/platforms/dmarket.webp";
import skinsIcon    from "../assets/platforms/skins.webp";
import skinportIcon from "../assets/platforms/skinport.webp";
import marketcsgoIcon from "../assets/platforms/marketcsgo.webp";
import waxpeerIcon  from "../assets/platforms/waxpeer.webp";
import whitemarketIcon from "../assets/platforms/whitemarket.webp";
import buffmarketIcon from "../assets/platforms/buffmarket.webp";
import csdealsIcon  from "../assets/platforms/csdeals.webp";
import skinbaronIcon from "../assets/platforms/skinbaron.webp";
import lisskinsIcon from "../assets/platforms/lisskins.webp";
import steamIcon    from "../assets/platforms/steam.svg";

// Colors sourced from SAP Fiori Morning Horizon chart palette
// sapChart_OrderedColor_* from SAP/theming-base-content
export const PLATFORM_CONFIG = {
  buff163:  { label: "Buff163",  icon: buff163Icon  },
  csfloat:  { label: "CSFloat",  icon: csfloatIcon  },

  csmoney:  { label: "CS.MONEY", icon: csmoneyIcon  },
  skinswap: { label: "SkinSwap", icon: skinswapIcon },
  dmarket:  { label: "DMarket",  icon: dmarketIcon  },
  youpin:   { label: "Youpin",    icon: youpinIcon  },
  skins:    { label: "Skins.com", icon: skinsIcon   },
  steam:    { label: "Steam",    icon: steamIcon    },
  tradeit:  { label: "Tradeit",   icon: null        },
  // Markets from CSMarketAPI (Snipes and Compare markets). Logos from
  // CSMarketAPI's icon set, Waxpeer's and LIS-SKINS' are
  // their own, Buff.market's was supplied by the owner.
  skinport:    { label: "Skinport",     icon: skinportIcon    },
  marketcsgo:  { label: "Market.CSGO",  icon: marketcsgoIcon  },
  waxpeer:     { label: "Waxpeer",      icon: waxpeerIcon     },
  whitemarket: { label: "White.market", icon: whitemarketIcon },
  buffmarket:  { label: "Buff.market",  icon: buffmarketIcon  },
  csdeals:     { label: "CS.Deals",     icon: csdealsIcon     },
  skinbaron:   { label: "SkinBaron",    icon: skinbaronIcon   },
  lisskins:    { label: "LIS-SKINS",    icon: lisskinsIcon    },
  facebook: { label: "Facebook", icon: null         },
  other:    { label: "Other",    icon: null         },
};

// YouPin's logo is white line art: `logo-white` (index.css) flips it on light surfaces.
export const logoClass = (icon) => (icon && icon === youpinIcon ? "logo-white" : "");

export function PlatformBadge({ platform, size = "sm" }) {
  if (!platform) return null;
  const key = platform.toLowerCase();
  const config = PLATFORM_CONFIG[key] ?? PLATFORM_CONFIG.other;
  const imgSize = size === "xs" ? "w-3.5 h-3.5" : "w-4 h-4";
  const textSize = size === "xs" ? "text-[10px]" : "text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium ${textSize}`}
    >
      {config.icon && (
        <img
          src={config.icon}
          alt={config.label}
          className={`${imgSize} rounded-sm object-contain flex-shrink-0 ${logoClass(config.icon)}`}
        />
      )}
      {config.label}
    </span>
  );
}

export default PLATFORM_CONFIG;