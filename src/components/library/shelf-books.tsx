"use client";

import { useRef, type CSSProperties, type DragEvent } from "react";
import { cn } from "@/lib/utils";

export type ShelfBookVisual = {
  BookID: string;
  Title: string;
  Author: string;
  ShelfID?: string | null;
  CoverPath?: string | null;
  SortOrder?: number;
};

export const BOOK_DRAG_MIME = "application/x-soroush-book";

export type BookDragPayload = {
  bookID: string;
  shelfID: string;
};

type CoverTone = {
  className: string;
  /** Relative luminance of the cover face (0–1). */
  luminance: number;
};

const TONES: CoverTone[] = [
  { className: "tone-a", luminance: 0.18 },
  { className: "tone-b", luminance: 0.12 },
  { className: "tone-c", luminance: 0.42 },
  { className: "tone-d", luminance: 0.22 },
  { className: "tone-e", luminance: 0.55 },
  { className: "tone-f", luminance: 0.28 },
];

function coverTone(title: string): CoverTone {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return TONES[Math.abs(hash) % TONES.length]!;
}

function inkClass(luminance: number) {
  return luminance >= 0.38 ? "ink-dark" : "ink-light";
}

/** Fit title to available glyphs without leaving a dangling mid-word cut when possible. */
function fitTitle(title: string, maxChars: number) {
  const t = title.trim().replace(/\s+/g, " ");
  if (t.length <= maxChars) return t;
  const slice = t.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const base =
    lastSpace >= Math.floor(maxChars * 0.45) ? slice.slice(0, lastSpace) : slice;
  return `${base.trimEnd()}…`;
}

export function parseBookDrag(dataTransfer: DataTransfer): BookDragPayload | null {
  const raw = dataTransfer.getData(BOOK_DRAG_MIME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as BookDragPayload;
    if (!parsed?.bookID || !parsed?.shelfID) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function ShelfBooks({
  books,
  shelfID,
  onSelectBook,
  onReorder,
  disabled = false,
}: {
  books: ShelfBookVisual[];
  shelfID: string;
  onSelectBook?: (bookID: string) => void;
  onReorder?: (payload: {
    bookID: string;
    fromShelfID: string;
    toShelfID: string;
    toIndex: number;
  }) => void;
  disabled?: boolean;
}) {
  const didDragRef = useRef(false);

  if (books.length === 0) {
    return <div className="shelf-books shelf-books--empty" aria-hidden />;
  }

  const dense = books.length > 4;

  function startDrag(e: DragEvent, bookID: string) {
    if (disabled || !onReorder) {
      e.preventDefault();
      return;
    }
    didDragRef.current = true;
    const payload: BookDragPayload = { bookID, shelfID };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(BOOK_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.setData("text/plain", bookID);
  }

  function dropOnIndex(e: DragEvent, toIndex: number) {
    e.preventDefault();
    e.stopPropagation();
    if (!onReorder || disabled) return;
    const payload = parseBookDrag(e.dataTransfer);
    if (!payload) return;
    onReorder({
      bookID: payload.bookID,
      fromShelfID: payload.shelfID,
      toShelfID: shelfID,
      toIndex,
    });
  }

  return (
    <ul
      className={cn(
        "shelf-books",
        dense ? "shelf-books--dense" : "shelf-books--covers",
      )}
    >
      {books.map((book, index) => {
        const tone = coverTone(book.Title);
        const label = `${book.Title}${book.Author ? ` — ${book.Author}` : ""}`;
        const coverUrl = book.CoverPath
          ? `/api/covers/${book.CoverPath}`
          : null;
        return (
          <li
            key={book.BookID}
            className="shelf-book-item"
            onDragOver={(e) => {
              if (!onReorder || disabled) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "move";
            }}
            onDrop={(e) => dropOnIndex(e, index)}
          >
            <button
              type="button"
              className={cn(
                "shelf-book",
                dense ? "shelf-book--spine" : "shelf-book--cover",
                !coverUrl && tone.className,
                !coverUrl && inkClass(tone.luminance),
                coverUrl && "has-photo",
                coverUrl && "ink-light",
                onSelectBook && "is-interactive",
                onReorder && !disabled && "is-draggable",
              )}
              title={label}
              aria-label={label}
              draggable={!!onReorder && !disabled}
              onDragStart={(e) => startDrag(e, book.BookID)}
              onDragEnd={() => {
                window.setTimeout(() => {
                  didDragRef.current = false;
                }, 0);
              }}
              onClick={() => {
                if (didDragRef.current) return;
                onSelectBook?.(book.BookID);
              }}
              style={
                coverUrl
                  ? ({
                      ["--shelf-cover"]: `url("${coverUrl}")`,
                    } as CSSProperties)
                  : undefined
              }
            >
              {coverUrl && !dense ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="shelf-book__photo"
                  src={coverUrl}
                  alt=""
                  draggable={false}
                />
              ) : null}
              {dense ? (
                <span className="shelf-book__spine-title" lang="fa">
                  {fitTitle(book.Title, 32)}
                </span>
              ) : (
                <span className="shelf-book__cover-title" lang="fa">
                  {fitTitle(book.Title, 20)}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
