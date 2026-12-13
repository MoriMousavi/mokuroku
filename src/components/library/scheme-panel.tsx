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
import type { Messages } from "@/lib/i18n";
import {
  deleteLayoutBlock,
  flattenLayoutBookIDs,
  materializeShelfLayout,
  moveBookInLayout,
  newLayoutBlock,
  parseShelfLayout,
  serializeShelfLayout,
  type ShelfLayout,
  type ShelfLayoutBlock,
} from "@/lib/shelf-layout";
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
  LayoutJson?: string;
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
  const [layoutEditShelfID, setLayoutEditShelfID] = useState<string | null>(
    null,
  );
  const coarse = useCoarsePointer();
  const gridRef = useRef<HTMLDivElement>(null);
  useTouchDragScrollLock(gridRef);

  async function persistShelfPresentation(
    shelfID: string,
    patch: { viewMode?: "spine" | "list"; layout?: ReturnType<typeof parseShelfLayout> },
  ) {
    setMutating(true);
    setError(null);
    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          viewMode: patch.viewMode,
          layout: patch.layout,
        }),
      });
      if (!res.ok) {
        setError(messages.shelfRenameError);
        return;
      }
      const data = (await res.json()) as {
        shelf?: { ViewMode?: string; LayoutJson?: string };
      };
      setShelves((prev) =>
        prev.map((s) =>
          s.ShelfID === shelfID
            ? {
                ...s,
                ViewMode: data.shelf?.ViewMode ?? patch.viewMode ?? s.ViewMode,
                LayoutJson:
                  data.shelf?.LayoutJson ??
                  (patch.layout
                    ? serializeShelfLayout(patch.layout)
                    : s.LayoutJson),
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

  function layoutForShelf(shelf: SchemePanelShelf, bookIDs: string[]) {
    return materializeShelfLayout(parseShelfLayout(shelf.LayoutJson), bookIDs);
  }

  function persistLayoutAndOrder(
    shelfID: string,
    nextBlocks: ShelfLayoutBlock[],
    previousBooks: Record<string, ShelfBookVisual[]>,
  ) {
    const flatIDs = flattenLayoutBookIDs(nextBlocks);
    const byId = new Map(
      (previousBooks[shelfID] ?? []).map((b) => [b.BookID, b]),
    );
    const ordered = flatIDs
      .map((id) => byId.get(id))
      .filter((b): b is ShelfBookVisual => !!b);
    // Keep any books missing from layout at the end.
    for (const b of previousBooks[shelfID] ?? []) {
      if (!flatIDs.includes(b.BookID)) ordered.push(b);
    }
    const nextBooks = { ...previousBooks, [shelfID]: ordered };
    setBooksByShelf(nextBooks);
    onBooksChange?.(nextBooks);
    const layout: ShelfLayout = { Version: 1, Blocks: nextBlocks };
    setShelves((prev) =>
      prev.map((s) =>
        s.ShelfID === shelfID
          ? { ...s, LayoutJson: serializeShelfLayout(layout) }
          : s,
      ),
    );
    void persistShelfPresentation(shelfID, { layout });
    void persistBookOrders(previousBooks, nextBooks, [shelfID]);
  }

  function moveBook(payload: {
    bookID: string;
    fromShelfID: string;
    toShelfID: string;
    toIndex: number;
    toBlockID?: string;
  }) {
    if (mutating) return;
    const previous = booksByShelf;
    const fromList = [...(previous[payload.fromShelfID] ?? [])];
    const fromIndex = fromList.findIndex((b) => b.BookID === payload.bookID);
    if (fromIndex < 0) return;

    const [moved] = fromList.splice(fromIndex, 1);
    if (!moved) return;

    let toList =
      payload.fromShelfID === payload.toShelfID
        ? fromList
        : [...(previous[payload.toShelfID] ?? [])];

    let insertAt = Math.max(0, Math.min(payload.toIndex, toList.length));
    if (
      payload.fromShelfID === payload.toShelfID &&
      fromIndex < insertAt
    ) {
      insertAt -= 1;
    }

    if (
      payload.fromShelfID === payload.toShelfID &&
      fromIndex === insertAt &&
      !payload.toBlockID
    ) {
      return;
    }

    toList.splice(insertAt, 0, { ...moved, ShelfID: payload.toShelfID });

    const next: Record<string, ShelfBookVisual[]> = {
      ...previous,
      [payload.fromShelfID]:
        payload.fromShelfID === payload.toShelfID ? toList : fromList,
      [payload.toShelfID]: toList,
    };

    // Same-shelf free layout: rewrite LayoutJson BookIDs so H/V blocks stick.
    if (
      payload.fromShelfID === payload.toShelfID &&
      payload.toBlockID
    ) {
      const shelf = shelves.find((s) => s.ShelfID === payload.toShelfID);
      if (shelf) {
        const current = layoutForShelf(
          shelf,
          (previous[payload.toShelfID] ?? []).map((b) => b.BookID),
        );
        const nextBlocks = moveBookInLayout(
          current,
          payload.bookID,
          payload.toBlockID,
          payload.toIndex,
        );
        persistLayoutAndOrder(payload.toShelfID, nextBlocks, previous);
        return;
      }
    }

    if (payload.fromShelfID === payload.toShelfID) {
      const shelf = shelves.find((s) => s.ShelfID === payload.toShelfID);
      if (shelf) {
        const current = layoutForShelf(
          shelf,
          (previous[payload.toShelfID] ?? []).map((b) => b.BookID),
        );
        if (current.length > 1) {
          // Flat reorder across multi-block shelf: rebuild block membership
          // by walking the new flat order while keeping block boundaries.
          const sizes = current.map((b) => b.BookIDs.length);
          const flat = toList.map((b) => b.BookID);
          let offset = 0;
          const nextBlocks = current.map((block, i) => {
            const slice = flat.slice(offset, offset + sizes[i]!);
            offset += sizes[i]!;
            return { ...block, BookIDs: slice };
          });
          // Leftovers (size drift) go to last block.
          if (offset < flat.length) {
            const last = nextBlocks[nextBlocks.length - 1]!;
            last.BookIDs.push(...flat.slice(offset));
          }
          persistLayoutAndOrder(payload.toShelfID, nextBlocks, previous);
          return;
        }
      }
    }

    // Cross-shelf: drop from source layout and append into target layout.
    if (payload.fromShelfID !== payload.toShelfID) {
      for (const shelfID of [payload.fromShelfID, payload.toShelfID]) {
        const shelf = shelves.find((s) => s.ShelfID === shelfID);
        if (!shelf) continue;
        const ids = (next[shelfID] ?? []).map((b) => b.BookID);
        const blocks = layoutForShelf(shelf, ids);
        const layout: ShelfLayout = { Version: 1, Blocks: blocks };
        setShelves((prev) =>
          prev.map((s) =>
            s.ShelfID === shelfID
              ? { ...s, LayoutJson: serializeShelfLayout(layout) }
              : s,
          ),
        );
        void persistShelfPresentation(shelfID, { layout });
      }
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
        {visibleShelves.map((shelf, index) => {
          const shelfBooks = booksByShelf[shelf.ShelfID] ?? [];
          const viewMode =
            shelf.ViewMode === "list" ? ("list" as const) : ("spine" as const);
          const layoutBlocks = materializeShelfLayout(
            parseShelfLayout(shelf.LayoutJson),
            shelfBooks.map((b) => b.BookID),
          );
          const layoutEditing = layoutEditShelfID === shelf.ShelfID;
          const booksById = new Map(shelfBooks.map((b) => [b.BookID, b]));
          return (
            <article
              key={shelf.ShelfID}
              data-shelf-board={shelf.ShelfID}
              className={cn(
                "shelf-board",
                shelf.ShelfID.startsWith("temp-") && "is-pending",
                dragId === shelf.ShelfID && "is-dragging",
                layoutEditing && "is-layout-editing",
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
                {viewMode === "list" ? (
                  <ShelfBooks
                    books={
                      layoutBlocks.length <= 1
                        ? shelfBooks
                        : layoutBlocks.flatMap((block) =>
                            block.BookIDs.map((id) => booksById.get(id)).filter(
                              (b): b is ShelfBookVisual => !!b,
                            ),
                          )
                    }
                    shelfID={shelf.ShelfID}
                    onSelectBook={onSelectBook}
                    onReorder={moveBook}
                    disabled={mutating || shelf.ShelfID.startsWith("temp-")}
                    viewMode="list"
                    orientation="horizontal"
                  />
                ) : layoutBlocks.length <= 1 && !layoutEditing ? (
                  <ShelfBooks
                    books={
                      layoutBlocks.length <= 1
                        ? shelfBooks
                        : layoutBlocks.flatMap((block) =>
                            block.BookIDs.map((id) => booksById.get(id)).filter(
                              (b): b is ShelfBookVisual => !!b,
                            ),
                          )
                    }
                    shelfID={shelf.ShelfID}
                    onSelectBook={onSelectBook}
                    onReorder={moveBook}
                    disabled={mutating || shelf.ShelfID.startsWith("temp-")}
                    viewMode="spine"
                    orientation={layoutBlocks[0]?.Orientation ?? "horizontal"}
                  />
                ) : (
                  <div className="shelf-layout-blocks">
                    {layoutBlocks.map((block) => {
                      const blockBooks = block.BookIDs.map((id) =>
                        booksById.get(id),
                      ).filter((b): b is ShelfBookVisual => !!b);
                      return (
                        <div
                          key={block.BlockID}
                          className={cn(
                            "shelf-layout-block",
                            `shelf-layout-block--${block.Orientation}`,
                          )}
                          data-layout-block={block.BlockID}
                          onDragOver={(e) => {
                            if (!layoutEditing) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(e) => {
                            if (!layoutEditing) return;
                            e.preventDefault();
                            e.stopPropagation();
                            const bookPayload = parseBookDrag(e.dataTransfer);
                            if (!bookPayload) return;
                            moveBook({
                              bookID: bookPayload.bookID,
                              fromShelfID: bookPayload.shelfID,
                              toShelfID: shelf.ShelfID,
                              toIndex: block.BookIDs.length,
                              toBlockID: block.BlockID,
                            });
                          }}
                        >
                          {layoutEditing ? (
                            <div className="shelf-layout-block__bar">
                              <span>
                                {block.Orientation === "vertical"
                                  ? "بلوک عمودی"
                                  : "بلوک افقی"}
                              </span>
                              <div className="shelf-layout-block__bar-actions">
                                <button
                                  type="button"
                                  className="directory-card__text-btn"
                                  disabled={mutating}
                                  onClick={() => {
                                    const nextBlocks: ShelfLayoutBlock[] =
                                      layoutBlocks.map((b) =>
                                        b.BlockID === block.BlockID
                                          ? {
                                              ...b,
                                              Orientation:
                                                b.Orientation === "vertical"
                                                  ? "horizontal"
                                                  : "vertical",
                                            }
                                          : b,
                                      );
                                    void persistShelfPresentation(
                                      shelf.ShelfID,
                                      {
                                        layout: {
                                          Version: 1,
                                          Blocks: nextBlocks,
                                        },
                                      },
                                    );
                                  }}
                                >
                                  چرخش جهت
                                </button>
                                <button
                                  type="button"
                                  className="directory-card__text-btn"
                                  disabled={mutating || layoutBlocks.length <= 1}
                                  onClick={() => {
                                    const nextBlocks = deleteLayoutBlock(
                                      layoutBlocks,
                                      block.BlockID,
                                    );
                                    persistLayoutAndOrder(
                                      shelf.ShelfID,
                                      nextBlocks,
                                      booksByShelf,
                                    );
                                  }}
                                >
                                  حذف بلوک
                                </button>
                              </div>
                            </div>
                          ) : null}
                          <ShelfBooks
                            books={blockBooks}
                            shelfID={shelf.ShelfID}
                            onSelectBook={onSelectBook}
                            onReorder={(payload) => {
                              if (payload.toShelfID !== shelf.ShelfID) {
                                moveBook(payload);
                                return;
                              }
                              moveBook({
                                ...payload,
                                toBlockID: block.BlockID,
                                toIndex: payload.toIndex,
                              });
                            }}
                            disabled={
                              mutating || shelf.ShelfID.startsWith("temp-")
                            }
                            viewMode="spine"
                            orientation={block.Orientation}
                            laidFlat={block.Orientation === "horizontal"}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
                {layoutEditing ? (
                  <div className="shelf-layout-edit-actions">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={mutating}
                      onClick={() => {
                        const next = [
                          ...layoutBlocks,
                          newLayoutBlock("horizontal", layoutBlocks.length),
                        ];
                        void persistShelfPresentation(shelf.ShelfID, {
                          layout: { Version: 1, Blocks: next },
                        });
                      }}
                    >
                      افزودن بلوک افقی
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={mutating}
                      onClick={() => {
                        const next = [
                          ...layoutBlocks,
                          newLayoutBlock("vertical", layoutBlocks.length),
                        ];
                        void persistShelfPresentation(shelf.ShelfID, {
                          layout: { Version: 1, Blocks: next },
                        });
                      }}
                    >
                      افزودن بلوک عمودی
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={mutating}
                      onClick={() => setLayoutEditShelfID(null)}
                    >
                      پایان ویرایش چیدمان
                    </Button>
                  </div>
                ) : null}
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
                              void persistShelfPresentation(shelf.ShelfID, {
                                viewMode:
                                  viewMode === "list" ? "spine" : "list",
                              });
                            }}
                          >
                            {viewMode === "list"
                              ? "نمای عطف"
                              : "نمای فهرست"}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShelfMenuID(null);
                              setLayoutEditShelfID((id) =>
                                id === shelf.ShelfID ? null : shelf.ShelfID,
                              );
                            }}
                          >
                            {layoutEditing
                              ? "پایان ویرایش چیدمان"
                              : "ویرایش چیدمان آزاد"}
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
