// A month's result as a picture to share (Analytics → Share a month). The
// preview is the file itself; amounts can be left out before it goes anywhere.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, Share2, X } from "lucide-react";
import { Select, Switch } from "./ui";
import { panelFrame, panelInset } from "./Panel";
import { useFeedback } from "./feedback";
import { useDialog } from "../hooks/useDialog";
import { useSettings } from "../hooks/useSettings";
import { useItemImage } from "../utils/itemImages";
import { useSkinFacts } from "../utils/skinFacts";
import { monthLabel, monthRecap, recapMonths } from "../utils/monthRecap";
import { drawRecap, loadCanvasImage, loadRecapFonts, RECAP_HEIGHT, RECAP_WIDTH } from "../utils/recapImage";

const toBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/png");
});

// Phones have a share sheet that takes files; computers mostly copy.
const canShareFiles = () => {
  try { return !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch { return false; }
};
const canCopy = () => typeof window.ClipboardItem === "function" && !!navigator.clipboard?.write;

export default function MonthRecapModal({ theme, items, onClose }) {
  const dialogRef = useDialog(onClose);
  const canvasRef = useRef(null);
  const { toast } = useFeedback();
  const { settings } = useSettings();
  const months = useMemo(() => recapMonths(items), [items]);
  const [month, setMonth] = useState(months[0]);
  const [showAmounts, setShowAmounts] = useState(!settings.hideAmounts);
  const recap = useMemo(() => monthRecap(items, month), [items, month]);
  const { best } = recap;
  const imageUrl = useItemImage({ directIconUrl: best?.iconUrl, name: best?.itemName });
  const tier = useSkinFacts(best?.itemName)?.tier ?? null;

  useEffect(() => { dialogRef.current?.focus({ preventScroll: true }); }, [dialogRef]);
  useEffect(() => {
    let alive = true;
    Promise.all([loadCanvasImage(imageUrl), loadRecapFonts()]).then(([picture]) => {
      if (alive && canvasRef.current) drawRecap(canvasRef.current, recap, { showAmounts, picture, tier });
    });
    return () => { alive = false; };
  }, [recap, imageUrl, tier, showAmounts]);

  const fileName = `skinroi-${month}.png`;
  const download = async () => {
    const url = URL.createObjectURL(await toBlob(canvasRef.current));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Image saved");
  };
  const copy = async () => {
    // The promise goes into ClipboardItem unawaited: Safari only allows
    // copying straight from the click.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob(canvasRef.current) })]);
    toast("Image copied");
  };
  const share = async () => {
    const file = new File([await toBlob(canvasRef.current)], fileName, { type: "image/png" });
    await navigator.share({ files: [file] });
  };
  const run = (action) => () => action().catch((e) => {
    if (e.name !== "AbortError") toast({ message: "Couldn't make the image. Try Download instead.", tone: "error" });
  });

  const quiet = `h-9 px-3.5 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;
  const main = `h-9 px-4 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 ${theme.primary}`;
  const sharing = canShareFiles();
  const copying = canCopy();

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recap-title"
        tabIndex={-1}
        className={`dialog-in w-full max-w-md max-h-[94dvh] flex flex-col shadow-2xl focus:outline-none ${panelFrame(theme)}`}
      >
        <div className="flex items-center gap-3 pl-3 pr-1 pb-1.5">
          <h2 id="recap-title" className={`text-[13px] font-semibold ${theme.text}`}>Share a month</h2>
          <button type="button" onClick={onClose} className={`ml-auto h-8 w-8 inline-flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover}`} aria-label="Close"><X size={16} /></button>
        </div>

        <div className={`min-h-0 overflow-y-auto p-4 flex flex-col gap-4 ${panelInset(theme)}`}>
          <canvas
            ref={canvasRef}
            width={RECAP_WIDTH}
            height={RECAP_HEIGHT}
            role="img"
            aria-label={`${monthLabel(month)}: ${recap.salesCount} sold, ${recap.roi.toFixed(1)}% return`}
            className="mx-auto max-w-full max-h-[56dvh] rounded-lg"
            style={{ aspectRatio: `${RECAP_WIDTH} / ${RECAP_HEIGHT}` }}
          />
          <div className="flex flex-col gap-2">
            <Select theme={theme} value={month} onChange={setMonth} ariaLabel="Month" options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
            <Switch theme={theme} checked={showAmounts} onChange={setShowAmounts} label="Show amounts" hint="Off shows percentages only" />
          </div>
        </div>

        <div className="flex justify-end gap-1 px-1 pt-2 pb-0.5">
          <button type="button" onClick={run(download)} className={sharing || copying ? quiet : main}><Download size={14} /> Download</button>
          {copying && <button type="button" onClick={run(copy)} className={sharing ? quiet : main}><Copy size={14} /> Copy image</button>}
          {sharing && <button type="button" onClick={run(share)} className={main}><Share2 size={14} /> Share</button>}
        </div>
      </div>
    </div>
  );
}
