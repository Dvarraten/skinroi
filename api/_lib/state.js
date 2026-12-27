// Upstash Redis adapter for the per-user pending list.
//
// Single key holds the whole state JSON:
//   {
//     lastSync, lastSyncOk, lastError,
//     pending:              [ { type, assetid, tradeid?, marketHashName, iconUrl, detectedAt } ],
//     dismissedAssetIds:    [ "type:assetid" ]  tombstones
//     processedTradeIds:    [ "tradeid" ]       last-500 push-dedup
//   }
//
// The state is written by /api/extension/trades (extension push) and read by
// /api/inventory/state (frontend poll) and /api/inventory/dismiss.

import { countData } from './rate-limit.js';
import { getRedis } from './redis.js';

// Always per user: there is no shared fallback key.
const STATE_KEY = (steamId) => {
  if (!steamId) throw new Error('state needs a Steam ID');
  return `skinroi:sync:${steamId}:state`;
};

export const DEFAULT_STATE = {
  lastSync: null,
  lastSyncOk: null,
  lastError: null,
  pending: [],
  dismissedAssetIds: [],
  processedTradeIds: [],
};

export async function loadState(steamId = null) {
  const client = getRedis();
  const raw = await client.get(STATE_KEY(steamId));
  countData(steamId, raw);
  if (raw) {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { ...DEFAULT_STATE, ...parsed };
  }
  return { ...DEFAULT_STATE };
}

export async function saveState(state, steamId = null) {
  const client = getRedis();
  await client.set(STATE_KEY(steamId), state);
}

// Public-facing slice served by GET /api/inventory/state.
export function publicState(state, extras = {}) {
  return {
    lastSync: state.lastSync,
    lastSyncOk: state.lastSyncOk,
    lastError: state.lastError,
    pending: state.pending,
    extension: null,
    ...extras,
  };
}
