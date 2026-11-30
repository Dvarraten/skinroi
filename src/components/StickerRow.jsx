// The stickers and charms on an item, as a row of small images (like
// CSFloat's cards). Scraped stickers are drawn fainter, and the tooltip names
// each one with how scraped it is. Renders nothing for items without any.
import React, { useState } from 'react';
import { useStickerRows } from '../utils/stickers';

function StickerImage({ row, size }) {
  const [failed, setFailed] = useState(false);
  const label = row.wear > 0
    ? `${row.name} (${Math.round(row.wear * 100)}% scraped)`
    : row.name;
  const style = { width: size, height: size, opacity: row.wear > 0 ? Math.max(0.35, 1 - row.wear * 0.7) : 1 };
  if (!row.src || failed) {
    return (
      <span
        title={label}
        style={style}
        className="inline-flex items-center justify-center rounded bg-white/10 text-[9px] font-semibold text-zinc-300"
      >
        {row.name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={row.src}
      alt={label}
      title={label}
      loading="lazy"
      onError={() => setFailed(true)}
      style={style}
      className="object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
    />
  );
}

export default function StickerRow({ stickers, keychains, size = 20, className = '' }) {
  const rows = useStickerRows(stickers, keychains);
  if (rows.length === 0) return null;
  const names = rows.map((r) => r.name).join(', ');
  return (
    <div
      aria-label={names}
      className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-black/45 backdrop-blur-sm ${className}`}
    >
      {rows.map((row) => <StickerImage key={row.key} row={row} size={size} />)}
    </div>
  );
}
