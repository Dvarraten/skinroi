// Drawings for the steps in ConnectExtension.jsx: where to click in the browser.
// Drawn in the theme's text colour; what to press is in the accent colour.
import React from "react";

const LINE = "currentColor";
const ACCENT = "var(--accent)";

const Bar = ({ x, y, w, h = 6 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={LINE} opacity="0.25" />;

// SkinROI's mark, as in Logo.jsx (without its mask id, which must be unique).
const Mark = ({ x, y, size }) => (
  <svg x={x} y={y} width={size} height={size} viewBox="0 0 48 48">
    <rect x="3" y="3" width="42" height="42" rx="11" fill="none" stroke={LINE} strokeWidth="3" />
    <path d="M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5" transform="translate(0 -2)" fill="none" stroke={LINE} strokeWidth="4.6" strokeLinecap="round" />
  </svg>
);

const PUZZLE = "M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z";

const Ring = ({ x, y, w, h }) => <rect x={x} y={y} width={w} height={h} rx="7" fill="none" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />;

const Letter = ({ x, y, children }) => (
  <g>
    <circle cx={x} cy={y} r="8" fill={ACCENT} />
    <text x={x} y={y + 3.3} fontSize="9.5" fontWeight="700" textAnchor="middle" className="connect-letter">{children}</text>
  </g>
);

function Frame({ theme, label, height, children }) {
  return (
    <svg viewBox={`0 0 340 ${height}`} role="img" aria-label={label} className={`w-full rounded-lg ${theme.card} ${theme.subtext}`}>
      <g fill={LINE} opacity="0.35"><circle cx="13" cy="15" r="3" /><circle cx="23" cy="15" r="3" /><circle cx="33" cy="15" r="3" /></g>
      <rect x="46" y="8" width="210" height="14" rx="7" fill={LINE} opacity="0.12" />
      <line x1="0" x2="340" y1="30" y2="30" stroke={LINE} opacity="0.2" />
      {children}
    </svg>
  );
}

export const InstallDrawing = ({ theme, store }) => (
  <Frame theme={theme} height={104} label={`Press Add to ${store.browser} on ${store.host}`}>
    <text x="56" y="18" fontSize="7.5" fill={LINE}>{store.host}</text>
    <Mark x={18} y={48} size={34} />
    <text x="62" y="62" fontSize="11" fontWeight="600" fill={LINE}>SkinROI Sync</text>
    <Bar x={62} y={71} w={96} />
    <rect x="224" y="52" width="96" height="26" rx="13" fill={ACCENT} opacity="0.18" />
    <text x="272" y="68.5" fontSize="10" fontWeight="600" textAnchor="middle" fill={ACCENT}>Add to {store.browser}</text>
    <Ring x={218} y={46} w={108} h={38} />
  </Frame>
);

export const PasteDrawing = ({ theme, code, browser }) => (
  <Frame theme={theme} height={182} label={`A: press the puzzle piece in ${browser}'s toolbar. B: press SkinROI Sync. C: paste the code.`}>
    <text x="56" y="18" fontSize="7.5" fill={LINE}>skinroi.com</text>
    <svg x="290" y="7" width="16" height="16" viewBox="0 0 24 24"><path d={PUZZLE} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" /></svg>
    <Ring x={285} y={2} w={26} h={26} />
    <Letter x={273} y={15}>A</Letter>

    <rect x="184" y="40" width="144" height="38" rx="8" fill={LINE} opacity="0.1" />
    <Mark x={212} y={50} size={18} />
    <text x="237" y="62.5" fontSize="10" fontWeight="600" fill={LINE}>SkinROI Sync</text>
    <Ring x={206} y={45} w={106} h={28} />
    <Letter x={194} y={59}>B</Letter>

    <rect x="48" y="92" width="280" height="78" rx="8" fill={LINE} opacity="0.1" />
    <text x="76" y="112" fontSize="10" fontWeight="600" fill={LINE}>Paste the code here.</text>
    <rect x="76" y="124" width="150" height="30" rx="6" fill={ACCENT} opacity="0.12" />
    <text x="151" y="143.5" fontSize="13" letterSpacing="1.5" textAnchor="middle" fill={ACCENT} className="font-mono" data-amounts-visible>{code}</text>
    <Ring x={71} y={119} w={160} h={40} />
    <rect x="242" y="124" width="70" height="30" rx="6" fill={LINE} opacity="0.2" />
    <text x="277" y="142.5" fontSize="10" fontWeight="600" textAnchor="middle" fill={LINE}>Connect</text>
    <Letter x={59} y={139}>C</Letter>
  </Frame>
);
