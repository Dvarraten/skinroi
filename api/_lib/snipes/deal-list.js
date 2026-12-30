// skinroi:snipes:deals is rewritten every few minutes and is the biggest user of Redis
// bandwidth, so it is gzipped (about a tenth). A plain array is from before that.
import { gunzipSync, gzipSync } from 'node:zlib';

export const packDeals = (deals) => gzipSync(JSON.stringify(deals)).toString('base64');

export function unpackDeals(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const deals = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString());
    return Array.isArray(deals) ? deals : [];
  } catch {
    return [];
  }
}
