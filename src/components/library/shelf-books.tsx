"use client";

import { useRef, type CSSProperties, type DragEvent } from "react";
import { FitText } from "@/components/ui/fit-text";
import {
  coverInkClass,
  coverInkStyle,
  getCoverColor,
  hashCoverTone,
} from "@/lib/catalogs/cover-colors";
import { armTouchDrag, insertionIndex, useCoarsePointer } from "@/lib/touch-drag";
import { cn } from "@/lib/utils";

export type ShelfBookVisual = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher?: string;
  ShelfID?: string | null;
  CoverPath?: string | null;
  CoverColor?: string | null;
  UserRating?: number | null;
  MasterpieceTier?: string | null;
  PublisherPhotoPath?: string | null;
  SortOrder?: number;
};

export const BOOK_DRAG_MIME = "application/x-mokuroku-book";
const BOOK_DRAG_PREFIX = "mokuroku-book:";

export type BookDragPayload = {
  bookID: string;
  shelfID: string;
};

export function parseBookDrag(dataTransfer: DataTransfer): BookDragPayload | null {
  const typed = dataTransfer.getData(BOOK_DRAG_MIME);
  const plain = dataTransfer.getData("text/plain");
  const raw =
    typed ||
    (plain.startsWith(BOOK_DRAG_PREFIX)
      ? plain.slice(BOOK_DRAG_PREFIX.length)
      : "");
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
  const dragFromIndex = useRef<number | null>(null);
  const coarse = useCoarsePointer();

  if (books.length === 0) {
    return (
      <div
        className="shelf-books shelf-books--empty"
        data-shelf-drop={shelfID}
        onDragOver={(e) => {
          if (!onReorder || disabled) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!onReorder || disabled) return;
          const payload = parseBookDrag(e.dataTransfer);
          if (!payload) return;
          onReorder({
            bookID: payload.bookID,
            fromShelfID: payload.shelfID,
            toShelfID: shelfID,
            toIndex: 0,
          });
        }}
      />
    );
  }

  const dense = books.length > 4;

  function startDrag(e: DragEvent, bookID: string, index: number) {
    if (disabled || !onReorder) {
      e.preventDefault();
      return;
    }
    didDragRef.current = true;
    dragFromIndex.current = index;
    const payload: BookDragPayload = { bookID, shelfID };
    const serialized = JSON.stringify(payload);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(BOOK_DRAG_MIME, serialized);
    e.dataTransfer.setData("text/plain", `${BOOK_DRAG_PREFIX}${serialized}`);
  }

  function touchStart(
    e: React.PointerEvent<HTMLElement>,
    bookID: string,
  ) {
    if (!coarse || disabled || !onReorder) return;
    armTouchDrag(e, {
      delay: 380,
      hoverSelector: "[data-book-item], [data-shelf-board]",
      onEnd: () => {
        didDragRef.current = true;
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 400);
      },
      onDrop: (target, x) => {
        const item = target?.closest<HTMLElement>("[data-book-item]");
        if (item?.dataset.shelfId) {
          onReorder({
            bookID,
            fromShelfID: shelfID,
            toShelfID: item.dataset.shelfId,
            toIndex: insertionIndex(item, Number(item.dataset.index ?? 0), x),
          });
          return;
        }
        const board = target?.closest<HTMLElement>("[data-shelf-board]");
        const dropShelf =
          board?.dataset.shelfBoard ??
          target?.closest<HTMLElement>("[data-shelf-drop]")?.dataset.shelfDrop;
        if (dropShelf) {
          onReorder({
            bookID,
            fromShelfID: shelfID,
            toShelfID: dropShelf,
            toIndex: 1_000_000,
          });
        }
      },
    });
  }

  function dropOnIndex(e: DragEvent, index: number) {
    e.preventDefault();
    e.stopPropagation();
    if (!onReorder || disabled) return;
    const payload = parseBookDrag(e.dataTransfer);
    if (!payload) return;
    onReorder({
      bookID: payload.bookID,
      fromShelfID: payload.shelfID,
      toShelfID: shelfID,
      toIndex: insertionIndex(e.currentTarget as HTMLElement, index, e.clientX),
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
        const palette = getCoverColor(book.CoverColor);
        const tone = palette
          ? { className: `cover-swatch-${palette.id}`, luminance: palette.luminance }
          : hashCoverTone(book.Title);
        const label = `${book.Title}${book.Author ? ` — ${book.Author}` : ""}`;
        const coverUrl = book.CoverPath
          ? `/api/covers/${book.CoverPath}`
          : null;
        const showTitle = dense || !coverUrl;
        const inkLuminance = coverUrl ? 0.12 : tone.luminance;
        return (
          <li
            key={book.BookID}
            className={cn(
              "shelf-book-item",
              onReorder && !disabled && "is-draggable",
            )}
            data-book-item
            data-shelf-id={shelfID}
            data-index={index}
            draggable={!coarse && !!onReorder && !disabled}
            onPointerDown={(e) => touchStart(e, book.BookID)}
            onContextMenu={(e) => {
              if (coarse) e.preventDefault();
            }}
            onDragStart={(e) => startDrag(e, book.BookID, index)}
            onDragEnd={() => {
              dragFromIndex.current = null;
              window.setTimeout(() => {
                didDragRef.current = false;
              }, 0);
            }}
            onDragOver={(e) => {
              if (!onReorder || disabled) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "move";
            }}
            onDrop={(e) => dropOnIndex(e, index)}
          >
            <div
              role="button"
              tabIndex={0}
              className={cn(
                "shelf-book",
                dense ? "shelf-book--spine" : "shelf-book--cover",
                !coverUrl && tone.className,
                coverInkClass(inkLuminance),
                coverUrl && "has-photo",
                onSelectBook && "is-interactive",
              )}
              title={label}
              aria-label={label}
              onClick={() => {
                if (didDragRef.current) return;
                onSelectBook?.(book.BookID);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                if (didDragRef.current) return;
                onSelectBook?.(book.BookID);
              }}
              style={
                {
                  ...(coverUrl
                    ? { ["--shelf-cover"]: `url("${coverUrl}")` }
                    : palette
                      ? { backgroundColor: palette.hex }
                      : {}),
                  ...coverInkStyle(inkLuminance),
                } as CSSProperties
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
              {book.PublisherPhotoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="shelf-book__publisher-logo"
                  src={`/api/covers/${book.PublisherPhotoPath}`}
                  alt=""
                  draggable={false}
                />
              ) : null}
              {showTitle ? (
                dense ? (
                  <FitText
                    className="shelf-book__spine-title"
                    text={book.Title.trim()}
                    minPx={5}
                  />
                ) : (
                  <FitText
                    className="shelf-book__cover-title"
                    text={book.Title.trim()}
                    minPx={5}
                  />
                )
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
