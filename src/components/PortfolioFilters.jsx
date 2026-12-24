// Under Portfolio's toolbar: the filter menus (opened with the Filter
// button) and, while a search or filter narrows the list, what the listed
// items add up to.
import React from "react";
import { X } from "lucide-react";
import { Select } from "./ui";
import { PLATFORM_CONFIG } from "./PlatformBadge";
import { NO_FILTERS, PERIOD_OPTIONS, STATUS_OPTIONS, activeFilterCount } from "../utils/portfolioFilter";

const money = (v) => `$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (v) => `${v >= 0 ? "+" : "−"}${money(v)}`;
const marketLabel = (id) => PLATFORM_CONFIG[id]?.label || id;

// "All types", then each with its count. A picked one that has run out of
// items stays in the menu so it can be seen and undone.
function withAll(all, options, value) {
  const list = options.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }));
  if (value && !options.some((o) => o.value === value)) list.push({ value, label: `${marketLabel(value)} (0)` });
  return [{ value: "", label: all }, ...list];
}

export function FilterMenus({ theme, sold, filters, onChange, choices }) {
  const set = (key) => (value) => onChange({ ...filters, [key]: value });
  const menu = (key, label, options) => (
    <Select
      theme={theme}
      toolbar
      ariaLabel={label}
      className="min-w-[128px] flex-1 sm:flex-none"
      value={filters[key]}
      onChange={set(key)}
      options={options}
    />
  );
  return (
    <div role="group" aria-label="Filters" className="fade-in mt-2 flex flex-wrap items-center gap-2">
      {menu("type", "Item type", withAll("All types", choices.types, filters.type))}
      {menu("market", sold ? "Sold on" : "Bought on", withAll(
        sold ? "Sold anywhere" : "Bought anywhere",
        choices.markets.map((m) => ({ ...m, label: marketLabel(m.value) })),
        filters.market,
      ))}
      {sold
        ? menu("period", "Sold when", PERIOD_OPTIONS)
        : menu("status", "Trade hold", STATUS_OPTIONS)}
      {activeFilterCount(filters) > 0 && (
        <button
          type="button"
          onClick={() => onChange(NO_FILTERS)}
          className={`flex items-center gap-1 h-8 px-2 rounded-lg text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
        >
          <X size={12} /> Clear
        </button>
      )}
    </div>
  );
}

function Figure({ theme, label, value, tone, title }) {
  return (
    <span title={title} className="whitespace-nowrap">
      {label} <span className={`font-mono tabular-nums ${tone || theme.text}`}>{value}</span>
    </span>
  );
}

const toneOf = (v) => (v >= 0 ? "text-profit" : "text-loss");

export function ListTotals({ theme, sold, totals }) {
  const { count, cost, net, profit, priced, roi } = totals;
  if (!count) return null;
  const some = priced < count ? `${priced} of ${count} items have a sell price` : undefined;
  return (
    <p role="status" className={`mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs ${theme.subtext}`}>
      <span className={`font-medium ${theme.text}`}>{count} {count === 1 ? "item" : "items"}</span>
      <Figure theme={theme} label="Cost" value={money(cost)} />
      {sold ? (<>
        <Figure theme={theme} label="Sold for" value={money(net)} title="After the platform fees" />
        <Figure theme={theme} label="Profit" value={signed(profit)} tone={toneOf(profit)} />
        {roi != null && <Figure theme={theme} label="ROI" value={`${roi >= 0 ? "+" : "−"}${Math.abs(roi).toFixed(1)}%`} />}
      </>) : priced > 0 && (<>
        <Figure theme={theme} label="Sells for" value={money(net)} title={["Best market after fees", some].filter(Boolean).join(" · ")} />
        <Figure theme={theme} label="Profit now" value={signed(profit)} tone={toneOf(profit)} title={some} />
        {some && <span className="whitespace-nowrap">{priced} of {count} priced</span>}
      </>)}
    </p>
  );
}
