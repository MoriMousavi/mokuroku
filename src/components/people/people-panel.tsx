"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookLink } from "@/components/library/book-links";
import { Camera, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import {
  deathDateFromForm,
  deathYearsFromDeathDate,
  emptyPersonFormValues,
  parseYearInput,
  PersonFormFields,
  type PersonFormValues,
  validatePersonForm,
} from "@/components/people/person-form-fields";
import { BookRating } from "@/components/ui/book-rating";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeRating } from "@/lib/rating";
import { PERSON_KINDS, type PersonKind } from "@/lib/db/schema";
import {
  countryFlagEmoji,
  ageAtDeath,
  parseAwardList,
  parseTitleList,
} from "@/lib/catalogs/person-fields";
import { countryLabel, DEFAULT_NATIONALITY } from "@/lib/catalogs/countries";
import { rolesFromPerson } from "@/lib/catalogs/person-roles";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type PersonRow = {
  PersonID: string;
  Name: string;
  NameFa?: string;
  NameEn?: string;
  NameOriginal?: string;
  PersonKind: string;
  Roles?: string;
  Nationality?: string;
  BirthYearGregorian?: number | null;
  BirthYearJalali?: number | null;
  BirthPlace?: string;
  DeathDate?: string;
  DeathPlace?: string;
  ResidenceCountry?: string;
  ResidenceCity?: string;
  Residence?: string;
  Awards?: string;
  Titles?: string;
  Notes: string;
  PhotoPath?: string | null;
  UserRating?: number | null;
  BookCount?: number;
  CanEdit?: boolean;
};

type PersonBook = { BookID: string; Title: string; Author: string };

function personKindLabel(kind: string, messages: Messages) {
  if (kind === "poet") return messages.personKindPoet;
  if (kind === "translator") return messages.personKindTranslator;
  if (kind === "playwright") return messages.personKindPlaywright;
  if (kind === "screenwriter") return messages.personKindScreenwriter;
  if (kind === "corrector") return messages.personKindCorrector;
  if (kind === "compiler") return messages.personKindCompiler;
  if (kind === "editor") return messages.personKindEditor;
  if (kind === "other") return messages.personKindOther;
  return messages.personKindAuthor;
}

function formFromPerson(person: PersonRow): PersonFormValues {
  const death = deathYearsFromDeathDate(person.DeathDate);
  return {
    name: person.NameFa || person.Name,
    nameEn: person.NameEn || "",
    nationality: person.Nationality || DEFAULT_NATIONALITY,
    birthYearGregorian:
      person.BirthYearGregorian != null
        ? String(person.BirthYearGregorian)
        : "",
    birthYearJalali:
      person.BirthYearJalali != null ? String(person.BirthYearJalali) : "",
    birthPlace: person.BirthPlace || "",
    deathYearGregorian: death.deathYearGregorian,
    deathYearJalali: death.deathYearJalali,
    deathPlace: person.DeathPlace || "",
    residenceCountry: person.ResidenceCountry || "",
    residenceCity: person.ResidenceCity || "",
    residence: person.Residence || "",
    roles: rolesFromPerson(person),
    awards: parseAwardList(person.Awards),
    titles: parseTitleList(person.Titles),
    notes: person.Notes || "",
    userRating: person.UserRating ?? null,
  };
}

function payloadFromForm(values: PersonFormValues) {
  const gy = parseYearInput(values.birthYearGregorian);
  const jy = parseYearInput(values.birthYearJalali);
  return {
    name: values.name.trim(),
    nameFa: values.name.trim(),
    nameEn: values.nameEn.trim(),
    roles: values.roles,
    personKind: (values.roles[0] as PersonKind) || "author",
    nationality: values.nationality || DEFAULT_NATIONALITY,
    birthYearGregorian: gy,
    birthYearJalali: jy,
    birthPlace: values.birthPlace.trim(),
    deathDate: deathDateFromForm(values),
    deathPlace: values.deathPlace.trim(),
    residenceCountry: values.residenceCountry.trim(),
    residenceCity: values.residenceCity.trim(),
    residence: values.residence.trim(),
    awards: values.awards,
    titles: values.titles,
    notes: values.notes.trim(),
    userRating: values.userRating,
  };
}

function mapFormError(
  code: string | null,
  messages: Messages,
): string | null {
  if (!code) return null;
  if (code === "name_required") return messages.personNameRequired;
  if (code === "invalid_birth_year") return messages.personBirthYearInvalid;
  if (code === "birth_years_mismatch") return messages.personBirthYearsMismatch;
  if (code === "invalid_death_date") return messages.personDeathDateInvalid;
  if (code === "duplicate_name") return messages.sharedDuplicateName;
  if (code === "shared_readonly") return messages.sharedForbidden;
  return messages.personCreateError;
}

function DetailRow({
  label,
  value,
  empty,
  dir,
}: {
  label: string;
  value?: string | null;
  empty: string;
  dir?: "ltr" | "rtl";
}) {
  const text = (value ?? "").trim();
  return (
    <div className="person-detail__row">
      <dt>{label}</dt>
      <dd dir={dir}>{text || empty}</dd>
    </div>
  );
}

function CollapsibleNotes({
  text,
  messages,
}: {
  text: string;
  messages: Messages;
}) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 160 || text.split("\n").length > 3;
  if (!long) {
    return <p className="directory-card__notes">{text}</p>;
  }
  return (
    <div className="directory-card__notes-wrap">
      <p
        className={cn(
          "directory-card__notes",
          !expanded && "is-collapsed",
        )}
      >
        {text}
      </p>
      <button
        type="button"
        className="directory-card__text-btn"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? messages.personNotesLess : messages.personNotesMore}
      </button>
    </div>
  );
}

function PersonCard({
  person,
  messages,
  onUpdated,
  autoOpen = false,
}: {
  person: PersonRow;
  messages: Messages;
  onUpdated: () => void;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [books, setBooks] = useState<PersonBook[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<PersonFormValues>(() =>
    formFromPerson(person),
  );
  const [photoPath, setPhotoPath] = useState(person.PhotoPath ?? null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(formFromPerson(person));
    setPhotoPath(person.PhotoPath ?? null);
  }, [person]);

  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpen && !autoOpened.current) {
      autoOpened.current = true;
      void expand(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  async function expand(next: boolean) {
    setOpen(next);
    if (next && books === null) {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/people/${encodeURIComponent(person.PersonID)}/books`,
        );
        const data = (await res.json()) as { books?: PersonBook[] };
        if (res.ok) setBooks(data.books ?? []);
      } finally {
        setLoading(false);
      }
    }
  }

  async function save() {
    const invalid = validatePersonForm(form);
    if (invalid) {
      setError(mapFormError(invalid, messages));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/people/${person.PersonID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          canEdit
            ? payloadFromForm(form)
            : { notes: form.notes.trim(), userRating: form.userRating },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(mapFormError(data.error ?? "create_failed", messages));
        return;
      }
      setEditing(false);
      onUpdated();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(messages.personDeleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/people/${person.PersonID}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          data.error === "in_use_by_others"
            ? messages.sharedInUseByOthers
            : data.error === "shared_readonly"
              ? messages.sharedForbidden
              : messages.personDeleteError,
        );
        return;
      }
      onUpdated();
    } catch {
      setError(messages.personDeleteError);
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/people/${person.PersonID}/photo`, {
        method: "POST",
        body,
      });
      const data = (await res.json()) as { photoPath?: string };
      if (res.ok && data.photoPath) {
        setPhotoPath(data.photoPath);
        onUpdated();
      }
    } finally {
      setUploading(false);
    }
  }

  const canEdit = person.CanEdit !== false;
  const photoUrl = photoPath ? `/api/covers/${photoPath}` : null;
  const count = person.BookCount ?? 0;
  const roles = rolesFromPerson(person);
  const displayName = person.NameFa || person.Name;
  const nationality = person.Nationality || DEFAULT_NATIONALITY;
  const flag = countryFlagEmoji(nationality);
  const titles = parseTitleList(person.Titles);
  const awards = parseAwardList(person.Awards);
  const age = ageAtDeath(person.BirthYearGregorian, person.DeathDate);
  const deathLabel = person.DeathDate
    ? [
        person.DeathDate,
        person.DeathPlace?.trim() || null,
        age != null
          ? messages.personAgeAtDeathValue.replace("{n}", String(age))
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const residenceLabel =
    person.Residence?.trim() ||
    [person.ResidenceCity, countryLabel(person.ResidenceCountry || "")]
      .filter(Boolean)
      .join("، ");

  return (
    <article
      className={cn(
        "person-accordion",
        open && "is-open",
        editing && "is-editing",
      )}
    >
      <div className="person-accordion__summary">
        <label
          className="directory-card__avatar-wrap person-accordion__avatar"
          onClick={(e) => e.stopPropagation()}
        >
          <span
            className={cn(
              "directory-card__avatar",
              !photoUrl && "is-initial",
            )}
          >
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" />
            ) : (
              displayName.slice(0, 1)
            )}
          </span>
          {canEdit ? (
            <span className="directory-card__avatar-action">
              <Camera size={14} strokeWidth={2} aria-hidden />
              <span>
                {uploading
                  ? messages.personPhotoUploading
                  : messages.personPhotoChange}
              </span>
            </span>
          ) : null}
          <input
            type="file"
            accept="image/*"
            disabled={uploading || !canEdit}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadPhoto(file);
              e.target.value = "";
            }}
          />
        </label>

        <button
          type="button"
          className="person-accordion__toggle"
          aria-expanded={open}
          onClick={() => void expand(!open)}
        >
          <div className="person-accordion__heading">
            <h3 className="directory-card__name">{displayName}</h3>
            {flag ? (
              <span
                className="directory-card__flag person-accordion__flag"
                title={countryLabel(nationality)}
                aria-label={countryLabel(nationality)}
              >
                {flag}
                <span className="person-accordion__flag-label">
                  {countryLabel(nationality)}
                </span>
              </span>
            ) : null}
          </div>
          {roles.length > 0 ? (
            <p className="directory-card__roles person-accordion__roles">
              {roles.map((r) => personKindLabel(r, messages)).join(" · ")}
            </p>
          ) : null}
          {person.NameEn ? (
            <p className="directory-card__alt-names" dir="ltr">
              {person.NameEn}
            </p>
          ) : null}
          <div className="person-accordion__summary-meta">
            <BookCountBadge count={count} label={messages.personBooksLabel} />
            <span className="person-accordion__hint">
              {open
                ? messages.personCollapseDetails
                : messages.personExpandDetails}
            </span>
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </button>
      </div>

      {editing ? (
        <div className="person-accordion__panel directory-card__edit">
          <h4 className="directory-create__title">{messages.personFormTitle}</h4>
          <PersonFormFields
            values={form}
            messages={messages}
            disabled={busy}
            coreDisabled={!canEdit}
            autoFocusName
            onChange={(partial) =>
              setForm((prev) => ({ ...prev, ...partial }))
            }
            photoSlot={
              <label className="person-form__photo">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploading || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadPhoto(file);
                    e.target.value = "";
                  }}
                />
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="" />
                ) : (
                  <span>{messages.personPhoto}</span>
                )}
              </label>
            }
          />
          {!canEdit ? (
            <p className="directory-card__status">
              {messages.sharedReadOnlyNote}
            </p>
          ) : null}
          {error ? <p className="settings-card__error">{error}</p> : null}
          <div className="directory-card__edit-actions">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void save()}
            >
              {messages.personSave}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError(null);
                setForm(formFromPerson(person));
              }}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : open ? (
        <div className="person-accordion__panel">
          <div className="person-accordion__rating">
            <BookRating
              value={person.UserRating ?? null}
              clearLabel={messages.entityRatingClear}
              onChange={(userRating) => {
                void (async () => {
                  const res = await fetch(`/api/people/${person.PersonID}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      userRating: normalizeRating(userRating),
                    }),
                  });
                  if (res.ok) onUpdated();
                })();
              }}
            />
          </div>

          <section className="person-detail">
            <h4 className="person-detail__title">
              {messages.personLifeSection}
            </h4>
            <dl className="person-detail__list">
              <DetailRow
                label={messages.personBirthPlace}
                value={person.BirthPlace}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personBirthYearGregorian}
                value={
                  person.BirthYearGregorian != null
                    ? String(person.BirthYearGregorian)
                    : ""
                }
                empty={messages.personDetailEmpty}
                dir="ltr"
              />
              <DetailRow
                label={messages.personBirthYearJalali}
                value={
                  person.BirthYearJalali != null
                    ? String(person.BirthYearJalali)
                    : ""
                }
                empty={messages.personDetailEmpty}
                dir="ltr"
              />
              <DetailRow
                label={messages.personDeathYearGregorian}
                value={deathLabel || person.DeathDate}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personDeathPlace}
                value={person.DeathPlace}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personAgeAtDeath}
                value={
                  age != null
                    ? messages.personAgeAtDeathValue.replace(
                        "{n}",
                        String(age),
                      )
                    : ""
                }
                empty={messages.personDetailEmpty}
              />
            </dl>
          </section>

          <section className="person-detail">
            <h4 className="person-detail__title">
              {messages.personResidenceSection}
            </h4>
            <dl className="person-detail__list">
              <DetailRow
                label={messages.personNationality}
                value={countryLabel(nationality)}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personResidenceCountry}
                value={
                  person.ResidenceCountry
                    ? countryLabel(person.ResidenceCountry)
                    : ""
                }
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personResidenceCity}
                value={person.ResidenceCity}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personResidence}
                value={residenceLabel}
                empty={messages.personDetailEmpty}
              />
            </dl>
          </section>

          <section className="person-detail">
            <h4 className="person-detail__title">
              {messages.personHonorsSection}
            </h4>
            <dl className="person-detail__list">
              <DetailRow
                label={messages.personRoles}
                value={roles
                  .map((r) => personKindLabel(r, messages))
                  .join(" · ")}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personTitles}
                value={titles.join(" · ")}
                empty={messages.personDetailEmpty}
              />
              <DetailRow
                label={messages.personAwards}
                value={awards.join(" · ")}
                empty={messages.personDetailEmpty}
              />
            </dl>
          </section>

          <section className="person-detail">
            <h4 className="person-detail__title">
              {messages.personAboutSection}
            </h4>
            {person.Notes.trim() ? (
              <CollapsibleNotes text={person.Notes} messages={messages} />
            ) : (
              <p className="directory-card__status">
                {messages.personDetailEmpty}
              </p>
            )}
          </section>

          <section className="person-detail">
            <h4 className="person-detail__title">
              {messages.personBooksSection}
            </h4>
            <div className="directory-card__books person-accordion__books">
              {loading ? (
                <p className="directory-card__status">
                  {messages.personBooksLoading}
                </p>
              ) : books && books.length === 0 ? (
                <p className="directory-card__status">
                  {messages.personBooksEmpty}
                </p>
              ) : (
                <ul>
                  {books?.map((b) => (
                    <li key={b.BookID}>
                      <BookLink
                        bookID={b.BookID}
                        className="directory-card__book-link"
                      >
                        {b.Title}
                        {b.Author.trim() ? ` — ${b.Author}` : ""}
                      </BookLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <div className="directory-card__meta person-accordion__actions">
            <button
              type="button"
              className="directory-card__text-btn"
              onClick={() => {
                setEditing(true);
                if (!open) void expand(true);
              }}
            >
              {messages.personEdit}
            </button>
            {canEdit ? (
              <button
                type="button"
                className="directory-card__text-btn is-danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                {messages.personDelete}
              </button>
            ) : null}
          </div>
          {error ? (
            <p className="directory-card__status" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function PeoplePanel({
  messages,
  initialQuery = "",
}: {
  messages: Messages;
  initialQuery?: string;
}) {
  const [kind, setKind] = useState<"" | PersonKind>("");
  const [query, setQuery] = useState(initialQuery);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [form, setForm] = useState<PersonFormValues>(emptyPersonFormValues);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/people?${params.toString()}`);
    const data = (await res.json()) as { people?: PersonRow[] };
    if (res.ok) setPeople(data.people ?? []);
  }, [kind, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!pendingPhoto) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingPhoto);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingPhoto]);

  async function create() {
    const invalid = validatePersonForm(form);
    if (invalid) {
      setError(mapFormError(invalid, messages));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadFromForm(form)),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        person?: PersonRow;
        existing?: boolean;
      };
      if (!res.ok || !data.person) {
        setError(mapFormError(data.error ?? "create_failed", messages));
        return;
      }
      if (pendingPhoto) {
        const body = new FormData();
        body.append("file", pendingPhoto);
        await fetch(`/api/people/${data.person.PersonID}/photo`, {
          method: "POST",
          body,
        });
      }
      setForm(emptyPersonFormValues());
      setPendingPhoto(null);
      setShowCreate(false);
      setNotice(data.existing ? messages.sharedReusedNotice : null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="directory-panel">
      {messages.personDirectoryHint ? (
        <p className="directory-panel__hint">{messages.personDirectoryHint}</p>
      ) : null}

      <div className="directory-toolbar">
        <div className="directory-toolbar__search">
          <Search size={16} aria-hidden />
          <Input
            value={query}
            placeholder={messages.personSearchPlaceholder}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={messages.personSearchPlaceholder}
          />
        </div>
        <div className="directory-toolbar__filters" role="group">
          <button
            type="button"
            className={cn("directory-chip", kind === "" && "is-active")}
            onClick={() => setKind("")}
          >
            {messages.personFilterAll}
          </button>
          {PERSON_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className={cn("directory-chip", kind === k && "is-active")}
              onClick={() => setKind(k)}
            >
              {personKindLabel(k, messages)}
            </button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setShowCreate((v) => !v)}
        >
          <Plus size={16} aria-hidden />
          {messages.personCreate}
        </Button>
      </div>

      {showCreate ? (
        <div className="directory-create">
          <h2 className="directory-create__title">{messages.personFormTitle}</h2>
          <PersonFormFields
            values={form}
            messages={messages}
            disabled={busy}
            autoFocusName
            onChange={(partial) =>
              setForm((prev) => ({ ...prev, ...partial }))
            }
            photoSlot={
              <label className="person-form__photo">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    setPendingPhoto(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                {photoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoPreview} alt="" />
                ) : (
                  <span>{messages.personPhoto}</span>
                )}
              </label>
            }
          />
          {error ? <p className="settings-card__error">{error}</p> : null}
          <div className="directory-create__actions">
            <Button type="button" disabled={busy} onClick={() => void create()}>
              {busy ? messages.personCreating : messages.personCreate}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setShowCreate(false);
                setError(null);
                setForm(emptyPersonFormValues());
                setPendingPhoto(null);
              }}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="directory-panel__hint">{notice}</p> : null}

      {people.length === 0 ? (
        <p className="directory-empty">{messages.personEmpty}</p>
      ) : (
        <div className="directory-grid person-accordion-list">
          {people.map((p) => (
            <PersonCard
              key={p.PersonID}
              person={p}
              messages={messages}
              autoOpen={
                !!initialQuery.trim() &&
                (people.length === 1 ||
                  p.Name.trim() === initialQuery.trim())
              }
              onUpdated={() => void load()}
            />
          ))}
        </div>
      )}
    </div>
  );
}
