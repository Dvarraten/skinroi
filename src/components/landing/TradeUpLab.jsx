// The landing page's trade up to try: five Covert skins fly into the contract and the knives and
// gloves it can give grow with them. It fills itself once when it comes on screen; after that it is
// the visitor's. The odds are real (tradeUpSample.js), and the finished contract opens in the
// calculator, which has the prices. Shows what can come out, never draws one: no gambling features.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, RotateCcw } from 'lucide-react';
import { panelFrame, panelInset } from '../Panel';
import { RARITY_COLORS } from '../../themes/themes';
import { demoImage, STEAM_IMG } from '../../utils/demoImages';
import { INPUTS, RESULT_IMAGES } from './tradeUpSample';
import { flyFrom, prefersReducedMotion, useSeen } from './motion';

const SIZE = 5;
const TILES = 6;
const ADD_MS = 420;
const COVERT = RARITY_COLORS[5];
const IMAGES = {
  'awp-asiimov': demoImage('AWP | Asiimov (Field-Tested)'),
  'ak-47-bloodsport': demoImage('AK-47 | Bloodsport (Minimal Wear)'),
  'desert-eagle-printstream': demoImage('Desert Eagle | Printstream (Field-Tested)'),
  'ak-47-vulcan': demoImage('AK-47 | Vulcan (Minimal Wear)'),
  'm4a1-s-printstream': demoImage('M4A1-S | Printstream (Minimal Wear)'),
};
const AUTO = ['awp-asiimov', 'ak-47-vulcan', 'awp-asiimov', 'ak-47-bloodsport', 'awp-asiimov'];
const bySlug = new Map(INPUTS.map((i) => [i.slug, i]));

// What the skins can give: [[type, chance]], most likely first. Each skin is a fifth of the
// contract, shared equally by every knife or pair of gloves in its case.
export function chances(slugs) {
  const out = new Map();
  for (const slug of slugs) {
    const results = Object.entries(bySlug.get(slug).results);
    const all = results.reduce((n, [, count]) => n + count, 0);
    for (const [type, count] of results) out.set(type, (out.get(type) || 0) + count / all / SIZE);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}

// The address the calculator reads (contractToHash in shared/tradeUp.js).
export function contractHref(slugs) {
  const rows = [...new Set(slugs)].map((s) => `${s},${bySlug.get(s).float},${slugs.filter((x) => x === s).length}`);
  return `/tools/trade-up-calculator#i=${rows.join(';')}`;
}

const percent = (v) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;

export default function TradeUpLab({ theme }) {
  const root = useRef(null);
  const shelf = useRef(new Map());
  const slots = useRef([]);
  const flight = useRef(null);
  const nextKey = useRef(0);
  const [picked, setPicked] = useState([]); // [{ key, slug }]
  const [touched, setTouched] = useState(false);
  const seen = useSeen(root, 0.35);
  const full = picked.length === SIZE;

  const put = useCallback((slug) => {
    const from = shelf.current.get(slug)?.getBoundingClientRect();
    const key = nextKey.current;
    nextKey.current += 1;
    flight.current = { key, from };
    setPicked((now) => (now.length < SIZE ? [...now, { key, slug }] : now));
  }, []);

  // The skin that was just added comes from its place on the shelf.
  useLayoutEffect(() => {
    const i = picked.findIndex((p) => p.key === flight.current?.key);
    if (i < 0) return;
    flyFrom(slots.current[i], flight.current.from);
    flight.current = null;
  }, [picked]);

  useEffect(() => {
    if (!seen || touched) return undefined;
    if (prefersReducedMotion()) {
      setPicked(AUTO.map((slug, i) => ({ key: -1 - i, slug })));
      return undefined;
    }
    const rest = [...AUTO];
    const timer = setInterval(() => {
      if (rest.length) put(rest.shift());
      else clearInterval(timer);
    }, ADD_MS);
    return () => clearInterval(timer);
  }, [seen, touched, put]);

  const add = (slug) => { setTouched(true); put(slug); };
  const remove = (key) => { setTouched(true); setPicked((now) => now.filter((p) => p.key !== key)); };
  const clear = () => { setTouched(true); setPicked([]); };

  const slugs = picked.map((p) => p.slug);
  const results = chances(slugs);
  const shown = results.slice(0, results.length > TILES ? TILES - 1 : TILES);
  const more = results.length - shown.length;

  return (
    <div ref={root} className={`${panelFrame(theme)} grid grid-cols-1 lg:grid-cols-2 gap-1.5`}>
      <div className={`${panelInset(theme)} flex flex-col p-4 md:p-6`}>
        <div className="flex items-center justify-between gap-3 min-h-[44px]">
          <h3 className={`text-base font-semibold tracking-[-0.01em] ${theme.text}`}>Your contract <span className={`ml-1 font-normal tabular-nums ${theme.subtext}`}>{picked.length} of {SIZE}</span></h3>
          {picked.length > 0 && (
            <button type="button" onClick={clear} className={`inline-flex items-center gap-1.5 h-11 px-2 -mr-2 rounded-lg text-[13px] font-medium ${theme.subtext} ${theme.textHover}`}>
              <RotateCcw size={14} aria-hidden="true" /> Empty
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {Array.from({ length: SIZE }, (_, i) => {
            const item = picked[i];
            return (
              <div key={item ? item.key : `empty-${i}`} className={`relative h-16 sm:h-28 rounded-lg ${theme.media}`}>
                {item && (
                  <button
                    type="button"
                    onClick={() => remove(item.key)}
                    aria-label={`Take out ${bySlug.get(item.slug).name}`}
                    title="Take out"
                    className="absolute inset-0 w-full rounded-lg"
                    style={{ boxShadow: `inset 0 -2px 0 ${COVERT}` }}
                  >
                    <img ref={(el) => { slots.current[i] = el; }} src={IMAGES[item.slug]} alt="" className="relative w-full h-full object-contain p-1 sm:p-2" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <p className={`mt-6 text-[13px] ${theme.subtext}`}>{full ? 'Tap a skin in the contract to swap it.' : 'Tap a skin to add it.'}</p>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {INPUTS.map(({ slug, name }) => (
            <button
              key={slug}
              ref={(el) => { shelf.current.set(slug, el); }}
              type="button"
              onClick={() => add(slug)}
              disabled={full}
              aria-label={`Add ${name}`}
              className={`relative flex flex-col items-center rounded-lg pb-2 px-1 transition-opacity disabled:opacity-40 ${theme.soft}`}
            >
              <img src={IMAGES[slug]} alt="" loading="lazy" decoding="async" className="w-full h-12 sm:h-24 object-contain" />
              <Plus size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      <div className={`${panelInset(theme)} flex flex-col p-4 md:p-6`}>
        <h3 className={`flex items-center min-h-[44px] text-base font-semibold tracking-[-0.01em] ${theme.text}`}>What you can get</h3>
        <ul className="mt-2 grid grid-cols-3 gap-1.5 min-h-[17rem] content-start">
          {shown.map(([type, chance]) => (
            <li key={type} className={`result-in relative flex flex-col justify-between h-[8.25rem] rounded-lg p-2.5 overflow-hidden ${theme.media}`}>
              <img src={`${STEAM_IMG}${RESULT_IMAGES[type]}/256fx256f`} alt="" decoding="async" className="w-full h-16 object-contain" />
              <span className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-x-2">
                <span className={`text-xs min-w-0 truncate ${theme.subtext}`}>{type}</span>
                <span className={`text-sm font-semibold tabular-nums ${theme.text}`}>{percent(chance)}</span>
              </span>
            </li>
          ))}
          {more > 0 && (
            <li className={`flex items-center justify-center h-[8.25rem] rounded-lg text-sm font-medium tabular-nums ${theme.media} ${theme.subtext}`}>+{more} more</li>
          )}
          {!picked.length && <li className={`col-span-3 flex items-center justify-center h-[17rem] rounded-lg text-sm ${theme.media} ${theme.subtext}`}>Add a red skin to see its knives</li>}
        </ul>
        <a
          href={full ? contractHref(slugs) : '/tools/trade-up-calculator'}
          className={`group press mt-4 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg text-sm font-medium ${theme.soft}`}
        >
          {full ? 'See if this contract pays off' : 'Open the calculator'} <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
        </a>
      </div>
    </div>
  );
}
