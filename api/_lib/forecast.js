// The predicted growth on Site Statistics: how many accounts and paired extensions there
// would be at a steady pace, to hold against how many there are.
//
// It is saved with its start, and never worked out again from newer numbers: a prediction that
// follows what happens can't be compared with it. The first one is made by itself, as of two
// weeks ago from the pace of the two weeks before that, so there is something to compare at once.
// The owner can set a pace of their own, which starts from today's numbers.
//   skinroi:stats:forecast   { day, accounts: { base, perWeek }, extension: { base, perWeek } }
//                            base = how many there were when `day` ended
import { readAccounts } from './accounts.js';
import { getRedis } from './redis.js';
import { dayKey, readSummary, statsEnabled } from './stats.js';

const FORECAST = 'skinroi:stats:forecast';
const DAYS = 14;
const MAX_PER_WEEK = 10_000;

const signups = (days) => days.reduce((n, d) => n + d.signups, 0);

export function firstForecast(daily, accounts) {
  const at = daily.length - 1 - DAYS;
  const { day } = daily[at];
  // Extensions without a pairing date count as old.
  const paired = accounts.filter((a) => a.extension).map((a) => dayKey(a.extension.pairedAt || 0));
  const from = daily[at - DAYS + 1].day;
  return {
    day,
    accounts: {
      base: Math.max(0, accounts.length - signups(daily.slice(at + 1))),
      perWeek: signups(daily.slice(at - DAYS + 1, at + 1)) / (DAYS / 7),
    },
    extension: {
      base: paired.filter((d) => d <= day).length,
      perWeek: paired.filter((d) => d >= from && d <= day).length / (DAYS / 7),
    },
  };
}

export async function readForecast(summary) {
  const redis = getRedis();
  const saved = await redis.get(FORECAST);
  if (saved) return saved;
  const forecast = firstForecast(summary.daily, await readAccounts({ refresh: true }));
  // nx: a pace the owner just saved wins. Previews share the production Redis and save nothing.
  if (statsEnabled()) await redis.set(FORECAST, forecast, { nx: true });
  return forecast;
}

// { accounts, extension }: new ones a week. null when they aren't numbers.
export async function changeForecast(perWeek) {
  const pace = ['accounts', 'extension'].map((k) => perWeek?.[k]);
  if (!pace.every((n) => typeof n === 'number' && n >= 0 && n <= MAX_PER_WEEK)) return null;
  const accounts = await readAccounts({ refresh: true });
  // The page draws accounts per day from the summary: it has to know today's new ones too.
  await readSummary({ refresh: true });
  const forecast = {
    day: dayKey(),
    accounts: { base: accounts.length, perWeek: pace[0] },
    extension: { base: accounts.filter((a) => a.extension).length, perWeek: pace[1] },
  };
  await getRedis().set(FORECAST, forecast);
  return forecast;
}
