// Which portfolio item an outgoing trade sold: a small button on the card's
// label line that opens a list to pick from. It is drawn on the body, so the
// card keeps the height of every other card whatever there is to pick.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';
import { Input } from '../../components/ui';
import { useBackCloses } from '../../hooks/useBackCloses';
import { useBlueTable } from '../../hooks/useBlueTable';
import { patternKind, patternPercent } from '../../shared/patternPercent';
import { displayPhase } from '../../shared/dopplerPhase';
import { matchesItem } from '../../utils/itemSearch';
import { splitName, fmtUsd, fmtDate } from './cardParts';

const WIDTH = 272;
const MAX_H = 300;

// What tells copies of one skin apart, under the name.
function facts(c, blueTable) {
  return [
    splitName(c.itemName).wear,
    typeof c.floatValue === 'number' && c.floatValue.toFixed(4),
    patternPercent(c.itemName, c.paintSeed, blueTable)?.text,
    c.datePurchased && fmtDate(c.datePurchased),
  ].filter(Boolean).join(' · ');
}

function Menu({ theme, candidates, allActiveItems, selected, onPick, menuRef, style }) {
  const [query, setQuery] = useState('');
  const options = useMemo(() => {
    if (!query.trim()) return candidates.length ? candidates : allActiveItems.slice(0, 30);
    return allActiveItems
      .filter((it) => matchesItem(query, it.itemName, { phase: displayPhase(it), extra: [it.paintSeed] }))
      .slice(0, 30);
  }, [query, candidates, allActiveItems]);
  const blueTable = useBlueTable(options.some((c) => patternKind(c.itemName) === 'blue'));
  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Which item did you sell?"
      style={{ position: 'fixed', width: WIDTH, zIndex: 100, ...style }}
      className={`pop-in p-1.5 flex flex-col gap-1.5 rounded-lg border shadow-lg ${theme.panel} ${theme.cardBorder}`}
    >
      <Input theme={theme} compact autoFocus className="shrink-0" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your items" aria-label="Search your items" prefix={<Search size={13} />} />
      <ul className="min-h-0 overflow-y-auto">
        {options.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              aria-pressed={c.id === selected?.id}
              onClick={() => onPick(c)}
              className={`w-full px-2 py-1.5 flex items-center gap-2 rounded-md text-left ${c.id === selected?.id ? theme.navActive : theme.itemHoverBg}`}
            >
              <span className="flex-1 min-w-0">
                <span title={c.itemName} className={`block truncate text-[12px] font-medium ${theme.text}`}>{splitName(c.itemName).base}</span>
                <span className={`block truncate text-[11px] ${theme.subtext}`}>{facts(c, blueTable) || '\u00a0'}</span>
              </span>
              <span className={`shrink-0 font-mono text-[12px] ${theme.text}`}>{fmtUsd(c.purchasePrice)}</span>
            </button>
          </li>
        ))}
        {options.length === 0 && (
          <li className={`px-2 py-2 text-[12px] ${theme.subtext}`}>
            {query.trim() ? 'None of your items match.' : 'You hold no items.'}
          </li>
        )}
      </ul>
    </div>
  );
}

// `className` is for the cost: a narrow card hides it beside a profit, and the arrow
// stays to open the menu.
export default function MatchMenu({ theme, candidates, allActiveItems, selected, onPick, className = '' }) {
  const [style, setStyle] = useState(null); // the open menu's place, or null
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const open = !!style;
  useBackCloses(open, () => setStyle(null));

  const toggle = () => {
    if (open) { setStyle(null); return; }
    const r = btnRef.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const up = below < MAX_H && r.top > below;
    setStyle({
      left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)),
      maxHeight: Math.min(MAX_H, (up ? r.top : below) - 12),
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  };

  // A phone's keyboard resizes and scrolls the page, so only a click outside,
  // Escape or Back closes the menu.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!btnRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setStyle(null);
    };
    const onKey = (e) => { if (e.key === 'Escape') { setStyle(null); btnRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        aria-label={selected ? `Cost ${fmtUsd(selected.purchasePrice)}, pick another item` : undefined}
        title={selected ? `${selected.itemName}. Click to pick another item.` : 'Pick the item in your portfolio that you sold'}
        className={`inline-flex items-center gap-0.5 ${selected ? theme.textHover : 'text-warn'}`}
      >
        {selected ? <span className={className}>Cost {fmtUsd(selected.purchasePrice)}</span> : 'Pick item'}
        <ChevronDown size={11} className="shrink-0" />
      </button>
      {open && createPortal(
        <Menu
          theme={theme}
          candidates={candidates}
          allActiveItems={allActiveItems}
          selected={selected}
          onPick={(c) => { onPick(c.id); setStyle(null); }}
          menuRef={menuRef}
          style={style}
        />,
        document.body
      )}
    </>
  );
}
