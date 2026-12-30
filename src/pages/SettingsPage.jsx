// Account settings (account menu → Settings). Each group is a panel with one
// row per setting; every change applies at once, so there is no Save button.
// Stored in this browser (hooks/useSettings.js) and, signed in, with the account
// (hooks/useSettingsSync.js), so every device has the same. Only Theme and Hide
// amounts are per device.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Download, Upload, Moon, Sun, Monitor, Trash2 } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import DeleteAccountDialog from "../components/DeleteAccountDialog";
import Panel from "../components/Panel";
import PlatformPicker from "../components/PlatformPicker";
import { Input, Segmented, Select, Switch } from "../components/ui";
import { useFeedback } from "../components/feedback";
import { useSettings } from "../hooks/useSettings";
import { CURRENCIES } from "../hooks/useExchangeRate";
import { PLATFORMS, SELL_PLATFORMS } from "../utils/platforms";
import { PLATFORM_CONFIG } from "../components/PlatformBadge";
import { EXPORT_PERIODS, itemsInPeriod, periodRange } from "../utils/exportPeriod";
import { parseLimit } from "../utils/ignoredTrades";
import { usedMarkets } from "../utils/usedMarkets";
import { defaultPlatformFee } from "../utils/platformFees";

// Markets with a seller fee worth overriding (the 0% ones have nothing to change).
const FEE_MARKETS = ["csfloat", "youpin", "buff163", "dmarket", "csmoney", "skinport", "marketcsgo", "waxpeer", "whitemarket", "buffmarket", "lisskins", "csdeals", "skinbaron", "skins", "steam"];

// `open` lets a dropdown reach outside the panel.
function Group({ theme, title, intro, open = false, children }) {
  return (
    <Panel theme={theme} title={title} bodyClassName={open ? "p-0" : "p-0 overflow-hidden"}>
      {intro && <p className={`px-4 pt-3 pb-1 text-[11px] leading-snug ${theme.subtext}`}>{intro}</p>}
      <ul>{children}</ul>
    </Panel>
  );
}

// A switch row: the whole row is the switch.
function SwitchRow({ theme, ...props }) {
  return (
    <li className={`px-4 py-2.5 border-t first:border-t-0 ${theme.cardBorder}`}>
      <Switch theme={theme} {...props} />
    </li>
  );
}

// Label and hint on the left, a control on the right (stacked on phones).
function Row({ theme, label, hint, children }) {
  return (
    <li className={`px-4 py-3 border-t first:border-t-0 flex flex-col sm:flex-row sm:items-center justify-between gap-x-6 gap-y-2 ${theme.cardBorder}`}>
      <div className="min-w-0">
        <p className={`text-[13px] ${theme.text}`}>{label}</p>
        {hint && <p className={`text-[11px] leading-snug ${theme.subtext}`}>{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}

const pct = (fraction) => `${Math.round(fraction * 1000) / 10}%`;

function FeeRow({ theme, market, value, onChange }) {
  const meta = PLATFORMS.find((p) => p.value === market) || PLATFORM_CONFIG[market];
  const standard = defaultPlatformFee(market);
  const has = value !== "" && value != null;
  const n = parseFloat(value);
  const invalid = has && !(Number.isFinite(n) && n >= 0 && n <= 100);
  const custom = has && !invalid;
  return (
    <li className={`px-4 py-2 border-t first:border-t-0 flex items-center gap-3 ${theme.cardBorder}`}>
      {meta?.icon && <img src={meta.icon} alt="" className="w-4 h-4 rounded-sm object-contain shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className={`text-[13px] ${theme.text}`}>{meta?.label || market}</p>
        <p className={`text-[11px] ${invalid ? "text-loss" : theme.subtext}`}>
          {invalid ? "Use a number from 0 to 100" : `Standard ${pct(standard)}`}
        </p>
      </div>
      {custom && (
        <button type="button" onClick={() => onChange("")} className={`text-[12px] ${theme.subtext} ${theme.textHover}`}>
          Reset
        </button>
      )}
      <div className="w-24 shrink-0">
        <Input
          theme={theme}
          type="number"
          step="0.1"
          min="0"
          max="100"
          inputMode="decimal"
          suffix="%"
          compact
          value={value ?? ""}
          placeholder={String(Math.round(standard * 1000) / 10)}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${meta?.label || market} seller fee in percent`}
        />
      </div>
    </li>
  );
}

// Saved when the field is left, not per key: on the way from 10 to 5 the limit
// would be gone for a moment, and CSFloat trades would be added.
function TradeLimit({ theme, value, onChange }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]);
  const save = () => {
    const limit = parseLimit(text);
    setText(limit ?? "");
    if (limit !== (value ?? null)) onChange(limit);
  };
  return (
    <Input
      theme={theme}
      type="number"
      step="0.1"
      min="0"
      inputMode="decimal"
      prefix="$"
      compact
      value={text}
      placeholder="Off"
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      aria-label="Ignore trades under, in US dollars"
    />
  );
}

const outlineBtn = (theme) =>
  `inline-flex items-center gap-2 h-8 px-3 rounded-lg border text-[12px] font-medium transition-colors ${theme.cardBorder} ${theme.textSecondary} ${theme.itemHoverBg}`;

export default function SettingsPage({
  theme, themePref, onThemePref, displayCurrency, onDisplayCurrency,
  onExportCSV, onExportSheet, onImportCSV, items = [], signedIn = false, onAccountDeleted,
}) {
  const { settings, setSetting, rates } = useSettings();
  const { toast } = useFeedback();
  const fileRef = useRef(null);
  const cny = rates?.CNY;
  const fees = settings.fees || {};
  const itemCount = items.length;
  // The markets the user trades on or has an own fee for come first.
  const [allFees, setAllFees] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const mine = useMemo(() => usedMarkets(items, FEE_MARKETS), [items]);
  const own = [...mine, ...FEE_MARKETS.filter((m) => m in fees && !mine.includes(m))];
  const first = own.length ? own : FEE_MARKETS.slice(0, 2);
  const rest = FEE_MARKETS.filter((m) => !first.includes(m));

  const setFee = (market, value) => {
    const next = { ...fees };
    if (value === "" || value == null) delete next[market];
    else next[market] = value;
    setSetting("fees", next);
  };

  // The period both exports cover.
  const [period, setPeriod] = useState("all");
  const [dates, setDates] = useState({ from: "", to: "" });
  const range = useMemo(() => periodRange(period, dates), [period, dates]);
  const exportItems = useMemo(() => itemsInPeriod(items, range), [items, range]);
  const nothing = range != null && exportItems.length === 0;

  const exported = (count) => toast(`Exported ${count} item${count === 1 ? "" : "s"}`);
  // Before the account is deleted: always everything, whatever period is picked.
  const exportAllCsv = () => {
    onExportCSV();
    exported(itemCount);
  };
  const exportPeriodCsv = () => {
    onExportCSV(exportItems, range);
    exported(exportItems.length);
  };
  const exportSheet = async () => {
    try {
      await onExportSheet(exportItems, range);
      exported(exportItems.length);
    } catch {
      toast({ tone: "error", message: "Couldn't make the spreadsheet. Reload the page and try again." });
    }
  };

  return (
    <Page width="max-w-[720px]">
      <PageHeader theme={theme} title="Settings" hint={signedIn
        ? "Saved to your account. Theme and Hide amounts are set per device."
        : "Saved in this browser."} />

      {/* Fee and rate numbers here stay readable with Hide amounts on. */}
      <div className="space-y-4" data-amounts-visible>
        <Group theme={theme} title="Appearance">
          <Row theme={theme} label="Theme">
            <Segmented
              theme={theme}
              ariaLabel="Theme"
              value={themePref}
              onChange={onThemePref}
              options={[
                { value: "dark", label: "Dark", icon: Moon },
                { value: "light", label: "Light", icon: Sun },
                { value: "system", label: "System", icon: Monitor },
              ]}
            />
          </Row>
          <Row theme={theme} label="Currency" hint="Shown next to USD.">
            <div className="w-32">
              <Select
                theme={theme}
                ariaLabel="Currency"
                value={displayCurrency}
                onChange={onDisplayCurrency}
                align="right"
                options={CURRENCIES.filter((c) => c.code !== "USD").map((c) => ({ value: c.code, label: `${c.code} ${c.symbol}` }))}
              />
            </div>
          </Row>
          <SwitchRow
            theme={theme}
            checked={settings.hideAmounts}
            onChange={(v) => setSetting("hideAmounts", v)}
            label="Hide amounts"
            hint="Blurs prices and profit, but not fields you type in."
          />
        </Group>

        <Group theme={theme} title="Prices">
          <SwitchRow
            theme={theme}
            checked={settings.cnyForChinaMarkets}
            onChange={(v) => setSetting("cnyForChinaMarkets", v)}
            label="Type YouPin and Buff163 prices in RMB"
            hint={
              <>
                Saved in USD{cny ? <> at today's rate, <span className="font-mono tabular-nums">$1 = ¥{cny.toFixed(2)}</span></> : null}.
              </>
            }
          />
        </Group>

        <Group
          theme={theme}
          title="Seller fees"
          intro="Change it if you pay less than the standard. Sales you already logged keep their profit."
        >
          {[...first, ...(allFees ? rest : [])].map((m) => (
            <FeeRow key={m} theme={theme} market={m} value={fees[m]} onChange={(v) => setFee(m, v)} />
          ))}
          {rest.length > 0 && (
            <li className={`border-t ${theme.cardBorder}`}>
              <button
                type="button"
                aria-expanded={allFees}
                onClick={() => setAllFees((v) => !v)}
                className={`w-full px-4 py-2.5 flex items-center gap-1.5 text-[13px] ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
              >
                {allFees ? "Show fewer" : `Show all ${FEE_MARKETS.length} markets`}
                <ChevronDown size={14} className={`transition-transform ${allFees ? "rotate-180" : ""}`} />
              </button>
            </li>
          )}
        </Group>

        <Group theme={theme} title="Trades and selling">
          <SwitchRow
            theme={theme}
            checked={settings.csfloatAutoSync}
            onChange={(v) => setSetting("csfloatAutoSync", v)}
            label="Handle CSFloat trades automatically"
            hint="Added or marked sold for you when the price is known."
          />
          <SwitchRow
            theme={theme}
            checked={settings.youpinDefaultOnTrades}
            onChange={(v) => setSetting("youpinDefaultOnTrades", v)}
            label="Start incoming and outgoing trades on YouPin"
            hint="Trades with a CSFloat price still pick CSFloat."
          />
          <Row theme={theme} label="Ignore trades under" hint="By Buff163's lowest price. They stay off Trades and aren't added for you.">
            <div className="flex items-center gap-2">
              <Segmented
                theme={theme}
                small
                ariaLabel="What the limit counts for"
                value={settings.minTradeBy}
                onChange={(v) => setSetting("minTradeBy", v)}
                options={[{ value: "item", label: "Per item" }, { value: "trade", label: "Whole trade" }]}
              />
              <div className="w-24">
                <TradeLimit theme={theme} value={settings.minTradeUsd} onChange={(v) => setSetting("minTradeUsd", v)} />
              </div>
            </div>
          </Row>
          <Row theme={theme} label="Sell on Portfolio starts on" hint="The market picked first when you sell.">
            <div className="w-40">
              <PlatformPicker
                theme={theme}
                value={settings.defaultSellPlatform || "csfloat"}
                onChange={(v) => setSetting("defaultSellPlatform", v)}
                platforms={SELL_PLATFORMS.filter((p) => p.value !== "other")}
                hideFee
                ariaLabel="Default sell market"
              />
            </div>
          </Row>
        </Group>

        <Group theme={theme} title="Data" open>
          <Row theme={theme} label="Period to export" hint={range
            ? `${exportItems.length} of ${itemCount} items, by the day they were sold or bought.`
            : undefined}>
            <div className="w-full sm:w-[160px]">
              <Select theme={theme} value={period} onChange={setPeriod} options={EXPORT_PERIODS} ariaLabel="Period to export" />
            </div>
          </Row>
          {period === "custom" && (
            <Row theme={theme} label="From and to" hint="Leave one empty for no limit.">
              <div className="flex items-center gap-2">
                <Input theme={theme} type="date" className="flex-1 min-w-0 sm:w-[150px]" max={dates.to || undefined} value={dates.from} onChange={(e) => setDates((d) => ({ ...d, from: e.target.value }))} aria-label="From" />
                <Input theme={theme} type="date" className="flex-1 min-w-0 sm:w-[150px]" min={dates.from || undefined} value={dates.to} onChange={(e) => setDates((d) => ({ ...d, to: e.target.value }))} aria-label="To" />
              </div>
            </Row>
          )}
          <Row theme={theme} label="Export spreadsheet" hint="For Google Sheets or Excel.">
            <button type="button" onClick={exportSheet} disabled={nothing} className={`${outlineBtn(theme)} disabled:opacity-40 disabled:pointer-events-none`}>
              <Download size={13} /> Export
            </button>
          </Row>
          <Row theme={theme} label="Export CSV" hint="A backup you can import again.">
            <button type="button" onClick={exportPeriodCsv} disabled={nothing} className={`${outlineBtn(theme)} disabled:opacity-40 disabled:pointer-events-none`}>
              <Download size={13} /> Export
            </button>
          </Row>
          <Row theme={theme} label="Import CSV" hint="Adds the items from a SkinROI export.">
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => { onImportCSV(e.target.files?.[0]); e.target.value = ""; }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className={outlineBtn(theme)}>
              <Upload size={13} /> Import
            </button>
          </Row>
        </Group>

        {signedIn && (
          <Group theme={theme} title="Account">
            <Row theme={theme} label="Delete account" hint="Erases everything SkinROI has saved about you. It can't be undone.">
              <button type="button" onClick={() => setDeleting(true)} className={`${outlineBtn(theme)} text-loss`}>
                <Trash2 size={13} /> Delete account
              </button>
            </Row>
          </Group>
        )}
      </div>
      {deleting && (
        <DeleteAccountDialog
          theme={theme}
          itemCount={itemCount}
          onExport={exportAllCsv}
          onClose={() => setDeleting(false)}
          onDeleted={onAccountDeleted}
        />
      )}
    </Page>
  );
}
