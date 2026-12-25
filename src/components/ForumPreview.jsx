// Roughly how the post looks on Steam's forum: its headings, bold, links and
// emoticons (the real pictures, from Steam's CDN), in Steam's column of about
// 38 em of text, so a row that wraps there wraps here.
import React, { useMemo, useState } from "react";
import { parseBBCode } from "../utils/bbcode";

const EMOTICON_URL = "https://community.akamai.steamstatic.com/economy/emoticon/";

function Emoticon({ name }) {
  const [missing, setMissing] = useState(false);
  if (missing) return `:${name}:`;
  return <img src={`${EMOTICON_URL}${name}`} alt={`:${name}:`} title={`:${name}:`} onError={() => setMissing(true)} className="inline-block h-[18px] w-[18px] align-[-4px]" />;
}

function Node({ node }) {
  if (typeof node === "string") return node;
  if (node.emoticon) return <Emoticon name={node.emoticon} />;
  const inside = node.children.map((child, i) => <Node key={i} node={child} />);
  switch (node.tag) {
    case "h1": return <span className="block text-[20px] leading-snug font-normal text-white">{inside}</span>;
    case "h2": return <span className="block text-[18px] leading-snug font-normal text-white">{inside}</span>;
    case "b": return <b className="font-semibold text-white">{inside}</b>;
    case "i": return <i>{inside}</i>;
    // Dead on purpose: the preview shouldn't open a trade offer to yourself.
    case "url": return <span className="underline underline-offset-2 text-white" title={node.value}>{inside}</span>;
    case "hr": return <span className="block my-1 border-t border-white/20" />;
    case "list": return <span className="block whitespace-normal pl-6">{inside.filter((_, i) => typeof node.children[i] !== "string")}</span>;
    case "*": return <span className="list-item list-disc">{inside}</span>;
    case "code": return <code className="block whitespace-pre overflow-x-auto p-2 rounded border border-white/20 font-mono text-[11px]">{inside}</code>;
    default: return inside;
  }
}

// A block already ends its line, so the line break after it isn't an empty row.
const BLOCKS = ["h1", "h2", "hr", "list", "code"];
const trimAfterBlocks = (nodes) => nodes.map((n, i) => (
  typeof n === "string" && BLOCKS.includes(nodes[i - 1]?.tag) ? n.replace(/^\n/, "") : n
));

export default function ForumPreview({ body, title }) {
  const nodes = useMemo(() => trimAfterBlocks(parseBBCode(body)), [body]);
  return (
    <div className="forum-preview overflow-x-auto rounded-lg p-4">
      <div className="text-[13px] w-[38em]" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <p className="mb-3 text-[15px] text-white break-words">{title}</p>
        <div className="leading-[1.45] whitespace-pre-wrap break-words">
          {nodes.map((n, i) => <Node key={i} node={n} />)}
        </div>
      </div>
    </div>
  );
}
