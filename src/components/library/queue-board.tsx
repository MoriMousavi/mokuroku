"use client";

import { useCallback, useEffect, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GripVertical, LayoutGrid, List, ListOrdered } from "lucide-react";
import type { Messages } from "@/lib/i18n";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { BookstoreSelect } from "@/components/library/bookstore-select";
import { tomanToRial } from "@/components/library/book-form-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { Label } from "@/components/ui/label";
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

type ShelfOption = { ShelfID: string; Name: string };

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
  return messages.readingStatusUnread;
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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
  const [buying, setBuying] = useState<QueueItem | null>(null);
  const [shelves, setShelves] = useState<ShelfOption[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(false);
  const [boughtShelfID, setBoughtShelfID] = useState("");
  const [boughtPrice, setBoughtPrice] = useState("");
  const [boughtBookstore, setBoughtBookstore] = useState("");
  const [boughtDate, setBoughtDate] = useState(todayIso);
  const [boughtError, setBoughtError] = useState<string | null>(null);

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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const wanted = new URLSearchParams(window.location.search).get("queue");
    if (wanted === kind) {
      document.getElementById(`queue-${kind}`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [kind]);

  useEffect(() => {
    if (!buying) return;
    let cancelled = false;
    async function loadShelves() {
      setShelvesLoading(true);
      setBoughtError(null);
      try {
        const schemesRes = await fetch(
          `/api/libraries/${libraryID}/schemes`,
        );
        const schemesData = (await schemesRes.json()) as {
          schemes?: Array<{
            ShelfSchemeID: string;
            IsDefault?: boolean;
          }>;
        };
        if (!schemesRes.ok || cancelled) return;
        const schemes = schemesData.schemes ?? [];
        const preferred =
          schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;
        if (!preferred) {
          setShelves([]);
          return;
        }
        const shelvesRes = await fetch(
          `/api/schemes/${preferred.ShelfSchemeID}/shelves`,
        );
        const shelvesData = (await shelvesRes.json()) as {
          shelves?: ShelfOption[];
        };
        if (!shelvesRes.ok || cancelled) return;
        const list = shelvesData.shelves ?? [];
        setShelves(list);
        setBoughtShelfID(list[0]?.ShelfID ?? "");
      } finally {
        if (!cancelled) setShelvesLoading(false);
      }
    }
    void loadShelves();
    return () => {
      cancelled = true;
    };
  }, [buying, libraryID]);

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

  async function confirmBought() {
    if (!buying) return;
    if (!boughtShelfID) {
      setBoughtError(messages.purchaseBoughtShelfRequired);
      return;
    }
    setBusy(true);
    setBoughtError(null);
    try {
      const ok = await patch(buying.BookID, {
        purchaseQueue: "bought",
        shelfID: boughtShelfID,
        purchasePriceAmount: tomanToRial(boughtPrice),
        bookstore: boughtBookstore.trim(),
        acquiredDate: boughtDate,
        isGift: false,
      });
      if (ok) {
        setBuying(null);
        setBoughtPrice("");
        setBoughtBookstore("");
        setBoughtDate(todayIso());
      }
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
            className="shelf-board__action"
            disabled={busy}
            onClick={() => {
              setBuying(item);
              setBoughtPrice("");
              setBoughtBookstore("");
              setBoughtDate(todayIso());
              setBoughtError(null);
            }}
          >
            {messages.purchaseMarkBought}
          </button>
        ) : null}
        {kind === "reading" ? (
          <select
            className="reading-status-select"
            value={item.ReadingStatus}
            disabled={busy}
            aria-label={messages.bookReadingStatus}
            onChange={(e) =>
              void patch(item.BookID, {
                readingStatus: e.target.value,
              })
            }
          >
            <option value="unread">{messages.readingStatusUnread}</option>
            <option value="reading">{messages.readingStatusReading}</option>
            <option value="read">{messages.readingStatusRead}</option>
          </select>
        ) : null}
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
              <Link
                href={`/?openBook=${encodeURIComponent(item.BookID)}`}
                className="queue-board__link"
                draggable={false}
              >
                <span className="queue-board__book">{item.Title}</span>
                <span className="queue-board__author">{item.Author}</span>
              </Link>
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
                <Link
                  href={`/?openBook=${encodeURIComponent(item.BookID)}`}
                  className="queue-board__link"
                  draggable={false}
                >
                  <p className="queue-board__book">{item.Title}</p>
                  <p className="queue-board__author">{item.Author}</p>
                </Link>
              </div>
              {renderStatus(item)}
              {renderActions(item)}
            </li>
          ))}
        </ol>
      )}
      <p className="queue-board__hint">{messages.queueDragHint}</p>

      {buying ? (
        <div
          className="purchase-bought"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purchase-bought-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setBuying(null);
          }}
        >
          <div className="purchase-bought__panel" dir="rtl">
            <h3 id="purchase-bought-title" className="purchase-bought__title">
              {messages.purchaseBoughtTitle}
            </h3>
            <p className="purchase-bought__hint">
              {buying.Title} — {messages.purchaseBoughtHint}
            </p>
            <div className="person-form__field">
              <Label htmlFor="bought-price">{messages.bookPurchasePrice}</Label>
              <Input
                id="bought-price"
                value={boughtPrice}
                inputMode="numeric"
                dir="ltr"
                disabled={busy}
                onChange={(e) => setBoughtPrice(e.target.value)}
              />
            </div>
            <div className="person-form__field">
              <Label>{messages.bookBookstore}</Label>
              <BookstoreSelect
                value={boughtBookstore}
                disabled={busy}
                messages={messages}
                onChange={setBoughtBookstore}
              />
            </div>
            <div className="person-form__field">
              <Label>{messages.bookAcquiredDate}</Label>
              <JalaliDatePicker
                value={boughtDate}
                onChange={setBoughtDate}
                disabled={busy}
              />
            </div>
            <div className="person-form__field">
              <Label htmlFor="bought-shelf">
                {messages.purchaseBoughtShelf}
              </Label>
              <select
                id="bought-shelf"
                className="scheme-select"
                value={boughtShelfID}
                disabled={busy || shelvesLoading}
                onChange={(e) => setBoughtShelfID(e.target.value)}
              >
                {shelvesLoading ? (
                  <option value="">…</option>
                ) : shelves.length === 0 ? (
                  <option value="">
                    {messages.bookSchemeEmpty}
                  </option>
                ) : (
                  shelves.map((shelf) => (
                    <option key={shelf.ShelfID} value={shelf.ShelfID}>
                      {shelf.Name}
                    </option>
                  ))
                )}
              </select>
            </div>
            {boughtError ? (
              <p className="settings-card__error">{boughtError}</p>
            ) : null}
            <div className="purchase-bought__actions">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setBuying(null)}
              >
                {messages.purchaseBoughtCancel}
              </Button>
              <Button
                type="button"
                disabled={busy || shelvesLoading}
                onClick={() => void confirmBought()}
              >
                {messages.purchaseBoughtConfirm}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
