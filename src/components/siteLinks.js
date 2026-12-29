// The public pages the app links to, in the sidebar and in the phone menu. They are made by
// api/ and need their rewrite in vercel.json (siteLinks.test.js), so add a link only
// once its page is on main.
import { Banknote, Box, Layers, Package, Palette, ScanSearch, Sticker } from "lucide-react";

export const SITE_LINKS = [
  { heading: "Tools", links: [
    { href: "/tools/pattern-checker", label: "Pattern Checker", icon: ScanSearch },
  ] },
  { heading: "Explore", links: [
    { href: "/skins", label: "Skin Prices", icon: Banknote },
    { href: "/cases", label: "Cases", icon: Box },
    { href: "/collections", label: "Collections", icon: Layers },
    { href: "/stickers", label: "Stickers", icon: Sticker },
    { href: "/patterns", label: "Patterns", icon: Palette },
    { href: "/armory", label: "Armory", icon: Package },
  ] },
];
