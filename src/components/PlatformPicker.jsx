import React from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { menuKeys, useAnchoredMenu } from "../hooks/useAnchoredMenu";
import { menuClass } from "./ui";

// Shared dropdown for picking a buy/sell platform. Reused by AddItemForm
// (purchase platform) and ItemGrid (sell platform). The caller passes the
// list so each surface can carry its own options (e.g. AddItemForm has an
// "other" entry, the sell list does not).
//
// `platforms` shape: [{ value, label, icon?, fee? }]

function PlatformIcon({ platform, size = 14 }) {
  if (platform.icon) {
    return (
      <img
        src={platform.icon}
        alt={platform.label}
        className="rounded-sm object-contain flex-shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center flex-shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.9 }}
    >
      {platform.emoji || platform.label[0]}
    </span>
  );
}

// `hideFee` drops the "fee 2%" text from the trigger (narrow spots); the menu
// still lists fees. The menu is at least 200px wide and stays on screen.
export default function PlatformPicker({ value, onChange, theme, platforms, compact = false, hideFee = false, ariaLabel }) {
  const { open, close, toggle, anchorRef, menuRef, style } = useAnchoredMenu({ minWidth: 200 });

  const selected =
    platforms.find((p) => p.value === value) || platforms[0];

  return (
    <div className="relative">
      <button
        ref={anchorRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`field w-full ${compact ? 'h-7 px-2 text-xs' : 'h-9 pl-3 pr-2.5 text-sm'} flex items-center justify-between gap-2 rounded-lg border
          ${theme.input} ${theme.text}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <PlatformIcon platform={selected} size={compact ? 12 : 14} />
          <span className="truncate">{selected.label}</span>
          {selected.fee && !compact && !hideFee && (
            <span className={`${theme.subtext} text-xs`}>fee {selected.fee}</span>
          )}
        </span>
        <ChevronDown
          size={compact ? 11 : 14}
          className={`shrink-0 ${theme.subtext} transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={style}
            onKeyDown={(e) => menuKeys(e, close)}
            className={`pop-in ${menuClass(theme)}`}
            role="listbox"
          >
            {platforms.map((p) => {
              const isSelected = p.value === value;
              return (
                <button
                  key={p.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(p.value);
                    close(true);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 h-8 coarse:h-11 rounded-inner text-[13px]
                    ${isSelected ? theme.text : theme.textSecondary} ${theme.itemHoverBg}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <PlatformIcon platform={p} size={14} />
                    <span className="truncate">{p.label}</span>
                  </span>
                  {p.fee && (
                    <span className={`${theme.subtext} text-xs shrink-0`}>fee {p.fee}</span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
