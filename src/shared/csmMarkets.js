// The marketplaces CSMarketAPI covers, by their code: our id (the same as in
// platformFees.js / PLATFORM_CONFIG where we have one) and name.
// Left out: GAMERPAY, which has gone bankrupt.
export const MARKET_INFO = {
  CSFLOAT: { id: 'csfloat', label: 'CSFloat' },
  YOUPIN: { id: 'youpin', label: 'Youpin' },
  BUFF163: { id: 'buff163', label: 'Buff163' },
  STEAMCOMMUNITY: { id: 'steam', label: 'Steam' },
  SKINPORT: { id: 'skinport', label: 'Skinport' },
  MARKETCSGO: { id: 'marketcsgo', label: 'Market.CSGO' },
  WAXPEER: { id: 'waxpeer', label: 'Waxpeer' },
  DMARKET: { id: 'dmarket', label: 'DMarket' },
  CSMONEY: { id: 'csmoney', label: 'CS.MONEY' },
  WHITEMARKET: { id: 'whitemarket', label: 'White.market' },
  LISSKINS: { id: 'lisskins', label: 'LIS-SKINS' },
  BUFFMARKET: { id: 'buffmarket', label: 'Buff.market' },
  SKINBARON: { id: 'skinbaron', label: 'SkinBaron' },
  CSDEALS: { id: 'csdeals', label: 'CS.Deals' },
  TRADEIT: { id: 'tradeit', label: 'Tradeit' },
  SKINSWAP: { id: 'skinswap', label: 'SkinSwap' },
  SKINS: { id: 'skins', label: 'Skins.com' },
  AVANMARKET: { id: 'avanmarket', label: 'Avan.market' },
  SKINLAND: { id: 'skinland', label: 'Skin.land' },
  ACESKIN: { id: 'aceskin', label: 'AceSkin' },
  AIMMARKET: { id: 'aimmarket', label: 'Aim.market' },
  CSTRADE: { id: 'cstrade', label: 'CS.Trade' },
  LOOTFARM: { id: 'lootfarm', label: 'Loot.Farm' },
  SIH: { id: 'sih', label: 'SIH Market' },
  SKINS49: { id: 'skins49', label: '49skins' },
  BALTICSKINS: { id: 'balticskins', label: 'BalticSkins' },
  CSBOARD: { id: 'csboard', label: 'CSBoard' },
  SKINFLOW: { id: 'skinflow', label: 'Skinflow' },
  SKINOUT: { id: 'skinout', label: 'SkinOut' },
  SKINSELL: { id: 'skinsell', label: 'SkinSell' },
  SKINVAULT: { id: 'skinvault', label: 'Skinvault' },
  ITRADE: { id: 'itrade', label: 'iTrade' },
  RAPIDSKINS: { id: 'rapidskins', label: 'RapidSkins' },
  SKINSMONKEY: { id: 'skinsmonkey', label: 'SkinsMonkey' },
  SKINTHUNDER: { id: 'skinthunder', label: 'Skinthunder' },
  TASTYROCK: { id: 'tastyrock', label: 'TastyRock' },
};

const IDS = Object.values(MARKET_INFO).map((m) => m.id);
export const MARKET_LABEL = Object.fromEntries(Object.values(MARKET_INFO).map((m) => [m.id, m.label]));

// Snipes. Every market can be bought on, except Steam: its balance can't be cashed out.
export const SNIPE_BUY_IDS = IDS.filter((id) => id !== 'steam');
// Where anyone can list an item and get money for it, at a seller fee we know
// (platformFees.js; a test checks that). The rest are shops, trade sites and small
// markets whose fee we haven't confirmed: a profit there would be made up.
export const SNIPE_SELL_IDS = [
  'youpin', 'buff163', 'csfloat', 'dmarket', 'skinport', 'marketcsgo', 'waxpeer', 'csmoney',
  'whitemarket', 'lisskins', 'buffmarket', 'skins', 'csdeals', 'skinbaron',
];
