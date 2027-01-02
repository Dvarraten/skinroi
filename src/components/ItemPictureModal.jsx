// A picture of the user's own copy (Portfolio → Create picture). The first time it is made as
// soon as this opens, and kept (utils/savedPictures.js) to stand in for the standard picture. The 3D view that draws it is run by another site in a frame: the frame has
// to be on screen to work, so it lies unseen behind the standard picture until it is done.
import React, { useEffect, useRef, useState } from "react";
import { Copy, Download, ImageOff, RotateCw, Share2 } from "lucide-react";
import { Spinner, useFeedback } from "./feedback";
import Sheet, { SheetHeader } from "./Sheet";
import { useCanvasActions } from "../hooks/useCanvasActions";
import { useDialog } from "../hooks/useDialog";
import { patternKind, patternPercent } from "../shared/patternPercent";
import { drawPicture, loadPictureFonts, PICTURE_HEIGHT, PICTURE_PROBLEMS, PICTURE_WIDTH, pictureTarget } from "../utils/itemPicture";
import { largeImage, useItemImage } from "../utils/itemImages";
import { keepPicture, loadPictures, pictureOf, removePicture, savePicture, useSavedPicture } from "../utils/savedPictures";
import { loadTable, skinFacts, skinName } from "../utils/skinFacts";

const fileName = (item) => `skinroi-${skinName(item.itemName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;

async function patternOf(item) {
  const kind = patternKind(item.itemName);
  if (!kind || typeof item.paintSeed !== "number") return null;
  const table = kind === "blue" ? (await import("../shared/blueTable")).BLUE_TABLE : null;
  return patternPercent(item.itemName, item.paintSeed, table);
}

const bitmaps = (...sides) => Promise.all(sides.map((side) => createImageBitmap(side)));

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
  return bitmaps(sides.front, sides.back);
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
    const draw = async (facts, sides, note) => {
      const [table, pattern] = await Promise.all([loadTable(), patternOf(facts), loadPictureFonts()]);
      if (stop.signal.aborted) return;
      drawPicture(canvasRef.current, facts, sides, { tier: skinFacts(table, subject.itemName)?.tier ?? null, pattern });
      const blue = pattern?.kind === "blue" ? "The blue is close to the game, not exact." : "";
      tell({ step: "done", text: [note, blue].filter(Boolean).join(" ") });
    };
    (async () => {
      await loadPictures();
      const kept = pictureOf(subject);
      if (kept) { await draw({ ...subject, ...kept.facts }, await bitmaps(kept.front, kept.back), kept.note); return; }
      const target = await pictureTarget(subject);
      if (stop.signal.aborted) return;
      if (target.problem) { tell({ step: "problem", text: PICTURE_PROBLEMS[target.problem] }); return; }
      const sides = await photograph(target.inspect, box, stop.signal);
      if (stop.signal.aborted || !sides) return;
      await draw(target.item, sides, target.note);
      // Not kept: the picture is here anyway, the card just stays as it was.
      await savePicture(subject, target.item, sides, target.note).catch(() => {});
    })()
      .catch(() => tell({ step: "failed", text: "The 3D view did not load." }))
      .finally(() => { if (!stop.signal.aborted) box.replaceChildren(); });
    return () => { stop.abort(); box.replaceChildren(); };
  }, [subject, attempt]);

  const { download, copy, share } = useCanvasActions(canvasRef, fileName(subject));
  const done = state.step === "done";
  const own = useSavedPicture(subject);
  const { toast } = useFeedback();
  const backToStandard = () => {
    removePicture(own);
    onClose();
    toast({ message: "Standard picture is back", action: { label: "Undo", onClick: () => keepPicture(own) } });
  };
  const quiet = `h-9 coarse:h-11 px-3.5 rounded-btn text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${theme.textSecondary} ${theme.textHover} ${theme.itemHoverBg}`;
  const main = `h-9 coarse:h-11 px-4 sq-clip rounded-btn text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${theme.primary}`;

  return (
    <Sheet theme={theme} onClose={onClose} size="sm:max-w-3xl" dialogRef={dialogRef} aria-labelledby="picture-title">
        <SheetHeader theme={theme} id="picture-title" title={subject.itemName} onClose={onClose} />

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
          {done && state.text && <p className={`w-full sm:w-auto sm:mr-auto pl-2 text-[12px] ${theme.subtext}`}>{state.text}</p>}
          {done && own && <button type="button" onClick={backToStandard} className={quiet}><ImageOff size={14} /> Use standard picture</button>}
          <button type="button" disabled={!done} onClick={download} className={share || copy ? quiet : main}><Download size={14} /> Download</button>
          {copy && <button type="button" disabled={!done} onClick={copy} className={share ? quiet : main}><Copy size={14} /> Copy image</button>}
          {share && <button type="button" disabled={!done} onClick={share} className={main}><Share2 size={14} /> Share</button>}
        </div>
    </Sheet>
  );
}
