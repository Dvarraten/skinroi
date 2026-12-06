// Owner-only page (ADMIN_STEAM_IDS, like Site statistics): turns the items the
// owner holds into a ready-to-paste Steam CS2 trading forum post, with a
// clickbait title, a directory-tree inventory split into knives / gloves /
// skins, and copy buttons. Read-only: it never changes the portfolio. The
// settings (trade link, toggles) stay in this browser's localStorage.
//
// With the SkinROI extension (0.7.0+) the page also hands the post to the
// extension (window.postMessage → content/skinroi-site.js). The extension can
// remind the owner every hour or so and fills in the forum's new-discussion
// form; the owner presses Post. Nothing posts by itself: Steam treats
// automated posting as spam and can ban the account.
import React, { useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Shuffle } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import { Field, Input, Select, Segmented, Switch, SectionTitle } from "../components/ui";
import { EmptyState, Spinner, useFeedback } from "../components/feedback";
import {
  forumGroups, forumBody, itemsFromInventory, withInventoryDetails, titleOptions, CS2_TRADING_FORUM_URL, TITLE_MAX, DEFAULT_ICONS,
} from "../utils/forumPost";

const STORE_KEY = "skinroi-forum-post";
const DEFAULTS = {
  source: "steam", floats: true, prices: false, holds: true, minPrice: 5, monospace: false,
  tradeUrl: "", note: "", remind: 0, icons: DEFAULT_ICONS,
};
const REMIND_OPTIONS = [
  { value: 0, label: "Off" },
  { value: 60, label: "Every hour" },
  { value: 120, label: "Every 2 hours" },
  { value: 240, label: "Every 4 hours" },
];
// Opening the forum with this hash makes the extension fill in the form.
const FILL_URL = `${CS2_TRADING_FORUM_URL}#skinroi-fill`;
const readSettings = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { ...DEFAULTS, ...saved, icons: { ...DEFAULT_ICONS, ...(saved.icons || {}) } };
  } catch { return DEFAULTS; }
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function ForumPostPage({ theme, items, prices }) {
  const { toast } = useFeedback();
  const [settings, setSettings] = useState(readSettings);
  const set = (patch) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  const setIcon = (patch) => setSettings((s) => ({ ...s, icons: { ...s.icons, ...patch } }));
  const minPrice = Number(settings.minPrice) || 0;
  // The public Steam inventory (server-cached 10 min). It has float, seed and
  // the Doppler phase for every copy, which manually added portfolio items
  // often lack. Read-only: nothing is written back to the portfolio.
  const [inventory, setInventory] = useState({ state: "loading", rows: [], error: null });
  useEffect(() => {
    let alive = true;
    fetch("/api/inventory/state?steamInventory=1")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!alive) return;
        if (!r.ok || !Array.isArray(data.items)) throw new Error(data.error || `HTTP ${r.status}`);
        setInventory({ state: "ok", rows: data.items, error: null });
      })
      .catch((err) => alive && setInventory({ state: "error", rows: [], error: err.message }));
    return () => { alive = false; };
  }, []);

  const fromSteam = settings.source === "steam" && inventory.state === "ok";
  const sourceItems = useMemo(
    () => (fromSteam ? itemsFromInventory(inventory.rows, items) : withInventoryDetails(items, inventory.rows)),
    [fromSteam, inventory.rows, items]
  );
  // One group per item + wear + Doppler phase; cheap items left out.
  const rows = useMemo(
    () => forumGroups(sourceItems, prices, { holds: settings.holds, minPrice }),
    [sourceItems, prices, settings.holds, minPrice]
  );
  const hiddenCheap = useMemo(
    () => (minPrice > 0 ? forumGroups(sourceItems, prices, { holds: settings.holds }).length - rows.length : 0),
    [sourceItems, prices, settings.holds, minPrice, rows.length]
  );

  const titles = useMemo(() => titleOptions(rows, settings.icons), [rows, settings.icons]);
  const [titleIndex, setTitleIndex] = useState(0);
  const [customTitle, setCustomTitle] = useState(null);
  const title = customTitle ?? titles[titleIndex % Math.max(1, titles.length)] ?? "";
  const body = useMemo(() => forumBody(rows, settings), [rows, settings]);
  const hasPrices = rows.some((r) => r.price != null);

  // Is the extension's content script on this page? It answers forumHello.
  const [extension, setExtension] = useState(false);
  useEffect(() => {
    const onMessage = (e) => {
      if (e.source === window && e.data?.source === "skinroi-ext" && e.data.type === "forumReady") setExtension(true);
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "skinroi-site", type: "forumHello" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  // Hand the latest post and reminder interval to the extension.
  useEffect(() => {
    if (!extension || !rows.length) return undefined;
    const t = setTimeout(() => {
      window.postMessage(
        { source: "skinroi-site", type: "forumPost", title, body, remindMinutes: settings.remind },
        window.location.origin
      );
    }, 400);
    return () => clearTimeout(t);
  }, [extension, rows.length, title, body, settings.remind]);

  const copy = async (text, what) => {
    const ok = await copyText(text);
    toast(ok ? { message: `${what} copied` } : { tone: "error", message: `Couldn't copy the ${what.toLowerCase()}. Select it and copy by hand.` });
  };
  const copyAndOpen = async () => {
    const ok = await copyText(body);
    window.open(extension ? FILL_URL : CS2_TRADING_FORUM_URL, "_blank", "noopener,noreferrer");
    toast(ok
      ? { message: extension ? "Post copied. The extension fills in the form; check it and press Post." : "Post copied. Start a new discussion, paste the title and the post." }
      : { tone: "error", message: "Couldn't copy the post. Copy it by hand." });
  };

  return (
    <Page width="max-w-[1100px]">
      <PageHeader
        theme={theme}
        title="Forum post"
        hint="Your holdings as a ready-made post for the CS2 trading forum. Only you can see this page."
      >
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
      ) : !rows.length ? (
        <EmptyState theme={theme} title="Nothing to post" text="Items you hold show up here once they're in your portfolio." />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Settings */}
          <aside className="space-y-5">
            <Field
              theme={theme}
              label="Items from"
              hint={settings.source === "steam"
                ? (inventory.state === "error" ? `Couldn't read it: ${inventory.error}. Showing your portfolio.` : "Float, seed and Doppler phase straight from Steam")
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
              <Switch theme={theme} checked={settings.floats} onChange={(v) => set({ floats: v })} label="Float and seed" />
              <Switch
                theme={theme}
                checked={settings.prices && hasPrices}
                onChange={(v) => set({ prices: v })}
                label="Prices"
                hint={hasPrices ? "Lowest YouPin / CSFloat listing" : "Open Portfolio first to load sell prices"}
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
              label="Leave out items under"
              hint={`${hasPrices ? "By listing price" : "By what you paid (no sell prices loaded)"}${hiddenCheap ? ` · ${hiddenCheap} left out` : ""}`}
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
                <Field theme={theme} label="Title"><Input theme={theme} value={settings.icons.title} onChange={(e) => setIcon({ title: e.target.value })} /></Field>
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
            <Field theme={theme} label="Trade offer link" hint="Steam → Inventory → Trade offers → Who can send me trade offers">
              <Input
                theme={theme}
                value={settings.tradeUrl}
                onChange={(e) => set({ tradeUrl: e.target.value })}
                placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…"
              />
            </Field>
            <Field theme={theme} label="Extra line" hint="Optional, goes under the wish list">
              <Input theme={theme} value={settings.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Also buying Doppler phases" />
            </Field>
            <Field
              theme={theme}
              label="Reminder"
              hint={extension
                ? "A notification from the extension opens the forum with the post filled in. You press Post yourself."
                : "Needs the SkinROI extension 0.7.0 or newer in this browser."}
            >
              <Select
                theme={theme}
                value={extension ? settings.remind : 0}
                onChange={(v) => set({ remind: v })}
                options={extension ? REMIND_OPTIONS : REMIND_OPTIONS.slice(0, 1)}
                ariaLabel="Reminder"
              />
            </Field>
          </aside>

          {/* Output */}
          <section className="min-w-0 space-y-5">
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
              label="Post (Steam BBCode)"
              aside={
                <button
                  type="button"
                  onClick={() => copy(body, "Post")}
                  className={`flex items-center gap-1.5 text-[12px] font-medium ${theme.subtext} ${theme.textHover}`}
                >
                  <Copy size={12} /> Copy post
                </button>
              }
            >
              <textarea
                readOnly
                value={body}
                spellCheck={false}
                wrap="off"
                onFocus={(e) => e.target.select()}
                rows={Math.min(34, body.split("\n").length + 1)}
                className={`field w-full rounded-lg border px-3 py-2.5 font-mono text-[12px] leading-[1.55] resize-y focus:outline-none ${theme.input} ${theme.text}`}
              />
            </Field>
          </section>
        </div>
      )}
    </Page>
  );
}
