// Item name field on the Add page: one plain text input with a result list
// under it. The ranking lives in utils/itemSearch.js (words in any order,
// short forms like "ak redline ft", "st", "kara dop p2"). The field is fully
// controlled by `value`, so whatever the user types is what gets saved, and a
// picked result just replaces the text with the full market name.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import PasteButton from "./PasteButton";
import { loadItems } from "../utils/itemImages";
import { buildSearchIndex, searchItems, thumbUrl } from "../utils/itemSearch";

// Built once per session, shared by every mount.
let _index = null;
let _indexPromise = null;
function loadIndex() {
  if (_index) return Promise.resolve(_index);
  if (!_indexPromise) {
    _indexPromise = loadItems().then((data) => {
      if (!data) { _indexPromise = null; throw new Error("Couldn't load the item list"); }
      _index = buildSearchIndex(data);
      return _index;
    });
  }
  return _indexPromise;
}

const STATTRAK = "StatTrak™ ";
const SOUVENIR = "Souvenir ";

// "★ StatTrak™ Karambit | Fade (Factory New)" → title "★ Karambit | Fade",
// tags ["StatTrak™"], wear "Factory New".
function splitName(entry) {
  let title = entry.base;
  const tags = [];
  if (title.includes(STATTRAK)) { title = title.replace(STATTRAK, ""); tags.push("StatTrak™"); }
  if (title.startsWith(SOUVENIR)) { title = title.slice(SOUVENIR.length); tags.push("Souvenir"); }
  return { title, tags, wear: entry.exterior };
}

function ResultThumb({ url }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <div className="w-10 h-8 shrink-0" />;
  return <img src={thumbUrl(url)} alt="" loading="lazy" onError={() => setFailed(true)} className="w-10 h-8 object-contain shrink-0" />;
}

export default function ItemAutoComplete({ value, onChange, placeholder, theme }) {
  const [index, setIndex] = useState(_index);
  const [loadError, setLoadError] = useState(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (_index) return undefined;
    let cancelled = false;
    loadIndex()
      .then((idx) => { if (!cancelled) setIndex(idx); })
      .catch((err) => { if (!cancelled) setLoadError(err.message); });
    return () => { cancelled = true; };
  }, []);

  const query = value || "";
  const results = useMemo(() => (open && index ? searchItems(index, query) : []), [open, index, query]);
  // A name that is already exactly an item needs no list.
  const exact = results.length > 0 && results[0].name === query;
  const showList = open && query.trim() !== "" && index && !exact;

  // Back to the top result whenever the query changes.
  useEffect(() => { setActive(0); }, [query]);

  // Keep the highlighted row in view while moving with the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  useEffect(() => {
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const pick = (entry) => {
    onChange(entry.name);
    setOpen(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!showList) { setOpen(true); return; }
      const n = results.length;
      if (!n) return;
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n));
      return;
    }
    // Enter picks the highlighted result instead of submitting the form.
    if (e.key === "Enter" && showList && results[active]) {
      e.preventDefault();
      pick(results[active]);
    }
  };

  const clear = () => {
    onChange("");
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={wrapRef} className="relative">
      <div className={`field flex items-center h-9 rounded-lg border ${theme.input}`}>
        <Search size={14} className={`ml-3 shrink-0 ${theme.subtext}`} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={!!showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={!index && !loadError ? "Loading items…" : placeholder}
          autoComplete="off"
          spellCheck={false}
          className={`flex-1 min-w-0 h-full bg-transparent pl-2 pr-16 text-sm ${theme.text} placeholder:text-zinc-500 focus:outline-none`}
        />
      </div>
      {query && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear"
          className={`absolute right-9 top-1/2 -translate-y-1/2 p-1.5 rounded-md ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
        >
          <X size={13} />
        </button>
      )}
      <PasteButton onPaste={(text) => { onChange(text); setOpen(true); inputRef.current?.focus(); }} />

      {showList && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          className={`absolute z-50 left-0 right-0 mt-1 rounded-lg border shadow-xl max-h-80 overflow-y-auto py-1 ${theme.card} ${theme.cardBorder}`}
        >
          {results.length === 0 ? (
            <p className={`px-3 py-2.5 text-xs ${theme.subtext}`}>
              No item matches. You can still add it with the name as typed.
            </p>
          ) : results.map((r, i) => {
            const { title, tags, wear } = splitName(r);
            return (
              <div
                key={r.name}
                id={`${listId}-${i}`}
                data-idx={i}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); pick(r); }}
                onMouseMove={() => { if (i !== active) setActive(i); }}
                className={`flex items-center gap-2.5 px-2 py-1.5 mx-1 rounded-md cursor-pointer ${i === active ? theme.navActive : theme.textSecondary}`}
              >
                <ResultThumb url={r.image} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium truncate">{title}</div>
                  {(tags.length > 0 || wear) && (
                    <div className={`text-[11px] truncate ${theme.subtext}`}>
                      {[...tags, wear].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loadError && (
        <p className={`mt-1.5 text-[11px] ${theme.subtext}`}>
          Couldn't load the item list ({loadError}). You can still type the name.
        </p>
      )}
    </div>
  );
}
