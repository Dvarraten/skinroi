// Reads the BBCode the Forum post page writes (utils/forumPost.js) into a tree
// for its preview. Only the tags Steam's forum has and that page uses; an
// unknown or unclosed tag is left as plain text or closed at the end.
//   "[b]Hi[/b] :gem:" → [{ tag: 'b', children: ['Hi'] }, ' ', { emoticon: 'gem' }]
const TAG_RE = /\[(\/?)(h1|h2|b|i|url|hr|list|code|\*)(?:=([^\]]*))?\]/g;
const EMOTICON_RE = /:([a-z0-9_]{2,40}):/gi;

function withEmoticons(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(EMOTICON_RE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ emoticon: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function parseBBCode(source) {
  const root = { tag: 'root', children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const inCode = () => stack.some((n) => n.tag === 'code');
  // Steam shows no emoticons inside [code].
  const text = (t) => { if (t) top().children.push(...(inCode() ? [t] : withEmoticons(t))); };
  const close = (tag) => {
    const at = stack.map((n) => n.tag).lastIndexOf(tag);
    if (at > 0) stack.length = at;
  };
  let last = 0;
  for (const m of source.matchAll(TAG_RE)) {
    const [all, slash, tag, value] = m;
    if (inCode() && !(slash && tag === 'code')) continue;
    text(source.slice(last, m.index));
    last = m.index + all.length;
    if (slash) { close(tag); continue; }
    if (tag === '*') close('*');
    const node = { tag, children: [], ...(value ? { value } : {}) };
    top().children.push(node);
    stack.push(node);
  }
  text(source.slice(last));
  return root.children;
}
