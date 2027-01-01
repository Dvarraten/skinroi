// The landing page's trade up to try: five Covert skins fly into the contract and the knives and
// gloves it can give grow with them. It fills itself once when it comes on screen; after that it is
// the visitor's. "Trade up" then draws a result by the real odds (tradeUpSample.js, tradeUpRare.js),
// which the owner asked for: a simulation, with nothing to pay or win. The finished contract
// opens in the calculator, which has the prices.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, RotateCcw } from 'lucide-react';
import { panelFrame, panelInset } from '../Panel';
import { RARITY_COLORS } from '../../themes/themes';
import { demoImage, STEAM_IMG } from '../../utils/demoImages';
import { INPUTS, RESULT_IMAGES } from './tradeUpSample';
import { WEAR_NAMES, wearOf } from '../../shared/tradeUp';
import { flyFrom, prefersReducedMotion, useSeen } from './motion';

const SIZE = 5;
const TILES = 6;
const ADD_MS = 420;
const DRAW_MS = 1100;
const HOP_MS = 110;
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

// One result: each skin is a ticket for its case, whose knives or gloves are equally likely. The
// float is the skins' average place in their own range, put into the result's (shared/tradeUp.js).
export function draw(slugs, rare, random = Math.random) {
  const pool = rare[slugs[Math.floor(random() * slugs.length)]];
  const [name, min, max, image] = pool[Math.floor(random() * pool.length)];
  const average = slugs.reduce((sum, s) => {
    const { float, range: [from, to] } = bySlug.get(s);
    return sum + (float - from) / (to - from);
  }, 0) / slugs.length;
  const float = min == null ? null : min + average * (max - min);
  return { name, image, float, wear: float == null ? null : WEAR_NAMES[wearOf(float)] };
}

const picture = (image) => `${STEAM_IMG}${image}/360fx360f`;
const loadRare = () => import('./tradeUpRare').then((m) => m.RARE);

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
  const [hop, setHop] = useState(null); // the tile lit up while a result is drawn
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);

  // Another contract: the last result, or one on its way, is not its.
  useEffect(() => {
    run.current += 1;
    setHop(null);
    setResult(null);
    setFailed(false);
    if (picked.length === SIZE) loadRare().catch(() => {});
  }, [picked]);
  useEffect(() => () => { run.current += 1; }, []);

  const tradeUp = async () => {
    setTouched(true);
    setFailed(false);
    run.current += 1;
    const mine = run.current;
    const wait = prefersReducedMotion() ? 0 : DRAW_MS;
    setResult(null);
    setHop(0);
    const hopping = wait ? setInterval(() => setHop((i) => (i == null ? i : i + 1)), HOP_MS) : null;
    try {
      const [rare] = await Promise.all([loadRare(), new Promise((done) => { setTimeout(done, wait); })]);
      if (run.current === mine) setResult(draw(picked.map((p) => p.slug), rare));
    } catch {
      if (run.current === mine) setFailed(true);
    }
    clearInterval(hopping);
    if (run.current === mine) setHop(null);
  };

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
  const tiles = shown.length + (more > 0 ? 1 : 0);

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
        <h3 className={`flex items-center min-h-[44px] text-base font-semibold tracking-[-0.01em] ${theme.text}`}>{result ? 'You got' : 'What you can get'}</h3>
        <div role="status" className="mt-2 min-h-[17rem]">
          {result && (
            <div key={run.current} className={`result-in flex flex-col items-center justify-center h-[17rem] rounded-lg p-4 text-center ${theme.media}`} style={{ boxShadow: `inset 0 -3px 0 ${RARITY_COLORS[7]}` }}>
              <img src={picture(result.image)} alt="" className="h-40 max-w-full object-contain scale-125" />
              <span className={`mt-3 text-lg font-semibold tracking-[-0.01em] ${theme.text}`}>★ {result.name}</span>
              <span className={`mt-0.5 text-[13px] tabular-nums ${theme.subtext}`}>{result.wear ? `${result.wear}, float ${result.float.toFixed(4)}` : 'No wear'}</span>
            </div>
          )}
          {!result && (
            <ul className="grid grid-cols-3 gap-1.5">
              {shown.map(([type, chance], i) => (
                <li
                  key={type}
                  className={`result-in relative h-[8.25rem] rounded-lg p-2.5 overflow-hidden ${hop != null && hop % tiles === i ? theme.navActive : theme.media}`}
                >
                  <img src={picture(RESULT_IMAGES[type])} alt="" decoding="async" className="absolute inset-x-0 top-0 w-full h-24 object-contain sm:scale-[1.2]" />
                  <span className="absolute inset-x-2.5 bottom-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-x-2">
                    <span className={`text-xs min-w-0 truncate ${theme.subtext}`}>{type}</span>
                    <span className={`text-sm font-semibold tabular-nums ${theme.text}`}>{percent(chance)}</span>
                  </span>
                </li>
              ))}
              {more > 0 && (
                <li className={`flex items-center justify-center h-[8.25rem] rounded-lg text-sm font-medium tabular-nums ${theme.subtext} ${hop != null && hop % tiles === shown.length ? theme.navActive : theme.media}`}>+{more} more</li>
              )}
              {!picked.length && <li className={`col-span-3 flex items-center justify-center h-[17rem] rounded-lg text-sm ${theme.media} ${theme.subtext}`}>Add a red skin to see its knives</li>}
            </ul>
          )}
        </div>
        <div className="mt-4 grid sm:grid-cols-2 gap-1.5">
          <button type="button" onClick={tradeUp} disabled={!full || hop != null} className={`h-11 px-4 rounded-lg text-sm font-medium transition-opacity disabled:opacity-50 ${theme.primary}`}>
            {full ? (result ? 'Trade up again' : 'Trade up') : `Add ${SIZE - picked.length} more`}
          </button>
          <a
            href={full ? contractHref(slugs) : '/tools/trade-up-calculator'}
            className={`group press inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg text-sm font-medium ${theme.soft}`}
          >
            {full ? 'Does it pay off?' : 'Open the calculator'} <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </a>
        </div>
        {failed && <p role="alert" className={`mt-2 text-[13px] ${theme.subtext}`}>The result did not load. Try again.</p>}
      </div>
    </div>
  );
}
