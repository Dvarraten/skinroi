// Swaps a code from SkinROI for this browser's own secret. Used when the site hands the code
// over (content/present.js) and when it is pasted in the popup.
import { claimCode, revokePairing } from './skinroi.js';
import { getPairing, savePairing } from './storage.js';

export async function connect(code) {
  const before = await getPairing();
  const { secret, steamId } = await claimCode(code);
  // Connected to another SkinROI account until now: that one ends here. (For the same account
  // the server has already replaced the old secret.)
  if (before.secret && before.steamId !== steamId) await revokePairing().catch(() => {});
  await savePairing({ secret, steamId });
}
