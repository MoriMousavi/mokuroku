"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { GripVertical, MoreHorizontal, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SHELF_SCHEME_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_SHELF_NAME } from "@/lib/library-defaults";
import { schemeKindLabel } from "@/lib/scheme-labels";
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
  initialSchemeID,
  initialShelves,
  messages,
}: {
  libraryID: string;
  schemes: SchemePanelScheme[];
  initialSchemeID: string;
  initialShelves: SchemePanelShelf[];
  messages: Messages;
}) {
  const [activeID, setActiveID] = useState(initialSchemeID);
  const [schemeList, setSchemeList] = useState(schemes);
  const [shelvesByScheme, setShelvesByScheme] = useState<
    Record<string, SchemePanelShelf[]>
  >(() => ({ [initialSchemeID]: initialShelves }));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [mutating, setMutating] = useState(false);
  const busy = pending || mutating;

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] =
    useState<(typeof SHELF_SCHEME_KINDS)[number]>("custom");
  const [makeDefault, setMakeDefault] = useState(false);

  const [schemeRename, setSchemeRename] = useState("");
  const [editingScheme, setEditingScheme] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");
  const [shelfMenuID, setShelfMenuID] = useState<string | null>(null);
  const shelfInputRef = useRef<HTMLInputElement>(null);
  const loadingSchemes = useRef(new Set<string>());
  const [dragId, setDragId] = useState<string | null>(null);

  const active = useMemo(
    () => schemeList.find((s) => s.ShelfSchemeID === activeID) ?? schemeList[0],
    [schemeList, activeID],
  );

  const schemeNames = useMemo(
    () => new Set(schemeList.map((s) => s.Name.trim())),
    [schemeList],
  );

  const shelves = (
    active ? (shelvesByScheme[active.ShelfSchemeID] ?? []) : []
  ).filter((shelf) => !schemeNames.has(shelf.Name.trim()));

  const gridColumns = Math.min(6, Math.max(1, active?.GridColumns ?? 1));
  const gridRows = Math.min(8, Math.max(0, active?.GridRows ?? 0));

  function setSchemeShelves(schemeID: string, next: SchemePanelShelf[]) {
    setShelvesByScheme((prev) => ({ ...prev, [schemeID]: next }));
  }

  async function loadShelves(schemeID: string, force = false) {
    if (!force && shelvesByScheme[schemeID]) return shelvesByScheme[schemeID];
    if (loadingSchemes.current.has(schemeID)) return;
    loadingSchemes.current.add(schemeID);
    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`);
      const data = (await res.json()) as {
        shelves?: SchemePanelShelf[];
      };
      if (res.ok && data.shelves) {
        setSchemeShelves(schemeID, data.shelves);
        return data.shelves;
      }
    } finally {
      loadingSchemes.current.delete(schemeID);
    }
    return shelvesByScheme[schemeID] ?? [];
  }

  function selectScheme(id: string) {
    if (id === activeID) return;
    setError(null);
    setEditingScheme(false);
    setEditingShelfID(null);
    setMenuOpen(false);
    setDragId(null);
    setActiveID(id);
    startTransition(() => {
      void loadShelves(id);
    });
  }

  async function createScheme() {
    setError(null);
    const schemeName = newName.trim();
    if (!schemeName) {
      setError(messages.schemeNameRequired);
      return;
    }
    setMutating(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: schemeName,
          schemeKind: newKind,
          makeDefault,
          initialShelfName: DEFAULT_SHELF_NAME,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scheme?: SchemePanelScheme;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok || !data.scheme) {
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.schemeCreateError,
        );
        return;
      }

      const scheme: SchemePanelScheme = {
        ...data.scheme,
        IsDefault: !!data.scheme.IsDefault,
        GridColumns: data.scheme.GridColumns ?? 1,
        GridRows: data.scheme.GridRows ?? 0,
      };
      setSchemeList((prev) => {
        const cleared = makeDefault
          ? prev.map((s) => ({ ...s, IsDefault: false }))
          : prev;
        return [...cleared, scheme];
      });

      const seedShelf =
        data.shelf && data.shelf.Name !== schemeName
          ? {
              ShelfID: data.shelf.ShelfID,
              Name: data.shelf.Name,
              BookCount: data.shelf.BookCount ?? 0,
            }
          : data.shelf
            ? {
                ShelfID: data.shelf.ShelfID,
                Name: DEFAULT_SHELF_NAME,
                BookCount: 0,
              }
            : {
                ShelfID: `seed-${scheme.ShelfSchemeID}`,
                Name: DEFAULT_SHELF_NAME,
                BookCount: 0,
              };

      setShelvesByScheme((prev) => ({
        ...prev,
        [scheme.ShelfSchemeID]: [seedShelf],
      }));
      setActiveID(scheme.ShelfSchemeID);
      setShowCreate(false);
      setNewName("");
      setMakeDefault(false);
      setEditingShelfID(null);
      setNewShelfName("");
    } finally {
      setMutating(false);
    }
  }

  async function saveSchemeRename() {
    if (!active) return;
    setError(null);
    if (!schemeRename.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    const previous = active.Name;
    const nextName = schemeRename.trim();
    setSchemeList((prev) =>
      prev.map((s) =>
        s.ShelfSchemeID === active.ShelfSchemeID
          ? { ...s, Name: nextName }
          : s,
      ),
    );
    setEditingScheme(false);
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      });
      if (!res.ok) {
        setSchemeList((prev) =>
          prev.map((s) =>
            s.ShelfSchemeID === active.ShelfSchemeID
              ? { ...s, Name: previous }
              : s,
          ),
        );
        setError(messages.schemeCreateError);
      }
    } finally {
      setMutating(false);
    }
  }

  async function makeSchemeDefault() {
    if (!active || active.IsDefault) return;
    setError(null);
    setMenuOpen(false);
    const schemeID = active.ShelfSchemeID;
    setSchemeList((prev) =>
      prev.map((s) => ({
        ...s,
        IsDefault: s.ShelfSchemeID === schemeID,
      })),
    );
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${schemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: true }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        setSchemeList((prev) =>
          prev.map((s) => ({
            ...s,
            IsDefault: s.ShelfSchemeID === activeID ? false : s.IsDefault,
          })),
        );
      }
    } finally {
      setMutating(false);
    }
  }

  async function saveGrid(nextCols: number, nextRows: number) {
    if (!active) return;
    const schemeID = active.ShelfSchemeID;
    const prevCols = active.GridColumns ?? 1;
    const prevRows = active.GridRows ?? 0;
    setSchemeList((list) =>
      list.map((s) =>
        s.ShelfSchemeID === schemeID
          ? { ...s, GridColumns: nextCols, GridRows: nextRows }
          : s,
      ),
    );
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${schemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gridColumns: nextCols,
          gridRows: nextRows,
        }),
      });
      if (!res.ok) {
        setSchemeList((list) =>
          list.map((s) =>
            s.ShelfSchemeID === schemeID
              ? { ...s, GridColumns: prevCols, GridRows: prevRows }
              : s,
          ),
        );
        setError(messages.schemeCreateError);
      }
    } finally {
      setMutating(false);
    }
  }

  async function persistOrder(schemeID: string, next: SchemePanelShelf[]) {
    const previous = shelvesByScheme[schemeID] ?? [];
    setSchemeShelves(schemeID, next);
    setMutating(true);
    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: next.map((s) => s.ShelfID) }),
      });
      if (!res.ok) {
        setSchemeShelves(schemeID, previous);
        setError(messages.shelfReorderError);
      }
    } finally {
      setMutating(false);
    }
  }

  async function moveShelf(shelfID: string, direction: -1 | 1) {
    if (!active) return;
    const schemeID = active.ShelfSchemeID;
    const list = [...(shelvesByScheme[schemeID] ?? [])];
    const index = list.findIndex((s) => s.ShelfID === shelfID);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item!);
    await persistOrder(schemeID, list);
  }

  function onDropShelf(targetID: string) {
    if (!active || !dragId || dragId === targetID) {
      setDragId(null);
      return;
    }
    if (dragId.startsWith("temp-") || targetID.startsWith("temp-")) {
      setDragId(null);
      return;
    }
    const schemeID = active.ShelfSchemeID;
    const list = [...(shelvesByScheme[schemeID] ?? [])];
    const from = list.findIndex((s) => s.ShelfID === dragId);
    const to = list.findIndex((s) => s.ShelfID === targetID);
    if (from < 0 || to < 0) {
      setDragId(null);
      return;
    }
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item!);
    setDragId(null);
    void persistOrder(schemeID, list);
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

    const schemeID = active.ShelfSchemeID;
    const tempID = `temp-${Date.now()}`;
    const optimistic: SchemePanelShelf = {
      ShelfID: tempID,
      Name: name,
      BookCount: 0,
    };
    const previous = shelvesByScheme[schemeID] ?? [];

    setSchemeShelves(schemeID, [...previous, optimistic]);
    setNewShelfName("");
    setMutating(true);

    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json()) as {
        error?: string;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok || !data.shelf) {
        setSchemeShelves(schemeID, previous);
        setNewShelfName(name);
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.shelfCreateError,
        );
        return;
      }
      setSchemeShelves(schemeID, [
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
    if (!active) return;
    setError(null);
    const name = shelfRename.trim();
    if (!name) {
      setError(messages.shelfNameRequired);
      return;
    }

    const schemeID = active.ShelfSchemeID;
    const previous = shelvesByScheme[schemeID] ?? [];
    setSchemeShelves(
      schemeID,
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
        setSchemeShelves(schemeID, previous);
        setError(messages.shelfRenameError);
      }
    } finally {
      setMutating(false);
    }
  }

  if (!active) return null;

  return (
    <section className="scheme-stage" aria-label={messages.schemesLabel}>
      <p className="scheme-section-label">{messages.schemesLabel}</p>
      <div className="scheme-toolbar">
        <div
          className="scheme-segment"
          role="tablist"
          aria-label={messages.schemesLabel}
        >
          {schemeList.map((scheme) => (
            <button
              key={scheme.ShelfSchemeID}
              type="button"
              role="tab"
              aria-selected={scheme.ShelfSchemeID === active.ShelfSchemeID}
              title={scheme.Name}
              className={cn(
                "scheme-segment__item",
                scheme.ShelfSchemeID === active.ShelfSchemeID && "is-active",
              )}
              disabled={busy && scheme.ShelfSchemeID !== active.ShelfSchemeID}
              onClick={() => selectScheme(scheme.ShelfSchemeID)}
            >
              {scheme.IsDefault ? (
                <Star
                  size={12}
                  strokeWidth={2}
                  className="scheme-segment__star"
                  aria-hidden
                />
              ) : null}
              <span>{scheme.Name}</span>
            </button>
          ))}
        </div>

        <div className="scheme-toolbar__actions">
          <div className="scheme-menu">
            <button
              type="button"
              className="scheme-icon-btn"
              aria-label={messages.schemeRename}
              title={messages.schemeRename}
              aria-expanded={menuOpen}
              disabled={mutating}
              onClick={() => {
                setMenuOpen((v) => !v);
                setShowCreate(false);
              }}
            >
              <MoreHorizontal size={18} strokeWidth={2} />
            </button>
            {menuOpen ? (
              <div className="scheme-menu__pop" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setEditingScheme(true);
                    setSchemeRename(active.Name);
                    setMenuOpen(false);
                  }}
                >
                  {messages.schemeRename}
                </button>
                {!active.IsDefault ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void makeSchemeDefault()}
                  >
                    {messages.schemeSetDefault}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="scheme-text-btn"
            aria-label={messages.schemeCreate}
            title={messages.schemeCreate}
            disabled={mutating}
            onClick={() => {
              setShowCreate((v) => !v);
              setMenuOpen(false);
              setError(null);
            }}
          >
            <Plus size={16} strokeWidth={2.25} />
            <span>{messages.schemeCreate}</span>
          </button>
        </div>
      </div>

      <p className="scheme-kind-line">
        {schemeKindLabel(active.SchemeKind, messages)}
      </p>

      {showCreate ? (
        <div className="scheme-sheet">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-name">{messages.schemeName}</Label>
              <Input
                id="scheme-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-kind">{messages.schemeKind}</Label>
              <select
                id="scheme-kind"
                className="scheme-select"
                value={newKind}
                onChange={(e) =>
                  setNewKind(e.target.value as (typeof SHELF_SCHEME_KINDS)[number])
                }
              >
                {SHELF_SCHEME_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {schemeKindLabel(kind, messages)}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={makeDefault}
                onChange={(e) => setMakeDefault(e.target.checked)}
              />
              {messages.schemeSetDefault}
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={mutating}
                onClick={() => void createScheme()}
              >
                {mutating ? messages.schemeCreating : messages.schemeCreateSubmit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={mutating}
                onClick={() => setShowCreate(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {editingScheme ? (
        <div className="scheme-sheet">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              value={schemeRename}
              onChange={(e) => setSchemeRename(e.target.value)}
              maxLength={120}
              autoFocus
            />
            <Button
              type="button"
              disabled={mutating}
              onClick={() => void saveSchemeRename()}
            >
              {messages.schemeSave}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={mutating}
              onClick={() => setEditingScheme(false)}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="shelf-rail" aria-label={messages.shelvesLabel}>
        <div className="shelf-rail__head">
          <p className="scheme-section-label">{messages.shelvesLabel}</p>
          <div className="shelf-grid-controls" aria-label={messages.shelfGridLabel}>
            <label className="shelf-grid-controls__field">
              <span>{messages.shelfGridCols}</span>
              <select
                value={gridColumns}
                disabled={mutating}
                onChange={(e) =>
                  void saveGrid(Number(e.target.value), gridRows)
                }
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="shelf-grid-controls__field">
              <span>{messages.shelfGridRows}</span>
              <select
                value={gridRows}
                disabled={mutating}
                onChange={(e) =>
                  void saveGrid(gridColumns, Number(e.target.value))
                }
              >
                <option value={0}>{messages.shelfGridRowsAuto}</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div
          className="shelf-grid"
          style={{
            gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
            ...(gridRows > 0
              ? { gridTemplateRows: `repeat(${gridRows}, minmax(4.5rem, auto))` }
              : null),
          }}
        >
          {shelves.map((shelf, index) => (
            <article
              key={shelf.ShelfID}
              className={cn(
                "shelf-board",
                shelf.ShelfID.startsWith("temp-") && "is-pending",
                dragId === shelf.ShelfID && "is-dragging",
              )}
              draggable={!shelf.ShelfID.startsWith("temp-") && !mutating}
              onDragStart={() => setDragId(shelf.ShelfID)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                onDropShelf(shelf.ShelfID);
              }}
              title={messages.shelfDragHint}
            >
              <div className="shelf-board__ledge" aria-hidden />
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
                  <span className="shelf-board__grip" aria-hidden>
                    <GripVertical size={16} strokeWidth={2} />
                  </span>
                  <div className="shelf-board__main">
                    <h3 className="shelf-board__name">{shelf.Name}</h3>
                    <span className="shelf-count-tag">
                      {shelf.BookCount ?? 0} {messages.shelfBookCount}
                    </span>
                  </div>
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
                            disabled={index === shelves.length - 1}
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
            </article>
          ))}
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
      </div>

      {error ? (
        <p className="scheme-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
