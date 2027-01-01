// A month's result as a picture to share (Analytics → Share a month). The
// preview is the file itself; amounts can be left out before it goes anywhere.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";
import { Select, Switch } from "./ui";
import { panelInset } from "./Panel";
import Sheet, { SheetHeader } from "./Sheet";
import { useCanvasActions } from "../hooks/useCanvasActions";
import { useDialog } from "../hooks/useDialog";
import { useSettings } from "../hooks/useSettings";
import { useItemImage } from "../utils/itemImages";
import { useSkinFacts } from "../utils/skinFacts";
import { monthLabel, monthRecap, recapMonths } from "../utils/monthRecap";
import { drawRecap, loadCanvasImage, loadRecapFonts, RECAP_HEIGHT, RECAP_WIDTH } from "../utils/recapImage";

export default function MonthRecapModal({ theme, items, onClose }) {
  const dialogRef = useDialog(onClose);
  const canvasRef = useRef(null);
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

  const { download, copy, share } = useCanvasActions(canvasRef, `skinroi-${month}.png`);

  const quiet = `h-9 coarse:h-11 px-3.5 rounded-btn text-[13px] font-medium inline-flex items-center justify-center gap-1.5 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;
  const main = `h-9 coarse:h-11 px-4 sq-clip rounded-btn text-[13px] font-medium inline-flex items-center justify-center gap-1.5 ${theme.primary}`;

  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-md" dialogRef={dialogRef} aria-labelledby="recap-title">
        <SheetHeader theme={theme} id="recap-title" title="Share a month" onClose={onClose} />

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
          <button type="button" onClick={download} className={share || copy ? quiet : main}><Download size={14} /> Download</button>
          {copy && <button type="button" onClick={copy} className={share ? quiet : main}><Copy size={14} /> Copy image</button>}
          {share && <button type="button" onClick={share} className={main}><Share2 size={14} /> Share</button>}
        </div>
    </Sheet>
  );
}
