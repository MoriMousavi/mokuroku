"use client";

import { useCallback, useEffect, useState } from "react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

type GenreRow = {
  GenreID: string;
  GenreGroupID: string;
  Title: string;
  Description: string;
  IsActive: boolean;
  BookCount: number;
  GroupTitle: string;
};

type GroupRow = {
  GenreGroupID: string;
  Title: string;
  Description: string;
  IsActive: boolean;
  Genres: GenreRow[];
};

export function GenreAdminPanel({ messages }: { messages: Messages }) {
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [newGroupTitle, setNewGroupTitle] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGenreTitle, setNewGenreTitle] = useState("");
  const [newGenreDesc, setNewGenreDesc] = useState("");
  const [newGenreGroupID, setNewGenreGroupID] = useState("");

  const [editGroupID, setEditGroupID] = useState<string | null>(null);
  const [editGroupTitle, setEditGroupTitle] = useState("");
  const [editGroupDesc, setEditGroupDesc] = useState("");

  const [editGenreID, setEditGenreID] = useState<string | null>(null);
  const [editGenreTitle, setEditGenreTitle] = useState("");
  const [editGenreDesc, setEditGenreDesc] = useState("");
  const [editGenreGroupID, setEditGenreGroupID] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/genres");
    const data = (await res.json()) as { groups?: GroupRow[]; error?: string };
    if (!res.ok) {
      setError(messages.genreAdminLoadError);
      return;
    }
    setGroups(data.groups ?? []);
    if (!newGenreGroupID && (data.groups?.length ?? 0) > 0) {
      setNewGenreGroupID(data.groups![0]!.GenreGroupID);
    }
  }, [messages.genreAdminLoadError, newGenreGroupID]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createGroup() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/admin/genres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "group",
          title: newGroupTitle,
          description: newGroupDesc,
        }),
      });
      if (!res.ok) {
        setError(messages.genreAdminSaveError);
        return;
      }
      setNewGroupTitle("");
      setNewGroupDesc("");
      setOk(messages.genreAdminSaved);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function createGenre() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/admin/genres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          genreGroupID: newGenreGroupID,
          title: newGenreTitle,
          description: newGenreDesc,
        }),
      });
      if (!res.ok) {
        setError(messages.genreAdminSaveError);
        return;
      }
      setNewGenreTitle("");
      setNewGenreDesc("");
      setOk(messages.genreAdminSaved);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup() {
    if (!editGroupID) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch(`/api/admin/genre-groups/${editGroupID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editGroupTitle,
          description: editGroupDesc,
        }),
      });
      if (!res.ok) {
        setError(messages.genreAdminSaveError);
        return;
      }
      setEditGroupID(null);
      setOk(messages.genreAdminSaved);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveGenre() {
    if (!editGenreID) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch(`/api/admin/genres/${editGenreID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editGenreTitle,
          description: editGenreDesc,
          genreGroupID: editGenreGroupID,
        }),
      });
      if (!res.ok) {
        setError(messages.genreAdminSaveError);
        return;
      }
      setEditGenreID(null);
      setOk(messages.genreAdminSaved);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function setGroupActive(groupID: string, isActive: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/genre-groups/${groupID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!res.ok) {
        setError(messages.genreAdminSaveError);
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function setGenreActive(genreID: string, isActive: boolean) {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      if (!isActive) {
        const res = await fetch(`/api/admin/genres/${genreID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deactivate: true }),
        });
        const data = (await res.json()) as {
          bookCount?: number;
          error?: string;
        };
        if (!res.ok) {
          setError(messages.genreAdminSaveError);
          return;
        }
        if ((data.bookCount ?? 0) > 0) {
          setOk(messages.genreAdminDeactivatedInUse);
        } else {
          setOk(messages.genreAdminSaved);
        }
      } else {
        const res = await fetch(`/api/admin/genres/${genreID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: true }),
        });
        if (!res.ok) {
          setError(messages.genreAdminSaveError);
          return;
        }
        setOk(messages.genreAdminSaved);
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="genre-admin" dir="rtl">
      {error ? <p className="settings-card__error">{error}</p> : null}
      {ok ? <p className="book-sheet__inline-ok">{ok}</p> : null}

      <section className="settings-card">
        <h2 className="settings-card__title">{messages.genreAdminNewGroup}</h2>
        <div className="add-book__grid">
          <div className="add-book__field">
            <Label htmlFor="new-gg-title">{messages.genreAdminTitle}</Label>
            <Input
              id="new-gg-title"
              value={newGroupTitle}
              onChange={(e) => setNewGroupTitle(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="add-book__field">
            <Label htmlFor="new-gg-desc">{messages.genreAdminDescription}</Label>
            <Input
              id="new-gg-desc"
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <div className="settings-card__actions">
          <Button
            type="button"
            disabled={busy || !newGroupTitle.trim()}
            onClick={() => void createGroup()}
          >
            {messages.genreAdminAddGroup}
          </Button>
        </div>
      </section>

      <section className="settings-card">
        <h2 className="settings-card__title">{messages.genreAdminNewGenre}</h2>
        <div className="add-book__grid">
          <div className="add-book__field">
            <Label htmlFor="new-g-group">{messages.genreAdminGroup}</Label>
            <select
              id="new-g-group"
              className="scheme-select"
              value={newGenreGroupID}
              disabled={busy}
              onChange={(e) => setNewGenreGroupID(e.target.value)}
            >
              {groups.map((g) => (
                <option key={g.GenreGroupID} value={g.GenreGroupID}>
                  {g.Title}
                  {!g.IsActive ? ` (${messages.genreAdminInactive})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="add-book__field">
            <Label htmlFor="new-g-title">{messages.genreAdminTitle}</Label>
            <Input
              id="new-g-title"
              value={newGenreTitle}
              onChange={(e) => setNewGenreTitle(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="add-book__field add-book__field--wide">
            <Label htmlFor="new-g-desc">{messages.genreAdminDescription}</Label>
            <Input
              id="new-g-desc"
              value={newGenreDesc}
              onChange={(e) => setNewGenreDesc(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>
        <div className="settings-card__actions">
          <Button
            type="button"
            disabled={busy || !newGenreTitle.trim() || !newGenreGroupID}
            onClick={() => void createGenre()}
          >
            {messages.genreAdminAddGenre}
          </Button>
        </div>
      </section>

      {groups.map((group) => (
        <section key={group.GenreGroupID} className="settings-card">
          <div className="genre-admin__group-head">
            <h2 className="settings-card__title">
              {group.Title}
              {!group.IsActive ? (
                <span className="genre-admin__badge">
                  {messages.genreAdminInactive}
                </span>
              ) : null}
            </h2>
            <div className="genre-admin__actions">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setEditGroupID(group.GenreGroupID);
                  setEditGroupTitle(group.Title);
                  setEditGroupDesc(group.Description ?? "");
                }}
              >
                {messages.genreAdminEdit}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void setGroupActive(group.GenreGroupID, !group.IsActive)
                }
              >
                {group.IsActive
                  ? messages.genreAdminDeactivate
                  : messages.genreAdminActivate}
              </Button>
            </div>
          </div>
          {group.Description ? (
            <p className="settings-card__hint">{group.Description}</p>
          ) : null}

          {editGroupID === group.GenreGroupID ? (
            <div className="genre-admin__edit">
              <Label>{messages.genreAdminTitle}</Label>
              <Input
                value={editGroupTitle}
                onChange={(e) => setEditGroupTitle(e.target.value)}
                disabled={busy}
              />
              <Label>{messages.genreAdminDescription}</Label>
              <Input
                value={editGroupDesc}
                onChange={(e) => setEditGroupDesc(e.target.value)}
                disabled={busy}
              />
              <div className="settings-card__actions">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveGroup()}
                >
                  {messages.genreAdminSave}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditGroupID(null)}
                >
                  {messages.genreAdminCancel}
                </Button>
              </div>
            </div>
          ) : null}

          <ul className="genre-admin__list">
            {group.Genres.map((genre) => (
              <li key={genre.GenreID} className="genre-admin__item">
                <div className="genre-admin__item-main">
                  <div className="genre-admin__item-title">
                    <strong>{genre.Title}</strong>
                    {!genre.IsActive ? (
                      <span className="genre-admin__badge">
                        {messages.genreAdminInactive}
                      </span>
                    ) : null}
                    <BookCountBadge
                      count={genre.BookCount}
                      label={messages.shelfBookCount}
                    />
                  </div>
                  {genre.Description ? (
                    <p className="settings-card__hint">{genre.Description}</p>
                  ) : null}
                </div>
                <div className="genre-admin__actions">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setEditGenreID(genre.GenreID);
                      setEditGenreTitle(genre.Title);
                      setEditGenreDesc(genre.Description ?? "");
                      setEditGenreGroupID(genre.GenreGroupID);
                    }}
                  >
                    {messages.genreAdminEdit}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void setGenreActive(genre.GenreID, !genre.IsActive)
                    }
                  >
                    {genre.IsActive
                      ? messages.genreAdminDeactivate
                      : messages.genreAdminActivate}
                  </Button>
                </div>

                {editGenreID === genre.GenreID ? (
                  <div className="genre-admin__edit">
                    <Label>{messages.genreAdminTitle}</Label>
                    <Input
                      value={editGenreTitle}
                      onChange={(e) => setEditGenreTitle(e.target.value)}
                      disabled={busy}
                    />
                    <Label>{messages.genreAdminDescription}</Label>
                    <Input
                      value={editGenreDesc}
                      onChange={(e) => setEditGenreDesc(e.target.value)}
                      disabled={busy}
                    />
                    <Label>{messages.genreAdminMoveGroup}</Label>
                    <select
                      className="scheme-select"
                      value={editGenreGroupID}
                      disabled={busy}
                      onChange={(e) => setEditGenreGroupID(e.target.value)}
                    >
                      {groups.map((g) => (
                        <option key={g.GenreGroupID} value={g.GenreGroupID}>
                          {g.Title}
                        </option>
                      ))}
                    </select>
                    <div className="settings-card__actions">
                      <Button
                        type="button"
                        disabled={busy}
                        onClick={() => void saveGenre()}
                      >
                        {messages.genreAdminSave}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setEditGenreID(null)}
                      >
                        {messages.genreAdminCancel}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
