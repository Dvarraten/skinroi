// A picture of the user's own copy (Portfolio → Create picture). It is made as soon as
// this opens. The 3D view that draws it is run by another site in a frame: the frame has
// to be on screen to work, so it lies unseen behind the standard picture until it is done.
import React, { useEffect, useRef, useState } from "react";
import { Copy, Download, RotateCw, Share2, X } from "lucide-react";
import { Spinner } from "./feedback";
import { panelFrame } from "./Panel";
import { useCanvasActions } from "../hooks/useCanvasActions";
import { useDialog } from "../hooks/useDialog";
import { patternKind, patternPercent } from "../shared/patternPercent";
import { drawPicture, loadPictureFonts, PICTURE_HEIGHT, PICTURE_PROBLEMS, PICTURE_WIDTH, pictureTarget } from "../utils/itemPicture";
import { largeImage, useItemImage } from "../utils/itemImages";
import { loadTable, skinFacts, skinName } from "../utils/skinFacts";

const fileName = (item) => `skinroi-${skinName(item.itemName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;

async function patternOf(item) {
  const kind = patternKind(item.itemName);
  if (!kind || typeof item.paintSeed !== "number") return null;
  const table = kind === "blue" ? (await import("../shared/blueTable")).BLUE_TABLE : null;
  return patternPercent(item.itemName, item.paintSeed, table);
}

// The front and the back of the item, from the 3D view in `box`.
async function photograph(inspect, box, signal) {
  // Served as it is from public/, where the skin pages use it too.
  const { viewer } = await import(/* webpackIgnore: true */ "/pattern-tools/viewer.js");
  if (signal.aborted) return null;
  const sides = await new Promise((resolve, reject) => {
    const figure = viewer({ inspect }, undefined, () => { reject(new Error("no 3D view")); return []; }, "bg=transparent&ui=0");
    figure.addEventListener("loaded", () => figure.pictures().then(resolve, reject), { once: true });
    figure.className = "absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0";
    box.replaceChildren(figure);
  });
  return Promise.all([createImageBitmap(sides.front), createImageBitmap(sides.back)]);
}

export default function ItemPictureModal({ theme, item, onClose }) {
  const dialogRef = useDialog(onClose);
  const canvasRef = useRef(null);
  const frameRef = useRef(null);
  // The item as it was when this opened: a sync behind it must not start over.
  const [subject] = useState(item);
  const [state, setState] = useState({ step: "loading" });
  const [attempt, setAttempt] = useState(0);
  const standard = largeImage(useItemImage({ directIconUrl: subject.iconUrl, name: subject.itemName }));

  useEffect(() => { dialogRef.current?.focus({ preventScroll: true }); }, [dialogRef]);
  useEffect(() => {
    const stop = new AbortController();
    const box = frameRef.current;
    const tell = (next) => { if (!stop.signal.aborted) setState(next); };
    tell({ step: "loading" });
    (async () => {
      const target = await pictureTarget(subject);
      if (stop.signal.aborted) return;
      if (target.problem) { tell({ step: "problem", text: PICTURE_PROBLEMS[target.problem] }); return; }
      const [sides, table, pattern] = await Promise.all([
        photograph(target.inspect, box, stop.signal), loadTable(), patternOf(target.item), loadPictureFonts(),
      ]);
      if (stop.signal.aborted || !sides) return;
      drawPicture(canvasRef.current, target.item, sides, { tier: skinFacts(table, subject.itemName)?.tier ?? null, pattern });
      const blue = pattern?.kind === "blue" ? "The blue is close to the game, not exact." : "";
      tell({ step: "done", text: [target.note, blue].filter(Boolean).join(" ") });
    })()
      .catch(() => tell({ step: "failed", text: "The 3D view did not load." }))
      .finally(() => { if (!stop.signal.aborted) box.replaceChildren(); });
    return () => { stop.abort(); box.replaceChildren(); };
  }, [subject, attempt]);

  const { download, copy, share } = useCanvasActions(canvasRef, fileName(subject));
  const done = state.step === "done";
  const quiet = `h-9 px-3.5 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;
  const main = `h-9 px-4 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${theme.primary}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="picture-title"
        tabIndex={-1}
        className={`dialog-in w-full max-w-3xl max-h-[94dvh] flex flex-col shadow-2xl focus:outline-none ${panelFrame(theme)}`}
      >
        <div className="flex items-center gap-3 pl-3 pr-1 pb-1.5">
          <h2 id="picture-title" className={`min-w-0 truncate text-[13px] font-semibold ${theme.text}`}>{subject.itemName}</h2>
          <button type="button" onClick={onClose} className={`ml-auto shrink-0 h-8 w-8 inline-flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover}`} aria-label="Close"><X size={16} /></button>
        </div>

        <div className={`relative min-h-0 overflow-hidden rounded-lg ${theme.media}`} style={{ aspectRatio: `${PICTURE_WIDTH} / ${PICTURE_HEIGHT}` }}>
          <div ref={frameRef} aria-hidden="true" inert className="absolute inset-0 opacity-0 pointer-events-none" />
          {!done && standard && (
            <img src={standard} alt="" className={`absolute inset-0 m-auto h-[60%] w-[60%] object-contain opacity-30 ${state.step === "loading" ? "animate-pulse" : ""}`} />
          )}
          <canvas
            ref={canvasRef}
            width={PICTURE_WIDTH}
            height={PICTURE_HEIGHT}
            role="img"
            aria-label={`${subject.itemName} from the front and the back`}
            className={done ? "fade-in relative block w-full h-full" : "hidden"}
          />
          {!done && (
            <div role="status" className={`absolute inset-x-0 bottom-0 p-4 flex flex-col items-center gap-2 text-center text-[13px] ${theme.text}`}>
              {state.step === "loading" ? (
                <span className="inline-flex items-center gap-2"><Spinner size={14} /> Making your picture, up to a minute the first time</span>
              ) : state.text}
              {state.step === "failed" && (
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className={main}><RotateCw size={14} /> Try again</button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1 px-1 pt-2 pb-0.5">
          {done && state.text && <p className={`mr-auto pl-2 text-[12px] ${theme.subtext}`}>{state.text}</p>}
          <button type="button" disabled={!done} onClick={download} className={share || copy ? quiet : main}><Download size={14} /> Download</button>
          {copy && <button type="button" disabled={!done} onClick={copy} className={share ? quiet : main}><Copy size={14} /> Copy image</button>}
          {share && <button type="button" disabled={!done} onClick={share} className={main}><Share2 size={14} /> Share</button>}
        </div>
      </div>
    </div>
  );
}
