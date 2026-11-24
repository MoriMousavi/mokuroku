"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Messages } from "@/lib/i18n";
import { toPersianDigits } from "@/lib/persian-digits";

type PublicBookHit = {
  BookID: string;
  Title: string;
  Author: string;
  Translator: string;
  CoverPath: string | null;
  PlotSummary: string;
  LibraryID: string;
  LibraryName: string;
  OwnerDisplayName: string;
  OwnerReputation: number;
};

type PublicLibraryCard = {
  LibraryID: string;
  Name: string;
  OwnerDisplayName: string;
  OwnerReputation: number;
  BookCount: number;
};

export function ExplorePanel({ messages }: { messages: Messages }) {
  const [query, setQuery] = useState("");
  const [books, setBooks] = useState<PublicBookHit[]>([]);
  const [libraries, setLibraries] = useState<PublicLibraryCard[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadedLibs, setLoadedLibs] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/explore/libraries");
      const data = (await res.json()) as { libraries?: PublicLibraryCard[] };
      if (res.ok) {
        setLibraries(data.libraries ?? []);
        setLoadedLibs(true);
      }
    })();
  }, []);

  async function loadLibraries() {
    if (loadedLibs) return;
    const res = await fetch("/api/explore/libraries");
    const data = (await res.json()) as { libraries?: PublicLibraryCard[] };
    if (res.ok) {
      setLibraries(data.libraries ?? []);
      setLoadedLibs(true);
    }
  }

  async function search() {
    const q = query.trim();
    setBusy(true);
    setSearched(true);
    try {
      await loadLibraries();
      const res = await fetch(
        `/api/explore/search?q=${encodeURIComponent(q)}&limit=24`,
      );
      const data = (await res.json()) as { results?: PublicBookHit[] };
      if (res.ok) setBooks(data.results ?? []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-panel explore-panel">
      <form
        className="explore-search"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={messages.exploreSearchPlaceholder}
          aria-label={messages.exploreSearchPlaceholder}
        />
        <Button type="submit" disabled={busy}>
          {busy ? messages.bookLookingUp : messages.searchOpen}
        </Button>
      </form>

      <section className="explore-section">
        <h2 className="explore-section__title">
          {messages.exploreLibrariesSection}
        </h2>
        {!loadedLibs ? (
          <p className="book-sheet__status">{messages.bookDetailLoading}</p>
        ) : libraries.length === 0 ? (
          <p className="explore-empty">{messages.exploreEmpty}</p>
        ) : (
          <ul className="explore-lib-grid">
            {libraries.map((lib) => (
              <li key={lib.LibraryID}>
                <Link
                  href={`/explore/libraries/${lib.LibraryID}`}
                  className="explore-card explore-card--lib"
                >
                  <p className="explore-card__title">{lib.Name}</p>
                  <p className="explore-card__meta">
                    {lib.OwnerDisplayName} · {messages.exploreOwnerRep}{" "}
                    {toPersianDigits(String(lib.OwnerReputation))}
                  </p>
                  <p className="explore-card__count">
                    {toPersianDigits(String(lib.BookCount))}{" "}
                    {messages.exploreBookCount}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {searched ? (
        <section className="explore-section">
          <h2 className="explore-section__title">
            {messages.exploreBooksSection}
          </h2>
          {books.length === 0 ? (
            <p className="explore-empty">{messages.exploreEmpty}</p>
          ) : (
            <ul className="explore-book-grid">
              {books.map((book) => (
                <li key={book.BookID}>
                  <article className="explore-card explore-card--book">
                    <p className="explore-card__title">{book.Title}</p>
                    {book.Author ? (
                      <p className="explore-card__meta">{book.Author}</p>
                    ) : null}
                    <p className="explore-card__meta explore-card__meta--sub">
                      {book.LibraryName}
                    </p>
                    <Link
                      href={`/explore/libraries/${book.LibraryID}`}
                      className="explore-card__link"
                    >
                      {messages.exploreLibraryLink}
                    </Link>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}