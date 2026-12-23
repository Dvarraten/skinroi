// Shared by the tabs of the CSFloat watch page.
import React from "react";
import PatternChip from "../../components/PatternChip";
import PhaseChip from "../../components/PhaseChip";
import { parseItemName } from "../../components/itemCardParts";
import { LOSS_COLOR, PROFIT_COLOR } from "../../themes/themes";
import { useItemImage } from "../../utils/itemImages";
import { lastedMs } from "../../utils/watchResults";

export const usd = (n) => (n == null ? "–" : `$${n.toFixed(2)}`);
export const signed = (n) => `${n < 0 ? "-" : "+"}$${Math.abs(n).toFixed(2)}`;
export const percent = (n, digits = 0) => (n == null ? "–" : `${(n * 100).toFixed(digits)}%`);
export const moneyColor = (n) => (n > 0 ? { color: PROFIT_COLOR } : n < 0 ? { color: LOSS_COLOR } : undefined);

export function duration(ms) {
  if (ms == null) return "–";
  const min = ms / 60000;
  if (min < 1) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 48 * 60) return `${(min / 60).toFixed(min < 600 ? 1 : 0)} h`;
  return `${Math.round(min / 1440)} days`;
}

// "Sold in 3 min" / "You bought it" / "Taken down"; nothing while it is up.
export function Outcome({ result: r, theme }) {
  if (!r || (r.state === "listed" && !r.boughtUsd)) return null;
  const text = r.boughtUsd ? "You bought it"
    : r.state === "gone" ? "Taken down"
      : lastedMs(r) == null ? "Sold" : `Sold in ${duration(lastedMs(r))}`;
  return <span className={`font-medium ${theme.textSecondary}`}>{text}</span>;
}

export function Figures({ theme, items }) {
  return (
    <dl className={`grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 rounded-xl p-4 mb-4 ${theme.card}`}>
      {items.map(({ label, value, note, style }) => (
        <div key={label} className="min-w-0">
          <dt className={`text-xs ${theme.subtext}`}>{label}</dt>
          <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${theme.text}`} style={style}>{value}</dd>
          {note && <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{note}</p>}
        </div>
      ))}
    </dl>
  );
}

// One item on a line: picture, name, a line of facts, and money on the right.
export function ItemLine({ theme, name, phase, seed, facts, value, valueNote, valueStyle, href }) {
  const { baseName, wear } = parseItemName(name);
  const image = useItemImage({ name });
  const Tag = href ? "a" : "div";
  return (
    <li>
      <Tag {...(href ? { href, target: "_blank", rel: "noreferrer" } : {})} className={`flex items-center gap-3 px-3 py-2 rounded-lg ${theme.itemHoverBg}`}>
        <span className="w-12 h-9 shrink-0">{image && <img src={image} alt="" loading="lazy" className="w-full h-full object-contain" />}</span>
        <span className="flex-1 min-w-0">
          <span className={`block text-[13px] font-medium leading-snug break-words ${theme.text}`}>
            {baseName}
            <PhaseChip small name={name} phase={phase} className="ml-1.5 align-[1px]" />
            <PatternChip small name={name} seed={seed} className="ml-1.5 align-[1px]" />
          </span>
          <span className={`mt-0.5 flex flex-wrap gap-x-2.5 text-[11px] ${theme.subtext}`}>
            {wear && <span>{wear}</span>}
            {facts}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block text-[13px] font-mono ${theme.text}`} style={valueStyle}>{value}</span>
          {valueNote && <span className={`block text-[11px] ${theme.subtext}`}>{valueNote}</span>}
        </span>
      </Tag>
    </li>
  );
}

export const Empty = ({ theme, children }) => <p className={`px-3 py-6 text-[13px] ${theme.subtext}`}>{children}</p>;
