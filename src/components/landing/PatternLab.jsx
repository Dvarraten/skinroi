// The landing page's knife to try: Karambit | Case Hardened at any pattern and float. Five
// patterns are pictures of our own copy (public/landing/patterns, taken from the 3D view), so
// something happens at once; a slider or the button loads the 3D view itself (about 20 MB,
// so never by itself), which then follows the sliders.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Box } from 'lucide-react';
import { panelFrame, panelInset } from '../Panel';
import { Input } from '../ui';
import { useBlueTable } from '../../hooks/useBlueTable';
import { patternPercent } from '../../shared/patternPercent';
import { PATTERN_COLORS } from '../../themes/themes';
import { prefersReducedMotion, useSeen } from './motion';
import WearSlider from './WearSlider';

const NAME = '★ Karambit | Case Hardened (Factory New)';
const TARGET = { def: 507, paint: 44 };
const PICTURES = `${process.env.PUBLIC_URL || ''}/landing/patterns`;
const PATTERNS = [387, 179, 1, 29, 388];
const START = { seed: 387, float: 0.01 };
const SHOW_MS = 1300;
// The public pages' own viewer, which is not part of this bundle.
const loadViewer = () => import(/* webpackIgnore: true */ `${window.location.origin}/pattern-tools/viewer.js`);

export default function PatternLab({ theme, load = loadViewer }) {
  const root = useRef(null);
  const stage = useRef(null);
  const figure = useRef(null);
  const frame = useRef(0);
  const latest = useRef(START);
  const shownPicture = useRef(START.seed);
  const [{ seed, float }, setItem] = useState(START);
  const [view, setView] = useState('picture'); // picture | loading | 3d | failed
  const [touched, setTouched] = useState(false);
  const [typed, setTyped] = useState(null); // what is being typed in the pattern field
  const seen = useSeen(root);
  const blueTable = useBlueTable(seen);

  const show = useCallback((next) => {
    latest.current = { ...latest.current, ...next };
    if (PATTERNS.includes(latest.current.seed)) shownPicture.current = latest.current.seed;
    setItem(latest.current);
    // At most one change per drawn frame.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => figure.current?.change(latest.current));
  }, []);

  // Runs through the five patterns once, until somebody takes over.
  useEffect(() => {
    if (!seen || touched || prefersReducedMotion()) return undefined;
    const rest = [...PATTERNS.slice(1), START.seed];
    const timer = setInterval(() => {
      if (rest.length) show({ seed: rest.shift() });
      else clearInterval(timer);
    }, SHOW_MS);
    return () => clearInterval(timer);
  }, [seen, touched, show]);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; cancelAnimationFrame(frame.current); };
  }, []);

  const starting = useRef(false);
  const start3d = async () => {
    setTouched(true);
    if (starting.current) return;
    starting.current = true;
    setView('loading');
    const failed = () => {
      starting.current = false;
      figure.current = null;
      if (alive.current) {
        // Back to an item there is a picture of.
        show({ seed: shownPicture.current, float: START.float });
        setView('failed');
      }
      return [];
    };
    try {
      const { viewer } = await load();
      if (!alive.current) return;
      const made = viewer(TARGET, latest.current, failed, 'bg=transparent&ui=0');
      made.addEventListener('loaded', () => {
        figure.current = made;
        made.change(latest.current);
        setView('3d');
      });
      stage.current.append(made);
    } catch {
      failed();
    }
  };

  const slide = (next) => { show(next); start3d(); };
  const pick = (next) => { setTouched(true); setTyped(null); show({ seed: next }); };
  // A typed pattern counts on Enter or when the field is left, so "387" doesn't pass through 3 and 38.
  const enter = () => {
    if (typed == null) return;
    const next = Number(typed);
    setTyped(null);
    if (!next || next === seed) return;
    setTouched(true);
    const valid = Math.min(1000, next);
    if (PATTERNS.includes(valid)) show({ seed: valid });
    else slide({ seed: valid });
  };

  // Each pattern's place among the thousand, bluest first.
  const blues = useMemo(() => blueTable && Array.from({ length: 1000 }, (_, i) => patternPercent(NAME, i + 1, blueTable).percent), [blueTable]);
  const blue = blues?.[seed - 1];
  const rank = blues && 1 + blues.filter((b) => b > blue).length;
  const colors = PATTERN_COLORS.blue;

  return (
    <div ref={root} className={`${panelFrame(theme)} grid lg:grid-cols-[minmax(0,1fr)_22rem] gap-1.5`}>
      <div className={`relative overflow-hidden rounded-lg ${theme.media}`}>
        {/* The pictures' own shape, so the 3D view takes over without a jump. */}
        <div ref={stage} className="pattern-stage relative w-full aspect-[8/5]" data-view={view}>
          {PATTERNS.map((p) => (
            <img
              key={p}
              src={`${PICTURES}/${p}.webp`}
              alt={p === shownPicture.current && view !== '3d' ? `Karambit Case Hardened, pattern ${p}` : ''}
              aria-hidden={p !== shownPicture.current || view === '3d'}
              width={1600}
              height={1000}
              loading="lazy"
              decoding="async"
              className="pattern-picture absolute inset-0 w-full h-full"
              style={{ opacity: p === shownPicture.current && view !== '3d' ? 1 : 0 }}
            />
          ))}
        </div>

        <div className="absolute left-3 top-3 md:left-4 md:top-4 pointer-events-none">
          <p className={`text-sm md:text-base font-semibold tracking-[-0.01em] ${theme.text}`}>Karambit | Case Hardened</p>
          <p className={`text-[13px] tabular-nums ${theme.subtext}`}>Pattern #{seed}</p>
        </div>

        <div role="status" className="px-3 pb-3 min-h-[56px] flex items-end sm:block sm:p-0 sm:min-h-0 sm:absolute sm:left-4 sm:bottom-4">
          {view === 'loading' && (
            <span className={`block w-full sm:w-44 rounded-lg p-3 ${theme.card}`}>
              <span className={`block text-[13px] font-medium ${theme.text}`}>Loading 3D view</span>
              <span className="pattern-loading mt-2 block h-1 rounded-full overflow-hidden" aria-hidden="true"><span className="block h-full w-2/5 rounded-full" /></span>
            </span>
          )}
          {view === '3d' && <span className={`text-[13px] ${theme.subtext}`}>Drag to turn it</span>}
          {(view === 'picture' || view === 'failed') && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button type="button" onClick={start3d} title="Downloads about 20 MB the first time" className={`inline-flex items-center gap-2 h-11 px-4 rounded-lg text-sm font-medium ${theme.soft}`}>
                <Box size={16} strokeWidth={1.75} aria-hidden="true" /> Turn it in 3D
              </button>
              {view === 'failed' && <span className={`text-[13px] ${theme.subtext}`}>The 3D view did not load. Try again.</span>}
            </span>
          )}
        </div>
      </div>

      <div className={`${panelInset(theme)} flex flex-col gap-6 p-4 md:p-6`}>
        <div>
          <p className={`flex items-baseline gap-2 ${theme.text}`}>
            <span className="text-5xl font-semibold tracking-[-0.03em] tabular-nums">{blue == null ? '97.7' : blue.toFixed(1)}%</span>
            <span className={`text-sm ${theme.subtext}`}>blue</span>
          </p>
          <span aria-hidden="true" className={`mt-4 block h-2 rounded-full overflow-hidden ${theme.media}`}>
            <span
              className="blue-bar block h-full origin-left rounded-full"
              style={{ transform: `scaleX(${(blue ?? 97.7) / 100})`, background: `linear-gradient(to right, ${colors.to}, ${colors.via}, ${colors.from})` }}
            />
          </span>
          <p className={`mt-2.5 text-[13px] tabular-nums ${theme.subtext}`}>
            {(rank ?? 1) === 1 ? 'The bluest of 1,000 patterns' : `Number ${rank} of 1,000 patterns`}
          </p>
        </div>

        <div className="lab-sliders flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between gap-3 mb-1">
              <label htmlFor="pattern-number" className={`text-[13px] ${theme.subtext}`}>Pattern</label>
              <Input
                theme={theme}
                id="pattern-number"
                prefix="#"
                mono
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                className="w-24 h-11 sm:h-9"
                value={typed ?? seed}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
                onBlur={enter}
                onKeyDown={(e) => { if (e.key === 'Enter') enter(); }}
              />
            </div>
            <input
              type="range"
              min={1}
              max={1000}
              value={seed}
              onChange={(e) => { setTyped(null); slide({ seed: Number(e.target.value) }); }}
              aria-label="Pattern slider"
              className="slider block"
              style={{ '--fill': `${((seed - 1) / 999) * 100}%` }}
            />
          </div>
          <WearSlider theme={theme} value={float} onChange={(v) => slide({ float: v })} />
        </div>

        <div role="group" aria-label="Patterns to try" className="grid grid-cols-5 gap-1.5">
          {PATTERNS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={p === seed}
              aria-label={`Pattern ${p}`}
              onClick={() => pick(p)}
              className={`flex flex-col items-center gap-1 pb-1.5 rounded-lg overflow-hidden text-xs tabular-nums ${p === seed ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}`}
            >
              <span className="block w-full h-12 overflow-hidden"><img src={`${PICTURES}/${p}.webp`} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover scale-[1.25]" /></span>
              #{p}
            </button>
          ))}
        </div>

        <a href="/tools/pattern-checker" className={`group mt-auto inline-flex items-center gap-2 min-h-[44px] text-sm font-medium ${theme.text}`}>
          Check your own skin <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>
    </div>
  );
}
