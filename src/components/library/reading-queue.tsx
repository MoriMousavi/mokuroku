"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, ListOrdered } from "lucide-react";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type QueueItem = {
  BookID: string;
  Title: string;
  Author: string;
  ReadingStatus: string;
  QueuePriority: number;
};

function statusLabel(status: string, messages: Messages) {
  if (status === "read") return messages.readingStatusRead;
  if (status === "reading") return messages.readingStatusReading;
  if (status === "abandoned") return messages.readingStatusAbandoned;
  if (status === "paused") return messages.readingStatusPaused;
  return messages.readingStatusUnread;
}

export function ReadingQueue({
  libraryID,
  initialItems,
  messages,
}: {
  libraryID: string;
  initialItems: QueueItem[];
  messages: Messages;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [busy, setBusy] = useState(false);

  async function patch(bookID: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/books/${bookID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return;
      const queueRes = await fetch(`/api/libraries/${libraryID}/queue`);
      const data = (await queueRes.json()) as { items?: QueueItem[] };
      if (queueRes.ok && data.items) setItems(data.items);
      if (body.readingStatus !== undefined) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="reading-queue" aria-label={messages.readingQueueTitle}>
      <div className="reading-queue__head">
        <ListOrdered size={18} strokeWidth={2} aria-hidden />
        <h2 className="reading-queue__title">{messages.readingQueueTitle}</h2>
      </div>

      {items.length === 0 ? (
        <p className="reading-queue__empty">{messages.readingQueueEmpty}</p>
      ) : (
        <ol className="reading-queue__list">
          {items.map((item, index) => (
            <li key={item.BookID} className="reading-queue__item">
              <span className="reading-queue__rank">{index + 1}</span>
              <div className="reading-queue__body">
                <p className="reading-queue__book">{item.Title}</p>
                <p className="reading-queue__author">{item.Author}</p>
              </div>
              <span
                className={cn(
                  "reading-status",
                  item.ReadingStatus === "read" && "is-read",
                  item.ReadingStatus === "reading" && "is-reading",
                )}
              >
                {statusLabel(item.ReadingStatus, messages)}
              </span>
              <div className="reading-queue__actions">
                <button
                  type="button"
                  className="shelf-board__icon"
                  aria-label={messages.readingPriorityUp}
                  disabled={busy || index === 0}
                  onClick={() => void patch(item.BookID, { queue: "up" })}
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  type="button"
                  className="shelf-board__icon"
                  aria-label={messages.readingPriorityDown}
                  disabled={busy || index === items.length - 1}
                  onClick={() => void patch(item.BookID, { queue: "down" })}
                >
                  <ChevronDown size={16} />
                </button>
                <button
                  type="button"
                  className="shelf-board__action"
                  disabled={busy}
                  onClick={() => void patch(item.BookID, { queue: "remove" })}
                >
                  {messages.readingRemoveFromQueue}
                </button>
                <select
                  className="reading-status-select"
                  value={item.ReadingStatus}
                  disabled={busy}
                  aria-label={messages.readingStatusUnread}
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
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
