// Sorting and filtering of "Who has signed in" on Site statistics.
const DAY = 86400000;
// Visits are counted from here on (PR #142 went live).
export const VISITS_COUNTED_FROM = Date.UTC(2026, 11, 26, 16, 18);

// Visits a week, from the day the account joined or was first counted. The
// first week counts as a whole one, so one visit today isn't "7 a week".
export function visitsPerWeek(account, now = Date.now()) {
  if (!account.visits) return 0;
  const start = Math.max(account.joinedAt || account.firstVisitAt || 0, VISITS_COUNTED_FROM);
  return account.visits / Math.max(1, (now - start) / (7 * DAY));
}

// Where an account has got to with the two things that make SkinROI useful: items
// in the portfolio and the extension. Every account is in exactly one group. It is
// how things are now, so someone who disconnects goes back a step.
const hasItems = (a) => (a.held || 0) + (a.sold || 0) > 0;
const openedImport = (a) => !!a.pages?.import || a.imported > 0;
export function progressOf(a) {
  if (hasItems(a)) return a.extension ? "done" : "noExtension";
  if (a.extension) return "noItems";
  return openedImport(a) ? "importOnly" : "nothing";
}
export const PROGRESS = [
  { value: "nothing", label: "Signed in, did nothing more" },
  { value: "importOnly", label: "Opened Import, added nothing" },
  { value: "noExtension", label: "Added items, no extension" },
  { value: "noItems", label: "Connected extension, no items" },
  { value: "done", label: "Has items and extension" },
];

const any = { value: "any", test: () => true };
const within = (ts, days, now) => !!ts && now - ts <= days * DAY;

// One menu each; the first choice shows everyone. test(account, now)
export const ACCOUNT_FILTERS = {
  progress: [
    { ...any, label: "Any progress" },
    ...PROGRESS.map((p) => ({ ...p, test: (a) => progressOf(a) === p.value })),
  ],
  visits: [
    { ...any, label: "Any visits" },
    { value: "none", label: "No visits yet", test: (a) => !a.visits },
    { value: "1", label: "1 visit or more", test: (a) => a.visits >= 1 },
    { value: "5", label: "5 visits or more", test: (a) => a.visits >= 5 },
    { value: "20", label: "20 visits or more", test: (a) => a.visits >= 20 },
  ],
  extension: [
    { ...any, label: "Any extension" },
    { value: "yes", label: "Connected", test: (a) => !!a.extension },
    { value: "active", label: "Active in 7 days", test: (a, now) => within(a.extension?.lastSeen, 7, now) },
    { value: "no", label: "Not connected", test: (a) => !a.extension },
  ],
  seen: [
    { ...any, label: "Any last visit" },
    { value: "1", label: "Last 24 hours", test: (a, now) => within(a.seenAt, 1, now) },
    { value: "7", label: "Last 7 days", test: (a, now) => within(a.seenAt, 7, now) },
    { value: "30", label: "Last 30 days", test: (a, now) => within(a.seenAt, 30, now) },
    { value: "away", label: "Away over 7 days", test: (a, now) => !!a.seenAt && !within(a.seenAt, 7, now) },
    { value: "unknown", label: "Last visit unknown", test: (a) => !a.seenAt },
  ],
  joined: [
    { ...any, label: "Any join date" },
    { value: "7", label: "Joined last 7 days", test: (a, now) => within(a.joinedAt, 7, now) },
    { value: "30", label: "Joined last 30 days", test: (a, now) => within(a.joinedAt, 30, now) },
    { value: "unknown", label: "Join date unknown", test: (a) => !a.joinedAt },
  ],
  frequency: [
    { ...any, label: "Any frequency" },
    { value: "3", label: "3+ visits a week", test: (a, now) => visitsPerWeek(a, now) >= 3 },
    { value: "1", label: "1 to 3 a week", test: (a, now) => { const f = visitsPerWeek(a, now); return f >= 1 && f < 3; } },
    { value: "less", label: "Less than weekly", test: (a, now) => { const f = visitsPerWeek(a, now); return f > 0 && f < 1; } },
  ],
};
export const NO_FILTERS = Object.fromEntries(Object.keys(ACCOUNT_FILTERS).map((k) => [k, "any"]));

// null means unknown: always last, whichever way the list is sorted.
const SORT_VALUE = {
  visits: (a) => a.visits || 0,
  frequency: (a, now) => visitsPerWeek(a, now),
  extension: (a) => (a.extension ? a.extension.lastSeen || 0 : null),
  seen: (a) => a.seenAt || null,
  joined: (a) => a.joinedAt || null,
};

export function accountView(accounts, { filters = NO_FILTERS, sort = { key: "seen", desc: true } } = {}, now = Date.now()) {
  const tests = Object.entries(ACCOUNT_FILTERS)
    .map(([key, options]) => options.find((o) => o.value === filters[key]) || options[0]);
  const value = SORT_VALUE[sort.key];
  return accounts
    .filter((a) => tests.every((t) => t.test(a, now)))
    .map((a) => [a, value(a, now)])
    .sort(([a, x], [b, y]) => {
      const order = x === null || y === null ? (x === null) - (y === null) : sort.desc ? y - x : x - y;
      return order || (b.seenAt || 0) - (a.seenAt || 0);
    })
    .map(([a]) => a);
}

// "Where new users stop": how many reach each step, and how many are in each
// group of PROGRESS. `joined` is a value of the join date filter. Coming back
// needs a join date at least a week old, so that step has its own base (`of`).
export function accountSteps(accounts, joined = "any", now = Date.now()) {
  const list = accountView(accounts, { filters: { ...NO_FILTERS, joined } }, now);
  const count = (test) => list.filter(test).length;
  const weekOld = list.filter((a) => a.joinedAt && now - a.joinedAt >= 7 * DAY);
  const total = list.length;
  return {
    total,
    steps: [
      { key: "signedIn", label: "Signed in", value: total, of: total },
      { key: "openedImport", label: "Opened Import Inventory", value: count(openedImport), of: total },
      { key: "items", label: "Added items", value: count(hasItems), of: total },
      { key: "extension", label: "Connected the extension", value: count((a) => !!a.extension), of: total },
      { key: "back", label: "Came back after a week", value: weekOld.filter((a) => a.seenAt - a.joinedAt >= 7 * DAY).length, of: weekOld.length },
    ],
    stops: PROGRESS.map((p) => ({ ...p, count: count((a) => progressOf(a) === p.value) })),
  };
}
