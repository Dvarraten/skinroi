// The last part of a sticker's, charm's or agent's address on the public price pages:
// "Sticker | ZywOo (Gold) | Paris 2023" → "zywoo-gold-paris-2023".
// Plain JS with no imports.
export const itemSlug = (name) => name.replace(/^(?:Sticker|Charm) \| /, '').normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f'’.]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

// Where a sticker or charm has its page, from its name alone. kind: 'sticker' or 'charm'.
export const itemPagePath = (kind, name) => `/${kind}s/${itemSlug(name)}`;
