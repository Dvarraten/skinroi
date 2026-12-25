// Public collection (account menu): pick held items to show at /u/{name}, a page
// anyone with the link can open. Nothing is public until Publish, and only
// picked items are shown, so new purchases never appear on their own.
import React, { useMemo, useState } from "react";
import { AlertTriangle, Copy, ExternalLink, LogIn, PackageOpen } from "lucide-react";
import PageHeader, { Page } from "../components/PageHeader";
import Panel from "../components/Panel";
import ShowcaseCard from "../components/ShowcaseCard";
import { CARD_COLUMNS } from "../components/itemCardParts";
import { EmptyState, Spinner, useFeedback } from "../components/feedback";
import { Field, Input, Switch } from "../components/ui";
import { useCollection } from "../hooks/useCollection";
import { MAX_COLLECTION_ITEMS, collectionNameError, toCollectionName } from "../shared/collectionName";
import { DEFAULT_PICKS, collectionUrl, heldByValue } from "../utils/collection";

const btn = "press inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg text-[13px] font-medium disabled:opacity-40 disabled:cursor-not-allowed";

function Editor({ theme, held, saved, suggestedName, save }) {
  const { toast } = useFeedback();
  const live = !!saved?.enabled;
  const [name, setName] = useState(saved?.name || suggestedName);
  const [showProfile, setShowProfile] = useState(saved ? saved.showProfile : true);
  // Only a first visit starts with a suggestion.
  const [chosen, setChosen] = useState(() => new Set(saved ? saved.picks : held.slice(0, DEFAULT_PICKS).map((i) => String(i.id))));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Sold and removed items drop out here; the rest keep the list's order.
  const picks = held.map((i) => String(i.id)).filter((id) => chosen.has(id));
  const full = picks.length >= MAX_COLLECTION_ITEMS;
  // A dash at the end is only there while typing.
  const cleanName = name.replace(/-$/, "");
  const nameError = name ? collectionNameError(cleanName) : null;
  const savedPicks = new Set(saved?.picks);
  const changed = !live || cleanName !== saved.name || showProfile !== saved.showProfile
    || picks.length !== savedPicks.size || picks.some((id) => !savedPicks.has(id));

  const toggle = (id) => setChosen((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const submit = async (enabled) => {
    setBusy(true);
    setError(null);
    try {
      // Taking the page down leaves unsaved edits alone.
      await save(enabled ? { name: cleanName, picks, showProfile, enabled } : { ...saved, enabled });
      toast(!enabled ? "Your collection is no longer public" : live ? "Collection updated" : "Your collection is public");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const copy = () => navigator.clipboard.writeText(`${window.location.origin}/u/${saved.name}`)
    .then(() => toast({ message: "Link copied", brief: true }))
    .catch(() => toast({ message: "The link couldn't be copied", tone: "error" }));

  return (
    <>
      <Panel theme={theme} className="mb-6" bodyClassName="p-4 gap-4">
        {live && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/u/${saved.name}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`min-w-0 flex-1 basis-56 inline-flex items-center gap-2 text-[14px] font-medium ${theme.text}`}
            >
              <span className="truncate">{collectionUrl(saved.name)}</span>
              <ExternalLink size={14} className={`shrink-0 ${theme.subtext}`} />
            </a>
            <button type="button" onClick={copy} className={`${btn} ${theme.soft}`}><Copy size={14} /> Copy link</button>
            <button type="button" disabled={busy} onClick={() => submit(false)} className={`${btn} ${theme.subtext} ${theme.textHover}`}>
              Take down
            </button>
          </div>
        )}
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-4 items-start">
          <Field theme={theme} label="Address" hint={nameError
            ? <span className="text-loss">{nameError}</span>
            : live && cleanName !== saved.name ? "The old link stops working when you save." : null}>
            <Input
              theme={theme}
              prefix={`${window.location.host}/u/`}
              value={name}
              onChange={(e) => { setName(toCollectionName(e.target.value)); setError(null); }}
              placeholder="your-name"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              aria-label="Address of your collection"
            />
          </Field>
          <Switch
            theme={theme}
            checked={showProfile}
            onChange={setShowProfile}
            label="Show my Steam name and picture"
            hint="Off: only the name in the address is shown."
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`text-[12px] leading-5 ${error ? "text-loss" : theme.subtext}`} role={error ? "alert" : undefined}>
            {error || "Anyone with the link sees name, float, pattern and stickers. Never prices, dates, notes or your Steam ID."}
          </p>
          <button
            type="button"
            disabled={busy || !changed || !picks.length || !cleanName || !!nameError}
            onClick={() => submit(true)}
            className={`${btn} ${theme.primary}`}
          >
            {busy && <Spinner size={14} />} {live ? "Save changes" : "Publish"}
          </button>
        </div>
      </Panel>

      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className={`text-[13px] font-semibold ${theme.text}`}>Items to show</h2>
        <div className="flex items-baseline gap-4 text-[12px]">
          <span className={full ? "text-warn" : theme.subtext}>{picks.length} picked{full ? `, the most a page can hold` : ""}</span>
          {picks.length > 0 && (
            <button type="button" onClick={() => setChosen(new Set())} className={`${theme.subtext} ${theme.textHover}`}>Clear</button>
          )}
        </div>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: CARD_COLUMNS }}>
        {held.map((item) => {
          const id = String(item.id);
          const picked = chosen.has(id);
          return (
            <ShowcaseCard key={id} theme={theme} item={item} picked={picked} onToggle={() => (picked || !full) && toggle(id)} />
          );
        })}
      </div>
    </>
  );
}

export default function CollectionPage({ theme, items, itemsLoading, prices, user, onLogin }) {
  const { collection, loadError, save } = useCollection(!!user);
  const held = useMemo(() => heldByValue(items, prices), [items, prices]);
  const suggested = toCollectionName(user?.personaName).replace(/-$/, "");

  let body;
  if (!user) {
    body = (
      <Panel theme={theme} bodyClassName="px-6 py-10 items-center text-center">
        <p className={`text-[14px] ${theme.text}`}>Sign in to share your collection</p>
        <p className={`mt-1 mb-4 text-[13px] ${theme.subtext}`}>The page shows items from your saved portfolio.</p>
        <button type="button" onClick={onLogin} className={`${btn} ${theme.primary}`}><LogIn size={14} /> Sign in with Steam</button>
      </Panel>
    );
  } else if (loadError) {
    body = (
      <p className="flex items-center gap-1.5 text-[13px] text-loss" role="alert">
        <AlertTriangle size={14} /> Your collection couldn't be loaded: {loadError}
      </p>
    );
  } else if (collection === undefined || itemsLoading) {
    body = <div role="status" aria-label="Loading" className={`py-20 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>;
  } else if (!held.length && !collection?.enabled) {
    body = <EmptyState theme={theme} icon={PackageOpen} title="Nothing to show yet" text="Items you hold in Portfolio can be picked here." />;
  } else {
    body = <Editor theme={theme} held={held} saved={collection} suggestedName={collectionNameError(suggested) ? "" : suggested} save={save} />;
  }

  return (
    <Page>
      <PageHeader theme={theme} title="Public collection" hint="A page of your own with the skins you want to show, to link on Steam, Discord or a forum." />
      {body}
    </Page>
  );
}
