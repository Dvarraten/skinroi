// Referral links: SkinROI's own code on links to a market with a referral
// program. The market shares a part of its fee, the price stays the same.
// A link with a code is advertising, so it always carries rel="sponsored" and
// the "Ad" mark (components/AdMark.jsx). To add a market, add a line here.
const CODES = {
  'dmarket.com': { param: 'ref', code: 'L3OFgDaFn5' },
};

// The programs don't allow using your own link, so the owner's account gets
// plain ones (set in App.js once we know who is signed in).
let off = false;
export const setReferralsOff = (value) => { off = !!value; };

// Attributes for an <a> to a market page, plus whether it is an ad. Links we
// have no code for come back as they are.
export function marketLink(url) {
  const plain = { ad: false, attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } };
  if (!url || off) return plain;
  let parsed;
  try { parsed = new URL(url); } catch { return plain; }
  const entry = CODES[parsed.hostname.replace(/^www\./, '')];
  if (!entry) return plain;
  // Added as text: URLSearchParams would write the item name's %20 as "+".
  parsed.searchParams.delete(entry.param);
  const base = url.includes(`${entry.param}=`) ? parsed.toString() : url;
  const [path, hash] = base.split('#');
  const href = `${path}${path.includes('?') ? '&' : '?'}${entry.param}=${entry.code}${hash ? `#${hash}` : ''}`;
  return { ad: true, attrs: { href, target: '_blank', rel: 'sponsored noopener noreferrer' } };
}
