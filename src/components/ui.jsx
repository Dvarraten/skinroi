// Shared form controls in the site's monochrome look: one height (36px), one
// border, focus marked on the border, selection in theme.navActive. Use these
// instead of native <select> / checkbox so every page reads the same.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, Package, Plus } from "lucide-react";
import { useBackCloses } from "../hooks/useBackCloses";

// Label above a control, with an optional hint under it or value on the right.
export function Field({ theme, label, hint, aside, className = "", children }) {
  return (
    <div className={className}>
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <span className={`text-xs font-medium ${theme.subtext}`}>{label}</span>
          {aside}
        </div>
      )}
      {children}
      {hint && <p className={`mt-1.5 text-[11px] leading-snug ${theme.subtext}`}>{hint}</p>}
    </div>
  );
}

// What "+ Add" offers, and the Add page's tabs. The values are page names
// (shared/pagePaths.js).
export const ADD_CHOICES = [
  { value: "add", label: "Item", icon: Package },
  { value: "deposit", label: "Deposit", icon: ArrowDownLeft },
  { value: "withdrawal", label: "Withdrawal", icon: ArrowUpRight },
];
const ADD_MENU_H = 106; // three 32px rows with their padding and border
// Pages that are a tab of Add.
export const isAddRoute = (route) => ADD_CHOICES.some((c) => c.value === route);

// "+ Add" in the Portfolio and Trades toolbars, 32px like the compact search
// beside it. A soft grey fill (theme.soft): it stands out from the outlined
// controls without competing with the page's filled buttons. Opens a menu of
// what to add; `onPick` gets the page to open.
export function AddButton({ theme, onPick, className = "" }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false); // opens upwards when the page ends too close below
  const ref = useRef(null);
  const btnRef = useRef(null);
  useBackCloses(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return undefined;
    ref.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = () => {
    const button = btnRef.current.getBoundingClientRect();
    const page = btnRef.current.closest("[data-page-scroll]")?.getBoundingClientRect();
    setUp((page?.bottom ?? window.innerHeight) - button.bottom < ADD_MENU_H + 12);
    setOpen(!open);
  };

  const onMenuKey = (e) => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      setOpen(false);
      btnRef.current?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = [...e.currentTarget.querySelectorAll('[role="menuitem"]')];
    const i = rows.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
    rows[(i + rows.length) % rows.length].focus();
  };

  return (
    <div ref={ref} className={`relative shrink-0 ${className}`}>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className={`flex items-center gap-1.5 h-8 pl-2.5 pr-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${theme.soft}`}
      >
        <Plus size={14} strokeWidth={2.25} /> Add
      </button>
      {open && (
        <div
          role="menu"
          aria-label="What to add"
          onKeyDown={onMenuKey}
          className={`pop-in absolute right-0 z-50 w-40 ${up ? "bottom-full mb-1" : "top-full mt-1"} p-1 rounded-lg border shadow-xl ${theme.panel} ${theme.panelBorder}`}
        >
          {ADD_CHOICES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onPick(value); }}
              className={`w-full h-8 px-2 flex items-center gap-2 rounded-md text-[13px] text-left ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`}
            >
              <Icon size={14} className={theme.subtext} /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Text or number field. `prefix` / `suffix` sit inside the border ("$", "%").
// `compact` is the 32px toolbar size (Portfolio search, Snipes header).
// `bare` drops the frame and fills its parent, for a field inside a surface
// that draws its own (PriceRow's soft price field on Trades cards).
export function Input({ theme, prefix, suffix, mono = false, compact = false, bare = false, className = "", disabled = false, type = "text", ...props }) {
  return (
    <div className={`flex items-center ${bare ? "h-full w-full" : `field ${compact ? "h-8" : "h-9"} rounded-lg border ${theme.input}`} ${disabled ? "opacity-50" : ""} ${className}`}>
      {prefix != null && <span className={`-mr-1.5 text-xs select-none ${bare ? `pl-2.5 ${theme.textSecondary}` : `pl-3 ${theme.subtext}`}`}>{prefix}</span>}
      <input
        type={type}
        disabled={disabled}
        onWheel={type === "number" ? (e) => e.currentTarget.blur() : undefined}
        {...props}
        className={`no-spin flex-1 min-w-0 w-full h-full bg-transparent ${compact ? "px-2.5 text-xs" : bare ? "pl-2.5 pr-0.5 text-[13px]" : "px-3 text-sm"} ${mono || type === "number" ? "font-mono" : ""} ${theme.text} placeholder:text-zinc-500 focus:outline-none disabled:cursor-not-allowed`}
      />
      {suffix != null && <span className={`shrink-0 ${bare ? "pr-2" : "pr-3 -ml-1.5"} text-xs select-none ${theme.subtext}`}>{suffix}</span>}
    </div>
  );
}

// Dropdown. options: [{ value, label }]. `compact` is the 32px header size;
// `toolbar` is the outlined, unfilled look of the Portfolio toolbar buttons
// (for page headers, next to segmented controls); `plain` is the same without
// the outline (Snipes header).
export function Select({ theme, value, onChange, options, ariaLabel, compact = false, toolbar = false, plain = false, align = "left", className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = options.find((o) => o.value === value) || options[0];
  useBackCloses(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Arrow keys step through the options without opening the menu.
  const onKeyDown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === selected.value);
    const next = options[Math.max(0, Math.min(options.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next.value !== selected.value) onChange(next.value);
  };

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKeyDown}
        className={`field w-full flex items-center justify-between gap-2 rounded-lg border ${
          plain
            ? `h-8 pl-2.5 pr-2 text-xs font-medium bg-transparent border-transparent ${theme.itemHoverBg} ${open ? theme.text : `${theme.textSecondary} ${theme.textHover}`}`
            : toolbar
            ? `h-8 pl-2.5 pr-2 text-xs font-medium bg-transparent ${theme.cardBorder} ${theme.cardHover} ${open ? theme.text : `${theme.textSecondary} ${theme.textHover}`}`
            : `${compact ? "h-8 pl-2.5 pr-2 text-xs" : "h-9 pl-3 pr-2.5 text-sm"} ${theme.input} ${theme.cardHover} ${theme.text}`
        }`}
      >
        <span className="truncate">{selected.label}</span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${theme.subtext} ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul
          role="listbox"
          className={`absolute z-50 mt-1 min-w-full max-h-64 overflow-y-auto py-1 rounded-lg border shadow-xl ${align === "right" ? "right-0" : "left-0"} ${theme.panel} ${theme.panelBorder}`}
        >
          {options.map((o) => {
            const on = o.value === selected.value;
            return (
              <li key={o.value} role="option" aria-selected={on}>
                <button
                  type="button"
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className={`w-full flex items-center justify-between gap-3 px-3 h-8 text-[13px] whitespace-nowrap ${on ? theme.text : theme.textSecondary} ${theme.itemHoverBg}`}
                >
                  {o.label}
                  {on && <Check size={13} className="shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// Two to four choices side by side. options: [{ value, label, icon? }].
// Selection that slides to the active option of a segmented control instead
// of jumping. Mark the active option with data-on="true"; the thumb measures
// it (and re-measures when the control resizes). `activeKey` changes when the
// selection does.
export function useSlideThumb(activeKey) {
  const ref = useRef(null);
  const [style, setStyle] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const on = el.querySelector('[data-on="true"]');
      setStyle(on ? {
        width: on.offsetWidth,
        height: on.offsetHeight,
        transform: `translate(${on.offsetLeft}px, ${on.offsetTop}px)`,
      } : null);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeKey]);
  return [ref, style];
}

export function SlideThumb({ theme, style, className = "rounded-md" }) {
  if (!style) return null;
  return (
    <span
      aria-hidden="true"
      className={`absolute left-0 top-0 pointer-events-none transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none ${theme.navActive} ${className}`}
      style={style}
    />
  );
}

// `small` is the Portfolio toolbar size (32px outside, 26px options, 12px text).
// The options sit on a filled track (theme.card) without an outline; on a panel, which has the
// same colour, only the selected option's fill shows. `plain` drops the track.
export function Segmented({ theme, value, onChange, options, full = false, small = false, plain = false, ariaLabel }) {
  const [ref, thumb] = useSlideThumb(value);
  return (
    <div ref={ref} role="radiogroup" aria-label={ariaLabel} className={`relative ${full ? "flex" : "inline-flex"} rounded-lg p-[3px] ${plain ? "" : theme.card}`}>
      <SlideThumb theme={theme} style={thumb} />
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            data-on={on}
            onClick={() => onChange(o.value)}
            className={`relative ${full ? "flex-1" : ""} flex items-center justify-center gap-1.5 ${small ? "px-2.5 h-[26px] text-xs" : "px-3 h-8 text-[13px]"} rounded-md font-medium whitespace-nowrap ${on ? theme.text : `${theme.subtext} ${theme.textHover}`}`}
          >
            {Icon && <Icon size={13} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// On / off row: the whole row is the switch.
export function Switch({ theme, checked, onChange, label, hint }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      onClick={() => onChange(!checked)}
      className="group w-full flex items-center justify-between gap-3 py-1.5 text-left active:!scale-100"
    >
      <span className="min-w-0">
        <span className={`block text-[13px] ${checked ? theme.text : theme.textSecondary}`}>{label}</span>
        {hint && <span className={`block text-[11px] leading-snug ${theme.subtext}`}>{hint}</span>}
      </span>
      <span
        className={`relative shrink-0 w-8 h-[18px] rounded-full transition-[background-color,opacity] ${checked ? "group-hover:opacity-80" : "bg-zinc-500/30 group-hover:bg-zinc-500/50"}`}
        style={checked ? { backgroundColor: theme.accentColor } : undefined}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full transition-transform duration-150 group-active:scale-90 ${checked ? `translate-x-3.5 ${theme.card}` : "bg-zinc-400"}`}
        />
      </span>
    </button>
  );
}

// Toggle pill for picking several of a few options (markets).
export function Chip({ theme, selected, onClick, icon, children }) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      onClick={onClick}
      className={`flex items-center gap-1.5 h-8 pl-2 pr-2.5 rounded-lg border text-[13px] font-medium ${
        selected ? `${theme.navActive} border-transparent hover:brightness-125` : `${theme.cardBorder} ${theme.cardHover} ${theme.subtext} ${theme.textHover}`
      }`}
    >
      {icon && <img src={icon} alt="" className={`w-3.5 h-3.5 rounded-sm object-contain ${selected ? "" : "opacity-50 grayscale"}`} />}
      {children}
    </button>
  );
}

// Small section title inside a panel or form.
export function SectionTitle({ theme, children, aside }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className={`text-[13px] font-medium ${theme.text}`}>{children}</h3>
      {aside}
    </div>
  );
}

// Several on / off choices in one bordered row, in the segmented look
// (Portfolio's sort control). value: array of the selected values.
// `onIcon` is an icon shown on the selected choices (e.g. EyeOff for "hidden"); `columns`
// lays the choices out in a grid of that many columns; `plain` drops the
// outline (inside a panel, where the surface already groups them).
export function ToggleGroup({ theme, value, onChange, options, ariaLabel, plain = false, columns, onIcon: OnIcon }) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${columns ? "grid" : "flex"} rounded-lg gap-0.5 ${plain ? "" : `border p-0.5 ${theme.cardBorder}`}`}
      style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            title={o.title}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={`flex-auto min-w-0 flex items-center justify-center gap-1 px-1 h-[26px] rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              on ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`
            }`}
          >
            {OnIcon && on && <OnIcon size={12} className="shrink-0" aria-hidden="true" />}
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// Slider with its label and value on one line above it. With `steps` the
// slider moves through that list (for prices, where 1 → 2 matters as much
// as 1000 → 2000); value is then the step's value.
export function Slider({ theme, label, display, value, onChange, min = 0, max = 100, step = 1, steps }) {
  const idx = steps ? stepIndex(steps, value) : null;
  const pos = steps ? idx : Number(value) || 0;
  const lo = steps ? 0 : min;
  const hi = steps ? steps.length - 1 : max;
  const fill = ((Math.min(Math.max(pos, lo), hi) - lo) / (hi - lo)) * 100;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 mb-1">
        <span className={`text-xs font-medium ${theme.subtext}`}>{label}</span>
        <span className={`text-xs font-mono ${theme.text}`}>{display}</span>
      </span>
      <input
        type="range"
        min={lo}
        max={hi}
        step={steps ? 1 : step}
        value={Math.min(Math.max(pos, lo), hi)}
        onChange={(e) => onChange(steps ? steps[Number(e.target.value)] : Number(e.target.value))}
        aria-label={label}
        aria-valuetext={display}
        className="slider"
        style={{ "--fill": `${fill}%` }}
      />
    </label>
  );
}

// Index of the first step at or above value (the last step if none is).
function stepIndex(steps, value) {
  const i = steps.findIndex((s) => s >= value);
  return i === -1 ? steps.length - 1 : i;
}

// Two-thumb slider for a min–max range over a list of steps. The first step
// means "no minimum" and the last "no maximum"; low / high are step values.
export function RangeSlider({ theme, label, display, steps, low, high, onChange }) {
  const a = stepIndex(steps, low);
  const b = stepIndex(steps, high);
  const last = steps.length - 1;
  const pct = (i) => (i / last) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className={`text-xs font-medium ${theme.subtext}`}>{label}</span>
        <span className={`text-xs font-mono ${theme.text}`}>{display}</span>
      </div>
      <div className="range-dual relative h-[18px]" style={{ "--from": `${pct(a)}%`, "--to": `${pct(b)}%` }}>
        <input
          type="range" min={0} max={last} step={1} value={a}
          aria-label={`${label} from`}
          onChange={(e) => onChange(steps[Math.min(Number(e.target.value), b)], high)}
        />
        <input
          type="range" min={0} max={last} step={1} value={b}
          aria-label={`${label} to`}
          onChange={(e) => onChange(low, steps[Math.max(Number(e.target.value), a)])}
        />
      </div>
    </div>
  );
}
