// The public pages the app links to, in the sidebar and in the phone menu. They are made by
// api/ and need their rewrite in vercel.json (siteLinks.test.js), so add a link only
// once its page is on main.
import { Banknote, Calculator, Package, Palette, ScanSearch } from "lucide-react";

export const SITE_LINKS = [
  { heading: "Tools", links: [
    { href: "/tools/pattern-checker", label: "Pattern Checker", icon: ScanSearch },
    { href: "/tools/trade-up-calculator", label: "Trade Up Calculator", icon: Calculator },
  ] },
  { heading: "Explore", links: [
    { href: "/skins", label: "Skin Prices", icon: Banknote },
    { href: "/patterns", label: "Patterns", icon: Palette },
    { href: "/armory", label: "Armory", icon: Package },
  ] },
];
