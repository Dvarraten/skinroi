// What the owner has listed on CSFloat, with a switch per skin: on = a Discord
// message when someone lists the same item cheaper (worker/src/undercut.js).
import React from "react";
import Panel from "../../components/Panel";
import PhaseChip from "../../components/PhaseChip";
import { EmptyState, Spinner, useFeedback } from "../../components/feedback";
import { parseItemName } from "../../components/itemCardParts";
import { Switch } from "../../components/ui";
import { useUndercut } from "../../hooks/useUndercut";
import { useItemImage } from "../../utils/itemImages";
import { Empty, usd } from "./parts";

export default function UndercutTab({ theme, on }) {
  const { toast } = useFeedback();
  const { data, error, load, savePicks } = useUndercut();

  if (!data) {
    return error ? (
      <EmptyState
        theme={theme}
        title="Could not load your listings"
        text={error}
        action={<button onClick={load} className={`h-9 px-3 rounded-lg text-[13px] font-medium ${theme.soft}`}>Try again</button>}
      />
    ) : <div className={`py-24 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>;
  }

  const items = data.stall?.items || [];
  const picks = new Set(data.picks);
  const allOn = items.length > 0 && items.every((i) => picks.has(i.key));
  const save = (next) => savePicks([...next]).catch((err) => {
    toast(`Could not save: ${err.message}`);
    load();
  });
  const toggle = (key) => {
    const next = new Set(picks);
    if (!next.delete(key)) next.add(key);
    save(next);
  };

  return (
    <Panel
      theme={theme}
      title="Your CSFloat listings"
      aside={items.length > 1 && (
        <button
          onClick={() => save(allOn ? [] : new Set([...picks, ...items.map((i) => i.key)]))}
          className={`h-8 px-3 rounded-lg text-xs font-medium ${theme.soft}`}
        >
          {allOn ? "Turn all off" : "Turn all on"}
        </button>
      )}
      bodyClassName="p-1.5"
    >
      <p className={`px-3 pt-2 pb-2 text-[13px] ${theme.subtext}`}>
        Turn on a skin to get a Discord message when someone lists it cheaper than you.
        {!on && " The watch is off now, so nothing is checked."}
      </p>
      {data.stall?.error && <p className="px-3 pb-2 text-[13px] text-warn">{data.stall.error}</p>}
      {items.length === 0 ? (
        <Empty theme={theme}>
          {data.stall ? "You have nothing listed on CSFloat."
            : "The program has not sent your listings yet. It needs the latest code: git pull in worker/, then npm run watch."}
        </Empty>
      ) : (
        <ul>
          {items.map((i) => (
            <Row key={i.key} item={i} theme={theme} picked={picks.has(i.key)} onToggle={() => toggle(i.key)} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Row({ item: i, theme, picked, onToggle }) {
  const { baseName, wear } = parseItemName(i.name);
  const fallback = useItemImage({ name: i.name });
  const image = i.image || fallback;
  const undercut = i.lowUsd != null && i.lowUsd < i.priceUsd - 0.005;
  const status = !picked ? null
    : !i.checkedAt ? <span className={theme.subtext}>Checking soon</span>
      : undercut ? <span className="text-warn">{i.cheaper >= 10 ? "10 or more" : i.cheaper} cheaper</span>
        : <span className="text-profit">You are the cheapest</span>;
  return (
    <li className={`flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 px-3 py-2.5 rounded-lg ${theme.itemHoverBg}`}>
      <span className="w-14 h-10 shrink-0">{image && <img src={image} alt="" loading="lazy" className="w-full h-full object-contain" />}</span>
      <div className="flex-1 min-w-0 basis-[calc(100%-8rem)] sm:basis-0">
        <p className={`text-[13px] font-medium leading-snug break-words ${theme.text}`}>
          {baseName}
          <PhaseChip small name={i.name} phase={i.phase} className="ml-1.5 align-[1px]" />
        </p>
        <p className={`mt-0.5 flex flex-wrap gap-x-2.5 text-[11px] ${theme.subtext}`}>
          {wear && <span>{wear}</span>}
          {i.count > 1 && <span>{i.count} listed</span>}
          {status}
        </p>
      </div>
      <dl className="order-last sm:order-none w-full sm:w-auto pl-[68px] sm:pl-0 grid grid-cols-2 sm:grid-cols-[84px_84px] gap-x-3 sm:text-right">
        <div>
          <dt className={`text-[11px] ${theme.subtext}`}>Yours</dt>
          <dd className={`text-[13px] font-mono ${theme.text}`}>{usd(i.priceUsd)}</dd>
        </div>
        <div>
          <dt className={`text-[11px] ${theme.subtext}`}>Lowest other</dt>
          <dd className={`text-[13px] font-mono ${picked && undercut ? "text-warn" : theme.text}`}>
            {picked && i.lowUsd != null
              ? <a href={`https://csfloat.com/item/${i.lowId}`} target="_blank" rel="noreferrer" className="hover:underline">{usd(i.lowUsd)}</a>
              : "–"}
          </dd>
        </div>
      </dl>
      <div className="shrink-0 w-8" title={picked ? "Alerts on" : "Alerts off"}>
        <Switch theme={theme} checked={picked} onChange={onToggle} label={<span className="sr-only">{`Undercut alerts for ${i.name}${i.phase ? ` ${i.phase}` : ""}`}</span>} />
      </div>
    </li>
  );
}
