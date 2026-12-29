// The public pages the app links to, in the sidebar and in the phone menu. The list is in
// shared/siteMenus.js; a new page gets its icon here.
import { Banknote, Box, Calculator, FileText, Layers, Package, Palette, Percent, ScanSearch, Shirt, Sticker, Store, Trophy } from "lucide-react";
import { SITE_MENUS } from "../shared/siteMenus";

const ICONS = {
  "/tools/pattern-checker": ScanSearch,
  "/tools/fee-calculator": Percent,
  "/tools/trade-up-calculator": Calculator,
  "/skins": Banknote,
  "/markets": Store,
  "/cases": Box,
  "/collections": Layers,
  "/stickers": Sticker,
  "/patterns": Palette,
  "/best": Trophy,
  "/loadouts": Shirt,
  "/armory": Package,
};

export const SITE_LINKS = SITE_MENUS.map(({ heading, links }) => ({
  heading,
  links: links.filter((l) => !l.headerOnly).map((l) => ({ ...l, icon: ICONS[l.href] || FileText })),
}));
