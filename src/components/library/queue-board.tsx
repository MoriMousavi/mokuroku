"use client";

import { useCallback, useEffect, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, LayoutGrid, List, ListOrdered } from "lucide-react";
import type { Messages } from "@/lib/i18n";
import { openBook } from "@/components/library/book-links";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { getCoverColor, hashCoverTone } from "@/lib/catalogs/cover-colors";
import { cn } from "@/lib/utils";

export type QueueItem = {
  BookID: string;
  Title: string;
  Author: string;
  ReadingStatus: string;
  QueuePriority: number;
  CoverPath?: string | null;
  CoverColor?: string | null;
};

function QueueThumb({ item }: { item: QueueItem }) {
  const coverUrl = item.CoverPath
    ? `/api/covers/${item.CoverPath}`
    : null;
  const palette = getCoverColor(item.CoverColor);
  const hash = hashCoverTone(item.Title);
  return (
    <span
      className={cn(
        "queue-board__thumb",
        coverUrl && "has-photo",
        !coverUrl && !palette && hash.className,
      )}
      style={
        coverUrl
          ? undefined
          : palette
            ? { backgroundColor: palette.hex }
            : undefined
      }
      aria-hidden
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt="" />
      ) : (
        item.Title.slice(0, 1)
      )}
    </span>
  );
}

function statusLabel(status: string, messages: Messages) {
  if (status === "read") return messages.readingStatusRead;
  if (status === "reading") return messages.readingStatusReading;
  if (status === "abandoned") return messages.readingStatusAbandoned;
  if (status === "paused") return messages.readingStatusPaused;
  // In the reading queue, "unread" means waiting to start — show queue label.
  return messages.studyStatusQueued;
}

export function QueueBoard({
  libraryID,
  kind,
  initialItems,
  messages,
}: {
  libraryID: string;
  kind: "reading" | "purchase";
  initialItems: QueueItem[];
  messages: Messages;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [view, setView] = useState<"list" | "grid">("list");
  const [busy, setBusy] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const title =
    kind === "purchase"
      ? messages.purchaseQueueTitle
      : messages.readingQueueTitle;
  const empty =
    kind === "purchase"
      ? messages.purchaseQueueEmpty
      : messages.readingQueueEmpty;

  const refresh = useCallback(async () => {
    const res = await fetch(
      `/api/libraries/${libraryID}/queue?kind=${kind}`,
    );
    const data = (await res.json()) as { items?: QueueItem[] };
    if (res.ok && data.items) setItems(data.items);
  }, [libraryID, kind]);

  async function patch(bookID: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/books/${bookID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return false;
      await refresh();
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function reorder(nextOrder: string[]) {
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/queue`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, order: nextOrder }),
      });
      if (!res.ok) return;
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function startDrag(e: DragEvent, index: number) {
    if (busy) {
      e.preventDefault();
      return;
    }
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  }

  function onDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const next = [...items];
    const [moved] = next.splice(dragIndex, 1);
    if (!moved) {
      setDragIndex(null);
      return;
    }
    next.splice(targetIndex, 0, moved);
    setItems(next);
    setDragIndex(null);
    void reorder(next.map((i) => i.BookID));
  }

  const queueField =
    kind === "purchase" ? { purchaseQueue: "remove" } : { queue: "remove" };

  function renderActions(item: QueueItem) {
    return (
      <div className="queue-board__actions">
        <button
          type="button"
          className="shelf-board__action"
          disabled={busy}
          onClick={() => void patch(item.BookID, queueField)}
        >
          {messages.readingRemoveFromQueue}
        </button>
        {kind === "purchase" ? (
          <button
            type="button"
            className="shelf-board__action shelf-board__action--primary"
            disabled={busy}
            onClick={() =>
              openBook(item.BookID, { edit: true, focus: "acquisition" })
            }
          >
            {messages.purchaseMarkBought}
          </button>
        ) : (
          <button
            type="button"
            className="shelf-board__action shelf-board__action--primary"
            disabled={busy}
            onClick={() => {
              void (async () => {
                if (item.ReadingStatus === "unread") {
                  await patch(item.BookID, { readingStatus: "reading" });
                }
                openBook(item.BookID, { edit: true, focus: "reading" });
              })();
            }}
          >
            {messages.readingStartReading}
          </button>
        )}
      </div>
    );
  }

  function renderStatus(item: QueueItem) {
    if (kind !== "reading") return null;
    return (
      <span
        className={cn(
          "reading-status",
          item.ReadingStatus === "read" && "is-read",
          item.ReadingStatus === "reading" && "is-reading",
        )}
      >
        {statusLabel(item.ReadingStatus, messages)}
      </span>
    );
  }

  return (
    <section
      id={`queue-${kind}`}
      className="queue-board"
      aria-label={title}
    >
      <div className="queue-board__head">
        <div className="queue-board__title-row">
          <ListOrdered size={18} strokeWidth={2} aria-hidden />
          <h2 className="queue-board__title">{title}</h2>
          <BookCountBadge
            count={items.length}
            label={messages.shelfBookCount}
          />
        </div>
        <div className="queue-board__view-toggle" role="group">
          <button
            type="button"
            className={cn(
              "queue-board__view-btn",
              view === "list" && "is-active",
            )}
            aria-pressed={view === "list"}
            aria-label={messages.queueViewList}
            onClick={() => setView("list")}
          >
            <List size={16} />
          </button>
          <button
            type="button"
            className={cn(
              "queue-board__view-btn",
              view === "grid" && "is-active",
            )}
            aria-pressed={view === "grid"}
            aria-label={messages.queueViewGrid}
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={16} />
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="queue-board__empty">{empty}</p>
      ) : view === "grid" ? (
        <ul className="queue-board__grid">
          {items.map((item, index) => (
            <li
              key={item.BookID}
              className={cn(
                "queue-board__card",
                dragIndex === index && "is-dragging",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDrop(index);
              }}
            >
              <div className="queue-board__card-top">
                <span className="queue-board__rank">{index + 1}</span>
                <button
                  type="button"
                  className="queue-board__grip"
                  aria-label={messages.queueDragHint}
                  draggable={!busy}
                  onDragStart={(e) => startDrag(e, index)}
                  onDragEnd={() => setDragIndex(null)}
                >
                  <GripVertical size={14} aria-hidden />
                </button>
              </div>
              <QueueThumb item={item} />
              <button
                type="button"
                className="queue-board__link"
                draggable={false}
                onClick={() => openBook(item.BookID)}
              >
                <span className="queue-board__book">{item.Title}</span>
                <span className="queue-board__author">{item.Author}</span>
              </button>
              {renderStatus(item)}
              {renderActions(item)}
            </li>
          ))}
        </ul>
      ) : (
        <ol className="queue-board__list">
          {items.map((item, index) => (
            <li
              key={item.BookID}
              className={cn(
                "queue-board__item",
                dragIndex === index && "is-dragging",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDrop(index);
              }}
            >
              <span className="queue-board__rank">{index + 1}</span>
              <button
                type="button"
                className="queue-board__grip"
                aria-label={messages.queueDragHint}
                draggable={!busy}
                onDragStart={(e) => startDrag(e, index)}
                onDragEnd={() => setDragIndex(null)}
              >
                <GripVertical size={14} aria-hidden />
              </button>
              <QueueThumb item={item} />
              <div className="queue-board__body">
                <button
                  type="button"
                  className="queue-board__link"
                  draggable={false}
                  onClick={() => openBook(item.BookID)}
                >
                  <p className="queue-board__book">{item.Title}</p>
                  <p className="queue-board__author">{item.Author}</p>
                </button>
              </div>
              {renderStatus(item)}
              {renderActions(item)}
            </li>
          ))}
        </ol>
      )}
      <p className="queue-board__hint">{messages.queueDragHint}</p>
    </section>
  );
}
