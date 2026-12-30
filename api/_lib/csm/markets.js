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

// Saved prices name a market by its place here: only ever add at the end.
export const CODES = Object.keys(MARKET_INFO);
// Where you list an item and wait for a buyer: asked for every time. The others
// are mostly trade sites and shops, asked for less often (sweep.js).
export const MAIN_CODES = CODES.slice(0, 12);
