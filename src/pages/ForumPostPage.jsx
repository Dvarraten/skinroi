// Owner-only page (ADMIN_STEAM_IDS, like Site statistics): turns the items the
// owner holds into a ready-to-paste Steam CS2 trading forum post, with a
// clickbait title, a directory-tree inventory split into knives / gloves /
// skins, and copy buttons. Read-only: it never changes the portfolio. The
// settings (trade link, toggles) stay in this browser's localStorage.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, ExternalLink, RefreshCw, Shuffle } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Field, Input, Segmented, Switch, SectionTitle } from "../components/ui";
import { EmptyState, Spinner, useFeedback } from "../components/feedback";
import ForumPreview from "../components/ForumPreview";
import Panel from "../components/Panel";
import { useBlueTable } from "../hooks/useBlueTable";
import { patternKind } from "../shared/patternPercent";
import {
  forumGroups, forumBody, itemsFromInventory, withInventoryDetails, titleOptions,
  heldCounts, countChanges, cleanTradeUrl, CS2_TRADING_FORUM_URL, TITLE_MAX, DEFAULT_ICONS,
} from "../utils/forumPost";

const STORE_KEY = "skinroi-forum-post";
// What the list held when the post was last copied: { source, counts }.
const COPIED_KEY = "skinroi-forum-post-copied";
const TRADE_LINK_PAGE = "https://steamcommunity.com/my/tradeoffers/privacy";
// The list follows the inventory: read again this often while the page is
// visible, and on coming back to it after at least FOCUS_MS.
const REFRESH_MS = 5 * 60 * 1000;
const FOCUS_MS = 60 * 1000;
const DEFAULTS = {
  source: "steam", floats: true, prices: false, holds: true, minPrice: 5, monospace: false, longRows: "below",
  tradeUrl: "", note: "", view: "preview", excluded: [], icons: DEFAULT_ICONS,
};
const readSettings = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { ...DEFAULTS, ...saved, icons: { ...DEFAULT_ICONS, ...(saved.icons || {}) } };
  } catch { return DEFAULTS; }
};

const readCopied = () => {
  try { return JSON.parse(localStorage.getItem(COPIED_KEY) || "null"); } catch { return null; }
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// One skin of the inventory: a click leaves it out of the post, or puts it back.
function SkinRow({ theme, group: g, on, onToggle }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        onClick={onToggle}
        title={on ? "Leave out of the post" : "Put back in the post"}
        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-left text-[13px] ${theme.itemHoverBg} ${on ? theme.text : theme.subtext}`}
      >
        <span className={`shrink-0 grid place-items-center w-4 h-4 rounded border ${theme.cardBorder} ${on ? theme.navActive : ""}`}>
          {on && <Check size={11} />}
        </span>
        <span className={`min-w-0 truncate ${on ? "" : "line-through"}`}>
          {g.label}{g.stickers && <span className={theme.subtext}> ({g.stickers})</span>}
        </span>
        <span className={`ml-auto shrink-0 font-mono text-xs ${theme.subtext}`}>
          {g.count > 1 && `${g.count}x `}{g.unit != null && `$${g.unit.toFixed(2)}`}
        </span>
      </button>
    </li>
  );
}

export default function ForumPostPage({ theme, items, prices, pricesLoading = false }) {
  const { toast } = useFeedback();
  const [settings, setSettings] = useState(readSettings);
  const set = (patch) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  const setIcon = (patch) => setSettings((s) => ({ ...s, icons: { ...s.icons, ...patch } }));
  const tradeUrl = cleanTradeUrl(settings.tradeUrl);
  const minPrice = Number(settings.minPrice) || 0;
  // The public Steam inventory (server-cached 10 min, or the extension's newer
  // copy). It has float, stickers and the Doppler phase for every copy, which
  // manually added portfolio items often lack. Read-only: nothing is written
  // back to the portfolio. A failed refresh keeps the rows already shown.
  const [inventory, setInventory] = useState({ state: "loading", rows: [], error: null });
  const [refreshing, setRefreshing] = useState(false);
  const lastLoad = useRef(0);
  const load = useCallback(async (fresh = false) => {
    lastLoad.current = Date.now();
    setRefreshing(true);
    try {
      const r = await fetch(`/api/inventory/state?steamInventory=1${fresh ? "&fresh=1" : ""}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(data.items)) throw new Error(data.error || `HTTP ${r.status}`);
      setInventory({ state: "ok", rows: data.items, error: null });
      return null;
    } catch (err) {
      setInventory((s) => (s.state === "ok" ? s : { state: "error", rows: [], error: err.message }));
      return err.message;
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    load();
    const refreshIfOlder = (ms) => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current >= ms) load();
    };
    const timer = setInterval(() => refreshIfOlder(REFRESH_MS), REFRESH_MS / 5);
    const onVisible = () => refreshIfOlder(FOCUS_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);
  const refresh = async () => {
    const error = await load(true);
    toast(error ? { tone: "error", message: `Couldn't read Steam: ${error}` } : { message: "List updated from Steam" });
  };

  const fromSteam = settings.source === "steam" && inventory.state === "ok";
  const sourceItems = useMemo(
    () => (fromSteam ? itemsFromInventory(inventory.rows, items) : withInventoryDetails(items, inventory.rows)),
    [fromSteam, inventory.rows, items]
  );
  // One group per item + wear + Doppler phase; cheap items left out.
  const candidates = useMemo(
    () => forumGroups(sourceItems, prices, { holds: settings.holds, minPrice }),
    [sourceItems, prices, settings.holds, minPrice]
  );
  // Skins the owner took out by hand, remembered by name, phase and stickers.
  const excluded = useMemo(() => new Set(settings.excluded || []), [settings.excluded]);
  const rows = useMemo(() => candidates.filter((g) => !excluded.has(g.key)), [candidates, excluded]);
  const toggleSkin = (key) => set({ excluded: excluded.has(key) ? [...excluded].filter((k) => k !== key) : [...excluded, key] });
  const hiddenCheap = useMemo(
    () => (minPrice > 0 ? forumGroups(sourceItems, prices, { holds: settings.holds }).length - candidates.length : 0),
    [sourceItems, prices, settings.holds, minPrice, candidates.length]
  );

  const titles = useMemo(() => titleOptions(rows, settings.icons), [rows, settings.icons]);
  const [titleIndex, setTitleIndex] = useState(0);
  const [customTitle, setCustomTitle] = useState(null);
  const title = customTitle ?? titles[titleIndex % Math.max(1, titles.length)] ?? "";
  const blueTable = useBlueTable(rows.some((g) => patternKind(g.items[0].itemName) === "blue"));
  const body = useMemo(() => forumBody(rows, { ...settings, blueTable }), [rows, settings, blueTable]);
  const hasPrices = rows.some((r) => r.price != null);

  // What came and went since the post was last copied, so the owner knows when
  // the one on the forum is out of date.
  const [copied, setCopied] = useState(readCopied);
  const listSource = fromSteam ? "steam" : "portfolio";
  const held = useMemo(() => heldCounts(sourceItems), [sourceItems]);
  const changes = copied?.source === listSource ? countChanges(copied.counts, held) : { added: 0, removed: 0 };
  const outdated = changes.added > 0 || changes.removed > 0;
  const rememberCopied = () => {
    const next = { source: listSource, counts: held };
    setCopied(next);
    try { localStorage.setItem(COPIED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const copy = async (text, what) => {
    const ok = await copyText(text);
    toast(ok ? { message: `${what} copied` } : { tone: "error", message: `Couldn't copy the ${what.toLowerCase()}. Select it and copy by hand.` });
  };
  const copyPost = async () => {
    const ok = await copyText(body);
    if (ok) rememberCopied();
    toast(ok ? { message: "Post copied" } : { tone: "error", message: "Couldn't copy the post. Select it and copy by hand." });
  };
  const copyAndOpen = async () => {
    const ok = await copyText(body);
    if (ok) rememberCopied();
    window.open(CS2_TRADING_FORUM_URL, "_blank", "noopener,noreferrer");
    toast(ok
      ? { message: "Post copied. Start a new discussion, paste the title and the post." }
      : { tone: "error", message: "Couldn't copy the post. Copy it by hand." });
  };

  return (
    <Page width="max-w-[1100px]">
      <PageHeader
        theme={theme}
        title="Forum post"
        hint="Your holdings as a ready-made post for the CS2 trading forum. Only you can see this page."
      >
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          title="Read your Steam inventory again"
          className={`flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[13px] font-medium disabled:opacity-40 ${theme.cardBorder} ${theme.cardHover} ${theme.textSecondary}`}
        >
          <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} /> Refresh
        </button>
        <a
          href={CS2_TRADING_FORUM_URL}
          target="_blank"
          rel="noreferrer"
          className={`flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[13px] font-medium ${theme.cardBorder} ${theme.cardHover} ${theme.textSecondary}`}
        >
          <ExternalLink size={13} /> Trading forum
        </a>
        <button
          type="button"
          onClick={copyAndOpen}
          disabled={!rows.length}
          className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium disabled:opacity-40 ${theme.primary}`}
        >
          <Copy size={13} /> Copy post & open forum
        </button>
      </PageHeader>

      {settings.source === "steam" && inventory.state === "loading" ? (
        <div className={`flex items-center gap-2 py-20 justify-center text-[13px] ${theme.subtext}`}><Spinner /> Loading your Steam inventory…</div>
      ) : !candidates.length ? (
        <EmptyState theme={theme} title="Nothing to post" text="Items you hold show up here once they're in your portfolio." />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Settings */}
          <aside className="space-y-5">
            <Field
              theme={theme}
              label="Trade offer link"
              hint={tradeUrl ? "First and last in the post" : (
                <span className={settings.tradeUrl.trim() ? "text-warn" : ""}>
                  {settings.tradeUrl.trim() ? "That isn't a trade offer link. " : "Goes first and last in the post. "}
                  <a href={TRADE_LINK_PAGE} target="_blank" rel="noreferrer" className="underline">Copy yours from Steam</a>
                </span>
              )}
            >
              <Input
                theme={theme}
                value={settings.tradeUrl}
                onChange={(e) => set({ tradeUrl: e.target.value })}
                placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…"
              />
            </Field>
            <Field
              theme={theme}
              label="Items from"
              hint={settings.source === "steam"
                ? (inventory.state === "error" ? `Couldn't read it: ${inventory.error}. Showing your portfolio.` : "Follows your inventory while this page is open")
                : "What you track on SkinROI"}
            >
              <Segmented
                theme={theme}
                full
                value={settings.source}
                onChange={(v) => set({ source: v })}
                options={[{ value: "steam", label: "Steam inventory" }, { value: "portfolio", label: "Portfolio" }]}
                ariaLabel="Items from"
              />
            </Field>
            <div className="space-y-1">
              <SectionTitle theme={theme}>Show</SectionTitle>
              <Switch theme={theme} checked={settings.floats} onChange={(v) => set({ floats: v })} label="Float" />
              <Switch
                theme={theme}
                checked={settings.prices && hasPrices}
                onChange={(v) => set({ prices: v })}
                label="Prices"
                hint={hasPrices ? "Lowest YouPin / CSFloat listing" : pricesLoading ? "Loading prices…" : "No fresh prices for these skins"}
              />
              <Switch theme={theme} checked={settings.holds} onChange={(v) => set({ holds: v })} label="Items on trade hold" />
              <Switch
                theme={theme}
                checked={settings.monospace}
                onChange={(v) => set({ monospace: v })}
                label="Code box"
                hint="Monospace tree in [code]. Emoticons don't show inside it"
              />
            </div>
            <Field
              theme={theme}
              label="Rows too long for the forum"
              hint={settings.longRows === "short"
                ? "One row each: shorter sticker names, the last ones left out if needed"
                : "Stickers and charm go on their own row under the item"}
            >
              <Segmented
                theme={theme}
                full
                value={settings.longRows}
                onChange={(v) => set({ longRows: v })}
                options={[{ value: "below", label: "Under the item" }, { value: "short", label: "Shorten" }]}
                ariaLabel="Rows too long for the forum"
              />
            </Field>
            <Field
              theme={theme}
              label="Leave out items under"
              hint={`${hasPrices ? "By listing price" : pricesLoading ? "Loading prices…" : "By what you paid, no fresh prices"}${hiddenCheap ? ` · ${hiddenCheap} left out` : ""}`}
            >
              <Input
                theme={theme}
                type="number"
                prefix="$"
                min="0"
                value={settings.minPrice}
                onChange={(e) => set({ minPrice: e.target.value })}
              />
            </Field>
            <div className="space-y-2">
              <SectionTitle theme={theme}>Icons</SectionTitle>
              <div className="grid grid-cols-3 gap-2">
                <Field theme={theme} label="Knives"><Input theme={theme} value={settings.icons.knife} onChange={(e) => setIcon({ knife: e.target.value })} /></Field>
                <Field theme={theme} label="Gloves"><Input theme={theme} value={settings.icons.glove} onChange={(e) => setIcon({ glove: e.target.value })} /></Field>
                <Field theme={theme} label="Titles"><Input theme={theme} value={settings.icons.titles} onChange={(e) => setIcon({ titles: e.target.value })} /></Field>
              </div>
              <Field theme={theme} label="Special items" hint="One a line: text in the name = emoticon. Replaces the knife / glove icon on that line">
                <textarea
                  value={settings.icons.rare}
                  onChange={(e) => setIcon({ rare: e.target.value })}
                  rows={3}
                  spellCheck={false}
                  placeholder="Gamma Doppler Emerald = :emeraldgem:"
                  className={`field w-full rounded-lg border px-3 py-2 font-mono text-[12px] leading-[1.55] resize-y focus:outline-none placeholder:text-zinc-500 ${theme.input} ${theme.text}`}
                />
              </Field>
            </div>
            <Field theme={theme} label="Extra line" hint="Optional, goes under the wish list">
              <Input theme={theme} value={settings.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Also buying Doppler phases" />
            </Field>
          </aside>

          {/* Output */}
          <section className="min-w-0 space-y-5">
            {outdated && (
              <p role="status" className="text-[13px] text-warn">
                Your inventory changed since you last copied the post
                ({[changes.added && `${changes.added} new`, changes.removed && `${changes.removed} gone`].filter(Boolean).join(", ")}).
                The list below is up to date, so copy it again.
              </p>
            )}
            <Field
              theme={theme}
              label="Title"
              aside={<span className={`text-[11px] font-mono ${title.length > TITLE_MAX ? "text-loss" : theme.subtext}`}>{title.length}/{TITLE_MAX}</span>}
            >
              <div className="flex gap-2">
                <Input
                  theme={theme}
                  className="flex-1"
                  value={title}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={TITLE_MAX}
                />
                <button
                  type="button"
                  title="Another title"
                  aria-label="Another title"
                  onClick={() => { setCustomTitle(null); setTitleIndex((i) => i + 1); }}
                  className={`shrink-0 grid place-items-center w-9 h-9 rounded-lg border ${theme.cardBorder} ${theme.cardHover} ${theme.textSecondary}`}
                >
                  <Shuffle size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => copy(title, "Title")}
                  className={`shrink-0 flex items-center gap-1.5 h-9 px-3 rounded-lg border text-[13px] font-medium ${theme.cardBorder} ${theme.cardHover} ${theme.textSecondary}`}
                >
                  <Copy size={13} /> Copy
                </button>
              </div>
            </Field>

            <Field
              theme={theme}
              label="Post"
              aside={
                <div className="flex items-center gap-3">
                <Segmented
                  theme={theme}
                  value={settings.view}
                  onChange={(v) => set({ view: v })}
                  options={[{ value: "preview", label: "Preview" }, { value: "bbcode", label: "BBCode" }]}
                  ariaLabel="Show the post as"
                />
                <button
                  type="button"
                  onClick={copyPost}
                  className={`flex items-center gap-1.5 text-[12px] font-medium ${theme.subtext} ${theme.textHover}`}
                >
                  <Copy size={12} /> Copy post
                </button>
                </div>
              }
            >
              {settings.view === "preview" ? <ForumPreview body={body} title={title} /> : <textarea
                readOnly
                value={body}
                spellCheck={false}
                wrap="off"
                onFocus={(e) => e.target.select()}
                rows={Math.min(34, body.split("\n").length + 1)}
                className={`field w-full rounded-lg border px-3 py-2.5 font-mono text-[12px] leading-[1.55] resize-y focus:outline-none ${theme.input} ${theme.text}`}
              />}
            </Field>

            <Panel
              theme={theme}
              title="Skins in the post"
              aside={excluded.size > 0 && rows.length < candidates.length && (
                <button type="button" onClick={() => set({ excluded: [] })} className={`px-1.5 text-xs ${theme.subtext} ${theme.textHover}`}>
                  Put {candidates.length - rows.length} back
                </button>
              )}
              bodyClassName="p-1.5"
            >
              <ul className="max-h-80 overflow-y-auto">
                {candidates.map((g) => (
                  <SkinRow key={g.key} theme={theme} group={g} on={!excluded.has(g.key)} onToggle={() => toggleSkin(g.key)} />
                ))}
              </ul>
            </Panel>
          </section>
        </div>
      )}
    </Page>
  );
}
