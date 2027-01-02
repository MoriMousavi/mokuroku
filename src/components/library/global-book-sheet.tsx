"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  OPEN_BOOK_EVENT,
  type OpenBookDetail,
} from "@/components/library/book-links";
import { messages } from "@/lib/i18n/generated/global-book-sheet";
import { NAV_REFRESH_EVENT } from "@/lib/nav-events";

const BookDetailSheet = dynamic(
  () =>
    import("@/components/library/book-detail-sheet").then((m) => ({
      default: m.BookDetailSheet,
    })),
  { ssr: false },
);

/** Opens the book sheet from any page (search results, study notes, people…). */
export function GlobalBookSheet() {
  const router = useRouter();
  const [open, setOpen] = useState<OpenBookDetail | null>(null);

  useEffect(() => {
    function onOpen(e: Event) {
      const detail = (e as CustomEvent<OpenBookDetail>).detail;
      if (detail?.bookID) setOpen(detail);
    }
    window.addEventListener(OPEN_BOOK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_BOOK_EVENT, onOpen);
  }, []);

  if (!open) return null;
  return (
    <BookDetailSheet
      key={`${open.bookID}:${open.focus ?? ""}:${open.edit ? "e" : "v"}`}
      bookID={open.bookID}
      schemes={[]}
      activeSchemeID=""
      activeLibraryID=""
      initialShelves={[]}
      ownerLibraries={[]}
      messages={messages}
      initialEdit={Boolean(open.edit)}
      initialFocus={open.focus}
      onClose={() => {
        setOpen(null);
        router.refresh();
      }}
      onBookChanged={() => {
        window.dispatchEvent(new Event(NAV_REFRESH_EVENT));
        router.refresh();
      }}
      onDeleted={() => {
        window.dispatchEvent(new Event(NAV_REFRESH_EVENT));
        router.refresh();
      }}
    />
  );
}
