// The stickers and charms on an item, as a row of small images (like
// CSFloat's cards). Scraped stickers are drawn fainter. Hovering (or tapping)
// one opens a preview card with a big picture, the name, the tournament and
// how scraped it is. When a card is too narrow for `size`, all of them shrink
// to stay on one line. Renders nothing for items without any.
import React, { useState } from 'react';
import HoverCard from './HoverCard';
import { itemPagePath } from '../shared/itemSlug';
import { useStickerRows } from '../utils/stickers';

// "Sticker | ZywOo (Gold) | Paris 2023" -> { title: 'ZywOo (Gold)', event: 'Paris 2023' }
export function splitStickerName(name = '') {
  const parts = name.replace(/^(Sticker|Charm|Patch) \| /, '').split(' | ');
  return { title: parts[0] || name, event: parts.slice(1).join(' · ') || null };
}

// Patches, highlight charms and slabs have no price page, nor has one whose name isn't known yet.
const hasPricePage = (name) => !/^Patch \||Highlight$|^(?:Charm \| )?Sticker Slab|^(?:Sticker|Charm)$/.test(name);

function Letter({ row, size, className = '' }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded bg-white/10 font-semibold text-zinc-300 ${className}`}
    >
      {row.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function StickerImage({ row, size }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, maxWidth: '100%', height: size, opacity: row.wear > 0 ? Math.max(0.35, 1 - row.wear * 0.7) : 1 };
  if (!row.src || failed) return <span style={style} className="inline-flex"><Letter row={row} size={size} className="text-[9px]" /></span>;
  return (
    <img
      src={row.src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      style={style}
      className="object-contain"
    />
  );
}

function StickerPreview({ row, theme }) {
  const [failed, setFailed] = useState(false);
  const { title, event } = splitStickerName(row.name);
  const kind = row.kind === 'charm' ? 'Charm' : 'Sticker';
  const scrapedPct = Math.round(row.wear * 100);
  return (
    <div className="w-[188px] p-1.5">
      <div className={`h-[120px] flex items-center justify-center rounded-lg ${theme.inset}`}>
        {row.srcLarge && !failed ? (
          <img
            src={row.srcLarge}
            alt=""
            onError={() => setFailed(true)}
            style={{ opacity: row.wear > 0 ? Math.max(0.45, 1 - row.wear * 0.6) : 1 }}
            className="h-24 w-24 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
          />
        ) : (
          <Letter row={row} size={56} className="text-xl" />
        )}
      </div>
      <div className="px-1.5 pt-2 pb-1">
        <p className={`text-[13px] font-semibold leading-snug ${theme.text}`}>{title}</p>
        <p className={`text-[11px] leading-snug mt-0.5 ${theme.subtext}`}>
          {event ? `${kind} · ${event}` : kind}
        </p>
        {row.kind === 'sticker' && (
          <p className={`text-[11px] leading-snug mt-1.5 ${scrapedPct > 0 ? theme.textSecondary : theme.subtext}`}>
            {scrapedPct > 0 ? <>Scraped <span className="font-mono">{scrapedPct}%</span></> : 'Not scraped'}
          </p>
        )}
        {hasPricePage(row.name) && (
          <a href={itemPagePath(row.kind, row.name)} className={`mt-1.5 inline-block py-1 text-[12px] font-semibold underline underline-offset-2 ${theme.text}`}>
            See price
          </a>
        )}
      </div>
    </div>
  );
}

export default function StickerRow({ stickers, keychains, size = 30, theme, className = '' }) {
  const rows = useStickerRows(stickers, keychains);
  if (rows.length === 0) return null;
  return (
    <div className={`inline-flex max-w-full items-center gap-0.5 ${className}`}>
      {rows.map((row) => (
        <HoverCard
          key={row.key}
          theme={theme}
          label={row.wear > 0 ? `${row.name}, ${Math.round(row.wear * 100)}% scraped` : row.name}
          className="relative z-10 inline-flex min-w-0 rounded transition-transform duration-150 hover:scale-125 focus-visible:scale-125 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
          content={<StickerPreview row={row} theme={theme} />}
        >
          <StickerImage row={row} size={size} />
        </HoverCard>
      ))}
    </div>
  );
}
