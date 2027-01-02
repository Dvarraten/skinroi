// What Site Statistics shows, worked out from GET /api/auth/me?stats=1 (api/_lib/stats.js).
const SOURCE_LABELS = {
  direct: "Direct / unknown", x: "X (Twitter)", reddit: "Reddit", google: "Google",
  youtube: "YouTube", discord: "Discord", tiktok: "TikTok", steam: "Steam",
  instagram: "Instagram", twitch: "Twitch", facebook: "Facebook",
  search: "Other search", "skin-page": "Skin price pages", "portfolio-tracker": "Portfolio tracker page", other: "Other sites",
};
const DEVICE_LABELS = { desktop: "Desktop", mobile: "Phone / tablet" };

export const fmt = (n) => Number(n || 0).toLocaleString("en-US");
export const percentOf = (value, of) => (of ? Math.round((value / of) * 100) : 0);

const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);
const countryName = (code) => {
  if (code === "XX") return "Unknown";
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code; } catch { return code; }
};
const ranked = (counts, label) => Object.entries(counts || {})
  .map(([key, value]) => ({ key, value, label: label(key) }))
  .sort((a, b) => b.value - a.value);

// Visitors and new accounts side by side for everything that is in either count.
function withAccounts(visitors = {}, accounts = {}, label = (key) => key) {
  return [...new Set([...Object.keys(visitors), ...Object.keys(accounts)])]
    .map((key) => ({ key, label: label(key), visitors: visitors[key] || 0, accounts: accounts[key] || 0 }))
    .sort((a, b) => b.visitors - a.visitors || b.accounts - a.accounts);
}

// `key` is the field in `daily`. Visitors and active users are different people over the
// whole period, so the server counts those totals; the others are sums of the days.
export const METRICS = [
  { key: "visitors", label: "Visitors", totals: ["visitors7", "visitorsPrev7", "visitors30"] },
  { key: "demo", label: "Demo starts" },
  { key: "signups", label: "New accounts" },
  { key: "logins", label: "Steam sign-ins" },
  { key: "active", label: "Active users", totals: ["active7", "activePrev7", "active30"] },
];

// Change from the week before in whole percent; null when there was nothing to compare with.
export const changePct = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);

export function statsView(data) {
  const daily = data.daily || [];
  const source = (key) => SOURCE_LABELS[key] || key;
  return {
    daily,
    metrics: METRICS.map(({ key, label, totals }) => ({
      key,
      label,
      week: totals ? data.totals[totals[0]] : sum(daily.slice(-7), key),
      before: totals ? data.totals[totals[1]] : sum(daily.slice(-14, -7), key),
      month: totals ? data.totals[totals[2]] : sum(daily, key),
    })),
    funnel: [
      { key: "visitors", label: "Visited the site" },
      { key: "landing", label: "Saw the landing page" },
      { key: "demo", label: "Tried the demo" },
      { key: "guest", label: "Continued as guest" },
      { key: "signups", label: "Made an account" },
    ].map((r) => ({ ...r, value: sum(daily, r.key) })),
    sources: withAccounts(data.sources, data.signupSources, source),
    campaigns: withAccounts(data.campaigns, data.signupCampaigns).slice(0, 12),
    countries: ranked(data.countries, countryName).slice(0, 8),
    countriesTotal: Object.values(data.countries || {}).reduce((s, n) => s + n, 0),
    devices: ranked(data.devices, (key) => DEVICE_LABELS[key] || key),
  };
}
