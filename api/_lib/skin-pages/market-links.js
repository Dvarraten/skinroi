// Each market's name and its address for an item. In a file of its own since Snipes and
// Portfolio use it too: render.js brings every skin, case and sticker with it, which made
// each cold start of /api/items and /api/snipes read 3 MB of lists (tests/cold-start.test.js).
import { needsPhase } from '../../../src/shared/dopplerPhase.js';
import { MARKET_INFO } from '../csm/markets.js';
import { csmLink } from '../csm/public.js';

const dashed = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const MARKET = {
  skinport: {
    label: 'Skinport',
    // Skinport's own address for an item: its name without other than a-z and 0-9.
    link: (name, phase) => `https://skinport.com/item/${dashed(name.replace(/™/g, ''))}${phase ? `+${dashed(phase)}` : ''}`,
  },
  whitemarket: {
    label: 'White.market',
    link: (name, phase) => `https://white.market/item?appId=730&nameHash=${encodeURIComponent(name)}${phase ? `&csgoPhase=${phase.toUpperCase().replace(/^PHASE /, 'PHASE').replace(' ', '_')}` : ''}`,
  },
  lisskins: {
    label: 'LIS-SKINS',
    // Read off the addresses in their file: spaces and | ( ) : ? become one dash, other
    // signs stay (28 of 27,940 differ).
    link: (name, phase) => `https://lis-skins.com/market/csgo/${encodeURIComponent((phase ? name.replace('Doppler', `Doppler ${phase}`) : name)
      .toLowerCase().replace(/™|龍王/g, '').replace(/[\s|():?-]+/g, '-').replace(/^-+|-+$/g, '')).replace(/'/g, '%27')}/`,
  },
  dmarket: {
    label: 'DMarket',
    link: (name) => `https://dmarket.com/ingame-items/item-list/csgo-skins?title=${encodeURIComponent(name)}`,
  },
  skins: {
    label: 'Skins.com',
    // One address per skin, with the phase but not the wear or StatTrak™ (from their
    // sitemap). A Doppler as a whole has none.
    link: (name, phase) => (!phase && needsPhase(name) ? 'https://skins.com/market' : `https://skins.com/item/${`${name.replace(/ \([^)]*\)$/, '').replace(/^(★ )?(StatTrak™|Souvenir) /, '')} ${phase || ''}`
      .toLowerCase().replace(/[^a-z0-9_\s-]/g, '').trim().replace(/\s+/g, '-')}`),
  },
};
// The markets whose prices only come from CSMarketAPI. 
for (const { id, label } of Object.values(MARKET_INFO)) {
  MARKET[id] ||= {
    label,
    link: (name) => csmLink(id, name),
  };
}
