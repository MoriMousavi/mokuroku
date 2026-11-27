"use client";

import { GripVertical } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { armTouchDrag, useCoarsePointer, useTouchDragScrollLock } from "@/lib/touch-drag";
import { Button } from "@/components/ui/button";
import { EntityThumb } from "@/components/ui/entity-thumb";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BookCatalog,
  type CatalogItem,
} from "@/components/library/book-catalog";
import {
  QueueBoard,
  type QueueItem,
} from "@/components/library/queue-board";
import type { Messages } from "@/lib/i18n";

type ListRow = {
  BookListID: string;
  Name: string;
  ListKind: string;
};

type ListItem = {
  BookListItemID: string;
  BookID: string;
  Title: string;
  Author: string;
  Note: string;
  CoverPath?: string | null;
  CoverColor?: string | null;
};

export function BookListsPanel({
  libraryID,
  readingQueue,
  purchaseQueue,
  catalog,
  initialShowAll = false,
  messages,
}: {
  libraryID: string;
  readingQueue: QueueItem[];
  purchaseQueue: QueueItem[];
  catalog: CatalogItem[];
  initialShowAll?: boolean;
  messages: Messages;
}) {
  const [lists, setLists] = useState<ListRow[]>([]);
  const [name, setName] = useState("");
  const [openList, setOpenList] = useState<string | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [bookID, setBookID] = useState("");
  const [itemNote, setItemNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllBooks, setShowAllBooks] = useState(initialShowAll);
  const [dragId, setDragId] = useState<string | null>(null);
  const coarse = useCoarsePointer();
  const listRef = useRef<HTMLUListElement | null>(null);
  useTouchDragScrollLock(listRef);

  const loadLists = useCallback(async () => {
    const res = await fetch(
      `/api/lists?libraryId=${encodeURIComponent(libraryID)}`,
    );
    const data = (await res.json()) as { lists?: ListRow[] };
    if (res.ok) {
      // Hide legacy auto-created reading/purchase list rows — those are queues.
      setLists(
        (data.lists ?? []).filter(
          (row) =>
            row.ListKind !== "reading" &&
            row.ListKind !== "purchase" &&
            !/^(فهرست\s*)?(مطالعه|خرید)$/i.test(row.Name.trim()) &&
            !/^(reading|purchase|buy)\s*list$/i.test(row.Name.trim()),
        ),
      );
    }
  }, [libraryID]);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  async function createList() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ libraryID, name: name.trim() }),
      });
      if (!res.ok) {
        setError(messages.listCreateError);
        return;
      }
      setName("");
      await loadLists();
    } finally {
      setBusy(false);
    }
  }

  async function persistListOrder(next: ListRow[]) {
    setLists(next);
    const res = await fetch("/api/lists", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        libraryID,
        order: next.map((l) => l.BookListID),
      }),
    });
    if (!res.ok) {
      setError("ذخیرهٔ ترتیب فهرست‌ها انجام نشد.");
      await loadLists();
    }
  }

  function moveList(fromID: string, toID: string) {
    if (fromID === toID) return;
    const next = [...lists];
    const from = next.findIndex((l) => l.BookListID === fromID);
    const to = next.findIndex((l) => l.BookListID === toID);
    if (from < 0 || to < 0) return;
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    void persistListOrder(next);
  }

  async function loadItems(listID: string) {
    const res = await fetch(`/api/lists/${listID}/items`);
    const data = (await res.json()) as { items?: ListItem[] };
    if (res.ok) setItems(data.items ?? []);
  }

  async function toggleItems(listID: string) {
    if (openList === listID) {
      setOpenList(null);
      setItems([]);
      return;
    }
    setOpenList(listID);
    await loadItems(listID);
  }

  async function addBook(listID: string) {
    if (!bookID.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lists/${listID}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookID: bookID.trim(),
          note: itemNote.trim() || undefined,
        }),
      });
      if (!res.ok) {
        setError(messages.listAddError);
        return;
      }
      setBookID("");
      setItemNote("");
      setOpenList(listID);
      await loadItems(listID);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="library-stage">
      <QueueBoard
        key={`reading-${readingQueue.map((q) => q.BookID).join(",")}`}
        libraryID={libraryID}
        kind="reading"
        initialItems={readingQueue}
        messages={messages}
      />
      <QueueBoard
        key={`purchase-${purchaseQueue.map((q) => q.BookID).join(",")}`}
        libraryID={libraryID}
        kind="purchase"
        initialItems={purchaseQueue}
        messages={messages}
      />

      <div className="tool-panel people-panel">
        <div className="settings-card people-create">
          <h2 className="settings-card__title">فهرست دلخواه بسازید</h2>
          <p className="settings-card__hint">
            مثلاً «برای سفر»، «هدیه»، «بعداً می‌خوانم». بعد از ساخت، کتاب‌ها را
            از لیست کتاب‌های خودتان به آن اضافه کنید.
          </p>
          <div className="people-create__grid">
            <div className="people-create__wide">
              <Label htmlFor="list-name">{messages.listName}</Label>
              <Input
                id="list-name"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void createList();
                }}
              />
            </div>
          </div>
          {error ? <p className="settings-card__error">{error}</p> : null}
          <div className="settings-card__actions">
            <Button
              type="button"
              disabled={busy || !name.trim()}
              onClick={() => void createList()}
            >
              {busy ? messages.listCreating : messages.listCreate}
            </Button>
          </div>
        </div>

        {lists.length === 0 ? (
          <p className="explore-empty">{messages.listEmpty}</p>
        ) : (
          <>
            <p className="settings-card__hint">
              ترتیب فهرست‌ها را با کشیدن دستگیره (⋮⋮) تغییر دهید.
            </p>
            <ul className="people-list" ref={listRef}>
              {lists.map((list) => (
                <li
                  key={list.BookListID}
                  data-list-row={list.BookListID}
                  className={`people-list__item people-list__item--stack${
                    dragId === list.BookListID ? " is-dragging" : ""
                  }`}
                  onDragOver={(e) => {
                    if (dragId) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) moveList(dragId, list.BookListID);
                    setDragId(null);
                  }}
                >
                  <div className="people-list__head">
                    <button
                      type="button"
                      className="list-grip"
                      aria-label="جابه‌جایی فهرست"
                      title="بکشید تا ترتیب عوض شود"
                      draggable={!coarse}
                      onPointerDown={(e) => {
                        if (!coarse) return;
                        const fromID = list.BookListID;
                        armTouchDrag(e, {
                          delay: 0,
                          hoverSelector: "[data-list-row]",
                          onEnd: () => setDragId(null),
                          onDrop: (target) => {
                            const row =
                              target?.closest<HTMLElement>("[data-list-row]");
                            const toID = row?.dataset.listRow;
                            if (toID) moveList(fromID, toID);
                          },
                        });
                        setDragId(fromID);
                      }}
                      onDragStart={(e) => {
                        setDragId(list.BookListID);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", list.BookListID);
                        const row = e.currentTarget.closest("li");
                        if (row) e.dataTransfer.setDragImage(row, 24, 24);
                      }}
                      onDragEnd={() => setDragId(null)}
                    >
                      <GripVertical size={16} strokeWidth={2} />
                    </button>
                    <strong className="list-title">{list.Name}</strong>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void toggleItems(list.BookListID)}
                    >
                      {openList === list.BookListID
                        ? messages.listHideItems
                        : messages.listViewItems}
                    </Button>
                  </div>
                  {openList === list.BookListID ? (
                    <div className="list-items">
                      {items.length === 0 ? (
                        <p className="explore-empty">{messages.listItemsEmpty}</p>
                      ) : (
                        <ul className="list-items__rows">
                          {items.map((item) => (
                            <li key={item.BookListItemID} className="list-items__row">
                              <EntityThumb
                                kind="book"
                                name={item.Title}
                                path={item.CoverPath}
                                coverColor={item.CoverColor}
                                size="sm"
                              />
                              <span className="list-items__text">
                                <span>{item.Title}</span>
                                {item.Author ? (
                                  <span className="people-list__notes">
                                    {item.Author}
                                  </span>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="list-add">
                        <Label htmlFor={`list-book-${list.BookListID}`}>
                          افزودن کتاب
                        </Label>
                        <select
                          id={`list-book-${list.BookListID}`}
                          className="scheme-select"
                          value={bookID}
                          onChange={(e) => setBookID(e.target.value)}
                        >
                          <option value="">انتخاب کتاب…</option>
                          {catalog
                            .filter(
                              (b) => !items.some((it) => it.BookID === b.BookID),
                            )
                            .map((b) => (
                              <option key={b.BookID} value={b.BookID}>
                                {b.Title}
                                {b.Author ? ` — ${b.Author}` : ""}
                              </option>
                            ))}
                        </select>
                        <Label htmlFor={`list-note-${list.BookListID}`}>
                          {messages.listItemNote}
                        </Label>
                        <Input
                          id={`list-note-${list.BookListID}`}
                          value={itemNote}
                          onChange={(e) => setItemNote(e.target.value)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy || !bookID}
                          onClick={() => void addBook(list.BookListID)}
                        >
                          {messages.listAddBook}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="settings-card">
          <div className="list-all-books__head">
            <h2 className="settings-card__title">{messages.listAllBooksTitle}</h2>
            <Button
              type="button"
              size="sm"
              variant={showAllBooks ? "outline" : "default"}
              onClick={() => setShowAllBooks((v) => !v)}
            >
              {showAllBooks
                ? messages.listAllBooksHide
                : messages.listAllBooksShow}
            </Button>
          </div>
          <p className="settings-card__hint">{messages.listAllBooksHint}</p>
        </div>

        {showAllBooks ? (
          <BookCatalog
            libraryID={libraryID}
            initialItems={catalog}
            messages={messages}
          />
        ) : null}
      </div>
    </div>
  );
}