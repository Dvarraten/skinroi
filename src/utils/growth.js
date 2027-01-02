// Predicted against actual growth on Site Statistics. The prediction (api/_lib/forecast.js) is
// { day, accounts: { base, perWeek }, extension: { base, perWeek } }, where `base` is how many
// there were when `day` ended.
const DAY = 86400000;
export const AHEAD_DAYS = 28;

const dayOf = (ts) => new Date(ts).toISOString().slice(0, 10);
const addDays = (day, n) => dayOf(Date.parse(day) + n * DAY);

export const GROWTH = [
  { key: "accounts", label: "Accounts" },
  { key: "extension", label: "Extension paired" },
];

// How many there should be when `day` ends; null before the prediction starts.
export function predictedOn(forecast, key, day) {
  const days = Math.round((Date.parse(day) - Date.parse(forecast.day)) / DAY);
  return days < 0 ? null : forecast[key].base + (forecast[key].perWeek * days) / 7;
}

// How many there were at the end of each day. Accounts are today's number minus the later
// sign-ups, extensions go by the day they were paired (one without a date is old).
function actualPerDay(key, daily, accounts) {
  if (key === "extension") {
    const paired = accounts.filter((a) => a.extension).map((a) => dayOf(a.extension.pairedAt || 0));
    return daily.map(({ day }) => paired.filter((d) => d <= day).length);
  }
  let later = 0;
  return [...daily].reverse().map((d) => {
    const count = Math.max(0, accounts.length - later);
    later += d.signups;
    return count;
  }).reverse();
}

// One entry of GROWTH with its numbers and a row per day: the last 30 and the next 28.
export function growthView(forecast, daily, accounts) {
  const today = daily[daily.length - 1].day;
  return GROWTH.map(({ key, label }) => {
    const actual = actualPerDay(key, daily, accounts);
    const now = actual[actual.length - 1];
    const predicted = Math.round(predictedOn(forecast, key, today) ?? now);
    const end = addDays(today, AHEAD_DAYS);
    return {
      key,
      label,
      now,
      predicted,
      diff: now - predicted,
      perWeek: forecast[key].perWeek,
      end,
      endPredicted: Math.round(predictedOn(forecast, key, end)),
      rows: [
        ...daily.map(({ day }, i) => ({ day, actual: actual[i], predicted: predictedOn(forecast, key, day) })),
        ...Array.from({ length: AHEAD_DAYS }, (_, i) => addDays(today, i + 1))
          .map((day) => ({ day, actual: null, predicted: predictedOn(forecast, key, day) })),
      ],
    };
  });
}
