// Snipes data is shared by every user (and the public demo), so only
// trusted extensions may feed it: the Steam IDs in SNIPES_FEEDER_STEAM_IDS,
// else ADMIN_STEAM_IDS. The trades push tells each extension whether it is one
// (`snipesFeeder`), so other users' browsers never fetch listings for Snipes.
import { adminIds } from '../stats.js';

export function snipesFeederIds() {
  const own = (process.env.SNIPES_FEEDER_STEAM_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return own.length ? own : adminIds();
}

export function isSnipesFeeder(steamId) {
  return !!steamId && snipesFeederIds().includes(String(steamId));
}
