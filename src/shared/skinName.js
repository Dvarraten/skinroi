// An item's name (without wear) as the two lines a card shows: the weapon
// small on top, the skin below. Names without " | " (vanilla knives, cases,
// keys) get a kind on the line they lack, so every card is equally tall.
const KINDS = [
  [/ (Deposit|Withdrawal)$/, 'Transaction'],
  [/\bCapsule\b/, 'Capsule'],
  [/\bPackage\b/, 'Souvenir package'],
  [/\bKey$/, 'Key'],
  [/\bPin\b/, 'Pin'],
  [/\bCase\b/, 'Case'],
];

export function splitSkinName(baseName = '') {
  const at = baseName.indexOf(' | ');
  if (at > 0) return { weapon: baseName.slice(0, at), skin: baseName.slice(at + 3) };
  if (baseName.startsWith('★')) return { weapon: baseName, skin: 'Vanilla' };
  return { weapon: KINDS.find(([re]) => re.test(baseName))?.[1] || 'Item', skin: baseName };
}
