// A skin as it looks in a public collection: a large picture, name, float and
// pattern, and nothing about money. With `onToggle` it is a checkbox, for
// picking items in the editor.
import React, { useState } from "react";
import { Check } from "lucide-react";
import { panelFrame, panelInset } from "./Panel";
import { CardTitle, parseItemName, WEAR_SHORT } from "./itemCardParts";
import PatternChip from "./PatternChip";
import PhaseChip from "./PhaseChip";
import RarityLine from "./RarityLine";
import StickerRow from "./StickerRow";
import { largeImage, useItemImage } from "../utils/itemImages";

function Picture({ item }) {
  const url = largeImage(useItemImage({ directIconUrl: item.iconUrl, name: item.itemName }));
  const [failed, setFailed] = useState(null);
  if (!url || failed === url) return null;
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(url)}
      className="relative h-[82%] w-[82%] object-contain drop-shadow-[0_10px_16px_rgba(0,0,0,0.45)]"
    />
  );
}

export default function ShowcaseCard({ theme, item, picked = false, onToggle }) {
  const { baseName, wear } = parseItemName(item.itemName);
  const pick = onToggle && {
    role: "checkbox",
    "aria-checked": picked,
    "aria-label": item.itemName,
    tabIndex: 0,
    onClick: onToggle,
    onKeyDown: (e) => {
      if (e.target === e.currentTarget && (e.key === " " || e.key === "Enter")) { e.preventDefault(); onToggle(); }
    },
    style: picked ? { boxShadow: `0 0 0 1.5px ${theme.pickedColor}` } : undefined,
  };
  return (
    <div className={`${panelFrame(theme)} min-w-0 flex flex-col ${onToggle ? "cursor-pointer select-none transition-shadow" : ""}`} {...pick}>
      <div className={`${panelInset(theme)} relative aspect-[4/3] flex items-center justify-center`}>
        <RarityLine name={item.itemName} />
        <Picture item={item} />
        {wear && (
          <span title={wear} className="absolute top-2 left-2 text-[10px] font-semibold tracking-wide px-1.5 py-0.5 rounded-md bg-black/50 text-slate-200">
            {WEAR_SHORT[wear]}
          </span>
        )}
        {onToggle && (
          <span
            aria-hidden="true"
            className={`absolute top-2 right-2 h-5 w-5 rounded-full inline-flex items-center justify-center transition-colors ${picked ? "" : "border border-zinc-500/50"}`}
            style={picked ? { backgroundColor: theme.pickedColor } : undefined}
          >
            {picked && <Check size={12} strokeWidth={3} style={{ color: theme.pickedTick }} />}
          </span>
        )}
        <div className="absolute bottom-2 right-2">
          <PhaseChip name={item.itemName} paintIndex={item.paintIndex} />
          <PatternChip name={item.itemName} seed={item.paintSeed} />
        </div>
        {(item.stickers || item.keychains) && (
          <div className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] flex">
            <StickerRow stickers={item.stickers} keychains={item.keychains} size={onToggle ? 24 : 30} theme={theme} />
          </div>
        )}
      </div>
      <div className="px-1.5 pt-2.5 pb-1.5">
        <CardTitle item={item} baseName={baseName} wear={wear} theme={theme} />
      </div>
    </div>
  );
}
