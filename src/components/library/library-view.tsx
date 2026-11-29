"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { BookDetailView } from "@/components/library/book-detail-sheet";
import { LibraryHeader } from "@/components/library/library-header";
import {
  SchemePanel,
  type SchemePanelScheme,
  type SchemePanelShelf,
} from "@/components/library/scheme-panel";
import type { ShelfBookVisual } from "@/components/library/shelf-books";
import type { Messages } from "@/lib/i18n";
import { NAV_REFRESH_EVENT } from "@/lib/nav-events";
import { workIdentityKey } from "@/lib/work-identity";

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
  const [selectedBookID, setSelectedBookID] = useState<string | null>(null);

  useEffect(() => {
    const openBook = searchParams.get("openBook");
    if (openBook) setSelectedBookID(openBook);
  }, [searchParams]);

  const booksByShelf = useMemo(() => {
    const map: Record<string, ShelfBookVisual[]> = {};
    for (const book of books) {
      if (!book.ShelfID) continue;
      if (!map[book.ShelfID]) map[book.ShelfID] = [];
      map[book.ShelfID]!.push(book);
    }
    return map;
  }, [books]);

  async function selectScheme(schemeID: string) {
    if (schemeID === activeSchemeID) return;
    setActiveSchemeID(schemeID);
    if (shelvesCache[schemeID]) {
      setShelves(shelvesCache[schemeID]!);
      return;
    }
    const res = await fetch(`/api/schemes/${schemeID}/shelves`);
    const data = (await res.json()) as { shelves?: SchemePanelShelf[] };
    if (res.ok && data.shelves) {
      setShelvesCache((prev) => ({ ...prev, [schemeID]: data.shelves! }));
      setShelves(data.shelves);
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
    setShelves(empty);
    setShelvesCache((prev) => ({ ...prev, [scheme.ShelfSchemeID]: empty }));
    void (async () => {
      const res = await fetch(`/api/schemes/${scheme.ShelfSchemeID}/shelves`);
      const data = (await res.json()) as { shelves?: SchemePanelShelf[] };
      if (res.ok && data.shelves) {
        setShelvesCache((prev) => ({
          ...prev,
          [scheme.ShelfSchemeID]: data.shelves!,
        }));
        setShelves(data.shelves);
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
    window.dispatchEvent(new Event(NAV_REFRESH_EVENT));
  }

  function onBooksChange(nextByShelf: Record<string, ShelfBookVisual[]>) {
    setBooks((prev) => {
      const shelvedIds = new Set(
        Object.values(nextByShelf)
          .flat()
          .map((b) => b.BookID),
      );
      const unshelved = prev.filter((b) => !shelvedIds.has(b.BookID));
      const shelved = Object.entries(nextByShelf).flatMap(([shelfID, list]) =>
        list.map((b, index) => ({
          ...b,
          ShelfID: shelfID,
          SortOrder: index,
        })),
      );
      return [...shelved, ...unshelved];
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
          new Set(
            books.map((b) =>
              workIdentityKey({ title: b.Title, author: b.Author }),
            ),
          ).size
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
      />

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
        />
      ) : null}
    </div>
  );
}
