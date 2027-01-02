// The picture of a skin or case for search results and shared links:
//
//   /skin-images/square/ak-47-redline.jpg   1200 x 1200, for Google
//   /skin-images/wide/ak-47-redline.jpg     1200 x 630, for Discord and X
//
// Steam's own picture is 512 x 384, see-through and filled edge to edge. Google cuts its
// thumbnail to a square, so both ends of a gun were lost and it lay on plain white. Here
// the whole item has room around it, on its rarity's colour. No text: Google advises against it.
// The CDN keeps each one, so an item is drawn about once per deploy and region.
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { CASES } from './items-data.js';
import { SKINS, phasePictureSlug, skinBySlug } from './skins.js';

const SHAPES = {
  square: { width: 1200, height: 1200, item: [1060, 860] },
  wide: { width: 1200, height: 630, item: [960, 500] },
};
const KEEP_S = 30 * 86400;
// A Doppler phase has a picture of its own.
const PHASES = new Map(SKINS.flatMap((skin) => skin.phases.map(({ phase, image }) => [phasePictureSlug(skin, phase), { image, tier: skin.tier }])));
const DARK = '#101012';
const PLAIN = '#6b6b76'; // a case has no rarity

export const shareImages = (base, slug) => ({
  square: `${base}/skin-images/square/${slug}.jpg`,
  wide: `${base}/skin-images/wide/${slug}.jpg`,
});

// What is in the picture: only items with a page, never an address from outside.
function itemOf(slug) {
  const item = skinBySlug(slug) || PHASES.get(slug) || CASES.find((c) => c.slug === slug);
  if (!item?.image) return null;
  return {
    url: item.image.startsWith('https://') ? item.image : `https://community.akamai.steamstatic.com/economy/image/${item.image}/512fx384f`,
    color: RARITY_COLORS[item.tier] || PLAIN,
  };
}

const backdrop = ({ width, height }, color) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<defs><radialGradient id="g" r=".75"><stop offset="0" stop-color="${color}" stop-opacity=".8"/><stop offset="1" stop-color="${color}" stop-opacity=".16"/></radialGradient></defs>
<rect width="100%" height="100%" fill="${DARK}"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`);

// Drawn once per shape and colour, at most 4 MB each.
const backdrops = new Map();
function backdropPixels(sharp, shape, color) {
  const key = `${shape.height} ${color}`;
  if (!backdrops.has(key)) {
    const pixels = sharp(backdrop(shape, color)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    backdrops.set(key, pixels);
    pixels.catch(() => backdrops.delete(key));
  }
  return backdrops.get(key);
}

async function draw(shape, { url, color }) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!answer.ok) throw new Error(`Steam's picture answered ${answer.status}`);
  const { default: sharp } = await import('sharp');
  // Without the empty margin, which differs from item to item.
  const item = await sharp(Buffer.from(await answer.arrayBuffer()))
    .ensureAlpha()
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 12 })
    .resize(...shape.item, { fit: 'inside', kernel: 'lanczos3' })
    .png({ compressionLevel: 1 })
    .toBuffer();
  const back = await backdropPixels(sharp, shape, color);
  // No mozjpeg: files 15% smaller, for as much CPU as all the rest.
  return sharp(back.data, { raw: back.info }).composite([{ input: item }]).jpeg({ quality: 86 }).toBuffer();
}

export async function handleShareImage(req, res) {
  const [name, file = '', more] = String(req.query.skinImage).toLowerCase().split('/');
  const shape = Object.hasOwn(SHAPES, name) ? SHAPES[name] : null;
  const item = shape && more === undefined && file.endsWith('.jpg') ? itemOf(file.slice(0, -4)) : null;
  if (!item) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return res.status(404).json({ error: 'no such picture' });
  }
  try {
    const picture = await draw(shape, item);
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', `public, max-age=86400, s-maxage=${KEEP_S}`);
    return res.status(200).send(picture);
  } catch (err) {
    console.error('share image:', err.message);
    // Steam's picture is better than none, until the next try.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
    res.setHeader('Location', item.url);
    return res.status(302).end();
  }
}
