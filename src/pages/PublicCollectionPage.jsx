// Somebody's public collection at /u/{name}: the skins they picked, for anyone
// with the link. Outside the app (index.js), so it loads no portfolio and needs
// no sign-in. The answer holds no prices, dates or Steam ID (api/_lib/collection.js).
import React, { useCallback, useEffect, useState } from "react";
import { ImageOff, WifiOff } from "lucide-react";
import Logo from "../components/Logo";
import ShowcaseCard from "../components/ShowcaseCard";
import { EmptyState, Spinner } from "../components/feedback";

function useCollectionPage(name) {
  const [state, setState] = useState({ status: "loading" });
  const load = useCallback(() => {
    setState({ status: "loading" });
    fetch(`/api/items?publicCollection=${encodeURIComponent(name)}`)
      .then(async (r) => {
        if (r.status === 404) return { status: "missing" };
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return { status: "ready", page: await r.json() };
      })
      .catch(() => ({ status: "error" }))
      .then(setState);
  }, [name]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

const button = (theme) => `press inline-flex items-center h-9 px-4 rounded-lg text-[13px] font-medium ${theme.soft}`;

export default function PublicCollectionPage({ theme, name }) {
  const { status, page, reload } = useCollectionPage(name);
  const title = page?.owner?.name || name;

  useEffect(() => { document.title = page ? `${title}'s CS2 collection · SkinROI` : "SkinROI"; }, [page, title]);

  return (
    <div className={`min-h-[100dvh] flex flex-col ${theme.bg} ${theme.text}`}>
      <header className={`px-4 md:px-8 h-14 shrink-0 flex items-center justify-between border-b ${theme.panelBorder}`}>
        <a href="/" className="flex items-center" aria-label="SkinROI home"><Logo theme={theme} size={24} /></a>
        <a href="/" className={`text-[13px] ${theme.subtext} ${theme.textHover}`}>Track your own skins</a>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 md:px-8 py-8 md:py-10">
        {status === "loading" && (
          <div role="status" aria-label="Loading" className={`py-24 flex justify-center ${theme.subtext}`}><Spinner size={18} /></div>
        )}
        {status === "missing" && (
          <EmptyState
            theme={theme}
            icon={ImageOff}
            title="No collection here"
            text="The link is wrong, or the owner has taken the page down."
            action={<a href="/" className={button(theme)}>Go to SkinROI</a>}
          />
        )}
        {status === "error" && (
          <EmptyState
            theme={theme}
            icon={WifiOff}
            title="The collection couldn't be loaded"
            text="Check your connection and try again."
            action={<button type="button" onClick={reload} className={button(theme)}>Try again</button>}
          />
        )}
        {status === "ready" && (
          <div className="fade-in">
            <div className="flex items-center gap-4 mb-6 md:mb-8">
              {page.owner?.avatarUrl && <img src={page.owner.avatarUrl} alt="" className="h-14 w-14 rounded-xl shrink-0" />}
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight truncate">{title}</h1>
                <p className={`mt-0.5 text-[13px] ${theme.subtext}`}>
                  {page.items.length} {page.items.length === 1 ? "skin" : "skins"} in the collection
                </p>
              </div>
            </div>
            {page.items.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                {page.items.map((item, i) => <ShowcaseCard key={i} theme={theme} item={item} />)}
              </div>
            ) : (
              <EmptyState theme={theme} icon={ImageOff} title="Nothing on show right now" />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
