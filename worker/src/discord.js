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
const usd = (n) => (n == null ? '–' : `$${n.toFixed(2)}`);
const signed = (n) => `${n < 0 ? '-' : '+'}$${Math.abs(n).toFixed(2)}`;

// orderAt is set while the price is one saved from an earlier copy.
const orderAge = (at, now) => {
  const min = Math.round((now - at) / 60000);
  return min < 60 ? `${Math.max(1, min)} min old` : `${Math.round(min / 60)} h old`;
};

export function alertMessage(a, now = Date.now()) {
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
    embeds: [{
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
        ...(a.nextUsd ? [field(`Next lowest${a.nextRange ? `, float ${a.nextRange}` : ''}`, usd(a.nextUsd))] : []),
        ...(a.orderUsd ? [field(`Top buy order${a.orderAt ? `, ${orderAge(a.orderAt, now)}` : ''}`, usd(a.orderUsd))] : []),
        ...(a.trendPct != null ? [field('Price trend, 7 days', `${a.trendPct > 0 ? '+' : ''}${a.trendPct}%`)] : []),
        ...(a.stickers ? [field('Stickers', String(a.stickers))] : []),
      ],
    }],
    // Style 5 = a button that opens a link.
    components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Buy on CSFloat', url }] }],
  };
}

const HELP = {
  401: 'the bot token is wrong (DISCORD_BOT_TOKEN)',
  400: 'the user id is wrong (DISCORD_USER_ID)',
  403: 'the bot may not write to you: it must be in a server you are in, with direct messages from that server allowed',
};

// → { enabled, send(alert) → message id, update(message id, alert) }
export function createDiscord({ token, userId, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let channel = null;

  async function call(method, path, body) {
    const once = () => fetchImpl(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DiscordBot (https://www.skinroi.com, 1.0)',
      },
      body: JSON.stringify(body),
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

  return {
    enabled: !!(token && userId),
    async send(alert) {
      return (await call('POST', `/channels/${await dmChannel()}/messages`, alertMessage(alert))).id;
    },
    // Edits don't notify, so the details a lookup adds never ring twice.
    async update(messageId, alert) {
      await call('PATCH', `/channels/${await dmChannel()}/messages/${messageId}`, alertMessage(alert));
    },
  };
}
