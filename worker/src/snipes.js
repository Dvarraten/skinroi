// Snipes: newest CSFloat buy-now listings → SkinROI. Port of runSnipes() in
// extension/src/background.js.

import { csfloatListingsFeedPath } from './config.js';

const rowsOf = (json) => (Array.isArray(json) ? json : json?.data || []);

// csfetch(path) goes through the gate. Returns a short summary for the log.
export async function runSnipes({ csfetch, skinroi }) {
  const res = await csfetch(csfloatListingsFeedPath);
  if (!res.ok) throw new Error(`CSFloat listings HTTP ${res.status}`);
  const rows = rowsOf(await res.json());
  const pushed = await skinroi.pushSnipeListings(rows);

  return {
    summary: `snipes: ${rows.length} listings, ${pushed?.matched ?? '?'} deals`,
    error: null,
  };
}
