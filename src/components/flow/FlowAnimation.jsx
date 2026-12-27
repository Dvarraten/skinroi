// The landing page's animation of how SkinROI works: sign in with Steam,
// connect the extension, import the inventory, add trades (one with its price
// filled in from CSFloat, one typed), sell with the profit worked out,
// Recent activity, and Analytics with the spreadsheet export. It is the app's own cards and colours moved by a timeline
// (timeline.jsx), not a video file, so it follows the theme and stays sharp.
// Amounts are examples; profit is worked out from them below.
//
// Two layouts at a fixed size, scaled to fit: `wide` (text beside the scene)
// and `tall` for phones (text above it).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDownLeft, Check, Download, FileSpreadsheet, MoreHorizontal, Pause, Play, StickyNote, Wallet, Zap } from 'lucide-react';
import { CardMedia, CardTitle, parseItemName } from '../itemCardParts';
import { LogoMark } from '../Logo';
import { panelFrame, panelInset } from '../Panel';
import { PLATFORM_CONFIG } from '../PlatformBadge';
import PhaseChip from '../PhaseChip';
import SteamIcon from '../SteamIcon';
import { ADDED_COLOR } from '../../themes/themes';
import { demoImage } from '../../utils/demoImages';
import { getPlatformFee } from '../../utils/platformFees';
import { EASE, M, TimelineProvider, useTimeline } from './timeline';

const TOTAL = 32000;
const SIZE = { wide: { w: 1080, h: 540 }, tall: { w: 390, h: 640 } };
const WIDE_FROM = 820; // px of room where the wide layout is still readable

// `still`: the moment shown when a step is picked with reduced motion.
const STEPS = [
  { id: 'signin', label: 'Sign in', start: 0, end: 3300, still: 2700 },
  { id: 'connect', label: 'Connect', start: 3300, end: 7900, still: 7200 },
  { id: 'import', label: 'Import', start: 7900, end: 12000, still: 9800 },
  { id: 'trades', label: 'Trades', start: 12000, end: 18500, still: 17250 },
  { id: 'sold', label: 'Sold', start: 18500, end: 22700, still: 22200 },
  { id: 'activity', label: 'Activity', start: 22700, end: 26200, still: 25500 },
  { id: 'analytics', label: 'Analytics', start: 26200, end: TOTAL, still: 28500 },
];

const CAPTIONS = [
  { in: 100, out: 3000, title: 'Sign in with Steam', text: 'SkinROI only sees your public profile. No password, no API key.' },
  { in: 3400, out: 7600, title: 'Connect the extension', text: 'Paste a code once. After that, your Steam trades show up by themselves.' },
  { in: 8000, out: 11700, title: 'Import your inventory', text: 'Pick the skins you own, enter what you paid and add them all at once.' },
  { in: 12100, out: 14600, title: 'Bought on CSFloat?', text: 'Link your account and the price is already filled in.' },
  { in: 14700, out: 18200, title: 'Bought somewhere else?', text: 'Type what you paid and pick the market.' },
  { in: 18600, out: 22400, title: 'Sell and see your profit', text: 'Fees are deducted, so this is what you actually made.' },
  { in: 22800, out: 25900, title: 'Every trade in one list', text: 'What you added, what you sold and what you earned on it.' },
  { in: 26300, out: 28900, title: 'Follow your profit', text: 'See how much you have made, day by day and sale by sale.' },
  { in: 29000, out: 31600, title: 'Take it all with you', text: 'Export every trade as a finished spreadsheet for Google Sheets or Excel.' },
];

const item = (itemName, floatValue, paintSeed, phase, paintIndex) => ({ itemName, floatValue, paintSeed, paintIndex, iconUrl: demoImage(itemName, phase) });
const LORE = item('★ M9 Bayonet | Lore (Field-Tested)', 0.2214, 412);
const GLOCK = item('Glock-18 | Gamma Doppler (Factory New)', 0.0154, 731, 'Emerald', 1119);
const RUBY = item('★ Karambit | Doppler (Factory New)', 0.0091, 264, 'Ruby', 415);
const ASIIMOV = item('AWP | Asiimov (Field-Tested)', 0.2861, 318);
const CONFIRMED = item('USP-S | Kill Confirmed (Minimal Wear)', 0.0874, 140);

const IMPORT = [
  [item('★ Butterfly Knife | Fade (Factory New)'), '1840.00'],
  [item('AK-47 | Vulcan (Minimal Wear)'), '231.00'],
  [item('★ Sport Gloves | Vice (Field-Tested)'), '968.50'],
  [ASIIMOV, '104.90'],
  [item('M4A1-S | Printstream (Minimal Wear)'), '168.25'],
  [item('Desert Eagle | Blaze (Factory New)'), '412.75'],
  [item('AK-47 | Neon Rider (Minimal Wear)'), '58.40'],
  [item('★ Skeleton Knife | Case Hardened (Field-Tested)'), '192.00'],
];

// What a CSFloat sale made, the way the app counts it: sale price less the fee, less the cost.
const sale = (price, cost) => {
  const fee = price * getPlatformFee('csfloat', null, price);
  const profit = price - fee - cost;
  return { price, cost, fee, profit, pct: (profit / cost) * 100 };
};
const RUBY_SALE = sale(4695, 4180);

const usd = (v) => Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v) => `${v < 0 ? '−' : '+'}$${usd(v)}`;
const percent = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;

// ─── Pieces ─────────────────────────────────────────────────────────────────

const rise = (t, y = 14) => [{ o: 0, y }, [t, 600, { o: 1, y: 0 }]];
const appear = (t, ms = 250) => [{ o: 0 }, [t, ms, { o: 1 }]];
const vanish = (t, ms = 200) => [{ o: 1 }, [t, ms, { o: 0 }]];
const pressAt = (t) => [{ s: 1 }, [t, 90, { s: 0.96 }], [t + 110, 260, { s: 1 }]];

// One scene: comes up out of a slight blur, leaves faster than it came.
function Scene({ from, to, wide, children }) {
  return (
    <M
      at={[
        { o: 0, y: 22, s: 0.985, blur: 8, seen: false },
        [from, 700, { o: 1, y: 0, s: 1, blur: 0, seen: true }],
        [to, 320, { o: 0, y: -14, s: 0.985, blur: 6, seen: false }, EASE.in],
      ]}
      className="absolute flex items-center justify-center"
      style={wide ? { left: 400, top: 0, width: 640, height: 540 } : { left: 12, top: 138, width: 366, height: 490 }}
    >
      {children}
    </M>
  );
}

// Two looks of one thing on top of each other, changing at `t`.
function Swap({ t, before, after, className = '' }) {
  return (
    <span className={`relative grid ${className}`}>
      <M as="span" at={vanish(t, 140)} className="col-start-1 row-start-1 flex items-center justify-center gap-2">{before}</M>
      <M as="span" at={[{ o: 0, s: 0.92 }, [t + 90, 320, { o: 1, s: 1 }]]} className="col-start-1 row-start-1 flex items-center justify-center gap-2">{after}</M>
    </span>
  );
}

// Characters that appear one after the other, with a caret that follows.
function Typed({ text, from, gap, until }) {
  const chars = [...text];
  return (
    <span className="relative inline-flex font-mono">
      {chars.map((c, i) => <M as="span" key={i} at={[{ o: 0 }, [from + i * gap, 1, { o: 1 }, EASE.step]]}>{c}</M>)}
      <M
        as="span"
        at={[{ o: 0, x: 0 }, [from - 300, 1, { o: 1 }, EASE.step], ...chars.map((_, i) => [from + i * gap, 1, { x: `${i + 1}ch` }, EASE.step]), [until, 1, { o: 0 }, EASE.step]]}
        className="absolute left-0 top-[1px] bottom-[1px] w-px bg-current"
      />
    </span>
  );
}

// A number whose digits roll up to their value.
function Rolling({ text, at }) {
  return (
    <span className="inline-flex overflow-hidden leading-none" style={{ height: '1.1em' }}>
      {[...text].map((c, i) => (/\d/.test(c) ? (
        <M as="span" key={i} at={[{ y: '0em' }, [at + i * 45, 1100, { y: `${-(10 + Number(c)) * 1.1}em` }]]} className="flex flex-col">
          {Array.from({ length: 20 }, (_, n) => <span key={n} className="shrink-0 flex items-center" style={{ height: '1.1em' }}>{n % 10}</span>)}
        </M>
      ) : <span key={i} className="flex items-center" style={{ height: '1.1em' }}>{c}</span>))}
    </span>
  );
}

const MarketLogo = ({ id, className = 'h-3.5 w-3.5' }) => <img src={PLATFORM_CONFIG[id].icon} alt="" className={`${className} rounded-[3px] object-contain`} />;

// The card's market buttons; the choice moves from CSFloat to YouPin at `moveAt`.
function Markets({ theme, moveAt }) {
  const box = 'relative h-6 w-6 inline-flex items-center justify-center rounded-md';
  return (
    <div className={`relative flex items-center gap-0.5 ${theme.subtext}`}>
      <M at={moveAt ? [{ x: 0 }, [moveAt, 300, { x: 26 }]] : [{ x: 0 }]} className={`absolute left-0 top-0 h-6 w-6 rounded-md ${theme.navActive}`} />
      <span className={box}><MarketLogo id="csfloat" /></span>
      <span className={box} data-k={moveAt ? 'youpin' : undefined}><MarketLogo id="youpin" /></span>
      <span className={box}><MarketLogo id="buff163" /></span>
      <span className={box}><MoreHorizontal size={13} /></span>
    </div>
  );
}

// A Trades card: the app's own picture and title on Trades' own columns
// (.trade-card in index.css, which follow the card's width), then price, market and button.
function TradeCard({ theme, width, data, label, ago, hold, action, done, doneAt, readyAt, k, field, markets, flownAt }) {
  const { baseName, wear } = parseItemName(data.itemName);
  const button = 'absolute inset-0 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-[12px] font-medium';
  return (
    <div style={{ width, containerType: 'inline-size' }}>
      <div className={`trade-card ${panelFrame(theme)}`}>
        <M k={`${k}-img`} at={flownAt ? vanish(flownAt, 60) : [{ o: 1 }]}>
          <CardMedia item={data} wear={wear} countdown={hold ? { label: '7d' } : null} theme={theme} />
        </M>
        <div className="min-w-0 pt-0.5 pr-1 flex flex-col">
          <div className="relative">
            <span className={`trade-wide absolute top-0 right-0 text-[11px] leading-tight ${theme.subtext}`}>{ago}</span>
            <CardTitle item={data} baseName={baseName} wear={wear} theme={theme} />
          </div>
          <div className="mt-auto pt-2.5 flex flex-col gap-1.5">
            <div>
              <div className={`mb-1 h-3.5 flex items-center text-[11px] leading-none font-medium ${theme.subtext}`}>{label}</div>
              <div data-k={`${k}-field`} className={`relative h-[30px] px-2.5 flex items-center gap-2.5 rounded-md bg-zinc-500/[0.08] text-[13px] ${theme.text}`}>
                <span className={`font-mono text-xs ${theme.textSecondary}`}>$</span>
                {field}
              </div>
            </div>
            <div className="trade-actions">
              <div className="flex items-center justify-between gap-0.5">
                {markets}
                <span className={`h-6 w-6 inline-flex items-center justify-center ${theme.subtext}`}><StickyNote size={13} /></span>
              </div>
              <M k={`${k}-btn`} at={pressAt(doneAt)} className="relative h-7">
                {readyAt != null && <M as="span" at={vanish(readyAt)} className={`${button} bg-zinc-500/[0.08] ${theme.subtext}`}>{action}</M>}
                <M as="span" at={readyAt != null ? appear(readyAt) : [{ o: 1 }]} className={`${button} ${theme.soft}`}>
                  <Swap t={doneAt + 90} before={action} after={<span className="inline-flex items-center gap-1.5 text-profit"><Check size={14} /> {done}</span>} />
                </M>
              </M>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const FromCsfloat = ({ theme }) => (
  <span className={`ml-auto inline-flex items-center gap-0.5 text-[11px] font-sans ${theme.subtext}`}><Zap size={10} /><span className="trade-wide">CSFloat</span></span>
);

// ─── Scenes ─────────────────────────────────────────────────────────────────

// The visitor's skins around the logo: they drift, then go into it on sign-in.
// [item, x, y from the middle (wide), x, y (tall), height, blur of the ones further away]
const AROUND = [
  [RUBY, -215, -120, -108, -150, 104, 0],
  [GLOCK, 212, -132, 112, -168, 88, 0],
  [LORE, 232, 40, 122, 158, 96, 0],
  [ASIIMOV, -228, 62, -104, 170, 84, 0],
  [IMPORT[2][0], -84, 188, -8, 212, 66, 1.5],
  [IMPORT[7][0], 92, 196, 40, -212, 62, 1.5],
];
const SIGNED_IN = 1600;

function SignIn({ theme, wide }) {
  const logoY = -45; // the logo's middle, above the button
  return (
    <Scene from={0} to={3000} wide={wide}>
      {AROUND.map(([d, wx, wy, tx, ty, h, blur], i) => {
        const x = wide ? wx : tx;
        const y = wide ? wy : ty;
        const go = SIGNED_IN + 100 + i * 50;
        return (
          <M
            key={d.itemName}
            at={[
              { o: 0, x: x * 1.12, y: y * 1.12, s: 0.9, r: i % 2 ? 5 : -5 },
              [60 + i * 60, 800, { o: blur ? 0.55 : 1, x, y, s: 1 }],
              [900 + i * 60, go - 900 - i * 60, { x: x * 0.97, y: y * 0.97, r: i % 2 ? 2 : -2 }, EASE.linear],
              [go, 620, { x: 0, y: logoY, s: 0.12, r: 0 }, EASE.move],
              [go + 620, 60, { o: 0 }],
            ]}
            className="absolute left-1/2 top-1/2"
          >
            <img src={d.iconUrl} alt="" className="absolute max-w-none -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.4)]" style={{ height: wide ? h : h * 0.8, filter: blur ? `blur(${blur}px)` : undefined }} />
          </M>
        );
      })}
      <div className={`relative flex flex-col items-center gap-8 ${theme.text}`}>
        <M at={[{ s: 0.8, o: 0 }, [100, 900, { s: 1, o: 1 }], [2150, 260, { s: 1.1 }], [2420, 500, { s: 1 }]]}><LogoMark size={wide ? 112 : 96} /></M>
        <M k="steam" at={pressAt(1450)} className={`h-14 w-[270px] rounded-xl flex items-center justify-center text-[17px] font-medium ${theme.primary}`}>
          <Swap
            t={SIGNED_IN}
            before={<><SteamIcon className="h-6 w-6" /> Sign in with Steam</>}
            after={<><Check size={20} strokeWidth={2.5} /> Signed in</>}
          />
        </M>
      </div>
    </Scene>
  );
}

const CODE = '7KQ4-M2XD';
const CONNECTED_AT = 5900;

function Connect({ theme, wide }) {
  const codeText = 'font-mono font-semibold tabular-nums';
  const size = wide ? 26 : 22;
  return (
    <Scene from={3300} to={7600} wide={wide}>
      <div className={`flex ${wide ? 'items-center gap-7' : 'flex-col gap-4'}`}>
        {/* The site: a pairing code from the account menu */}
        <div className={`${panelFrame(theme)} w-[272px]`}>
          <p className={`px-2.5 pt-1 pb-2 text-[13px] font-semibold ${theme.text}`}>Your pairing code</p>
          <div className={`${panelInset(theme)} h-[76px] flex items-center justify-center`}>
            <span data-k="code" className={`${codeText} ${theme.text}`} style={{ fontSize: size }}>{CODE}</span>
          </div>
        </div>

        {/* The extension's popup */}
        <div className={`${panelFrame(theme)} w-[292px]`}>
          <div className={`px-2 pt-1 pb-2.5 flex items-center gap-2 text-[14px] font-semibold ${theme.text}`}>
            <LogoMark size={20} /> SkinROI Sync
          </div>
          <div className={`${panelInset(theme)} relative h-[164px]`}>
            <M at={vanish(CONNECTED_AT)} className="absolute inset-0 p-4 flex flex-col justify-center">
              <p className={`text-[13px] ${theme.textSecondary}`}>Paste the code here</p>
              <div data-k="paste" className={`mt-2.5 h-11 rounded-lg flex items-center justify-center bg-zinc-500/10 ${theme.text}`}>
                <M as="span" at={vanish(4300, 250)} className={`absolute font-mono ${theme.subtext} opacity-60`} style={{ fontSize: size * 0.7 }}>XXXX-XXXX</M>
              </div>
              <M k="connect" at={pressAt(5750)} className={`mt-2.5 h-10 rounded-lg flex items-center justify-center text-[13px] font-medium ${theme.primary}`}>Connect</M>
            </M>
            <div className="absolute inset-0 p-4 flex flex-col justify-center gap-3">
              <M at={rise(CONNECTED_AT + 120, 8)} className={`flex items-center gap-2.5 text-[14px] font-semibold ${theme.text}`}>
                <span className="h-2 w-2 rounded-full bg-profit" /> Syncing your trades
              </M>
              {[[LORE, 'just now'], [GLOCK, '4m ago']].map(([d, ago], i) => (
                <M key={d.itemName} at={rise(CONNECTED_AT + 450 + i * 160, 12)} className="flex items-center gap-3">
                  <span className={`h-10 w-14 shrink-0 rounded-md ${theme.media} flex items-center justify-center`}><img src={d.iconUrl} alt="" className="h-8 object-contain" /></span>
                  <span className={`min-w-0 text-[12px] font-medium truncate ${theme.text}`}>
                    {parseItemName(d.itemName).baseName}
                    <span className={`block text-[11px] font-normal ${theme.subtext}`}>New trade · {ago}</span>
                  </span>
                </M>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Scene>
  );
}

// The copied code on its way from the site to the extension, in a bow over the
// gap between them (straight down on phones, where they are stacked).
function FlyingCode({ theme, wide }) {
  const t = 4350;
  return (
    <M
      at={(pos) => {
        const a = pos('code');
        const b = pos('paste');
        return [
          { o: 0, x: a.x, y: a.y, s: 1 },
          [t, 160, { o: 1, s: 1.06 }],
          [t + 160, 820, { x: b.x, y: b.y, s: 0.86 }, EASE.move],
          [CONNECTED_AT, 200, { o: 0 }],
        ];
      }}
      className="absolute left-0 top-0 z-10"
    >
      <M at={[{ y: 0 }, [t + 160, 400, { y: wide ? -46 : 0 }], [t + 560, 420, { y: 0 }, EASE.move]]}>
        <span
          className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg whitespace-nowrap font-mono font-semibold ${theme.text}`}
          style={{ fontSize: wide ? 26 : 22 }}
        >
          <M as="span" at={[{ o: 0 }, [t, 160, { o: 1 }], [t + 760, 220, { o: 0 }]]} className={`absolute inset-0 -z-10 rounded-lg shadow-[0_10px_24px_rgba(0,0,0,0.3)] ${theme.card}`} />
          {CODE}
        </span>
      </M>
    </M>
  );
}

const FLY_AT = 10550;

function Import({ theme, wide }) {
  const rows = wide ? IMPORT : IMPORT.slice(0, 6);
  return (
    <>
      <Scene from={7900} to={11700} wide={wide}>
        <div className="flex flex-col gap-4">
          <M at={rise(8050)} className={`self-end h-9 px-3.5 rounded-lg flex items-center gap-2.5 text-[13px] font-medium ${theme.card} ${theme.text}`}>
            <M k="wallet" at={[{ s: 1 }, [FLY_AT + 650, 150, { s: 1.25 }], [FLY_AT + 850, 500, { s: 1 }]]}><Wallet size={16} /></M>
            Portfolio
            <Swap className="font-mono min-w-[1ch]" t={FLY_AT + 700} before={<span className={theme.subtext}>0</span>} after={rows.length} />
          </M>
          <div className={`grid gap-2.5 ${wide ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {rows.map(([d, price], i) => {
              const [weapon, name] = parseItemName(d.itemName).baseName.split(' | ');
              const picked = 8750 + i * 90;
              return (
                <M key={d.itemName} at={[{ o: 0, y: 26, s: 0.95 }, [8000 + i * 55, 700, { o: 1, y: 0, s: 1 }], [FLY_AT + 150 + i * 45, 450, { o: 0.3 }]]} className={`relative ${panelFrame(theme)} ${wide ? 'w-[288px] flex gap-3' : 'w-[112px]'}`}>
                  <M at={appear(picked)} className="absolute inset-0 rounded-xl ring-2 ring-inset" style={{ '--tw-ring-color': theme.pickedColor }} />
                  <div className={`relative rounded-lg ${theme.media} ${wide ? 'h-[76px] w-[108px] shrink-0' : 'h-[72px]'} flex items-center justify-center`}>
                    <M k={`import-${i}`} at={vanish(FLY_AT + i * 45, 1)}><img src={d.iconUrl} alt="" className={`${wide ? 'h-[66px]' : 'h-[58px]'} object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.4)]`} /></M>
                    <M at={[{ o: 0, s: 0.5 }, [picked, 350, { o: 1, s: 1 }]]} className="absolute top-1.5 right-1.5 h-[18px] w-[18px] rounded-full flex items-center justify-center" style={{ backgroundColor: theme.pickedColor, color: theme.pickedTick }}>
                      <Check size={11} strokeWidth={3} />
                    </M>
                  </div>
                  <div className={wide ? 'relative min-w-0 self-center pr-6' : 'relative px-1.5 pt-2 pb-1'}>
                    {wide && <p className={`truncate text-[11px] ${theme.subtext}`}>{weapon}</p>}
                    <p className={`truncate font-medium ${wide ? 'text-[14px]' : 'text-[12px]'} ${theme.text}`}>{name}</p>
                    <M at={appear(picked + 150)} className={`${wide ? 'mt-1.5 text-[13px]' : 'mt-0.5 text-[12px]'} font-mono ${theme.textSecondary}`}>${price}</M>
                  </div>
                </M>
              );
            })}
          </div>
          <M at={rise(8400)}>
            <M k="import-btn" at={pressAt(10400)} className={`h-11 rounded-lg flex items-center justify-center text-[14px] font-medium ${theme.soft}`}>
              Add {rows.length} to portfolio
            </M>
          </M>
        </div>
      </Scene>
      {/* The skins on their way into Portfolio: across and up on two curves, so they arc. */}
      {rows.map(([d], i) => (
        <M
          key={d.itemName}
          at={(pos) => {
            const a = pos(`import-${i}`);
            return [{ x: a.x }, [FLY_AT + i * 45, 700, { x: pos('wallet').x }, EASE.in]];
          }}
          className="absolute left-0 top-0"
        >
          <M
            at={(pos) => {
              const a = pos(`import-${i}`);
              return [
                { o: 0, y: a.y, s: 1 },
                [FLY_AT + i * 45, 1, { o: 1 }, EASE.step],
                [FLY_AT + i * 45 + 1, 680, { y: pos('wallet').y, s: 0.16 }, EASE.move],
                [FLY_AT + i * 45 + 690, 60, { o: 0 }],
              ];
            }}
          >
            <img src={d.iconUrl} alt="" className={`absolute max-w-none -translate-x-1/2 -translate-y-1/2 ${wide ? 'h-[66px]' : 'h-[58px]'} object-contain`} />
          </M>
        </M>
      ))}
    </>
  );
}

function Trades({ theme, wide }) {
  return (
    <Scene from={12000} to={18200} wide={wide}>
      <div className={`flex flex-col ${wide ? 'gap-5' : 'gap-3'}`}>
        <M at={[{ o: 1 }, [14700, 500, { o: 0.45 }]]}>
          <TradeCard
            theme={theme} width={wide ? 480 : 358} data={LORE} k="lore" label="Cost" ago="just now" hold
            action="Add" done="Added" doneAt={13950}
            field={<>
              <M as="span" at={[{ o: 0, x: 10 }, [12900, 500, { o: 1, x: 0 }]]} className="font-mono">498.60</M>
              <M as="span" at={[{ o: 0, s: 0.8 }, [13050, 450, { o: 1, s: 1 }]]} className="ml-auto"><FromCsfloat theme={theme} /></M>
            </>}
            readyAt={13100}
            markets={<Markets theme={theme} />}
          />
        </M>
        <M at={rise(12180, 30)}>
          <TradeCard
            theme={theme} width={wide ? 480 : 358} data={GLOCK} k="glock" label="Cost" ago="4m ago" hold
            action="Add" done="Added" doneAt={17450}
            field={<>
              <M as="span" at={vanish(15500, 1)} className={`absolute left-[30px] font-mono ${theme.subtext} opacity-70`}>Price</M>
              <Typed text="365.00" from={15600} gap={120} until={16800} />
              <M at={[{ o: 0 }, [15300, 200, { o: 1 }], [16700, 200, { o: 0 }]]} className="absolute inset-0 rounded-md border border-current opacity-40" />
            </>}
            readyAt={15750}
            markets={<Markets theme={theme} moveAt={16800} />}
          />
        </M>
      </div>
    </Scene>
  );
}

const SOLD_AT = 19700;
const SOLD_FLIES_AT = 22400; // the picture leaves for Recent activity

function Sold({ theme, wide }) {
  const line = (label, value, t, extra) => (
    <M at={rise(t, 10)} className={`flex items-center justify-between py-2.5 text-[14px] ${theme.subtext}`}>
      <span className="inline-flex items-center gap-2">{extra}{label}</span>
      <span className={`font-mono tabular-nums ${theme.textSecondary}`}>{value}</span>
    </M>
  );
  const big = signed(RUBY_SALE.profit);
  return (
    <Scene from={18500} to={SOLD_FLIES_AT} wide={wide}>
      <div className={`flex ${wide ? 'items-center gap-7' : 'flex-col items-center gap-3'}`}>
        <TradeCard
          theme={theme} width={wide ? 312 : 358} data={RUBY} k="ruby" label="Sold for" ago="just now"
          action="Mark sold" done="Sold" doneAt={SOLD_AT} flownAt={SOLD_FLIES_AT}
          field={<><span className="font-mono">4695.00</span><FromCsfloat theme={theme} /></>}
          markets={<Markets theme={theme} />}
        />
        <div className="w-[300px]">
          {line('Sold for', `$${usd(RUBY_SALE.price)}`, SOLD_AT + 250, <MarketLogo id="csfloat" className="h-4 w-4" />)}
          {line(`CSFloat fee, ${Math.round((RUBY_SALE.fee / RUBY_SALE.price) * 1000) / 10}%`, `−$${usd(RUBY_SALE.fee)}`, SOLD_AT + 400)}
          {line('You paid', `−$${usd(RUBY_SALE.cost)}`, SOLD_AT + 550)}
          <M at={[{ sx: 0 }, [SOLD_AT + 750, 700, { sx: 1 }]]} className={`h-px origin-left bg-current opacity-20 ${theme.text}`} />
          <M at={rise(SOLD_AT + 850, 16)} className="pt-4">
            <p className={`text-[14px] font-medium ${theme.text}`}>Profit</p>
            <p className={`mt-1.5 font-mono font-semibold tracking-[-0.04em] text-profit ${wide ? 'text-[50px]' : 'text-[42px]'}`}><Rolling text={big} at={SOLD_AT + 900} /></p>
            <M at={appear(SOLD_AT + 1700, 400)} className={`mt-2 text-[14px] ${theme.subtext}`}><span className="font-mono text-profit">{percent(RUBY_SALE.pct)}</span> return</M>
          </M>
        </div>
      </div>
    </Scene>
  );
}

const ACTIVITY = [
  { data: RUBY, sold: RUBY_SALE, platform: 'csfloat', ago: 'just now' },
  { data: GLOCK, price: 365, platform: 'youpin', ago: '2m ago' },
  { data: LORE, price: 498.6, platform: 'csfloat', ago: '3m ago' },
  { data: ASIIMOV, sold: sale(121.9, 104.9), platform: 'csfloat', auto: true, ago: '2h ago' },
  { data: CONFIRMED, sold: sale(58.9, 61.3), platform: 'csfloat', auto: true, ago: '5h ago' },
];
const LAND_AT = 23150;

function Activity({ theme, wide }) {
  const rows = wide ? ACTIVITY : ACTIVITY.slice(0, 4);
  return (
    <Scene from={22600} to={25900} wide={wide}>
      <div className={`${panelFrame(theme)} ${wide ? 'w-[460px]' : 'w-[358px]'}`}>
        <p className={`px-2.5 pt-1 pb-2 text-[14px] font-semibold ${theme.text}`}>Recent activity</p>
        <div className={`${panelInset(theme)} px-3`}>
          {rows.map(({ data, sold, price, platform, auto, ago }, i) => {
            const good = sold && sold.profit >= 0;
            const tone = good ? 'text-profit' : 'text-loss';
            return (
              <M key={data.itemName} at={rise(22750 + i * 110, 16)} className={`flex items-center gap-3.5 py-2.5 ${i ? `border-t ${theme.cardBorder}` : ''}`}>
                <span data-k={i ? undefined : 'recent-img'} className={`relative h-[62px] w-[88px] shrink-0 rounded-md ${theme.media} flex items-center justify-center`}>
                  <M at={i ? [{ o: 1 }] : [{ o: 0, s: 1.12 }, [LAND_AT, 1, { o: 1 }, EASE.step], [LAND_AT + 1, 450, { s: 1 }]]}>
                    <img src={data.iconUrl} alt="" className="h-[50px] object-contain" />
                  </M>
                  <PhaseChip small name={data.itemName} paintIndex={data.paintIndex} className="absolute bottom-1 right-1" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[13px] font-medium ${theme.text}`}>{parseItemName(data.itemName).baseName}</p>
                  <p className={`mt-1 flex items-center gap-1.5 text-[12px] ${theme.subtext}`}>
                    {sold && <span className={theme.textSecondary}>Sold</span>}
                    <span className={`font-mono tabular-nums ${theme.textSecondary}`}>${usd(sold ? sold.price : price)}</span>
                    <MarketLogo id={platform} />
                    {auto && <Zap size={12} />}
                  </p>
                  <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>{ago}</p>
                </div>
                {sold ? (
                  <M at={i ? [{ o: 1 }] : [{ o: 0, x: 8 }, [LAND_AT + 200, 500, { o: 1, x: 0 }]]} className="text-right font-mono tabular-nums">
                    <p className={`text-[14px] font-medium ${tone}`}>{signed(sold.profit)}</p>
                    <p className={`mt-1 text-[12px] ${theme.subtext}`}>{percent(sold.pct)}</p>
                  </M>
                ) : (
                  <span className={`inline-flex items-center gap-1 text-[13px] ${theme.textSecondary}`}>
                    <ArrowDownLeft size={14} strokeWidth={2.5} style={{ color: ADDED_COLOR }} /> Added
                  </span>
                )}
              </M>
            );
          })}
        </div>
      </div>
    </Scene>
  );
}

// Running profit after each sale of the month (examples); the last one is the
// Karambit above, so the curve ends on the sale the visitor just saw.
const SALES = [38.2, 14.56, -22.4, 61.3, 27.9, -3.58, 48.75, 92.1, -31.2, 74.4, 36.85, RUBY_SALE.profit];
const RUNNING = SALES.reduce((list, v) => [...list, list[list.length - 1] + v], [0]);
const EXPORT_AT = 29700;

// The curve and the area under it, in a box of w x h.
function curve(w, h) {
  const top = Math.max(...RUNNING);
  const points = RUNNING.map((v, i) => [(i / (RUNNING.length - 1)) * w, h - 6 - (v / top) * (h - 14)]);
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  return { line, area: `${line}L${w} ${h}L0 ${h}Z`, end: points[points.length - 1] };
}

function Analytics({ theme, wide }) {
  const w = wide ? 516 : 318;
  const h = wide ? 170 : 150;
  const { line, area, end } = curve(w, h);
  const biggest = Math.max(...SALES.map(Math.abs));
  return (
    <Scene from={26200} to={31600} wide={wide}>
      <div className="relative flex flex-col gap-3">
        <div className={panelFrame(theme)}>
          <p className={`px-2.5 pt-1 pb-2 text-[14px] font-semibold ${theme.text}`}>Profit</p>
          <div className={`${panelInset(theme)} p-4`}>
            <p className={`flex items-baseline gap-2.5 font-mono font-semibold tracking-[-0.03em] text-profit ${wide ? 'text-[34px]' : 'text-[28px]'}`}>
              <Rolling text={signed(RUNNING[RUNNING.length - 1])} at={26900} />
              <span className={`font-sans text-[13px] font-normal tracking-normal ${theme.subtext}`}>30 days</span>
            </p>
            <div className="relative mt-4" style={{ width: w, height: h }}>
              {/* The curve is uncovered from left to right by two parts moving against each other. */}
              <M at={[{ x: -w }, [26900, 1500, { x: 0 }, EASE.move]]} className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: w }}>
                <M at={[{ x: w }, [26900, 1500, { x: 0 }, EASE.move]]}>
                  <svg width={w} height={h} className="block overflow-visible text-profit">
                    <path d={area} fill="currentColor" opacity="0.1" />
                    <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                  </svg>
                </M>
              </M>
              <M at={[{ o: 0, s: 0.3 }, [28250, 450, { o: 1, s: 1 }]]} className="absolute h-3 w-3 -ml-1.5 -mt-1.5 rounded-full bg-current text-profit" style={{ left: end[0] - 3, top: end[1] }} />
            </div>
          </div>
        </div>
        {/* What each sale made, green up and red down; then Settings' export row */}
        <div className={panelFrame(theme)}>
          <div className={`relative ${panelInset(theme)}`} style={{ height: 92 }}>
            <M at={vanish(28850, 250)} className="absolute inset-0 px-4 py-3 flex items-center gap-2">
            {SALES.map((v, i) => {
              const size = Math.max(4, Math.sqrt(Math.abs(v) / biggest) * (v > 0 ? 44 : 22) * (v > 0 ? 1 : 1.6));
              return (
                <span key={i} className="relative flex-1 h-full">
                  <M
                    at={[{ o: 0, y: v > 0 ? 10 : -10 }, [27200 + i * 70, 500, { o: 1, y: 0 }]]}
                    className={`absolute inset-x-0 rounded-[3px] bg-current ${v > 0 ? 'text-profit' : 'text-loss'}`}
                    style={v > 0 ? { bottom: 22, height: size } : { top: 48, height: size }}
                  />
                </span>
              );
            })}
            </M>
            <M at={rise(29000, 10)} className="absolute inset-0 px-4 flex items-center justify-between gap-4">
              <div>
                <p className={`text-[14px] font-medium ${theme.text}`}>Export spreadsheet</p>
                <p className={`mt-1 text-[12px] leading-snug ${theme.subtext}`}>Summary, holding, sold and transactions.</p>
              </div>
              <M k="export" at={pressAt(EXPORT_AT)} className={`shrink-0 h-9 px-3.5 rounded-lg flex items-center text-[13px] font-medium ${theme.soft}`}>
                <Swap t={EXPORT_AT + 90} before={<><Download size={14} /> Export</>} after={<><Check size={14} /> Exported</>} />
              </M>
            </M>
          </div>
        </div>
        {/* The exported file */}
        <M
          at={[{ o: 0, y: 34, s: 0.92 }, [EXPORT_AT + 250, 600, { o: 1, y: 0, s: 1 }]]}
          className={`absolute z-10 right-4 bottom-[92px] h-14 pl-3.5 pr-5 rounded-xl flex items-center gap-3 border shadow-[0_16px_36px_rgba(0,0,0,0.35)] ${theme.card} ${theme.cardBorder} ${theme.text}`}
        >
          <FileSpreadsheet size={22} strokeWidth={1.75} />
          <span className="text-[13px] font-medium leading-tight">
            skinroi-portfolio.xlsx
            <span className={`block mt-0.5 text-[11px] font-normal ${theme.subtext}`}>{SALES.length} sales, profit included</span>
          </span>
        </M>
      </div>
    </Scene>
  );
}

// The sold skin carries over from its card to the top row of the list.
function FlyingSold({ wide }) {
  const t = SOLD_FLIES_AT;
  return (
    <M
      at={(pos) => {
        const a = pos('ruby-img');
        const b = pos('recent-img');
        return [
          { o: 0, x: a.x, y: a.y, s: wide ? 0.75 : 1 }, // as large as in the card, whose picture is narrower there
          [t, 1, { o: 1 }, EASE.step],
          [t + 1, LAND_AT - t - 2, { x: b.x, y: b.y, s: 50 / 96 }, EASE.move],
          [LAND_AT, 1, { o: 0 }, EASE.step],
        ];
      }}
      className="absolute left-0 top-0"
    >
      <img src={RUBY.iconUrl} alt="" className="absolute h-24 max-w-none -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]" />
    </M>
  );
}

// The pointer (a finger's dot on the phone layout): glides to what is used
// next and dips as it clicks. [leaves at, target, clicks at]
const CLICKS = [
  [500, 'steam', 1450], [5000, 'connect', 5750], [9600, 'import-btn', 10400],
  [13150, 'lore-btn', 13950], [14750, 'glock-field', 15300], [16400, 'youpin', 16800], [16950, 'glock-btn', 17450],
  [18950, 'ruby-btn', SOLD_AT],
  [28950, 'export', EXPORT_AT],
];
const LEAVES = [2400, 6300, 11000, 18000, 20300, 30900]; // fades out after these clicks' scenes

function Pointer({ wide, theme }) {
  const shown = [];
  CLICKS.forEach(([go], i) => {
    const prev = CLICKS[i - 1];
    const left = prev && LEAVES.find((t) => t > prev[2] && t < go);
    if (!prev || left) shown.push([go, 250, { o: 1 }]);
    const next = CLICKS[i + 1];
    const leave = LEAVES.find((t) => t > CLICKS[i][2]);
    if (leave && (!next || leave < next[0])) shown.push([leave, 300, { o: 0 }]);
  });
  const path = (pos) => {
    const moves = [];
    CLICKS.forEach(([go, key, click], i) => {
      const last = CLICKS[i - 1]?.[2];
      const p = pos(key);
      const to = { x: p.x + (wide ? 14 : 0), y: p.y + (wide ? 4 : 0) };
      // After a gap it comes in from just below its target instead of crossing the stage.
      const fresh = !last || LEAVES.some((t) => t > last && t < go);
      if (fresh) moves.push([go - 2, 1, { x: to.x + 70, y: to.y + 90 }, EASE.step]);
      moves.push([go, click - go - 60, to, EASE.move]);
    });
    return [{ x: 0, y: 0 }, ...moves];
  };
  return (
    <M at={path} className="absolute left-0 top-0 z-20">
      <M at={[{ o: 0 }, ...shown]}>
        <M at={[{ s: 1 }, ...CLICKS.flatMap(([, , c]) => [[c - 40, 110, { s: 0.8 }], [c + 90, 260, { s: 1 }]])]} style={{ transformOrigin: '0 0' }}>
          {wide ? (
            <svg width="26" height="28" viewBox="0 0 26 28" className="block drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)]">
              <path d="M3 2.5v19.2l5.2-4.7 3.4 7.8 3.9-1.7-3.4-7.6 7-.6z" fill="white" stroke="black" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          ) : (
            <span className={`absolute -translate-x-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-current opacity-30 ${theme.text}`} />
          )}
        </M>
      </M>
    </M>
  );
}

function Captions({ theme, wide }) {
  return CAPTIONS.map((c) => (
    <div key={c.title} className={wide ? 'absolute left-14 top-0 h-full w-[310px] flex flex-col justify-center' : 'absolute left-5 right-5 top-6'}>
      {[
        ['h', c.title, `font-semibold tracking-[-0.03em] leading-[1.08] ${theme.text} ${wide ? 'text-[38px]' : 'text-[27px]'}`],
        ['p', c.text, `leading-relaxed ${theme.subtext} ${wide ? 'mt-4 text-[17px]' : 'mt-2 text-[15px]'}`],
      ].map(([key, text, className], i) => (
        <M
          key={key}
          at={[{ o: 0, y: 18, blur: 6 }, [c.in + i * 90, 700, { o: 1, y: 0, blur: 0 }], [c.out, 260, { o: 0, y: -10, blur: 4 }, EASE.in]]}
          className={className}
          style={{ textWrap: 'balance' }}
        >
          {text}
        </M>
      ))}
    </div>
  ));
}

// ─── The animation with its controls ────────────────────────────────────────

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Film({ theme, wide, scale, timeline, playing, still }) {
  const { w, h } = SIZE[wide ? 'wide' : 'tall'];
  const { stage, build, play, pause } = timeline;
  const stillRef = useRef(still);

  // Positions depend on the text's size, so build again once the fonts are in.
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    let on = true;
    document.fonts?.ready.then(() => { if (on) setFonts(true); });
    return () => { on = false; };
  }, []);

  const startRef = useRef(null);
  useLayoutEffect(() => {
    const cancel = build(startRef.current ?? stillRef.current ?? 0);
    return () => { startRef.current = timeline.time(); cancel(); };
  }, [build, timeline, fonts]);
  useEffect(() => { if (playing) play(); else pause(); }, [playing, play, pause, fonts]);

  return (
    <div className="mx-auto overflow-hidden" style={{ width: w * scale, height: h * scale }}>
      <div
        ref={stage}
        data-flow-stage
        aria-hidden="true"
        className="relative overflow-hidden origin-top-left pointer-events-none select-none"
        style={{ width: w, height: h, transform: `scale(${scale})` }}
      >
        <Captions theme={theme} wide={wide} />
        <SignIn theme={theme} wide={wide} />
        <Connect theme={theme} wide={wide} />
        <FlyingCode theme={theme} wide={wide} />
        <Import theme={theme} wide={wide} />
        <Trades theme={theme} wide={wide} />
        <Sold theme={theme} wide={wide} />
        <Activity theme={theme} wide={wide} />
        <Analytics theme={theme} wide={wide} />
        <FlyingSold wide={wide} />
        <Pointer theme={theme} wide={wide} />
      </div>
    </div>
  );
}

export default function FlowAnimation({ theme }) {
  const timeline = useTimeline(TOTAL);
  const rootRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const [reduced] = useState(reducedMotion);
  const [paused, setPaused] = useState(reduced);

  useLayoutEffect(() => {
    const el = rootRef.current;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Runs only while it can be seen.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    io.observe(rootRef.current);
    return () => io.disconnect();
  }, []);

  const wide = width >= WIDE_FROM;
  const size = SIZE[wide ? 'wide' : 'tall'];
  const scale = Math.min(width / size.w, wide ? 1.3 : 1.15);

  return (
    <TimelineProvider value={timeline}>
      <div className={panelFrame(theme)}>
        <div ref={rootRef} className={`rounded-lg ${theme.media} overflow-hidden`}>
          {width > 0 && (
            <Film
              key={wide ? 'wide' : 'tall'}
              theme={theme}
              wide={wide}
              scale={scale}
              timeline={timeline}
              playing={visible && !paused}
              still={reduced ? STEPS[0].still : 0}
            />
          )}
        </div>
        <div className="flex items-center gap-1 pt-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play the animation' : 'Pause the animation'}
            className={`shrink-0 h-10 w-10 inline-flex items-center justify-center rounded-lg ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          <div className="flex-1 min-w-0 grid grid-cols-7 gap-0.5 sm:gap-1">
            {/* Seven names don't fit on a phone: there only the bars show. */}
            {STEPS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={s.label}
                onClick={() => timeline.seek(reduced && paused ? s.still : s.start + 1)}
                className={`relative h-10 min-w-0 px-0.5 sm:px-3 rounded-lg text-left ${theme.text} ${theme.itemHoverBg}`}
              >
                <M
                  as="span"
                  at={s.start === 0
                    ? [{ o: 1 }, [s.end, 200, { o: 0.62 }]]
                    : [{ o: 0.62 }, [s.start, 200, { o: 1 }], ...(s.end < TOTAL ? [[s.end, 200, { o: 0.62 }]] : [])]}
                  className="hidden sm:block truncate text-[13px] font-medium"
                >
                  {s.label}
                </M>
                <span aria-hidden="true" className="absolute left-0.5 right-0.5 sm:left-3 sm:right-3 bottom-[19px] sm:bottom-1.5 h-0.5 rounded-full overflow-hidden">
                  <span className="absolute inset-0 bg-current opacity-15" />
                  <M as="span" at={[{ sx: 0 }, [s.start, s.end - s.start, { sx: 1 }, EASE.linear]]} className="absolute inset-0 origin-left bg-current opacity-80" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <ol className="sr-only">
        {CAPTIONS.map((c) => <li key={c.title}>{c.title}. {c.text}</li>)}
      </ol>
    </TimelineProvider>
  );
}
