// Currency converter popover (sidebar): two amounts on the panel's insets, the
// rate and its date on the frame below. Both amounts can be typed in. The
// lower currency is also the one prices are shown in across the app.
import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Copy, Check, ChevronDown } from "lucide-react";
import { CURRENCIES } from "../hooks/useExchangeRate";
import { panelFrame, panelInset } from "./Panel";
import { useBackCloses } from "../hooks/useBackCloses";

const MENU_HEIGHT = 264;
const MENU_GAP = 4;

const currencyNames = typeof Intl !== "undefined" && Intl.DisplayNames
  ? new Intl.DisplayNames(["en"], { type: "currency" })
  : null;
const currencyName = (code) => currencyNames?.of(code) || code;

function CopyButton({ theme, value, label }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handleCopy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!value}
      title={copied ? "Copied" : "Copy"}
      aria-label={copied ? "Copied" : label}
      className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-md disabled:opacity-30 disabled:cursor-not-allowed ${
        copied ? theme.text : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`
      }`}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

// The list is portaled to <body> so it can run past the popover's edge, and
// opens upward when there is no room below (the sidebar's popover sits low).
function CurrencySelect({ theme, value, onChange, label }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  useBackCloses(open, () => setOpen(false));

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - MENU_GAP >= MENU_HEIGHT;
      setPos(below
        ? { left: r.left, top: r.bottom + MENU_GAP }
        : { left: r.left, top: Math.max(8, r.top - MENU_GAP - MENU_HEIGHT) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open || !pos) return;
    menuRef.current?.querySelector('[aria-selected="true"]')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!btnRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const close = () => { setOpen(false); btnRef.current?.focus(); };

  const onMenuKey = (e) => {
    if (e.key === "Escape") {
      // Closes the list only, not the converter behind it.
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? "nextElementSibling" : "previousElementSibling";
      document.activeElement?.[next]?.focus();
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${currencyName(value)}`}
        onClick={() => setOpen((o) => !o)}
        className={`shrink-0 flex items-center gap-1 h-8 pl-2 pr-1.5 rounded-md text-[13px] font-medium ${theme.text} ${open ? theme.navActive : theme.itemHoverBg}`}
      >
        {value}
        <ChevronDown size={14} className={`transition-transform ${theme.subtext} ${open ? "rotate-180" : ""}`} />
      </button>
      {open && pos && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-label={label}
          data-currency-menu
          onKeyDown={onMenuKey}
          style={{ position: "fixed", ...pos, maxHeight: MENU_HEIGHT, zIndex: 9999 }}
          className={`pop-in r-menu w-60 overflow-y-auto border shadow-xl ${theme.material} ${theme.panelBorder}`}
        >
          {CURRENCIES.map(({ code }) => {
            const on = code === value;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => { onChange(code); close(); }}
                className={`w-full flex items-center gap-2 px-2.5 h-8 coarse:h-11 rounded-inner text-left text-[13px] ${theme.text} ${theme.itemHoverBg}`}
              >
                <span className="w-9 shrink-0 font-medium">{code}</span>
                <span className={`flex-1 min-w-0 truncate text-xs ${theme.subtext}`}>{currencyName(code)}</span>
                {on && <Check size={13} className="shrink-0" />}
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
}

function AmountRow({ theme, label, currency, onCurrency, symbol, amount, onAmount, disabled = false, inputRef }) {
  return (
    <div className={`field flex items-center gap-1 h-14 pl-1.5 pr-2 border border-transparent ${panelInset(theme)}`}>
      <CurrencySelect theme={theme} value={currency} onChange={onCurrency} label={`${label} currency`} />
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Amount in ${currencyName(currency)}`}
        value={amount}
        onChange={(e) => onAmount(e.target.value)}
        placeholder="0.00"
        disabled={disabled}
        className={`flex-1 min-w-0 h-full bg-transparent text-right text-lg font-mono tabular-nums ${theme.text} placeholder:text-zinc-500 focus:outline-none disabled:opacity-50`}
      />
      <span className={`shrink-0 pl-1 text-xs ${theme.subtext}`}>{symbol}</span>
      <CopyButton theme={theme} value={amount} label={`Copy ${currency} amount`} />
    </div>
  );
}

const rateFormat = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 5 });

export default function CurrencyConverter({
  theme, className = "",
  usdAmount, rmbAmount, sidebarRate, lastUpdated,
  handleUsdChange, handleRmbChange,
  currency1, setCurrency1, currency1Symbol,
  displayCurrency, setDisplayCurrency, currencySymbol,
}) {
  const firstRef = useRef(null);
  // Ready to type at once, but not on touch, where it would raise the keyboard.
  useEffect(() => {
    if (window.matchMedia?.("(hover: hover)").matches) firstRef.current?.focus();
  }, []);

  return (
    <section aria-label="Currency converter" className={`${panelFrame(theme)} ${className}`}>
      <h2 className={`flex items-center h-8 pl-3 pb-1 text-[13px] font-semibold ${theme.text}`}>Currency converter</h2>
      <div className="space-y-1.5">
        <AmountRow
          theme={theme} label="From" inputRef={firstRef}
          currency={currency1} onCurrency={setCurrency1} symbol={currency1Symbol}
          amount={usdAmount} onAmount={handleUsdChange}
        />
        <AmountRow
          theme={theme} label="To" disabled={!sidebarRate}
          currency={displayCurrency} onCurrency={setDisplayCurrency} symbol={currencySymbol}
          amount={rmbAmount} onAmount={handleRmbChange}
        />
      </div>
      <div className={`flex items-center justify-between gap-3 min-h-[32px] px-3 pt-1 text-[11px] ${theme.subtext}`}>
        <span data-amounts-visible className="font-mono tabular-nums whitespace-nowrap">
          {sidebarRate ? `1 ${currency1} = ${rateFormat.format(sidebarRate)} ${displayCurrency}` : "Loading rate…"}
        </span>
        {lastUpdated && <span className="text-right" title="When the rate was published">{lastUpdated}</span>}
      </div>
    </section>
  );
}
