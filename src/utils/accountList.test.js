import { ACCOUNT_FILTERS, NO_FILTERS, VISITS_COUNTED_FROM, accountView, visitsPerWeek } from "./accountList";

const DAY = 86400000;
const now = VISITS_COUNTED_FROM + 28 * DAY;
const accounts = [
  { steamId: "a", visits: 20, seenAt: now, joinedAt: now - 14 * DAY, extension: { lastSeen: now } },
  { steamId: "b", visits: 2, seenAt: now - 10 * DAY, joinedAt: null, extension: null },
  { steamId: "c", visits: 0, seenAt: null, joinedAt: null, extension: { lastSeen: null } },
  { steamId: "d", visits: 1, seenAt: now - 2 * DAY, joinedAt: now - 2 * DAY, extension: null },
];
const ids = (options) => accountView(accounts, options, now).map((a) => a.steamId).join("");
const only = (key, value) => ids({ filters: { ...NO_FILTERS, [key]: value } });

test("visits a week: from joining, never less than one week", () => {
  expect(visitsPerWeek(accounts[0], now)).toBe(10);
  expect(visitsPerWeek(accounts[1], now)).toBe(0.5);
  expect(visitsPerWeek(accounts[3], now)).toBe(1);
  expect(visitsPerWeek({ visits: 4, firstVisitAt: now - 14 * DAY }, now)).toBe(2);
  expect(visitsPerWeek({ visits: 4, joinedAt: 5 }, now)).toBe(1);
});

test("sorts both ways, unknown always last", () => {
  expect(ids()).toBe("adbc");
  expect(ids({ sort: { key: "seen", desc: false } })).toBe("bdac");
  expect(ids({ sort: { key: "joined", desc: false } })).toBe("adbc");
  expect(ids({ sort: { key: "visits", desc: false } })).toBe("cdba");
  expect(ids({ sort: { key: "frequency", desc: true } })).toBe("adbc");
  expect(ids({ sort: { key: "extension", desc: true } })).toBe("acdb");
});

test("filters, one and several", () => {
  expect(only("visits", "none")).toBe("c");
  expect(only("extension", "yes")).toBe("ac");
  expect(only("extension", "active")).toBe("a");
  expect(only("seen", "away")).toBe("b");
  expect(only("joined", "7")).toBe("d");
  expect(only("frequency", "less")).toBe("b");
  expect(ids({ filters: { ...NO_FILTERS, visits: "1", extension: "no" } })).toBe("db");
  Object.keys(ACCOUNT_FILTERS).forEach((k) => expect(only(k, "any")).toHaveLength(4));
});
