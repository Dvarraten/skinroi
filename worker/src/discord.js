// Alerts as direct messages from the owner's own Discord bot, so they reach
// the phone too. Plain REST calls, the bot never has to be "online".
// Setup (bot token, user id) is in the README.

import { BLUE_TABLE } from '../../src/shared/blueTable.js';
import { reasonText } from '../../src/shared/listingWatch.js';
import { patternPercent } from '../../src/shared/patternPercent.js';
import { alertScore, watchProfits } from '../../src/utils/watchProfit.js';

const API = 'https://discord.com/api/v10';
const GREEN = 0x22c55e;
const AMBER = 0xf59e0b;
// How long a message may wait for its card. After that it goes out as text and
// the card is edited in.
const CARD_WAIT_MS = 1500;
const CARD_FILE = 'card.png';
const usd = (n) => (n == null ? '–' : `$${n.toFixed(2)}`);
const signed = (n) => `${n < 0 ? '-' : '+'}$${Math.abs(n).toFixed(2)}`;

// orderAt is set while the price is one saved from an earlier copy.
const orderAge = (at, now) => {
  const min = Math.round((now - at) / 60000);
  return min < 60 ? `${Math.max(1, min)} min old` : `${Math.round(min / 60)} h old`;
};

// `card`: the message has the drawn card (src/card.js), so the facts on it
// aren't repeated as text.
export function alertMessage(a, now = Date.now(), { card = false } = {}) {
  const name = a.phase ? `${a.name} ${a.phase}` : a.name;
  const url = `https://csfloat.com/item/${a.id}`;
  const profits = watchProfits(a);
  const best = profits[0];
  const field = (label, value, inline = true) => ({ name: label, value, inline });
  // Fade % or blue %, worked out here from the paint seed: no lookup, no wait.
  const pattern = patternPercent(a.name, a.paintSeed, BLUE_TABLE);
  const score = alertScore(a);
  const bestText = best ? `, ${signed(best.profitUsd)} on ${best.label}` : '';
  return {
    allowed_mentions: { parse: [] },
    // The first line is what the phone notification shows.
    content: `**${usd(a.priceUsd)}** ${name}${pattern ? `, ${pattern.text.toLowerCase()}` : ''}${bestText}${score ? `, score ${score.score}` : ''}`,
    embeds: [card ? {
      title: name,
      url,
      description: a.reasons.map((r) => `• ${reasonText(r)}`).join('\n'),
      color: best?.profitUsd > 0 ? GREEN : AMBER,
      image: { url: `attachment://${CARD_FILE}` },
    } : {
      title: name,
      url,
      description: a.reasons.map((r) => `• ${reasonText(r)}`).join('\n'),
      color: best?.profitUsd > 0 ? GREEN : AMBER,
      ...(a.image ? { thumbnail: { url: a.image } } : {}),
      fields: [
        ...(score ? [field('Score', `**${score.score}/100** (ROI ${score.roi}/50, liquidity ${score.liquidity}/30, trend ${score.trend}/20${a.trendPct == null ? ', not known yet' : ''})`, false)] : []),
        field('Price', usd(a.priceUsd)),
        field('Liquidity', a.liquidity == null ? 'Unknown' : `${a.liquidity}/100`),
        field('Float', a.float == null ? '–' : a.float.toFixed(4)),
        ...(pattern ? [field('Pattern', `${pattern.detail} (#${a.paintSeed})`)] : []),
        field('Profit after fees', profits.length
          ? profits.map((p) => `${p.label}: **${signed(p.profitUsd)}** (${(p.roi * 100).toFixed(1)}% ROI), sells for ${usd(p.priceUsd)}`).join('\n')
          : 'No prices to compare with yet', false),
        // Edited in when they are known.
        ...(a.orderUsd ? [field(`Top buy order${a.orderAt ? `, ${orderAge(a.orderAt, now)}` : ''}`, usd(a.orderUsd))] : []),
        ...(a.trendPct != null ? [field('Price trend, 7 days', `${a.trendPct > 0 ? '+' : ''}${a.trendPct}%`)] : []),
        ...(a.stickers ? [field('Stickers', String(a.stickers))] : []),
      ],
    }],
    // Style 5 = a button that opens a link.
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Buy on CSFloat', url }] }],
  };
}

// Someone listed the same item cheaper than the owner's own listing (undercut.js).
export function undercutMessage(u) {
  const name = u.phase ? `${u.name} ${u.phase}` : u.name;
  const url = `https://csfloat.com/item/${u.lowId}`;
  const field = (label, value) => ({ name: label, value, inline: true });
  const float = (f) => (f > 0 ? `\nfloat ${f.toFixed(4)}` : '');
  const diff = u.priceUsd - u.lowUsd;
  return {
    allowed_mentions: { parse: [] },
    content: `**Undercut:** ${name} at **${usd(u.lowUsd)}**, yours is ${usd(u.priceUsd)}`,
    embeds: [{
      title: name,
      url,
      description: u.cheaper > 1 ? `${u.cheaper}${u.cheaper >= 10 ? ' or more' : ''} listings are cheaper than yours.` : 'One listing is cheaper than yours.',
      color: AMBER,
      ...(u.image ? { thumbnail: { url: u.image } } : {}),
      fields: [
        field('Lowest now', `**${usd(u.lowUsd)}**${float(u.lowFloat)}`),
        field('Yours', `${usd(u.priceUsd)}${float(u.float)}`),
        field('Difference', `${usd(diff)} (${((diff / u.priceUsd) * 100).toFixed(1)}%)`),
      ],
    }],
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'See it on CSFloat', url }] }],
  };
}

const HELP = {
  401: 'the bot token is wrong (DISCORD_BOT_TOKEN)',
  400: 'the user id is wrong (DISCORD_USER_ID)',
  403: 'the bot may not write to you: it must be in a server you are in, with direct messages from that server allowed',
};

// → { enabled, send(alert) → message id, update(message id, alert) }
// renderCard(alert) → PNG (optional). A card that fails is left out, never the alert.
export function createDiscord({ token, userId, renderCard = null, cardWaitMs = CARD_WAIT_MS, log = () => {}, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let channel = null;
  let cardError = null;
  // Message id → how many times it was changed, so a late card never puts back
  // older facts.
  const versions = new Map();

  function encode(body, png) {
    if (!png) return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const form = new FormData();
    form.set('payload_json', JSON.stringify({ ...body, attachments: [{ id: 0, filename: CARD_FILE }] }));
    form.set('files[0]', new Blob([png], { type: 'image/png' }), CARD_FILE);
    return { headers: {}, body: form };
  }

  async function call(method, path, payload, png = null) {
    const { headers, body } = encode(payload, png);
    const once = () => fetchImpl(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        ...headers,
        'User-Agent': 'DiscordBot (https://www.skinroi.com, 1.0)',
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    let res = await once();
    if (res.status === 429) {
      // Discord says how long to wait; try once more after that.
      const { retry_after: wait = 1 } = await res.json().catch(() => ({}));
      await sleep(Math.min(Number(wait) || 1, 10) * 1000);
      res = await once();
    }
    if (!res.ok) throw new Error(`Discord HTTP ${res.status}${HELP[res.status] ? `: ${HELP[res.status]}` : ''}`);
    return res.json();
  }

  async function dmChannel() {
    if (!channel) channel = (await call('POST', '/users/@me/channels', { recipient_id: userId })).id;
    return channel;
  }

  // → PNG, or null when it can't be drawn (said once in the log).
  async function draw(alert) {
    if (!renderCard) return null;
    try {
      const png = await renderCard(alert);
      cardError = null;
      return png;
    } catch (err) {
      const text = String(err.message || err).split('\n')[0];
      if (text !== cardError) log(`could not draw the card, sending text: ${text}`);
      cardError = text;
      return null;
    }
  }

  function inTime(drawing) {
    let timer;
    const late = new Promise((r) => { timer = setTimeout(() => r(null), cardWaitMs); });
    return Promise.race([drawing, late]).finally(() => clearTimeout(timer));
  }

  // Edits replace the old card. Without one, the message goes back to text.
  async function edit(id, alert, png) {
    const message = alertMessage(alert, Date.now(), { card: !!png });
    await call('PATCH', `/channels/${await dmChannel()}/messages/${id}`, png ? message : { ...message, attachments: [] }, png);
  }

  return {
    enabled: !!(token && userId),
    // Why the last card was left out, or null.
    cardError: () => cardError,
    async send(alert) {
      const drawing = draw(alert);
      const png = await inTime(drawing);
      const { id } = await call('POST', `/channels/${await dmChannel()}/messages`, alertMessage(alert, Date.now(), { card: !!png }), png);
      if (versions.size > 500) versions.clear();
      versions.set(id, 0);
      if (!png) {
        drawing.then((late) => (late && versions.get(id) === 0 ? edit(id, alert, late) : null))
          .catch((err) => log(`could not add the card: ${err.message}`));
      }
      return id;
    },
    async undercut(u) {
      await call('POST', `/channels/${await dmChannel()}/messages`, undercutMessage(u));
    },
    // Edits don't notify, so the details a lookup adds never ring twice.
    async update(messageId, alert) {
      const version = (versions.get(messageId) || 0) + 1;
      versions.set(messageId, version);
      const png = await draw(alert);
      if (versions.get(messageId) === version) await edit(messageId, alert, png);
    },
  };
}
