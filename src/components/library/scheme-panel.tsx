"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SHELF_SCHEME_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { schemeKindLabel } from "@/lib/scheme-labels";
import { cn } from "@/lib/utils";

export type SchemePanelScheme = {
  ShelfSchemeID: string;
  Name: string;
  SchemeKind: string;
  IsDefault: boolean;
};

export type SchemePanelShelf = {
  ShelfID: string;
  Name: string;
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
  const router = useRouter();
  const [activeID, setActiveID] = useState(initialSchemeID);
  const [shelves, setShelves] = useState(initialShelves);
  const [schemeList, setSchemeList] = useState(schemes);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] =
    useState<(typeof SHELF_SCHEME_KINDS)[number]>("custom");
  const [makeDefault, setMakeDefault] = useState(false);

  const [schemeRename, setSchemeRename] = useState("");
  const [editingScheme, setEditingScheme] = useState(false);

  const [newShelfName, setNewShelfName] = useState("");
  const [editingShelfID, setEditingShelfID] = useState<string | null>(null);
  const [shelfRename, setShelfRename] = useState("");

  const active = useMemo(
    () => schemeList.find((s) => s.ShelfSchemeID === activeID) ?? schemeList[0],
    [schemeList, activeID],
  );

  async function selectScheme(id: string) {
    setError(null);
    setActiveID(id);
    setEditingScheme(false);
    setEditingShelfID(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`);
      const data = (await res.json()) as {
        schemes?: Array<SchemePanelScheme & { shelves: SchemePanelShelf[] }>;
      };
      if (res.ok && data.schemes) {
        setSchemeList(
          data.schemes.map((s) => ({
            ShelfSchemeID: s.ShelfSchemeID,
            Name: s.Name,
            SchemeKind: s.SchemeKind,
            IsDefault: !!s.IsDefault,
          })),
        );
        const match = data.schemes.find((s) => s.ShelfSchemeID === id);
        setShelves(match?.shelves ?? []);
      }
    } finally {
      setBusy(false);
    }
  }

  async function createScheme() {
    setError(null);
    if (!newName.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/libraries/${libraryID}/schemes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          schemeKind: newKind,
          makeDefault,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scheme?: SchemePanelScheme;
        shelf?: SchemePanelShelf;
      };
      if (!res.ok) {
        setError(
          data.error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.schemeCreateError,
        );
        return;
      }
      if (!data.scheme) {
        setError(messages.schemeCreateError);
        return;
      }
      setShowCreate(false);
      setNewName("");
      setMakeDefault(false);
      router.refresh();
      await selectScheme(data.scheme.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function saveSchemeRename() {
    if (!active) return;
    setError(null);
    if (!schemeRename.trim()) {
      setError(messages.schemeNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: schemeRename.trim() }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        return;
      }
      setEditingScheme(false);
      router.refresh();
      await selectScheme(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function makeSchemeDefault() {
    if (!active) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ makeDefault: true }),
      });
      if (!res.ok) {
        setError(messages.schemeCreateError);
        return;
      }
      router.refresh();
      await selectScheme(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function addShelf() {
    if (!active) return;
    setError(null);
    if (!newShelfName.trim()) {
      setError(messages.shelfNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/schemes/${active.ShelfSchemeID}/shelves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newShelfName.trim() }),
      });
      if (!res.ok) {
        setError(
          (await res.json()).error === "name_rejected"
            ? messages.libraryNameRejected
            : messages.shelfCreateError,
        );
        return;
      }
      setNewShelfName("");
      router.refresh();
      await selectScheme(active.ShelfSchemeID);
    } finally {
      setBusy(false);
    }
  }

  async function saveShelfRename(shelfID: string) {
    setError(null);
    if (!shelfRename.trim()) {
      setError(messages.shelfNameRequired);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/shelves/${shelfID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: shelfRename.trim() }),
      });
      if (!res.ok) {
        setError(messages.shelfRenameError);
        return;
      }
      setEditingShelfID(null);
      if (active) {
        router.refresh();
        await selectScheme(active.ShelfSchemeID);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!active) return null;

  return (
    <section className="scheme-panel" aria-label={messages.schemesLabel}>
      <div className="scheme-panel__head">
        <p className="scheme-panel__label">{messages.schemesLabel}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            setShowCreate((v) => !v);
            setError(null);
          }}
        >
          {messages.schemeCreate}
        </Button>
      </div>

      <div className="scheme-tabs" role="tablist" aria-label={messages.schemesLabel}>
        {schemeList.map((scheme) => (
          <button
            key={scheme.ShelfSchemeID}
            type="button"
            role="tab"
            aria-selected={scheme.ShelfSchemeID === active.ShelfSchemeID}
            className={cn(
              "scheme-tab",
              scheme.ShelfSchemeID === active.ShelfSchemeID && "is-active",
            )}
            disabled={busy}
            onClick={() => selectScheme(scheme.ShelfSchemeID)}
          >
            <span>{scheme.Name}</span>
            {scheme.IsDefault ? (
              <span className="scheme-tab__badge">{messages.defaultBadge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {showCreate ? (
        <div className="scheme-card">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="scheme-name">{messages.schemeName}</Label>
              <Input
                id="scheme-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={120}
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
              <Button type="button" disabled={busy} onClick={createScheme}>
                {busy ? messages.schemeCreating : messages.schemeCreateSubmit}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setShowCreate(false)}
              >
                {messages.cancel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="scheme-card">
        <div className="scheme-card__meta">
          <div>
            <p className="scheme-card__title">{active.Name}</p>
            <p className="scheme-card__sub">
              {schemeKindLabel(active.SchemeKind, messages)}
              {active.IsDefault ? ` · ${messages.schemeIsDefault}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!active.IsDefault ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={makeSchemeDefault}
              >
                {messages.schemeSetDefault}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setEditingScheme((v) => !v);
                setSchemeRename(active.Name);
              }}
            >
              {messages.schemeRename}
            </Button>
          </div>
        </div>

        {editingScheme ? (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              value={schemeRename}
              onChange={(e) => setSchemeRename(e.target.value)}
              maxLength={120}
            />
            <Button type="button" disabled={busy} onClick={saveSchemeRename}>
              {messages.schemeSave}
            </Button>
          </div>
        ) : null}

        <p className="library-shelves__label mt-5">{messages.shelvesLabel}</p>
        <ul className="scheme-shelf-list">
          {shelves.map((shelf) => (
            <li key={shelf.ShelfID} className="scheme-shelf-item">
              {editingShelfID === shelf.ShelfID ? (
                <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={shelfRename}
                    onChange={(e) => setShelfRename(e.target.value)}
                    maxLength={120}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => saveShelfRename(shelf.ShelfID)}
                  >
                    {messages.shelfSave}
                  </Button>
                </div>
              ) : (
                <>
                  <span>{shelf.Name}</span>
                  <button
                    type="button"
                    className="scheme-shelf-rename"
                    disabled={busy}
                    onClick={() => {
                      setEditingShelfID(shelf.ShelfID);
                      setShelfRename(shelf.Name);
                    }}
                  >
                    {messages.shelfRename}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="new-shelf">{messages.shelfName}</Label>
            <Input
              id="new-shelf"
              className="mt-1"
              value={newShelfName}
              onChange={(e) => setNewShelfName(e.target.value)}
              maxLength={120}
            />
          </div>
          <Button type="button" disabled={busy} onClick={addShelf}>
            {busy ? messages.shelfAdding : messages.shelfAdd}
          </Button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 text-sm text-[var(--color-danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
