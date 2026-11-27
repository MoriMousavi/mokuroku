"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookDetailSheet } from "@/components/library/book-detail-sheet";
import { OPEN_BOOK_EVENT } from "@/components/library/book-links";
import { getMessages } from "@/lib/i18n";

const messages = getMessages("fa");

/** Opens the book sheet from any page (search results, study notes, people…). */
export function GlobalBookSheet() {
  const router = useRouter();
  const [bookID, setBookID] = useState<string | null>(null);

  useEffect(() => {
    function onOpen(e: Event) {
      const id = (e as CustomEvent<{ bookID?: string }>).detail?.bookID;
      if (id) setBookID(id);
    }
    window.addEventListener(OPEN_BOOK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_BOOK_EVENT, onOpen);
  }, []);

  if (!bookID) return null;
  return (
    <BookDetailSheet
      key={bookID}
      bookID={bookID}
      schemes={[]}
      activeSchemeID=""
      activeLibraryID=""
      initialShelves={[]}
      ownerLibraries={[]}
      messages={messages}
      onClose={() => {
        setBookID(null);
        router.refresh();
      }}
      onBookChanged={() => router.refresh()}
    />
  );
}
