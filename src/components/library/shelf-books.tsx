"use client";

import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { FitText } from "@/components/ui/fit-text";
import {
  coverInkClass,
  coverInkStyle,
  getCoverColor,
  hashCoverTone,
} from "@/lib/catalogs/cover-colors";
import { toPersianDigits } from "@/lib/persian-digits";
import {
  isMultiVolumeEdition,
  spineHeightRem,
  spineWidthRem,
  truncateSpineTitle,
} from "@/lib/spine-metrics";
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
  PageCount?: number | null;
  TrimSize?: string;
  VolumeNumber?: string;
  TotalVolumes?: string;
  ReadingStatus?: string;
  ReadingProgressPercent?: number;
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

function volumeLabel(book: ShelfBookVisual): string | null {
  if (!isMultiVolumeEdition(book.VolumeNumber, book.TotalVolumes)) return null;
  const vol = (book.VolumeNumber || "").trim() || "1";
  return toPersianDigits(vol);
}

function readingLabel(book: ShelfBookVisual): string {
  const status = book.ReadingStatus || "unread";
  const map: Record<string, string> = {
    unread: "نخوانده",
    reading: "در حال مطالعه",
    read: "خوانده‌شده",
    abandoned: "نیمه‌تمام",
    paused: "متوقف",
  };
  const base = map[status] ?? status;
  const pct = book.ReadingProgressPercent ?? 0;
  if (status === "reading" && pct > 0) {
    return `${base} · ${toPersianDigits(pct)}٪`;
  }
  return base;
}

export function ShelfBooks({
  books,
  shelfID,
  onSelectBook,
  onReorder,
  disabled = false,
  viewMode = "spine",
  orientation = "horizontal",
  /** Free-layout horizontal block: books lie flat / rotated. */
  laidFlat = false,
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
  viewMode?: "spine" | "list";
  orientation?: "horizontal" | "vertical";
  laidFlat?: boolean;
}) {
  const didDragRef = useRef(false);
  const dragFromIndex = useRef<number | null>(null);
  const coarse = useCoarsePointer();
  const [hoverTitle, setHoverTitle] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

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

  const dense = viewMode === "spine" && books.length > 4;
  const verticalBlock = orientation === "vertical" && !laidFlat;
  const showLaidFlat = laidFlat;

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

  function resolveDropIndex(el: HTMLElement, index: number, clientX: number) {
    return insertionIndex(el, index, clientX);
  }

  function dropOnIndex(e: DragEvent, index: number) {
    e.preventDefault();
    e.stopPropagation();
    setDropIndex(null);
    if (!onReorder || disabled) return;
    const payload = parseBookDrag(e.dataTransfer);
    if (!payload) return;
    onReorder({
      bookID: payload.bookID,
      fromShelfID: payload.shelfID,
      toShelfID: shelfID,
      toIndex: resolveDropIndex(
        e.currentTarget as HTMLElement,
        index,
        e.clientX,
      ),
    });
  }

  if (viewMode === "list") {
    return (
      <div className="shelf-list" dir="rtl">
        <ul className="shelf-list__rows">
          {books.map((book, index) => {
            const coverUrl = book.CoverPath
              ? `/api/covers/${book.CoverPath}`
              : null;
            const vol = volumeLabel(book);
            return (
              <li
                key={book.BookID}
                className={cn(
                  "shelf-list__row",
                  onReorder && !disabled && "is-draggable",
                  dropIndex === index && "is-drop-before",
                )}
                data-book-item
                data-shelf-id={shelfID}
                data-index={index}
                draggable={!coarse && !!onReorder && !disabled}
                onPointerDown={(e) => touchStart(e, book.BookID)}
                onDragStart={(e) => startDrag(e, book.BookID, index)}
                onDragEnd={() => {
                  dragFromIndex.current = null;
                  setDropIndex(null);
                  window.setTimeout(() => {
                    didDragRef.current = false;
                  }, 0);
                }}
                onDragOver={(e) => {
                  if (!onReorder || disabled) return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = "move";
                  setDropIndex(
                    resolveDropIndex(
                      e.currentTarget as HTMLElement,
                      index,
                      e.clientX,
                    ),
                  );
                }}
                onDrop={(e) => dropOnIndex(e, index)}
              >
                <button
                  type="button"
                  className="shelf-list__main"
                  onClick={() => {
                    if (didDragRef.current) return;
                    onSelectBook?.(book.BookID);
                  }}
                >
                  <span className="shelf-list__cover">
                    {coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={coverUrl} alt="" draggable={false} />
                    ) : (
                      <span aria-hidden>{book.Title.slice(0, 1)}</span>
                    )}
                  </span>
                  <span className="shelf-list__meta">
                    <span className="shelf-list__title-row">
                      <span className="shelf-list__title" dir="auto">
                        {book.Title}
                      </span>
                      {vol ? (
                        <span className="shelf-volume-badge" title={`جلد ${vol}`}>
                          {vol}
                        </span>
                      ) : null}
                    </span>
                    {book.Author ? (
                      <span className="shelf-list__author" dir="auto">
                        {book.Author}
                      </span>
                    ) : null}
                    <span className="shelf-list__progress">
                      {readingLabel(book)}
                    </span>
                  </span>
                </button>
                <div className="shelf-list__actions">
                  <button
                    type="button"
                    className="scheme-icon-btn"
                    aria-label="مشاهده"
                    onClick={() => onSelectBook?.(book.BookID)}
                  >
                    دیدن
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "shelf-books-wrap",
        verticalBlock && "shelf-books-wrap--vertical",
        showLaidFlat && "shelf-books-wrap--horizontal",
      )}
      onPointerLeave={() => setHoverTitle(null)}
    >
      {hoverTitle ? (
        <div className="shelf-hover-strip" dir="auto" title={hoverTitle}>
          {hoverTitle}
        </div>
      ) : (
        <div className="shelf-hover-strip shelf-hover-strip--empty" aria-hidden />
      )}
      <ul
        className={cn(
          "shelf-books",
          dense ? "shelf-books--dense" : "shelf-books--covers",
          verticalBlock && "shelf-books--vertical-block",
          showLaidFlat && "shelf-books--horizontal-block",
        )}
        dir="rtl"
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
          const width = spineWidthRem(book.PageCount);
          const height = spineHeightRem(book.TrimSize);
          const vol = volumeLabel(book);
          const spineText = dense
            ? truncateSpineTitle(book.Title.trim(), width >= 1.2 ? 22 : 14)
            : book.Title.trim();

          return (
            <li
              key={book.BookID}
              className={cn(
                "shelf-book-item",
                showLaidFlat && "shelf-book-item--horizontal",
                onReorder && !disabled && "is-draggable",
                dropIndex === index && "is-drop-before",
              )}
              data-book-item
              data-shelf-id={shelfID}
              data-index={index}
              draggable={!coarse && !!onReorder && !disabled}
              onPointerDown={(e) => touchStart(e, book.BookID)}
              onPointerEnter={() => setHoverTitle(label)}
              onContextMenu={(e) => {
                if (coarse) e.preventDefault();
              }}
              onDragStart={(e) => startDrag(e, book.BookID, index)}
              onDragEnd={() => {
                dragFromIndex.current = null;
                setDropIndex(null);
                window.setTimeout(() => {
                  didDragRef.current = false;
                }, 0);
              }}
              onDragOver={(e) => {
                if (!onReorder || disabled) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "move";
                setDropIndex(
                  resolveDropIndex(
                    e.currentTarget as HTMLElement,
                    index,
                    e.clientX,
                  ),
                );
              }}
              onDrop={(e) => dropOnIndex(e, index)}
              style={
                {
                  ["--book-spine-w"]: dense ? `${width}rem` : undefined,
                  ["--book-cover-h"]: `${height}rem`,
                } as CSSProperties
              }
            >
              <div
                role="button"
                tabIndex={0}
                className={cn(
                  "shelf-book",
                  dense ? "shelf-book--spine" : "shelf-book--cover",
                  showLaidFlat && "shelf-book--laid-flat",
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
                    ...(dense
                      ? {
                          width: `${width}rem`,
                          minWidth: "0.78rem",
                          maxWidth: "2.4rem",
                          height: `${height}rem`,
                        }
                      : { height: `${height}rem` }),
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
                      text={spineText}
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
                {vol ? (
                  <span className="shelf-volume-badge shelf-volume-badge--on-spine">
                    {vol}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
