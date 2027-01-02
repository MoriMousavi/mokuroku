"use client";

import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { Eye } from "lucide-react";
import { CoverThumbnailImage, LazyShelfCover } from "@/components/ui/cover-thumbnail";
import { AuthorLinks } from "@/components/library/book-links";
import { HonorMark, honorMarkLabel } from "@/components/marks/prize-marks";
import { RatingBadge } from "@/components/ui/rating-badge";
import type { Messages } from "@/lib/i18n";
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
import { armTouchDrag, useCoarsePointer } from "@/lib/touch-drag";
import { normalizeHonorTier } from "@/lib/honor-tier";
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

/**
 * List reorder uses explicit row indices only (insert-before / end slot).
 * Spine view never starts or accepts pointer reorder — display-only by SortOrder.
 */
export function ShelfBooks({
  books,
  shelfID,
  onSelectBook,
  onReorder,
  disabled = false,
  viewMode = "spine",
  useCoverImageOnSpine = true,
  messages,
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
  /** When false, dense spines use CoverColor only (no cover photo background). */
  useCoverImageOnSpine?: boolean;
  messages: Messages;
}) {
  const didDragRef = useRef(false);
  const coarse = useCoarsePointer();
  const [hoverTitle, setHoverTitle] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  // Path 2: spine/عطف is display-only — no pointer reorder.
  const canReorder = viewMode === "list" && !!onReorder && !disabled;

  if (books.length === 0) {
    return (
      <div
        className="shelf-books shelf-books--empty"
        data-shelf-drop={shelfID}
        onDragOver={(e) => {
          if (!canReorder) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!canReorder || !onReorder) return;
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

  function startDrag(e: DragEvent, bookID: string) {
    if (!canReorder) {
      e.preventDefault();
      return;
    }
    didDragRef.current = true;
    const payload: BookDragPayload = { bookID, shelfID };
    const serialized = JSON.stringify(payload);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(BOOK_DRAG_MIME, serialized);
    e.dataTransfer.setData("text/plain", `${BOOK_DRAG_PREFIX}${serialized}`);
  }

  function emitReorder(bookID: string, toShelfID: string, toIndex: number) {
    if (!onReorder) return;
    onReorder({
      bookID,
      fromShelfID: shelfID,
      toShelfID,
      toIndex,
    });
  }

  /**
   * Explicit index drop: target row → insert before that index;
   * end slot → append (toIndex === books.length). No midpoint geometry.
   */
  function dropAtExplicitIndex(e: DragEvent, toIndex: number) {
    e.preventDefault();
    e.stopPropagation();
    setDropIndex(null);
    if (!canReorder || !onReorder) return;
    const payload = parseBookDrag(e.dataTransfer);
    if (!payload) return;
    onReorder({
      bookID: payload.bookID,
      fromShelfID: payload.shelfID,
      toShelfID: shelfID,
      toIndex,
    });
  }

  function touchStart(e: React.PointerEvent<HTMLElement>, bookID: string) {
    if (!coarse || !canReorder) return;
    armTouchDrag(e, {
      delay: 380,
      hoverSelector: "[data-book-item], [data-list-end-drop], [data-shelf-board]",
      onEnd: () => {
        didDragRef.current = true;
        window.setTimeout(() => {
          didDragRef.current = false;
        }, 400);
      },
      onDrop: (target) => {
        const end = target?.closest<HTMLElement>("[data-list-end-drop]");
        if (end?.dataset.shelfId === shelfID || end?.dataset.shelfId) {
          const toShelf = end.dataset.shelfId ?? shelfID;
          const len = Number(end.dataset.endIndex ?? 0);
          emitReorder(bookID, toShelf, len);
          return;
        }
        const item = target?.closest<HTMLElement>("[data-book-item]");
        if (item?.dataset.shelfId != null && item.dataset.index != null) {
          emitReorder(
            bookID,
            item.dataset.shelfId,
            Number(item.dataset.index),
          );
          return;
        }
        const board = target?.closest<HTMLElement>("[data-shelf-board]");
        const dropShelf =
          board?.dataset.shelfBoard ??
          target?.closest<HTMLElement>("[data-shelf-drop]")?.dataset.shelfDrop;
        if (dropShelf) {
          emitReorder(bookID, dropShelf, 1_000_000);
        }
      },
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
                key={`${book.BookID}-${index}`}
                className={cn(
                  "shelf-list__row",
                  canReorder && "is-draggable",
                  dropIndex === index && "is-drop-before",
                )}
                data-book-item
                data-shelf-id={shelfID}
                data-index={index}
                draggable={!coarse && canReorder}
                onPointerDown={(e) => touchStart(e, book.BookID)}
                onDragStart={(e) => startDrag(e, book.BookID)}
                onDragEnd={() => {
                  setDropIndex(null);
                  window.setTimeout(() => {
                    didDragRef.current = false;
                  }, 0);
                }}
                onDragOver={(e) => {
                  if (!canReorder) return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = "move";
                  setDropIndex(index);
                }}
                onDragLeave={() => {
                  setDropIndex((cur) => (cur === index ? null : cur));
                }}
                onDrop={(e) => dropAtExplicitIndex(e, index)}
              >
                <div className="shelf-list__main">
                  <button
                    type="button"
                    className="shelf-list__open"
                    onClick={() => {
                      if (didDragRef.current) return;
                      onSelectBook?.(book.BookID);
                    }}
                  >
                    <span className="shelf-list__cover">
                      {coverUrl ? (
                        <CoverThumbnailImage path={book.CoverPath!} alt="" draggable={false} />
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
                        <RatingBadge
                          className="book-list-rating"
                          value={book.UserRating}
                          label={messages.bookUserRating}
                        />
                        <HonorMark
                          tier={book.MasterpieceTier}
                          kind="book"
                          label={honorMarkLabel(
                            "book",
                            book.MasterpieceTier ?? "",
                            messages,
                          )}
                        />
                      </span>
                      <span className="shelf-list__progress">
                        {readingLabel(book)}
                      </span>
                    </span>
                  </button>
                  {book.Author ? (
                    <span className="shelf-list__author" dir="auto">
                      <AuthorLinks names={book.Author} />
                    </span>
                  ) : null}
                </div>
                <div className="shelf-list__actions">
                  <button
                    type="button"
                    className="scheme-icon-btn shelf-list__view-btn"
                    aria-label="مشاهده"
                    title="مشاهده"
                    onClick={() => onSelectBook?.(book.BookID)}
                  >
                    <Eye size={18} aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
          {canReorder ? (
            <li
              className={cn(
                "shelf-list__end-drop",
                dropIndex === books.length && "is-drop-before",
              )}
              data-list-end-drop
              data-shelf-id={shelfID}
              data-end-index={books.length}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "move";
                setDropIndex(books.length);
              }}
              onDragLeave={() => {
                setDropIndex((cur) => (cur === books.length ? null : cur));
              }}
              onDrop={(e) => dropAtExplicitIndex(e, books.length)}
            />
          ) : null}
        </ul>
      </div>
    );
  }

  // Spine / cover view: display by SortOrder only — no drag, no drop on items.
  return (
    <div
      className="shelf-books-wrap"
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
          // Dense spines may omit the cover photo when the scheme setting is off.
          const photoOnSpine = Boolean(coverUrl && (!dense || useCoverImageOnSpine));
          const showTitle = dense || !photoOnSpine;
          const inkLuminance = photoOnSpine ? 0.12 : tone.luminance;
          const width = spineWidthRem(book.PageCount);
          const height = spineHeightRem(book.TrimSize);
          const vol = volumeLabel(book);
          const spineText = dense
            ? truncateSpineTitle(book.Title.trim(), width >= 1.2 ? 22 : 14)
            : book.Title.trim();

          return (
            <li
              key={`${book.BookID}-${index}`}
              className="shelf-book-item"
              style={
                {
                  ["--book-spine-w"]: dense ? `${width}rem` : undefined,
                  ["--book-cover-h"]: `${height}rem`,
                } as CSSProperties
              }
            >
              <LazyShelfCover
                coverPath={photoOnSpine ? book.CoverPath! : null}
                role="button"
                tabIndex={0}
                className={cn(
                  "shelf-book",
                  dense ? "shelf-book--spine" : "shelf-book--cover",
                  !photoOnSpine && tone.className,
                  coverInkClass(inkLuminance),
                  photoOnSpine && "has-photo",
                  onSelectBook && "is-interactive",
                )}
                title={label}
                aria-label={label}
                onClick={() => onSelectBook?.(book.BookID)}
                onPointerEnter={() => setHoverTitle(label)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  onSelectBook?.(book.BookID);
                }}
                style={
                  {
                    ...(!photoOnSpine && palette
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
                {photoOnSpine && !dense ? (
                  <CoverThumbnailImage
                    className="shelf-book__photo"
                    path={book.CoverPath!}
                    alt=""
                    draggable={false}
                  />
                ) : null}
                {book.PublisherPhotoPath ? (
                  <CoverThumbnailImage
                    className="shelf-book__publisher-logo"
                    path={book.PublisherPhotoPath}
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
                {normalizeHonorTier(book.MasterpieceTier) ? (
                  <span className="shelf-book__honor">
                    <HonorMark
                      tier={book.MasterpieceTier}
                      kind="book"
                      label={honorMarkLabel(
                        "book",
                        book.MasterpieceTier ?? "",
                        messages,
                      )}
                    />
                  </span>
                ) : null}
              </LazyShelfCover>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
