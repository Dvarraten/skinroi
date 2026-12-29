// The public pages the app links to, in the sidebar and in the phone menu. They are made by
// api/ and need their rewrite in vercel.json (siteLinks.test.js), so add a link only
// once its page is on main.
import { Banknote, Package, Palette, Percent, ScanSearch, Store } from "lucide-react";

export const SITE_LINKS = [
  { heading: "Tools", links: [
    { href: "/tools/pattern-checker", label: "Pattern Checker", icon: ScanSearch },
    { href: "/tools/fee-calculator", label: "Fee Calculator", icon: Percent },
  ] },
  { heading: "Explore", links: [
    { href: "/skins", label: "Skin Prices", icon: Banknote },
    { href: "/markets", label: "Marketplaces", icon: Store },
    { href: "/patterns", label: "Patterns", icon: Palette },
    { href: "/armory", label: "Armory", icon: Package },
  ] },
];
