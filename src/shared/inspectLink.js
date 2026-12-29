// Reads float, pattern number and finish out of a CS2 inspect link, in the
// browser: since 2026 the link itself carries the item's data, so nothing is
// sent to Steam or to us. The format (a protobuf message, XORed with its first
// byte, with four checksum bytes at the end) follows
// @vlydev/cs2-masked-inspect-ts (MIT, © VlyDev). Plain JS with no imports.
//
// Older links (S…A…D… or M…A…D…) only name an item for Steam's servers to look
// up, so they can't be read here.

export const LINK_PROBLEMS = {
  empty: 'Paste an inspect link first.',
  old: 'This is an old style inspect link. It only points to an item on Steam\'s servers and carries no float or pattern, so it can\'t be read here. In the game or in your Steam inventory, copy the item\'s inspect link again.',
  broken: 'This doesn\'t look like a complete inspect link. Copy the whole link and try again.',
  nofloat: 'This link doesn\'t carry a float, so there is nothing to check. That happens with items without wear.',
};

const fail = (problem) => ({ problem });

function payloadOf(input) {
  let text = String(input || '').trim();
  try { text = decodeURIComponent(text); } catch { /* keep as typed */ }
  const action = text.match(/csgo_econ_action_preview[\s+]*(.*)$/i);
  const payload = (action ? action[1] : text).trim();
  // S…A…D<data>: the newer links some markets write, with the data after the D.
  const hybrid = payload.match(/^[SM]\d+A\d+D([0-9a-f]+)$/i);
  if (hybrid && /[a-f]/i.test(hybrid[1])) return hybrid[1];
  // Some links put an A before the data.
  return /^A[0-9a-f]+$/i.test(payload) && payload.length % 2 ? payload.slice(1) : payload;
}

// Protobuf fields as { field number: number }; text and nested messages are skipped.
function numberFields(bytes) {
  const out = {};
  let at = 0;
  const varint = () => {
    let value = 0;
    for (let scale = 1; at < bytes.length; scale *= 128) {
      const byte = bytes[at++];
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
    }
    throw new Error('cut off');
  };
  while (at < bytes.length) {
    const tag = varint();
    const type = tag % 8;
    if (type === 0) out[Math.floor(tag / 8)] = varint();
    else if (type === 2) { const length = varint(); at += length; }
    else if (type === 5) at += 4;
    else if (type === 1) at += 8;
    else throw new Error('unknown type');
  }
  if (at > bytes.length) throw new Error('cut off');
  return out;
}

const asFloat = (bits) => {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, bits >>> 0);
  return view.getFloat32(0);
};

// → { defIndex, paintIndex, seed, float, statTrak } or { problem } (a key of
// LINK_PROBLEMS).
export function decodeInspectLink(input) {
  const text = payloadOf(input);
  if (!text) return fail('empty');
  if (/^[SM]\d+A\d+D\d+$/i.test(text)) return fail('old');
  if (text.length > 4096 || text.length < 12 || text.length % 2 || !/^[0-9a-f]+$/i.test(text)) return fail('broken');
  const raw = Uint8Array.from({ length: text.length / 2 }, (_, i) => parseInt(text.substr(i * 2, 2), 16));
  const bytes = raw.map((b) => b ^ raw[0]);
  // Between the first byte and the four checksum bytes. The checksum itself
  // isn't compared: the game's own links don't all match the published formula.
  const body = bytes.subarray(1, -4);
  let fields;
  try { fields = numberFields(body); } catch { return fail('broken'); }
  if (!fields[3]) return fail('broken');
  if (!fields[7]) return fail('nofloat');
  const float = asFloat(fields[7]);
  if (!(float > 0 && float <= 1) || (fields[8] || 0) > 1000) return fail('broken');
  return {
    defIndex: fields[3],
    paintIndex: fields[4] || 0,
    seed: fields[8] || 0,
    float,
    statTrak: fields[9] !== undefined,
  };
}
