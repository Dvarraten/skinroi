// The name in a public collection's address, skinroi.com/u/{name}. Used by the
// editor and by the API. Plain JS, no imports.
export const MAX_COLLECTION_ITEMS = 60;

// Names that would look like SkinROI, Steam or a marketplace speaking.
const RESERVED = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'official', 'support', 'help', 'staff', 'team', 'skinroi',
  'steam', 'valve', 'csfloat', 'youpin', 'buff163', 'skinport', 'dmarket', 'waxpeer', 'bitskins',
]);

// What someone types → a name an address can have ("My Knives!" → "my-knives").
export const toCollectionName = (text) => String(text || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-/, '')
  .slice(0, 24);

// null when the name is fine, else what is wrong with it.
export function collectionNameError(name) {
  if (typeof name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return 'Use letters, numbers and single dashes';
  if (name.length < 3 || name.length > 24) return 'Use 3 to 24 characters';
  if (RESERVED.has(name)) return 'This name is reserved';
  return null;
}
