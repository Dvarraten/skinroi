// The demo's guided tour: a small box that says what to click next, from Import
// Inventory to Analytics, while the button itself is ringed and moves a little. The page stays usable underneath; the steps
// follow what the visitor does (utils/demoGuide.js). It isn't a popup that Back
// should close: it stays while the visitor moves between pages.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { visibleTarget } from "../hooks/useFlyTo";
import { GUIDE_STEPS, guideStepFor, guideView, openLabel, placeGuide } from "../utils/demoGuide";

const RING = 4;
// The phone's tab bar, which a box in the corner must stay above.
const TAB_BAR = 72;

const same = (a, b) => a === b || (!!a && !!b
  && ["left", "top", "width", "height"].every((k) => Math.abs(a[k] - b[k]) < 0.5));

const NO_RECTS = { target: null, about: null };
const find = (selector) => visibleTarget(selector)
  || [...document.querySelectorAll(selector)].find((e) => e.offsetWidth > 0);

// The size without the nudge below, which grows it around its middle.
function restingRect(el) {
  const r = el?.getBoundingClientRect();
  if (!r?.width) return null;
  const width = el.offsetWidth || r.width;
  const height = el.offsetHeight || r.height;
  const left = r.left + (r.width - width) / 2;
  const top = r.top + (r.height - height) / 2;
  return { left, top, width, height, right: left + width, bottom: top + height };
}

// A slow, small swell. Started at the same time zero everywhere, so the button and its
// ring move as one. The page may redraw the button without stopping it.
function nudge(el, width) {
  if (!el?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  const to = 1 + Math.min(0.08, 10 / width);
  const animation = el.animate(
    [{ transform: "scale(1)" }, { transform: `scale(${to})` }, { transform: "scale(1)" }],
    { duration: 1300, iterations: Infinity, easing: "ease-in-out" },
  );
  animation.startTime = 0;
  return animation;
}

// Follows the button to press and what the box is about: pages load, cards leave and lists scroll.
function useTargetRects(view) {
  const [rects, setRects] = useState(NO_RECTS);
  useEffect(() => {
    let opened = !view.open;
    let scrolled = false;
    let moving = null;
    let animation = null;
    const measure = () => {
      if (!opened) {
        const tab = visibleTarget(view.open);
        if (!tab) return;
        opened = true;
        if (tab.getAttribute("aria-pressed") !== "true") { tab.click(); return; }
      }
      const button = find(view.target);
      const target = restingRect(button);
      if (button !== moving) {
        animation?.cancel();
        moving = button;
        animation = target && nudge(button, target.width);
      }
      const el = view.about ? find(view.about) : view.own ? null : button;
      const next = restingRect(el);
      if (next && !scrolled) {
        scrolled = true;
        // Only phones have the tab bar: on a computer the Import page's button bar
        // is in view as it is, and scrolling to it would hide the first skins.
        const bar = window.innerWidth < 768 ? TAB_BAR : 0;
        if (next.top < 0 || next.bottom > window.innerHeight - bar) {
          // Only the page itself: scrollIntoView also moves the app's frame, menu and all.
          const page = el.closest("[data-page-scroll]");
          if (page) page.scrollBy({ top: next.top + next.height / 2 - window.innerHeight / 2 });
          else el.scrollIntoView({ block: "center" });
        }
      }
      const onScreen = (r) => (r && r.bottom > 0 && r.top < window.innerHeight ? r : null);
      const shown = { target: onScreen(restingRect(button)), about: onScreen(restingRect(el)) };
      setRects((prev) => (same(prev.target, shown.target) && same(prev.about, shown.about) ? prev : shown));
    };
    setRects(NO_RECTS);
    measure();
    const timer = setInterval(measure, 200);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      clearInterval(timer);
      animation?.cancel();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [view.id, view.away, view.target, view.about, view.own, view.open]);
  return rects;
}

export default function DemoGuide({ theme, route, imported, trades, onNavigate, onStart, onClose }) {
  const [stored, setStored] = useState(0);
  const index = guideStepFor(stored, { route, imported, trades });
  useEffect(() => { setStored(index); }, [index]);

  const step = GUIDE_STEPS[index];
  const shown = guideView(step, route);
  const view = shown.phoneAbout && window.innerWidth < 768 ? { ...shown, about: shown.phoneAbout } : shown;
  const { target: rect, about } = useTargetRects(view);
  const ringRef = useRef(null);
  const ringed = !!rect && !view.own;
  const ringWidth = rect?.width;
  useEffect(() => {
    if (!ringed) return undefined;
    const animation = nudge(ringRef.current, ringWidth);
    return () => animation?.cancel();
  }, [ringed, ringWidth]);
  const last = index === GUIDE_STEPS.length - 1;

  const boxRef = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = boxRef.current;
    const phone = window.innerWidth < 768;
    setPos(placeGuide(about, { width, height }, {
      width: window.innerWidth,
      height: window.innerHeight - (phone && about ? TAB_BAR - 12 : 0),
      dock: phone ? TAB_BAR : 0,
    }, { side: view.side }));
  }, [about, view.id, view.away, view.side]);

  const next = () => {
    const to = GUIDE_STEPS[index + 1];
    setStored(index + 1);
    if (to.page !== undefined && to.page !== step.page) onNavigate(to.page);
  };

  const boxButton = `press h-8 px-3.5 sq-clip rounded-btn text-xs font-medium ${theme.primary}`;
  const marked = "outline outline-2 outline-offset-2 outline-[color:var(--accent)]";

  return (
    <>
      {/* White in the menu, which is dark in both themes. */}
      {ringed && (
        <div
          ref={ringRef}
          aria-hidden="true"
          className={`fixed z-[54] rounded-xl pointer-events-none border-2 ${view.to === undefined ? "border-[color:var(--accent)]" : "border-white"} ${view.dim ? "shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" : ""}`}
          style={{
            left: rect.left - RING, top: rect.top - RING, width: rect.width + RING * 2, height: rect.height + RING * 2,
          }}
        />
      )}
      <section
        ref={boxRef}
        aria-label="Demo tour"
        className={`fixed z-[55] w-[calc(100vw-24px)] max-w-[320px] rounded-xl border p-4 shadow-xl shadow-black/30 ${theme.panel} ${theme.panelBorder}`}
        style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden", left: 0, top: 0 }}
      >
        <div key={`${view.id}-${view.away}`} className="fade-in">
          <div className="flex items-start justify-between gap-3">
            <div aria-live="polite">
              <h2 className={`text-sm font-semibold ${theme.text}`}>{view.title}</h2>
              <p className={`mt-1 text-[13px] leading-relaxed ${theme.subtext}`}>{view.text}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the tour"
              title="Close the tour"
              className={`-mr-1.5 -mt-1.5 shrink-0 h-8 w-8 inline-flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 min-h-8">
            <span data-amounts-visible className={`text-xs tabular-nums ${theme.subtext}`}>{index + 1} of {GUIDE_STEPS.length}</span>
            <div className="flex items-center gap-1.5">
              {last ? (
                <>
                  <button type="button" onClick={onClose} className={`h-8 px-2.5 rounded-lg text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
                    Keep exploring
                  </button>
                  <button type="button" onClick={onStart} data-guide="box-button" className={`${boxButton} ${marked}`}>
                    Get started
                  </button>
                </>
              ) : (
                <button type="button" onClick={onStart} className={`h-8 px-2.5 rounded-lg text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}>
                  Skip demo
                </button>
              )}
              {last ? null : !view.act ? (
                <button type="button" onClick={next} data-guide="box-button" className={`${boxButton} ${marked}`}>Next</button>
              ) : !rect && view.to !== undefined ? (
                // What it points at isn't on screen here, so the box takes you there.
                <button type="button" onClick={() => onNavigate(view.to)} className={boxButton}>
                  {openLabel(view.to)}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
