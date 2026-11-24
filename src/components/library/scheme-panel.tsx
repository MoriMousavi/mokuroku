"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { GripVertical, MoreHorizontal, Plus } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import {
  ShelfBooks,
  type ShelfBookVisual,
} from "@/components/library/shelf-books";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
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
};

export function SchemePanel({
  libraryID,
  schemes,
  activeSchemeID,
  initialShelves,
  booksByShelf,
  schemeNames,
  messages,
  onSelectBook,
}: {
  libraryID: string;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  initialShelves: SchemePanelShelf[];
  booksByShelf: Record<string, ShelfBookVisual[]>;
  schemeNames: string[];
  messages: Messages;
  onSelectBook?: (bookID: string) => void;
}) {
  const [shelves, setShelves] = useState(initialShelves);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);
  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");
  const [shelfMenuID, setShelfMenuID] = useState<string | null>(null);
  const shelfInputRef = useRef<HTMLInputElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);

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

  async function moveShelf(shelfID: string, direction: -1 | 1) {
    const list = [...shelves];
    const index = list.findIndex((s) => s.ShelfID === shelfID);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item!);
    await persistOrder(list);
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
        className="shelf-grid"
        style={{
          gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
          ...(gridRows > 0
            ? { gridTemplateRows: `repeat(${gridRows}, minmax(7rem, auto))` }
            : null),
        }}
      >
        {visibleShelves.map((shelf, index) => {
          const shelfBooks = booksByShelf[shelf.ShelfID] ?? [];
          const count = shelf.BookCount ?? shelfBooks.length;
          return (
            <article
              key={shelf.ShelfID}
              className={cn(
                "shelf-board",
                shelf.ShelfID.startsWith("temp-") && "is-pending",
                dragId === shelf.ShelfID && "is-dragging",
              )}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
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
                    draggable={!shelf.ShelfID.startsWith("temp-") && !mutating}
                    onDragStart={(e) => {
                      if (shelf.ShelfID.startsWith("temp-") || mutating) {
                        e.preventDefault();
                        return;
                      }
                      setDragId(shelf.ShelfID);
                      e.dataTransfer.effectAllowed = "move";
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
                    <h3 className="shelf-board__name">{shelf.Name}</h3>
                  </div>
                  <BookCountBadge count={count} />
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
                            disabled={index === 0}
                            onClick={() => {
                              setShelfMenuID(null);
                              void moveShelf(shelf.ShelfID, -1);
                            }}
                          >
                            {messages.shelfMoveUp}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={index === visibleShelves.length - 1}
                            onClick={() => {
                              setShelfMenuID(null);
                              void moveShelf(shelf.ShelfID, 1);
                            }}
                          >
                            {messages.shelfMoveDown}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}

              <div
                className="shelf-board__books"
                draggable={false}
                onDragStart={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <ShelfBooks books={shelfBooks} onSelectBook={onSelectBook} />
              </div>
              <div className="shelf-board__ledge" aria-hidden />
            </article>
          );
        })}
      </div>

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
