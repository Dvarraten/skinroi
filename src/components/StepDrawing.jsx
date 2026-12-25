// Simple drawings of the CSFloat steps on the Connections page, in the theme's
// own colours. They are drawings, not screenshots: they show where to look, and
// the page says so. A real screenshot in public/connections/ replaces one.
import React from "react";

const LINE = "currentColor";

// A browser window with the part to click outlined.
function Window({ theme, label, children }) {
  return (
    <svg viewBox="0 0 320 132" role="img" aria-label={label} className={`mt-2 w-full max-w-sm rounded-lg ${theme.card} ${theme.subtext}`}>
      <g fill={LINE} opacity="0.35">
        <circle cx="12" cy="11" r="2.5" /><circle cx="20" cy="11" r="2.5" /><circle cx="28" cy="11" r="2.5" />
        <rect x="42" y="6" width="150" height="10" rx="5" opacity="0.5" />
      </g>
      <text x="50" y="13.5" fontSize="7" fill={LINE}>csfloat.com</text>
      <line x1="0" x2="320" y1="22" y2="22" stroke={LINE} opacity="0.2" />
      {children}
    </svg>
  );
}

const Bar = ({ x, y, w, h = 6 }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={LINE} opacity="0.25" />;

// The thing to press: filled, with a ring around it.
function Target({ x, y, w, h = 18, children }) {
  return (
    <g style={{ color: "var(--accent)" }}>
      <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx="8" fill="none" stroke={LINE} strokeWidth="1.5" strokeDasharray="4 3" />
      <rect x={x} y={y} width={w} height={h} rx="5" fill={LINE} opacity="0.16" />
      <text x={x + w / 2} y={y + h / 2 + 3} fontSize="8.5" fontWeight="600" textAnchor="middle" fill={LINE}>{children}</text>
    </g>
  );
}

const DRAWINGS = {
  "csfloat-login": {
    label: "Drawing: the sign-in button at the top right of csfloat.com",
    art: (
      <>
        <Bar x={14} y={34} w={44} h={8} /><Bar x={70} y={35} w={30} /><Bar x={108} y={35} w={30} />
        <Target x={228} y={31} w={76}>Sign in</Target>
        {[14, 90, 166, 242].map((x) => <rect key={x} x={x} y="66" width="64" height="54" rx="5" fill={LINE} opacity="0.12" />)}
      </>
    ),
  },
  "csfloat-developers": {
    label: "Drawing: the Developers tab on your CSFloat profile",
    art: (
      <>
        <circle cx="28" cy="42" r="11" fill={LINE} opacity="0.25" />
        <Bar x={48} y={35} w={70} h={7} /><Bar x={48} y={47} w={44} h={5} />
        <Bar x={18} y={75} w={36} /><Bar x={68} y={75} w={36} /><Bar x={118} y={75} w={36} />
        <Target x={172} y={69} w={74}>Developers</Target>
        <line x1="14" x2="306" y1="98" y2="98" stroke={LINE} opacity="0.2" />
        <Bar x={14} y={108} w={150} />
      </>
    ),
  },
  "csfloat-newkey": {
    label: "Drawing: the New key button, and the key to copy under it",
    art: (
      <>
        <text x="14" y="44" fontSize="9" fontWeight="600" fill={LINE}>API keys</text>
        <Target x={232} y={32} w={68}>New key</Target>
        <rect x="14" y="68" width="292" height="50" rx="6" fill={LINE} opacity="0.1" />
        <text x="26" y="84" fontSize="8" fill={LINE}>SkinROI</text>
        <text x="26" y="103" fontSize="10" letterSpacing="2" fill={LINE}>••••••••••••••••••••</text>
        <Target x={256} y={86} w={38}>Copy</Target>
      </>
    ),
  },
};

export default function StepDrawing({ theme, name }) {
  const drawing = DRAWINGS[name];
  return drawing ? <Window theme={theme} label={drawing.label}>{drawing.art}</Window> : null;
}
