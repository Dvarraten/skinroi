// One gate for every CSFloat call the worker makes. Same rules as
// extension/src/lib/csfloat.js (read that file for the reasoning):
//   - calls run one at a time, CSFLOAT_MIN_GAP_MS apart;
//   - a 429 (or X-RateLimit-Remaining: 0) pauses every call until
//     Retry-After / X-RateLimit-Reset, else 10 min doubling to 60 min;
//   - the last call time and the pause are saved to disk, so restarting the
//     worker never resets the budget.
// Never add a CSFloat call that doesn't go through gate.fetch().

import { CSFLOAT_MIN_GAP_MS, CSFLOAT_PAUSE_MAX_MS, CSFLOAT_PAUSE_MIN_MS } from './config.js';

// CSFloat still refuses calls in the second its window resets.
const RESET_MARGIN_MS = 5 * 1000;
// Pacing (pace: true). CSFloat also refuses while the account has calls left:
// both accounts on the owner's connection seem to share one more count of the
// same size (seen 2026-12-23 and 2026-12-28). It isn't in the headers, so the
// room left for this program is learned from when a refusal comes.
const HOUR_MS = 60 * 60 * 1000;
const PACE_MIN_CALLS = 60;
const PACE_MARGIN = 5;
const PACE_STEP = 4;
const SPREAD_GAP_MAX_MS = 5 * 60 * 1000;
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class CsfloatPausedError extends Error {
  constructor(until, now = Date.now()) {
    const mins = Math.max(1, Math.ceil((until - now) / 60000));
    super(`CSFloat rate limited, paused ${mins} min`);
    this.until = until;
  }
}

// When a rate-limited response says CSFloat takes calls again (ms epoch), or null.
export function resumeTimeFrom(headers, now) {
  const retryAfter = headers.get('retry-after');
  if (retryAfter != null && retryAfter !== '') {
    const secs = Number(retryAfter);
    if (Number.isFinite(secs)) return now + secs * 1000;
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return date;
  }
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0) {
    // Epoch seconds; small numbers are "seconds from now".
    return reset > 1e9 ? reset * 1000 : now + reset * 1000;
  }
  return null;
}

// Pause after the n-th 429 in a row when CSFloat doesn't say: 10, 20, 40, 60 min.
export function fallbackPauseMs(strikes) {
  return Math.min(CSFLOAT_PAUSE_MIN_MS * 2 ** Math.max(0, strikes - 1), CSFLOAT_PAUSE_MAX_MS);
}

// The gap that makes the calls left in CSFloat's window last until its reset,
// from the X-RateLimit headers. 0 when they aren't sent.
export function spreadGapMs(headers, now) {
  const left = Number(headers.get('x-ratelimit-remaining'));
  const until = resumeTimeFrom(new Headers({ 'x-ratelimit-reset': headers.get('x-ratelimit-reset') || '' }), now);
  if (!(left > 0) || !until || until <= now) return 0;
  return Math.min((until - now) / left, SPREAD_GAP_MAX_MS);
}

// Calls an hour that fit, after a refusal `elapsedMs` into the window with
// `calls` of our own: what is left of the limit when the others go on like that.
export function paceAfterRefusal({ calls, elapsedMs, limit }) {
  const others = Math.max(0, limit - calls) * (HOUR_MS / elapsedMs);
  return Math.max(PACE_MIN_CALLS, Math.floor(limit - others - PACE_MARGIN));
}

// pace: true keeps an even speed that leaves room for the other programs that
// share CSFloat's hourly limit. A refusal lowers it, an hour without raises it.
// spread: true also slows down as the window's calls run out (spreadGapMs).
// onLimit({ at, until, kind, path, calls10m, limit }) is told every time CSFloat
// makes us stop: kind '429' (refused) or 'quota' (the window's last call used).
// left = the account's own calls left at the last answer.
// store: { read(), write(obj) }. doFetch(url) → Response-like (status, ok, headers).
export function createGate({ store, doFetch, now = Date.now, sleep = realSleep, gapMs = CSFLOAT_MIN_GAP_MS, spread = false, pace = false, onLimit = () => {} }) {
  let queue = Promise.resolve();
  const patch = (p) => {
    const next = { ...store.read(), ...p };
    store.write(next);
    return next;
  };

  let callTimes = []; // the last 10 minutes
  const count = (t) => { callTimes = [...callTimes.filter((c) => t - c < 10 * 60 * 1000), t]; };
  const tellLimit = (kind, path, headers, at, until) => onLimit({
    at, until, kind, path, calls10m: callTimes.length, limit: Number(headers.get('x-ratelimit-limit')) || null,
    left: store.read().left ?? null,
  });

  const gap = () => Math.max(gapMs, spread ? store.read().spreadMs || 0 : 0, pace && store.read().perHour ? HOUR_MS / store.read().perHour : 0);

  // Counts our calls in CSFloat's current hour. A new one began without a
  // refusal in the last: try a little faster.
  function countInWindow(headers, t) {
    const resetAt = resumeTimeFrom(new Headers({ 'x-ratelimit-reset': headers.get('x-ratelimit-reset') || '' }), t);
    const { window: w, perHour } = store.read();
    if (!resetAt || resetAt <= t) return;
    if (w && Math.abs(w.resetAt - resetAt) < 60 * 1000) {
      patch({ window: { ...w, calls: w.calls + 1 } });
      return;
    }
    const p = { window: { resetAt, startedAt: t, calls: 1, refused: false } };
    if (perHour && w && !w.refused && w.calls >= perHour * 0.8) {
      const next = perHour + PACE_STEP;
      p.perHour = HOUR_MS / next <= gapMs ? null : next;
    }
    patch(p);
  }

  function learnFromRefusal(headers, t) {
    const { window: w } = store.read();
    const limit = Number(headers.get('x-ratelimit-limit'));
    if (!w || w.refused || t >= w.resetAt || !(limit > 0)) return;
    const windowStart = w.resetAt - HOUR_MS;
    const elapsedMs = t - windowStart;
    const p = { window: { ...w, refused: true } };
    // Only with (nearly) the whole hour counted: else our share isn't known.
    if (w.startedAt - windowStart < 5 * 60 * 1000 && elapsedMs > 20 * 60 * 1000) {
      p.perHour = paceAfterRefusal({ calls: w.calls, elapsedMs, limit });
    }
    patch(p);
  }

  async function gated(url) {
    let state = store.read();
    if (state.pausedUntil > now()) throw new CsfloatPausedError(state.pausedUntil, now());

    const wait = (state.lastCallAt || 0) + gap() - now();
    if (wait > 0) await sleep(Math.min(wait, gap()));
    state = patch({ lastCallAt: now() });
    count(now());

    const res = await doFetch(url);
    const t = now();

    if (res.status === 429) {
      const strikes = (state.strikes || 0) + 1;
      if (pace) learnFromRefusal(res.headers, t);
      const resume = resumeTimeFrom(res.headers, t);
      const until = resume != null ? resume + RESET_MARGIN_MS : t + fallbackPauseMs(strikes);
      const pausedUntil = Math.min(Math.max(until, t + 60 * 1000), t + CSFLOAT_PAUSE_MAX_MS);
      patch({ pausedUntil, strikes });
      tellLimit('429', url, res.headers, t, pausedUntil);
      throw new CsfloatPausedError(pausedUntil, t);
    }

    if (pace) countInWindow(res.headers, t);
    const p = {};
    const left = res.headers.get('x-ratelimit-remaining');
    if (left != null) p.left = Number(left);
    if (spread) p.spreadMs = spreadGapMs(res.headers, t);
    if (res.ok && state.strikes) p.strikes = 0;
    if (res.headers.get('x-ratelimit-remaining') === '0') {
      const until = resumeTimeFrom(res.headers, t);
      if (until && until > t) {
        p.pausedUntil = Math.min(until + RESET_MARGIN_MS, t + CSFLOAT_PAUSE_MAX_MS);
        tellLimit('quota', url, res.headers, t, p.pausedUntil);
      }
    }
    if (Object.keys(p).length) patch(p);
    return res;
  }

  return {
    fetch(url) {
      const run = queue.then(() => gated(url));
      queue = run.catch(() => {});
      return run;
    },
    // A page load on csfloat.com also makes CSFloat calls: count it as one.
    async markCall() {
      const run = queue.then(async () => {
        const wait = (store.read().lastCallAt || 0) + gap() - now();
        if (wait > 0) await sleep(Math.min(wait, gap()));
        patch({ lastCallAt: now() });
        count(now());
      });
      queue = run.catch(() => {});
      return run;
    },
    gapMs: gap,
    // Calls an hour it keeps to, null while CSFloat hasn't refused any.
    perHour: () => store.read().perHour || null,
    pausedUntil() {
      const { pausedUntil = 0 } = store.read();
      return pausedUntil > now() ? pausedUntil : 0;
    },
  };
}
