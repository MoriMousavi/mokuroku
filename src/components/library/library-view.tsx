"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { BookDetailView } from "@/components/library/book-detail-sheet";
import { LibraryHeader } from "@/components/library/library-header";
import { ListLoading } from "@/components/ui/list-loading";
import {
  SchemePanel,
  type SchemePanelScheme,
  type SchemePanelShelf,
} from "@/components/library/scheme-panel";
import type { ShelfBookVisual } from "@/components/library/shelf-books";
import { CheckFilter } from "@/components/ui/check-filter";
import { Input } from "@/components/ui/input";
import { compareHonorThenRating, normalizeHonorTier } from "@/lib/honor-tier";
import type { Messages } from "@/lib/i18n";
import { NAV_REFRESH_EVENT } from "@/lib/nav-events";
import { shuffle } from "@/lib/shuffle";
const BookDetailSheet = dynamic(
  () =>
    import("@/components/library/book-detail-sheet").then((m) => ({
      default: m.BookDetailSheet,
    })),
  { ssr: false },
);

export function LibraryView({
  libraryID,
  name,
  accessLevel,
  isDefault = false,
  schemes: initialSchemes,
  activeSchemeID: initialSchemeID,
  shelves: initialShelves,
  books: initialBooks,
  libraryBookCount,
  ownerLibraries = [],
  messages,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault?: boolean;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  shelves: SchemePanelShelf[];
  books: ShelfBookVisual[];
  /** Shelved books only (excludes queue-only) — matches nav drawer. */
  libraryBookCount?: number;
  ownerLibraries?: { LibraryID: string; Name: string }[];
  messages: Messages;
}) {
  const searchParams = useSearchParams();
  const [schemes, setSchemes] = useState(initialSchemes);
  const [activeSchemeID, setActiveSchemeID] = useState(initialSchemeID);
  const [shelves, setShelves] = useState(initialShelves);
  const [shelvesCache, setShelvesCache] = useState<
    Record<string, SchemePanelShelf[]>
  >(() => ({ [initialSchemeID]: initialShelves }));
  const [books, setBooks] = useState(initialBooks);
  const [booksCache, setBooksCache] = useState<
    Record<string, ShelfBookVisual[]>
  >(() => ({ [initialSchemeID]: initialBooks }));
  const [selectedBookID, setSelectedBookID] = useState<string | null>(null);
  const [bookQuery, setBookQuery] = useState("");
  const [bookTiers, setBookTiers] = useState<string[]>([]);
  const [bookRatingAbove, setBookRatingAbove] = useState("");
  // Default to shelf SortOrder so list↔spine match and DnD persists correctly.
  // Random/title/author sorts must not drive reorder (would scramble SortOrder).
  const [bookSort, setBookSort] = useState<
    "random" | "shelf" | "title" | "author" | "rating"
  >("shelf");
  const [shelvesLoading, setShelvesLoading] = useState(false);
  const schemeRequest = useRef(0);

  useEffect(() => {
    const openBook = searchParams.get("openBook");
    if (openBook) setSelectedBookID(openBook);
  }, [searchParams]);

  const orderedBooks = useMemo(() => {
    const q = bookQuery.trim().toLocaleLowerCase("fa");
    const min = bookRatingAbove === "" ? null : Number(bookRatingAbove);
    let next = books.filter((book) => {
      if (q) {
        const blob = `${book.Title} ${book.Author}`.toLocaleLowerCase("fa");
        if (!blob.includes(q)) return false;
      }
      const tier = normalizeHonorTier(book.MasterpieceTier);
      if (bookTiers.length > 0 && !bookTiers.includes(tier)) return false;
      if (min != null && !((book.UserRating ?? -1) > min)) return false;
      return true;
    });
    if (bookSort === "random") {
      const byShelf = new Map<string, ShelfBookVisual[]>();
      for (const book of next) {
        const key = book.ShelfID ?? "";
        const list = byShelf.get(key) ?? [];
        list.push(book);
        byShelf.set(key, list);
      }
      next = [...byShelf.values()].flatMap((list) => shuffle(list));
    } else {
      next = [...next].sort((a, b) => {
        if (bookSort === "title") return a.Title.localeCompare(b.Title, "fa");
        if (bookSort === "author") return a.Author.localeCompare(b.Author, "fa");
        if (bookSort === "rating") {
          const byHonor = compareHonorThenRating(
            { tier: a.MasterpieceTier, rating: a.UserRating },
            { tier: b.MasterpieceTier, rating: b.UserRating },
          );
          if (byHonor !== 0) return byHonor;
          return a.Title.localeCompare(b.Title, "fa");
        }
        return (a.SortOrder ?? 0) - (b.SortOrder ?? 0);
      });
    }
    return next;
  }, [books, bookQuery, bookTiers, bookRatingAbove, bookSort]);

  const booksByShelf = useMemo(() => {
    const map: Record<string, ShelfBookVisual[]> = {};
    for (const book of orderedBooks) {
      if (!book.ShelfID) continue;
      if (!map[book.ShelfID]) map[book.ShelfID] = [];
      map[book.ShelfID]!.push(book);
    }
    return map;
  }, [orderedBooks]);

  function applySchemePayload(
    schemeID: string,
    nextShelves: SchemePanelShelf[],
    nextBooks?: ShelfBookVisual[],
  ) {
    setShelvesCache((prev) => ({ ...prev, [schemeID]: nextShelves }));
    setShelves(nextShelves);
    if (nextBooks) {
      setBooksCache((prev) => ({ ...prev, [schemeID]: nextBooks }));
      setBooks(nextBooks);
    } else if (booksCache[schemeID]) {
      setBooks(booksCache[schemeID]!);
    }
  }

  async function selectScheme(schemeID: string) {
    if (schemeID === activeSchemeID) return;
    setActiveSchemeID(schemeID);
    const cachedShelves = shelvesCache[schemeID];
    const cachedBooks = booksCache[schemeID];
    if (cachedShelves && cachedBooks) {
      schemeRequest.current += 1;
      setShelvesLoading(false);
      setShelves(cachedShelves);
      setBooks(cachedBooks);
      return;
    }
    const requestID = ++schemeRequest.current;
    setShelvesLoading(true);
    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`);
      const data = (await res.json()) as {
        shelves?: SchemePanelShelf[];
        books?: ShelfBookVisual[];
      };
      if (requestID !== schemeRequest.current) return;
      if (res.ok && data.shelves) {
        applySchemePayload(schemeID, data.shelves, data.books);
      }
    } finally {
      if (requestID === schemeRequest.current) setShelvesLoading(false);
    }
  }

  function onSchemeCreated(scheme: SchemePanelScheme) {
    setSchemes((prev) => {
      const cleared = scheme.IsDefault
        ? prev.map((s) => ({ ...s, IsDefault: false }))
        : prev;
      return [...cleared, scheme];
    });
    setActiveSchemeID(scheme.ShelfSchemeID);
    const empty: SchemePanelShelf[] = [];
    applySchemePayload(scheme.ShelfSchemeID, empty, []);
    const requestID = ++schemeRequest.current;
    setShelvesLoading(true);
    void (async () => {
      try {
        const res = await fetch(`/api/schemes/${scheme.ShelfSchemeID}/shelves`);
        const data = (await res.json()) as {
          shelves?: SchemePanelShelf[];
          books?: ShelfBookVisual[];
        };
        if (requestID !== schemeRequest.current) return;
        if (res.ok && data.shelves) {
          applySchemePayload(
            scheme.ShelfSchemeID,
            data.shelves,
            data.books ?? [],
          );
        }
      } finally {
        if (requestID === schemeRequest.current) setShelvesLoading(false);
      }
    })();
  }

  function onBookChanged(book: BookDetailView) {
    setBooks((prev) => {
      // Do not rewrite ShelfID from denormalized book.ShelfID — multi-scheme
      // placements can disagree and briefly spawn a second spine on the shelf.
      const next = prev.map((b) =>
        b.BookID === book.BookID
          ? {
              ...b,
              Title: book.Title,
              Author: book.Author,
              CoverPath: book.CoverPath,
              CoverColor: book.CoverColor,
              UserRating: book.UserRating,
              MasterpieceTier: book.MasterpieceTier,
            }
          : b,
      );
      // Collapse accidental duplicate rows for the same book+shelf.
      const seen = new Set<string>();
      return next.filter((b) => {
        const key = `${b.BookID}:${b.ShelfID ?? ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });
    setBooksCache((cache) => {
      const prev = cache[activeSchemeID] ?? books;
      const next = prev.map((b) =>
        b.BookID === book.BookID
          ? {
              ...b,
              Title: book.Title,
              Author: book.Author,
              CoverPath: book.CoverPath,
              CoverColor: book.CoverColor,
              UserRating: book.UserRating,
              MasterpieceTier: book.MasterpieceTier,
            }
          : b,
      );
      const seen = new Set<string>();
      return {
        ...cache,
        [activeSchemeID]: next.filter((b) => {
          const key = `${b.BookID}:${b.ShelfID ?? ""}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      };
    });
    window.dispatchEvent(new Event(NAV_REFRESH_EVENT));
  }

  function onBooksChange(nextByShelf: Record<string, ShelfBookVisual[]>) {
    const shelvedIds = new Set(
      Object.values(nextByShelf)
        .flat()
        .map((b) => b.BookID),
    );
    const shelved = Object.entries(nextByShelf).flatMap(([shelfID, list]) =>
      list.map((b, index) => ({
        ...b,
        ShelfID: shelfID,
        SortOrder: index,
      })),
    );
    setBooks((prev) => {
      const unshelved = prev.filter((b) => !shelvedIds.has(b.BookID));
      return [...shelved, ...unshelved];
    });
    setBooksCache((cache) => {
      const prev = cache[activeSchemeID] ?? books;
      const unshelved = prev.filter((b) => !shelvedIds.has(b.BookID));
      return {
        ...cache,
        [activeSchemeID]: [...shelved, ...unshelved],
      };
    });
  }

  return (
    <div className="library-stage">
      <LibraryHeader
        key={`${libraryID}:${name}`}
        libraryID={libraryID}
        name={name}
        accessLevel={accessLevel}
        isDefault={isDefault}
        bookCount={
          libraryBookCount ??
          new Set(books.map((b) => b.BookID)).size
        }
        schemes={schemes}
        activeSchemeID={activeSchemeID}
        onSelectScheme={(id) => void selectScheme(id)}
        onSchemeCreated={onSchemeCreated}
        onSchemeUpdated={(scheme) => {
          setSchemes((prev) =>
            prev.map((s) =>
              s.ShelfSchemeID === scheme.ShelfSchemeID ? { ...s, ...scheme } : s,
            ),
          );
        }}
        messages={messages}
      />

      <div className="library-filters">
        <Input
          className="library-filters__search"
          value={bookQuery}
          placeholder={messages.bookFilterQuery}
          aria-label={messages.bookFilterQuery}
          onChange={(e) => setBookQuery(e.target.value)}
        />
        <CheckFilter
          label={messages.bookFilterTiers}
          options={[
            { id: "gold", label: messages.bookHonorGold },
            { id: "silver", label: messages.bookHonorSilver },
            { id: "bronze", label: messages.bookHonorBronze },
          ]}
          selected={bookTiers}
          onChange={setBookTiers}
        />
        <label className="person-sort">
          <span className="sr-only">{messages.personFilterRating}</span>
          <select
            value={bookRatingAbove}
            aria-label={messages.personFilterRating}
            onChange={(e) => setBookRatingAbove(e.target.value)}
          >
            <option value="">{messages.personRatingAny}</option>
            <option value="8">{messages.personRatingAbove8}</option>
          </select>
        </label>
        <label className="person-sort">
          <span className="sr-only">{messages.personSortLabel}</span>
          <select
            value={bookSort}
            aria-label={messages.personSortLabel}
            onChange={(e) =>
              setBookSort(
                e.target.value as
                  | "random"
                  | "shelf"
                  | "title"
                  | "author"
                  | "rating",
              )
            }
          >
            <option value="shelf">{messages.bookSortShelf}</option>
            <option value="rating">{messages.personSortRating}</option>
            <option value="title">{messages.bookSortTitle}</option>
            <option value="author">{messages.bookSortAuthor}</option>
            <option value="random">{messages.personSortRandom}</option>
          </select>
        </label>
      </div>

      {shelvesLoading ? (
        <ListLoading compact label={messages.bookDetailLoading} />
      ) : (
        <SchemePanel
          key={activeSchemeID}
          libraryID={libraryID}
          schemes={schemes}
          activeSchemeID={activeSchemeID}
          initialShelves={shelves}
          booksByShelf={booksByShelf}
          schemeNames={schemes.map((s) => s.Name)}
          messages={messages}
          onSelectBook={setSelectedBookID}
          onBooksChange={onBooksChange}
          bookReorderEnabled={
            bookSort === "shelf" &&
            !bookQuery.trim() &&
            bookTiers.length === 0 &&
            bookRatingAbove === ""
          }
        />
      )}

      {selectedBookID ? (
        <BookDetailSheet
          key={selectedBookID}
          bookID={selectedBookID}
          schemes={schemes}
          activeSchemeID={activeSchemeID}
          initialShelves={shelves.map((s) => ({
            ShelfID: s.ShelfID,
            Name: s.Name,
          }))}
          ownerLibraries={ownerLibraries}
          activeLibraryID={libraryID}
          messages={messages}
          onClose={() => setSelectedBookID(null)}
          onBookChanged={onBookChanged}
          onDeleted={(bookID) => {
            setBooks((prev) => prev.filter((book) => book.BookID !== bookID));
          }}
        />
      ) : null}
    </div>
  );
}
