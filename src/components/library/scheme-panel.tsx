"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GripVertical, MoreHorizontal, Plus } from "lucide-react";
import {
  ShelfBooks,
  parseBookDrag,
  type ShelfBookVisual,
} from "@/components/library/shelf-books";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { arrayMove } from "@/lib/array-move";
import type { Messages } from "@/lib/i18n";
import {
  armTouchDrag,
  useCoarsePointer,
  useTouchDragScrollLock,
} from "@/lib/touch-drag";
import { cn } from "@/lib/utils";

export type SchemePanelScheme = {
  ShelfSchemeID: string;
  Name: string;
  SchemeKind: string;
  IsDefault: boolean;
  GridColumns?: number;
  GridRows?: number;
};

export type SchemePanelShelf = {
  ShelfID: string;
  Name: string;
  BookCount?: number;
  ViewMode?: "spine" | "list" | string;
};

const SHELF_DRAG_MIME = "application/x-mokuroku-shelf";

export function SchemePanel({
  libraryID,
  schemes,
  activeSchemeID,
  initialShelves,
  booksByShelf: booksByShelfProp,
  schemeNames,
  messages,
  onSelectBook,
  onBooksChange,
}: {
  libraryID: string;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  initialShelves: SchemePanelShelf[];
  booksByShelf: Record<string, ShelfBookVisual[]>;
  schemeNames: string[];
  messages: Messages;
  onSelectBook?: (bookID: string) => void;
  onBooksChange?: (next: Record<string, ShelfBookVisual[]>) => void;
}) {
  const [shelves, setShelves] = useState(initialShelves);
  const [booksByShelf, setBooksByShelf] = useState(booksByShelfProp);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);
  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");
  const [shelfMenuID, setShelfMenuID] = useState<string | null>(null);
  const shelfInputRef = useRef<HTMLInputElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const coarse = useCoarsePointer();
  const gridRef = useRef<HTMLDivElement>(null);
  useTouchDragScrollLock(gridRef);

  async function persistShelfViewMode(
    shelfID: string,
    viewMode: "spine" | "list",
  ) {
    setMutating(true);
    setError(null);
    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewMode }),
      });
      if (!res.ok) {
        setError(messages.shelfRenameError);
        return;
      }
      const data = (await res.json()) as {
        shelf?: { ViewMode?: string };
      };
      setShelves((prev) =>
        prev.map((s) =>
          s.ShelfID === shelfID
            ? {
                ...s,
                ViewMode: data.shelf?.ViewMode ?? viewMode,
              }
            : s,
        ),
      );
    } finally {
      setMutating(false);
    }
  }

  useEffect(() => {
    if (!shelfMenuID) return;
    function onDoc(e: PointerEvent) {
      const target = e.target as Element | null;
      if (!target?.closest(".shelf-board__menu")) setShelfMenuID(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setShelfMenuID(null);
    }
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [shelfMenuID]);

  useEffect(() => {
    setBooksByShelf(booksByShelfProp);
  }, [booksByShelfProp]);

  useEffect(() => {
    setShelves(initialShelves);
  }, [initialShelves]);

  const active =
    schemes.find((s) => s.ShelfSchemeID === activeSchemeID) ?? schemes[0];
  const schemeNameSet = new Set(schemeNames.map((n) => n.trim()));
  const visibleShelves = shelves.filter(
    (shelf) => !schemeNameSet.has(shelf.Name.trim()),
  );

  const gridColumns = Math.min(6, Math.max(1, active?.GridColumns ?? 1));
  const gridRows = Math.min(8, Math.max(0, active?.GridRows ?? 0));

  async function persistOrder(next: SchemePanelShelf[]) {
    if (!active) return;
    const previous = shelves;
    setShelves(next);
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}/shelves`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((s) => s.ShelfID) }),
      });
      if (!res.ok) {
        setShelves(previous);
        setError(messages.shelfReorderError);
      }
    } finally {
      setMutating(false);
    }
  }

  function onDropShelf(targetID: string) {
    if (!dragId || dragId === targetID) {
      setDragId(null);
      return;
    }
    if (dragId.startsWith("temp-") || targetID.startsWith("temp-")) {
      setDragId(null);
      return;
    }
    const list = [...shelves];
    const from = list.findIndex((s) => s.ShelfID === dragId);
    const to = list.findIndex((s) => s.ShelfID === targetID);
    if (from < 0 || to < 0) {
      setDragId(null);
      return;
    }
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item!);
    setDragId(null);
    void persistOrder(list);
  }

  async function persistBookOrders(
    previous: Record<string, ShelfBookVisual[]>,
    next: Record<string, ShelfBookVisual[]>,
    affectedShelfIDs: string[],
  ) {
    setMutating(true);
    setError(null);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/shelf-books`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shelves: affectedShelfIDs.map((shelfID) => ({
            shelfID,
            order: (next[shelfID] ?? []).map((b) => b.BookID),
          })),
        }),
      });
      if (!res.ok) {
        setBooksByShelf(previous);
        onBooksChange?.(previous);
        setError(messages.bookReorderError);
      }
    } finally {
      setMutating(false);
    }
  }

  /** Flat SortOrder move shared by spine + list views. */
  function moveBook(payload: {
    bookID: string;
    fromShelfID: string;
    toShelfID: string;
    toIndex: number;
  }) {
    if (mutating) return;
    const previous = booksByShelf;
    const fromList = previous[payload.fromShelfID] ?? [];
    const fromIndex = fromList.findIndex((b) => b.BookID === payload.bookID);
    if (fromIndex < 0) return;

    let next: Record<string, ShelfBookVisual[]>;

    if (payload.fromShelfID === payload.toShelfID) {
      const reordered = arrayMove(fromList, fromIndex, payload.toIndex);
      if (reordered === fromList) return;
      next = {
        ...previous,
        [payload.toShelfID]: reordered.map((b) => ({
          ...b,
          ShelfID: payload.toShelfID,
        })),
      };
    } else {
      const source = [...fromList];
      const [moved] = source.splice(fromIndex, 1);
      if (!moved) return;
      const target = [...(previous[payload.toShelfID] ?? [])];
      const insertAt = Math.max(0, Math.min(payload.toIndex, target.length));
      target.splice(insertAt, 0, { ...moved, ShelfID: payload.toShelfID });
      next = {
        ...previous,
        [payload.fromShelfID]: source,
        [payload.toShelfID]: target,
      };
    }

    setBooksByShelf(next);
    onBooksChange?.(next);

    const affected =
      payload.fromShelfID === payload.toShelfID
        ? [payload.toShelfID]
        : [payload.fromShelfID, payload.toShelfID];
    void persistBookOrders(previous, next, affected);
  }

  async function addShelf() {
    if (!active) return;
    setError(null);
    const name = newShelfName.trim();
    if (!name) {
      setError(messages.shelfNameRequired);
      shelfInputRef.current?.focus();
      return;
    }

    const tempID = `temp-${Date.now()}`;
    const optimistic: SchemePanelShelf = {
      ShelfID: tempID,
      Name: name,
      BookCount: 0,
    };
    const previous = shelves;
    setShelves([...previous, optimistic]);
    setNewShelfName("");
    setMutating(true);

    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}/shelves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json()) as {
        error?: string;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok || !data.shelf) {
        setShelves(previous);
        setNewShelfName(name);
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.shelfCreateError,
        );
        return;
      }
      setShelves([
        ...previous,
        {
          ShelfID: data.shelf.ShelfID,
          Name: data.shelf.Name,
          BookCount: data.shelf.BookCount ?? 0,
        },
      ]);
      requestAnimationFrame(() => shelfInputRef.current?.focus());
    } finally {
      setMutating(false);
    }
  }

  async function deleteShelf(shelfID: string) {
    if (!window.confirm(messages.shelfDeleteConfirm)) return;
    const previous = shelves;
    const previousBooks = booksByShelf;
    setShelves(previous.filter((s) => s.ShelfID !== shelfID));
    const nextBooks = { ...previousBooks };
    delete nextBooks[shelfID];
    setBooksByShelf(nextBooks);
    onBooksChange?.(nextBooks);
    setMutating(true);
    setError(null);
    try {
      const res = await fetch(`/api/shelves/${shelfID}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setShelves(previous);
        setBooksByShelf(previousBooks);
        onBooksChange?.(previousBooks);
        setError(
          data.error === "last_shelf"
            ? messages.shelfDeleteLast
            : messages.shelfDeleteError,
        );
      }
    } finally {
      setMutating(false);
    }
  }

  async function saveShelfRename(shelfID: string) {
    setError(null);
    const name = shelfRename.trim();
    if (!name) {
      setError(messages.shelfNameRequired);
      return;
    }

    const previous = shelves;
    setShelves(
      previous.map((s) => (s.ShelfID === shelfID ? { ...s, Name: name } : s)),
    );
    setEditingShelfID(null);
    setMutating(true);

    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        setShelves(previous);
        setError(messages.shelfRenameError);
      }
    } finally {
      setMutating(false);
    }
  }

  if (!active) return null;

  return (
    <section className="shelf-rail" aria-label={messages.shelvesLabel}>
      <div
        ref={gridRef}
        className={cn("shelf-grid", `shelf-grid--cols-${gridColumns}`)}
        data-cols={gridColumns}
        style={{
          gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
          ...(gridRows > 0
            ? { gridTemplateRows: `repeat(${gridRows}, minmax(7rem, auto))` }
            : null),
        }}
      >
        {visibleShelves.map((shelf) => {
          const shelfBooks = booksByShelf[shelf.ShelfID] ?? [];
          const viewMode =
            shelf.ViewMode === "list" ? ("list" as const) : ("spine" as const);
          return (
            <article
              key={shelf.ShelfID}
              data-shelf-board={shelf.ShelfID}
              className={cn(
                "shelf-board",
                shelf.ShelfID.startsWith("temp-") && "is-pending",
                dragId === shelf.ShelfID && "is-dragging",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                const bookPayload = parseBookDrag(e.dataTransfer);
                if (bookPayload) {
                  moveBook({
                    bookID: bookPayload.bookID,
                    fromShelfID: bookPayload.shelfID,
                    toShelfID: shelf.ShelfID,
                    toIndex: (booksByShelf[shelf.ShelfID] ?? []).length,
                  });
                  return;
                }
                onDropShelf(shelf.ShelfID);
              }}
            >
              {editingShelfID === shelf.ShelfID ? (
                <div className="shelf-board__edit">
                  <Input
                    value={shelfRename}
                    onChange={(e) => setShelfRename(e.target.value)}
                    maxLength={120}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void saveShelfRename(shelf.ShelfID);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={mutating}
                    onClick={() => void saveShelfRename(shelf.ShelfID)}
                  >
                    {messages.shelfSave}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={mutating}
                    onClick={() => setEditingShelfID(null)}
                  >
                    {messages.cancel}
                  </Button>
                </div>
              ) : (
                <div className="shelf-board__row">
                  <button
                    type="button"
                    className="shelf-board__grip"
                    data-shelf-grip
                    aria-label={messages.shelfDragHint}
                    title={messages.shelfDragHint}
                    disabled={shelf.ShelfID.startsWith("temp-") || mutating}
                    draggable={
                      !coarse && !shelf.ShelfID.startsWith("temp-") && !mutating
                    }
                    onPointerDown={(e) => {
                      if (!coarse || mutating) return;
                      if (shelf.ShelfID.startsWith("temp-")) return;
                      const fromID = shelf.ShelfID;
                      armTouchDrag(e, {
                        delay: 0,
                        hoverSelector: "[data-shelf-board]",
                        onEnd: () => setDragId(null),
                        onDrop: (target) => {
                          const board =
                            target?.closest<HTMLElement>("[data-shelf-board]");
                          const toID = board?.dataset.shelfBoard;
                          if (!toID || toID === fromID) return;
                          if (toID.startsWith("temp-")) return;
                          const list = [...shelves];
                          const from = list.findIndex((s) => s.ShelfID === fromID);
                          const to = list.findIndex((s) => s.ShelfID === toID);
                          if (from < 0 || to < 0) return;
                          const [item] = list.splice(from, 1);
                          list.splice(to, 0, item!);
                          void persistOrder(list);
                        },
                      });
                      setDragId(fromID);
                    }}
                    onDragStart={(e) => {
                      if (shelf.ShelfID.startsWith("temp-") || mutating) {
                        e.preventDefault();
                        return;
                      }
                      setDragId(shelf.ShelfID);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(SHELF_DRAG_MIME, shelf.ShelfID);
                      e.dataTransfer.setData("text/plain", shelf.ShelfID);
                      const board = e.currentTarget.closest(
                        ".shelf-board",
                      ) as HTMLElement | null;
                      if (board) {
                        e.dataTransfer.setDragImage(board, 24, 24);
                      }
                    }}
                    onDragEnd={() => setDragId(null)}
                  >
                    <GripVertical size={16} strokeWidth={2} />
                  </button>
                  <div className="shelf-board__main">
                    <div className="shelf-board__title-row">
                      <h3 className="shelf-board__name" dir="auto" title={shelf.Name}>
                        {shelf.Name}
                      </h3>
                      <BookCountBadge
                        count={shelfBooks.length}
                        label={messages.shelfBookCount}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="shelf-board__books">
                <ShelfBooks
                  books={shelfBooks}
                  shelfID={shelf.ShelfID}
                  onSelectBook={onSelectBook}
                  onReorder={moveBook}
                  disabled={mutating || shelf.ShelfID.startsWith("temp-")}
                  viewMode={viewMode}
                />
              </div>
              <div className="shelf-board__actions">
                  {!shelf.ShelfID.startsWith("temp-") ? (
                    <Link
                      href={`/books/new?libraryId=${encodeURIComponent(libraryID)}&schemeId=${encodeURIComponent(activeSchemeID)}&shelfId=${encodeURIComponent(shelf.ShelfID)}`}
                      className="scheme-icon-btn shelf-board__add"
                      aria-label={messages.shelfAddBook}
                      title={messages.shelfAddBook}
                      draggable={false}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Plus size={16} strokeWidth={2.25} />
                    </Link>
                  ) : null}
                  {!shelf.ShelfID.startsWith("temp-") ? (
                    <div className="scheme-menu shelf-board__menu">
                      <button
                        type="button"
                        className="scheme-icon-btn"
                        aria-label={messages.shelfMenu}
                        aria-expanded={shelfMenuID === shelf.ShelfID}
                        disabled={mutating}
                        onClick={() =>
                          setShelfMenuID((id) =>
                            id === shelf.ShelfID ? null : shelf.ShelfID,
                          )
                        }
                      >
                        <MoreHorizontal size={18} strokeWidth={2} />
                      </button>
                      {shelfMenuID === shelf.ShelfID ? (
                        <div className="scheme-menu__pop" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setEditingShelfID(shelf.ShelfID);
                              setShelfRename(shelf.Name);
                              setShelfMenuID(null);
                            }}
                          >
                            {messages.shelfRename}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShelfMenuID(null);
                              void persistShelfViewMode(
                                shelf.ShelfID,
                                viewMode === "list" ? "spine" : "list",
                              );
                            }}
                          >
                            {viewMode === "list"
                              ? "نمای عطف"
                              : "نمای فهرست"}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={visibleShelves.length <= 1 || mutating}
                            onClick={() => {
                              setShelfMenuID(null);
                              void deleteShelf(shelf.ShelfID);
                            }}
                          >
                            {messages.shelfDelete}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
              </div>
              <div className="shelf-board__ledge" aria-hidden />
            </article>
          );
        })}
      </div>

      <p className="shelf-rail__hint">{messages.bookDragHint}</p>

      <form
        className="shelf-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void addShelf();
        }}
      >
        <Label htmlFor="new-shelf" className="sr-only">
          {messages.shelfName}
        </Label>
        <Input
          id="new-shelf"
          ref={shelfInputRef}
          value={newShelfName}
          onChange={(e) => setNewShelfName(e.target.value)}
          maxLength={120}
          placeholder={messages.shelfName}
          disabled={mutating}
          autoComplete="off"
          aria-label={messages.shelfAdd}
        />
        <Button
          type="submit"
          size="sm"
          disabled={mutating}
          title={messages.shelfAdd}
          aria-label={messages.shelfAdd}
        >
          {mutating && newShelfName === ""
            ? messages.shelfAdding
            : messages.shelfAdd}
        </Button>
      </form>

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
