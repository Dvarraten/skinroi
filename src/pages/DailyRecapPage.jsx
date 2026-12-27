// Daily Recap (owner only): one day's trading as a picture to post on X, with the
// words to go with it. The preview is the file itself. Nothing is posted from
// here: the button copies the picture and opens X with the text filled in.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Copy, Download, Share2 } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import Panel from "../components/Panel";
import { EmptyState } from "../components/feedback";
import { parseItemName } from "../components/itemCardParts";
import { Field, Segmented, Select, Switch } from "../components/ui";
import { useCanvasActions } from "../hooks/useCanvasActions";
import { dayLabel, dayRecap, recapDays, recapPostText } from "../utils/dayRecap";
import { drawDayRecap, formatSize, loadDayRecapFonts, RECAP_FORMATS } from "../utils/dayRecapImage";
import { findItemImage } from "../utils/itemImages";
import { localDay } from "../utils/portfolioValue";
import { loadCanvasImage } from "../utils/recapImage";
import { loadTable, skinFacts } from "../utils/skinFacts";

const STORE = "skinroi-daily-recap";
const DEFAULTS = { format: "wide", showAmounts: true, showBought: true };
const readOptions = () => {
  try {
    const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE)) };
    return RECAP_FORMATS.includes(saved.format) ? saved : DEFAULTS;
  } catch { return DEFAULTS; }
};
// More trades than the picture has room for only show as "+3 more".
const MAX_PICTURES = 6;

export default function DailyRecapPage({ theme, items, loading }) {
  const [options, setOptions] = useState(readOptions);
  const set = (patch) => setOptions((o) => {
    const next = { ...o, ...patch };
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  const { format, showAmounts, showBought } = options;

  const days = useMemo(() => recapDays(items), [items]);
  const [picked, setPicked] = useState(null);
  const day = days.includes(picked) ? picked : days[0];
  const at = days.indexOf(day);
  const today = localDay();

  if (loading) return <div role="status" aria-label="Loading trades" className="flex-1" />;
  if (!day) {
    return (
      <Page>
        <PageHeader theme={theme} title="Daily Recap" />
        <EmptyState theme={theme} icon={CalendarCheck} title="No trades yet" text="The first day with a purchase or a sale shows up here." />
      </Page>
    );
  }

  const arrow = `h-9 w-9 shrink-0 flex items-center justify-center rounded-lg ${theme.soft} disabled:opacity-40`;
  return (
    <Page>
      <PageHeader theme={theme} title="Daily Recap" hint={days[0] < today ? "Nothing bought or sold today yet." : undefined}>
        <button type="button" aria-label="Day before" className={arrow} disabled={at === days.length - 1} onClick={() => setPicked(days[at + 1])}><ChevronLeft size={15} /></button>
        <Select theme={theme} value={day} onChange={setPicked} ariaLabel="Day" className="w-48" options={days.map((d) => ({ value: d, label: dayLabel(d, today) }))} />
        <button type="button" aria-label="Day after" className={arrow} disabled={at === 0} onClick={() => setPicked(days[at - 1])}><ChevronRight size={15} /></button>
      </PageHeader>
      <Recap key={day} theme={theme} items={items} day={day} format={format} showAmounts={showAmounts} showBought={showBought} set={set} />
    </Page>
  );
}

// One day; mounted anew for each, so the highlight and the text start over.
function Recap({ theme, items, day, format, showAmounts, showBought, set }) {
  const canvasRef = useRef(null);
  const recap = useMemo(() => dayRecap(items, day), [items, day]);
  const hasSales = recap.sales.length > 0;

  // The day's trades in the order they are shown, the highlighted one first.
  const trades = useMemo(() => [
    ...recap.sales.map((item) => ({ key: `sold-${item.id}`, item, sale: true })),
    ...(showBought || !hasSales ? recap.bought.map((item) => ({ key: `bought-${item.id}`, item, sale: false })) : []),
  ], [recap, showBought, hasSales]);
  const [highlight, setHighlight] = useState(null);
  const heroKey = trades.some((t) => t.key === highlight) ? highlight : trades[0]?.key;

  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const ordered = [...trades].sort((a, b) => (b.key === heroKey) - (a.key === heroKey));
    const withPictures = Promise.all(ordered.map(async (t, i) => (
      i < MAX_PICTURES ? { ...t, img: await loadCanvasImage(await findItemImage(t.item)) } : t
    )));
    Promise.all([withPictures, loadTable(), loadDayRecapFonts()]).then(([entries, facts]) => {
      if (!alive || !canvasRef.current) return;
      const withTiers = entries.map((e) => ({ ...e, tier: skinFacts(facts, e.item.itemName)?.tier ?? null }));
      drawDayRecap(canvasRef.current, recap, withTiers, { format, showAmounts, showBought });
      setReady(true);
    });
    return () => { alive = false; };
  }, [recap, trades, heroKey, format, showAmounts, showBought]);

  // The text follows the switches until it is edited by hand.
  const [edited, setEdited] = useState(null);
  const postText = edited ?? recapPostText(recap, { showAmounts, showBought });

  const { download, copy, share } = useCanvasActions(canvasRef, `skinroi-daily-${day}.png`);
  const openX = async () => {
    const done = await (copy || download)();
    if (done) window.open(`https://x.com/intent/post?text=${encodeURIComponent(postText)}`, "_blank", "noopener");
  };

  const size = formatSize(format);
  const button = "h-9 px-3.5 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40";
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
      <Panel theme={theme} bodyClassName="p-3 md:p-4">
        <canvas
          ref={canvasRef}
          width={size.width}
          height={size.height}
          role="img"
          aria-label={`Daily recap, ${dayLabel(day)}`}
          className={`mx-auto max-w-full rounded-lg transition-opacity ${format === "tall" ? "max-h-[76dvh]" : "w-full"} ${ready ? "opacity-100" : "opacity-0"}`}
          style={{ aspectRatio: `${size.width} / ${size.height}` }}
        />
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel theme={theme} title="Picture" bodyClassName="p-4 gap-4">
          <Segmented
            theme={theme} full value={format} onChange={(v) => set({ format: v })} ariaLabel="Shape"
            options={[{ value: "wide", label: "Wide 16:9" }, { value: "tall", label: "Tall 4:5" }]}
          />
          {trades.length > 1 && (
            <Field theme={theme} label="Highlight">
              <Select
                theme={theme} value={heroKey} onChange={setHighlight} ariaLabel="Highlighted trade"
                options={trades.map((t) => ({ value: t.key, label: `${parseItemName(t.item.itemName).baseName}${t.sale ? "" : " (bought)"}` }))}
              />
            </Field>
          )}
          <Switch theme={theme} checked={showAmounts} onChange={(v) => set({ showAmounts: v })} label="Show amounts" hint="Off shows percentages only" />
          {hasSales && <Switch theme={theme} checked={showBought} onChange={(v) => set({ showBought: v })} label="Show purchases" />}
        </Panel>

        <Panel theme={theme} title="Post" bodyClassName="p-3 gap-3">
          <textarea
            value={postText}
            onChange={(e) => setEdited(e.target.value)}
            aria-label="Post text"
            rows={8}
            className={`field w-full rounded-lg border px-3 py-2.5 text-[13px] leading-[1.5] resize-y focus:outline-none ${theme.input} ${theme.text}`}
          />
          <button type="button" disabled={!ready} onClick={openX} className={`${button} w-full ${theme.primary}`}>
            {copy ? "Copy image & open X" : "Save image & open X"}
          </button>
          {copy && <p className={`text-[12px] ${theme.subtext}`}>Paste the image in the post with Ctrl+V.</p>}
          <div className="flex gap-2">
            <button type="button" disabled={!ready} onClick={download} className={`${button} flex-1 ${theme.soft}`}><Download size={14} /> Download</button>
            {copy && <button type="button" disabled={!ready} onClick={copy} className={`${button} flex-1 ${theme.soft}`}><Copy size={14} /> Copy</button>}
            {share && <button type="button" disabled={!ready} onClick={share} className={`${button} flex-1 ${theme.soft}`}><Share2 size={14} /> Share</button>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
