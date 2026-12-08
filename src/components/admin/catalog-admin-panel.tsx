"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ImageSlot } from "@/components/ui/image-slot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

type ChangeRow = {
  ChangeRequestID: string;
  EntityKind: string;
  EntityID: string | null;
  Action: string;
  PayloadJson: string;
  SubmittedByUserID: string;
  CreatedDateTime: string;
};

type Draft = {
  name: string;
  nameEn: string;
  notes: string;
  personKind: string;
  photoPath: string | null;
};

function parseDraft(payloadJson: string): Draft {
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(payloadJson || "{}") as Record<string, unknown>;
  } catch {
    payload = {};
  }
  return {
    name: String(payload.name ?? payload.nameFa ?? "").trim(),
    nameEn: String(payload.nameEn ?? "").trim(),
    notes: String(payload.notes ?? "").trim(),
    personKind: String(payload.personKind ?? "author").trim() || "author",
    photoPath:
      typeof payload.photoPath === "string" && payload.photoPath
        ? payload.photoPath
        : null,
  };
}

function kindLabel(kind: string, messages: Messages): string {
  if (kind === "publisher") return messages.kindPublisher;
  if (kind === "person") return messages.kindPerson;
  return kind;
}

function actionLabel(action: string, messages: Messages): string {
  if (action === "create") return messages.adminCatalogActionCreate;
  if (action === "update") return messages.adminCatalogActionUpdate;
  return action;
}

function roleLabel(role: string, messages: Messages): string {
  if (role === "translator") return messages.kindTranslator;
  if (role === "author") return messages.kindAuthor;
  return role;
}

export function CatalogAdminPanel({ messages }: { messages: Messages }) {
  const [items, setItems] = useState<ChangeRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/catalog-changes");
    const data = (await res.json()) as { items?: ChangeRow[] };
    if (!res.ok) return;
    const next = data.items ?? [];
    setItems(next);
    setDrafts((prev) => {
      const mapped: Record<string, Draft> = {};
      for (const item of next) {
        mapped[item.ChangeRequestID] =
          prev[item.ChangeRequestID] ?? parseDraft(item.PayloadJson);
      }
      return mapped;
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const empty = useMemo(() => items.length === 0, [items.length]);

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? parseDraft("{}")), ...patch },
    }));
  }

  function payloadFromDraft(item: ChangeRow, draft: Draft) {
    let base: Record<string, unknown> = {};
    try {
      base = JSON.parse(item.PayloadJson || "{}") as Record<string, unknown>;
    } catch {
      base = {};
    }
    const next: Record<string, unknown> = {
      ...base,
      name: draft.name.trim(),
      nameEn: draft.nameEn.trim(),
      photoPath: draft.photoPath,
    };
    if (item.EntityKind === "person") {
      next.nameFa = draft.name.trim();
      next.personKind = draft.personKind;
      next.roles = [draft.personKind];
    } else if (item.EntityKind === "publisher") {
      next.notes = draft.notes.trim();
    }
    return next;
  }

  async function uploadPhoto(id: string, file: File) {
    setUploadingId(id);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/catalog-changes/upload", {
        method: "POST",
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        photoPath?: string;
        error?: string;
      };
      if (!res.ok || !data.photoPath) {
        setError(messages.adminCatalogPhotoError);
        return;
      }
      updateDraft(id, { photoPath: data.photoPath });
    } finally {
      setUploadingId(null);
    }
  }

  async function review(
    item: ChangeRow,
    decision: "approved" | "rejected",
  ) {
    const draft = drafts[item.ChangeRequestID] ?? parseDraft(item.PayloadJson);
    if (decision === "approved" && !draft.name.trim()) {
      setError(messages.adminCatalogNameRequired);
      return;
    }
    setBusyId(item.ChangeRequestID);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/catalog-changes/${item.ChangeRequestID}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            payload: payloadFromDraft(item, draft),
          }),
        },
      );
      if (!res.ok) {
        setError(messages.adminCatalogReviewError);
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="directory-panel" dir="rtl">
      <section className="directory-create">
        <h2 className="directory-create__title">{messages.adminCatalogTitle}</h2>
        {error ? (
          <p className="settings-card__error" role="alert">
            {error}
          </p>
        ) : null}
        {empty ? (
          <p className="directory-empty">{messages.adminCatalogEmpty}</p>
        ) : (
          <ul className="admin-queue">
            {items.map((item) => {
              const draft =
                drafts[item.ChangeRequestID] ?? parseDraft(item.PayloadJson);
              const busy = busyId === item.ChangeRequestID;
              const uploading = uploadingId === item.ChangeRequestID;
              const photoUrl = draft.photoPath
                ? `/api/covers/${draft.photoPath}`
                : null;
              const isPerson = item.EntityKind === "person";
              const isPublisher = item.EntityKind === "publisher";
              return (
                <li key={item.ChangeRequestID} className="admin-queue__item">
                  <div className="admin-queue__meta">
                    <strong>
                      {kindLabel(item.EntityKind, messages)}
                      {isPerson
                        ? ` · ${roleLabel(draft.personKind, messages)}`
                        : ""}
                    </strong>
                    <span>
                      {actionLabel(item.Action, messages)}
                      {item.EntityID
                        ? ` · ${item.EntityID.slice(0, 8)}…`
                        : ""}
                    </span>
                  </div>

                  <div className="admin-queue__form">
                    <ImageSlot
                      src={photoUrl}
                      shape="avatar"
                      initial={draft.name}
                      busy={uploading}
                      busyLabel={
                        isPublisher
                          ? messages.publisherPhotoUploading
                          : messages.personPhotoUploading
                      }
                      changeLabel={
                        isPublisher
                          ? messages.publisherPhotoChange
                          : messages.personPhotoChange
                      }
                      emptyLabel={
                        isPublisher
                          ? messages.adminCatalogLogoHint
                          : messages.adminCatalogPhotoHint
                      }
                      onFile={(file) =>
                        void uploadPhoto(item.ChangeRequestID, file)
                      }
                    />

                    <div className="admin-queue__fields">
                      <div>
                        <Label htmlFor={`admin-name-${item.ChangeRequestID}`}>
                          {isPublisher
                            ? messages.publisherName
                            : messages.personName}
                        </Label>
                        <Input
                          id={`admin-name-${item.ChangeRequestID}`}
                          value={draft.name}
                          maxLength={300}
                          onChange={(e) =>
                            updateDraft(item.ChangeRequestID, {
                              name: e.target.value,
                            })
                          }
                        />
                      </div>

                      <div>
                        <Label
                          htmlFor={`admin-name-en-${item.ChangeRequestID}`}
                        >
                          {isPublisher
                            ? messages.publisherNameLatin
                            : messages.personNameLatin}
                        </Label>
                        <Input
                          id={`admin-name-en-${item.ChangeRequestID}`}
                          value={draft.nameEn}
                          maxLength={300}
                          dir="ltr"
                          onChange={(e) =>
                            updateDraft(item.ChangeRequestID, {
                              nameEn: e.target.value,
                            })
                          }
                        />
                      </div>

                      {isPerson ? (
                        <div>
                          <Label
                            htmlFor={`admin-role-${item.ChangeRequestID}`}
                          >
                            {messages.personRoles}
                          </Label>
                          <select
                            id={`admin-role-${item.ChangeRequestID}`}
                            className="person-form__select"
                            value={draft.personKind}
                            onChange={(e) =>
                              updateDraft(item.ChangeRequestID, {
                                personKind: e.target.value,
                              })
                            }
                          >
                            <option value="author">{messages.kindAuthor}</option>
                            <option value="translator">
                              {messages.kindTranslator}
                            </option>
                            <option value="other">
                              {messages.personKindOther}
                            </option>
                          </select>
                        </div>
                      ) : null}

                      {isPublisher ? (
                        <div>
                          <Label
                            htmlFor={`admin-notes-${item.ChangeRequestID}`}
                          >
                            {messages.publisherNotes}
                          </Label>
                          <Input
                            id={`admin-notes-${item.ChangeRequestID}`}
                            value={draft.notes}
                            maxLength={2000}
                            onChange={(e) =>
                              updateDraft(item.ChangeRequestID, {
                                notes: e.target.value,
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="directory-create__actions">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || uploading}
                      onClick={() => void review(item, "approved")}
                    >
                      {messages.adminCatalogApprove}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy || uploading}
                      onClick={() => void review(item, "rejected")}
                    >
                      {messages.adminCatalogReject}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
