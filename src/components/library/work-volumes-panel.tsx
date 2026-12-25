"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openBook } from "@/components/library/book-links";
import type { Messages } from "@/lib/i18n";

type VolumeRow = {
  BookID: string;
  VolumeNumber: string;
  Title: string;
};

type SearchHit = {
  BookID: string;
  Title: string;
  Author: string;
};

export function WorkVolumesPanel({
  bookID,
  libraryID,
  volumeNumber,
  totalVolumes,
  disabled,
  messages,
  onCompleted,
}: {
  bookID: string;
  libraryID: string;
  volumeNumber: string;
  totalVolumes: string;
  disabled?: boolean;
  messages: Messages;
  onCompleted?: () => void;
}) {
  const [volumes, setVolumes] = useState<VolumeRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<{ q: string; hits: SearchHit[] } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/books/${encodeURIComponent(bookID)}/volumes`)
      .then((res) => res.json())
      .then((data: { volumes?: VolumeRow[] }) => {
        if (!cancelled) setVolumes(data.volumes ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [bookID]);

  useEffect(() => {
    const q = query.trim();
    if (!q || !libraryID) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        q,
        libraryId: libraryID,
        limit: "8",
      });
      void fetch(`/api/search?${params.toString()}`)
        .then((res) => res.json())
        .then((data: { results?: SearchHit[] }) => {
          if (cancelled) return;
          const taken = new Set(volumes.map((volume) => volume.BookID));
          setSearch({
            q,
            hits: (data.results ?? []).filter((hit) => !taken.has(hit.BookID)),
          });
        })
        .catch(() => {
          if (!cancelled) setSearch({ q, hits: [] });
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, libraryID, volumes]);

  async function complete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/books/${encodeURIComponent(bookID)}/volumes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ totalVolumes }),
        },
      );
      const data = (await res.json()) as {
        volumes?: VolumeRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(messages.bookSaveError);
        return;
      }
      setVolumes(data.volumes ?? []);
      onCompleted?.();
    } catch {
      setError(messages.bookSaveError);
    } finally {
      setBusy(false);
    }
  }

  async function attach(attachBookID: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/books/${encodeURIComponent(bookID)}/volumes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attachBookID,
            currentVolumeNumber: volumeNumber,
            totalVolumes,
          }),
        },
      );
      const data = (await res.json()) as {
        volumes?: VolumeRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(messages.bookSaveError);
        return;
      }
      setVolumes(data.volumes ?? []);
      setQuery("");
      setSearch(null);
      onCompleted?.();
    } catch {
      setError(messages.bookSaveError);
    } finally {
      setBusy(false);
    }
  }

  const q = query.trim();
  const searched = search?.q === q;
  const hits = searched ? search.hits : [];
  const total = Number(String(totalVolumes).replace(/[^\d]/g, ""));
  const canComplete =
    Number.isFinite(total) && total >= 2 && volumes.length < total;

  return (
    <div className="add-book__field add-book__field--wide">
      <p className="add-book__section-hint">{messages.bookVolumesTitle}</p>
      {volumes.length > 0 ? (
        <div className="book-volumes">
          {volumes.map((volume) => (
            <button
              key={volume.BookID}
              type="button"
              className={
                volume.BookID === bookID
                  ? "book-volumes__item is-current"
                  : "book-volumes__item"
              }
              disabled={disabled || volume.BookID === bookID}
              onClick={() => openBook(volume.BookID, { edit: true })}
            >
              {volume.VolumeNumber
                ? `${messages.bookVolumeNumber} ${volume.VolumeNumber}`
                : volume.Title}
            </button>
          ))}
        </div>
      ) : null}
      <div className="book-volumes-pick">
        <p className="book-lang__hint">{messages.bookPickVolume}</p>
        <Input
          value={query}
          disabled={disabled || busy}
          placeholder={messages.bookPickVolumePlaceholder}
          aria-label={messages.bookPickVolume}
          onChange={(e) => setQuery(e.target.value)}
        />
        {q && searched && hits.length === 0 ? (
          <p className="book-lang__hint">{messages.bookPickVolumeEmpty}</p>
        ) : null}
        {hits.length > 0 ? (
          <ul className="book-volumes-pick__results">
            {hits.map((hit) => (
              <li key={hit.BookID}>
                <span>
                  {hit.Title}
                  {hit.Author ? ` — ${hit.Author}` : ""}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled || busy}
                  onClick={() => void attach(hit.BookID)}
                >
                  {messages.bookPickVolumeAction}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {canComplete ? (
        <>
          <p className="book-lang__hint">{messages.bookCompleteVolumesHint}</p>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy}
            onClick={() => void complete()}
          >
            {messages.bookCompleteVolumes}
          </Button>
        </>
      ) : null}
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}
    </div>
  );
}
