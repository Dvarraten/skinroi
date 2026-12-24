// What kind of item a name is, for the Portfolio filter. Read from the name,
// since saved items carry no type.
export const ITEM_TYPES = [
  { value: 'knife', label: 'Knives' },
  { value: 'gloves', label: 'Gloves' },
  { value: 'rifle', label: 'Rifles' },
  { value: 'pistol', label: 'Pistols' },
  { value: 'smg', label: 'SMGs' },
  { value: 'heavy', label: 'Shotguns & machine guns' },
  { value: 'sticker', label: 'Stickers & charms' },
  { value: 'other', label: 'Cases & other' },
  { value: 'transaction', label: 'Deposits & withdrawals' },
];

const WEAPONS = {
  rifle: ['AK-47', 'M4A4', 'M4A1-S', 'AWP', 'SSG 08', 'AUG', 'SG 553', 'FAMAS', 'Galil AR', 'SCAR-20', 'G3SG1'],
  pistol: [
    'Glock-18', 'USP-S', 'P2000', 'Desert Eagle', 'P250', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Dual Berettas',
    'R8 Revolver', 'Zeus x27',
  ],
  smg: ['MP9', 'MP7', 'MP5-SD', 'MAC-10', 'UMP-45', 'P90', 'PP-Bizon'],
  heavy: ['Nova', 'XM1014', 'MAG-7', 'Sawed-Off', 'M249', 'Negev'],
};
const TYPE_OF = new Map(Object.entries(WEAPONS).flatMap(([type, list]) => list.map((w) => [w, type])));

export function itemType(item) {
  if (item?.isTransaction) return 'transaction';
  const name = String(item?.itemName || '');
  if (name.startsWith('★')) return /Gloves|Hand Wraps/.test(name) ? 'gloves' : 'knife';
  if (/^(Sticker|Charm|Patch|Sealed Graffiti|Graffiti)\b/.test(name)) return 'sticker';
  const weapon = name.split(' | ')[0].replace(/^Souvenir /, '').replace(/^StatTrak™ /, '').trim();
  return TYPE_OF.get(weapon) || 'other';
}
