"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { EntityThumb } from "@/components/ui/entity-thumb";
import { cn } from "@/lib/utils";

type SearchHit = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryID: string;
  LibraryName: string;
  CoverPath?: string | null;
  CoverColor?: string | null;
  MatchOn: "title" | "author" | "both" | "keyword";
};

export function LibrarySearch({
  activeLibraryID,
  labels,
  autoFocus = false,
  initialQuery = "",
}: {
  initialQuery?: string;
  activeLibraryID?: string;
  autoFocus?: boolean;
  labels: {
    placeholder: string;
    allLibraries: string;
    empty: string;
    matchTitle: string;
    matchAuthor: string;
  };
}) {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [allLibraries, setAllLibraries] = useState(!!initialQuery);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<SearchHit[]>([]);
  const trimmed = query.trim();
  const visible = trimmed.length > 0 ? results : [];

  function openBook(hit: SearchHit) {
    setQuery(hit.Title);
    setOpen(false);
    // Home (`/`) hosts the default library; other libraries use `/libraries/:id`.
    const target =
      activeLibraryID && hit.LibraryID === activeLibraryID
        ? `/?openBook=${encodeURIComponent(hit.BookID)}`
        : `/libraries/${encodeURIComponent(hit.LibraryID)}?openBook=${encodeURIComponent(hit.BookID)}`;
    router.push(target);
  }

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  useEffect(() => {
    if (trimmed.length < 1) return;
    if (!allLibraries && !activeLibraryID) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          limit: "12",
        });
        if (allLibraries) params.set("all", "1");
        else if (activeLibraryID) params.set("libraryId", activeLibraryID);

        const res = await fetch(`/api/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          results?: SearchHit[];
        };
        if (res.ok) {
          setResults(data.results ?? []);
          setOpen(true);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setResults([]);
        }
      } finally {
        setBusy(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [trimmed, allLibraries, activeLibraryID]);

  return (
    <div className="lib-search" ref={rootRef}>
      <div className="lib-search__field">
        <Search size={16} strokeWidth={2} aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (trimmed) setOpen(true);
          }}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          aria-autocomplete="list"
          aria-controls={listId}
          autoComplete="off"
        />
      </div>

      <label className="lib-search__all">
        <input
          type="checkbox"
          checked={allLibraries}
          onChange={(e) => setAllLibraries(e.target.checked)}
        />
        <span>{labels.allLibraries}</span>
      </label>

      {open && trimmed.length > 0 ? (
        <div className="lib-search__pop" id={listId} role="listbox">
          {busy && visible.length === 0 ? (
            <p className="lib-search__empty">…</p>
          ) : null}
          {!busy && visible.length === 0 ? (
            <p className="lib-search__empty">{labels.empty}</p>
          ) : null}
          {visible.map((hit) => (
            <button
              key={hit.BookID}
              type="button"
              role="option"
              aria-selected={false}
              className="lib-search__hit"
              onClick={() => openBook(hit)}
            >
              <EntityThumb
                kind="book"
                name={hit.Title}
                path={hit.CoverPath}
                coverColor={hit.CoverColor}
                size="sm"
              />
              <span className="lib-search__text">
              <span className="lib-search__title">{hit.Title}</span>
              <span className="lib-search__meta">
                <span>{hit.Author}</span>
                {allLibraries && hit.LibraryName ? (
                  <span className="lib-search__lib">{hit.LibraryName}</span>
                ) : null}
                <span
                  className={cn(
                    "lib-search__badge",
                    hit.MatchOn === "author" && "is-author",
                  )}
                >
                  {hit.MatchOn === "author"
                    ? labels.matchAuthor
                    : hit.MatchOn === "keyword"
                      ? "کلیدواژه"
                      : labels.matchTitle}
                </span>
              </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
