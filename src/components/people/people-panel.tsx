"use client";

import { CoverThumbnailImage } from "@/components/ui/cover-thumbnail";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CatalogWorkEditor } from "@/components/catalog/catalog-work-fields";
import { parseCatalogWorks } from "@/lib/catalogs/catalog-works";
import { PersonBookGroups, type PersonBookItem } from "@/components/library/person-book-groups";
import { Camera, ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";
import { useSheetZIndex } from "@/lib/use-sheet-z-index";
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
import { HonorPicker, RatingWithHonor } from "@/components/ui/honor-picker";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { CountryFlag } from "@/components/marks/country-flag";
import { ListLoading } from "@/components/ui/list-loading";
import { RatingBadge } from "@/components/ui/rating-badge";
import {
  AwardMarks,
  HonorMark,
  honorMarkLabel,
} from "@/components/marks/prize-marks";
import { Button } from "@/components/ui/button";
import { CheckFilter } from "@/components/ui/check-filter";
import { Input } from "@/components/ui/input";
import { MAJOR_AWARDS } from "@/lib/catalogs/awards";
import { normalizeRating } from "@/lib/rating";
import { PERSON_KINDS, type PersonKind } from "@/lib/db/schema";
import {
  countryFlagSrc,
  ageAtDeath,
  composePlace,
  parseAwardList,
  parseTitleList,
} from "@/lib/catalogs/person-fields";
import {
  parseRelatedLinks,
  serializeRelatedLinks,
} from "@/lib/catalogs/related-links";
import { gregorianYearToHijriYear } from "@/lib/dates/hijri";
import { gregorianYearToJalaliYear } from "@/lib/dates/jalali";
import { countryLabel, DEFAULT_NATIONALITY } from "@/lib/catalogs/countries";
import { rolesFromPerson } from "@/lib/catalogs/person-roles";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type PersonRow = {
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
  BirthYearHijri?: number | null;
  BirthIsBeforeChrist?: boolean;
  DeathYearHijri?: number | null;
  DeathIsBeforeChrist?: boolean;
  BirthPlace?: string;
  DeathDate?: string;
  DeathPlace?: string;
  ResidenceCountry?: string;
  ResidenceCity?: string;
  Residence?: string;
  Awards?: string;
  Titles?: string;
  Works?: string;
  RelatedLinks?: string;
  MythicTier?: string;
  BirthCountry?: string;
  BirthCity?: string;
  DeathCountry?: string;
  DeathCity?: string;
  Notes: string;
  PhotoPath?: string | null;
  UserRating?: number | null;
  BookCount?: number;
  CanEdit?: boolean;
};

type PersonBook = PersonBookItem & {
  BookID: string;
};

function personKindLabel(kind: string, messages: Messages) {
  if (kind === "poet") return messages.personKindPoet;
  if (kind === "translator") return messages.personKindTranslator;
  if (kind === "playwright") return messages.personKindPlaywright;
  if (kind === "screenwriter") return messages.personKindScreenwriter;
  if (kind === "philosopher") return messages.personKindPhilosopher;
  if (kind === "literary_critic") return messages.personKindLiteraryCritic;
  if (kind === "historian") return messages.personKindHistorian;
  if (kind === "sociologist") return messages.personKindSociologist;
  if (kind === "psychologist") return messages.personKindPsychologist;
  if (kind === "composer") return messages.personKindComposer;
  if (kind === "traveler") return messages.personKindTraveler;
  if (kind === "corrector") return messages.personKindCorrector;
  if (kind === "compiler") return messages.personKindCompiler;
  if (kind === "editor") return messages.personKindEditor;
  if (kind === "other") return messages.personKindOther;
  return messages.personKindAuthor;
}

function formFromPerson(person: PersonRow): PersonFormValues {
  const death = deathYearsFromDeathDate(person.DeathDate);
  const birthBeforeChrist = person.BirthIsBeforeChrist === true;
  const deathBeforeChrist = person.DeathIsBeforeChrist === true;
  const derivedBirthHijri =
    !birthBeforeChrist && person.BirthYearGregorian != null
      ? gregorianYearToHijriYear(person.BirthYearGregorian)
      : null;
  return {
    name: person.NameFa || person.Name,
    nameEn: person.NameEn || "",
    nationality: person.Nationality || DEFAULT_NATIONALITY,
    birthBeforeChrist,
    birthYearGregorian:
      person.BirthYearGregorian != null
        ? String(person.BirthYearGregorian)
        : "",
    birthYearJalali: birthBeforeChrist
      ? ""
      : person.BirthYearJalali != null
        ? String(person.BirthYearJalali)
        : "",
    birthYearHijri: birthBeforeChrist
      ? ""
      : person.BirthYearHijri != null
        ? String(person.BirthYearHijri)
        : derivedBirthHijri != null
          ? String(derivedBirthHijri)
          : "",
    birthPlace: person.BirthPlace || "",
    birthCountry: person.BirthCountry || "",
    birthCity: person.BirthCity || "",
    deathEnabled: death.deathEnabled || deathBeforeChrist,
    deathBeforeChrist,
    deathYearGregorian: deathBeforeChrist
      ? person.DeathDate || ""
      : death.deathYearGregorian,
    deathYearJalali: deathBeforeChrist ? "" : death.deathYearJalali,
    deathYearHijri: deathBeforeChrist
      ? ""
      : person.DeathYearHijri != null
        ? String(person.DeathYearHijri)
        : death.deathYearHijri,
    deathPlace: person.DeathPlace || "",
    deathCountry: person.DeathCountry || "",
    deathCity: person.DeathCity || "",
    residenceCountry: person.ResidenceCountry || "",
    residenceCity: person.ResidenceCity || "",
    residence: person.Residence || "",
    roles: rolesFromPerson(person),
    awards: parseAwardList(person.Awards),
    titles: parseTitleList(person.Titles),
    works: parseCatalogWorks(person.Works),
    relatedLinks: parseRelatedLinks(person.RelatedLinks),
    mythicTier: person.MythicTier || "",
    notes: person.Notes || "",
    userRating: person.UserRating ?? null,
  };
}

function payloadFromForm(values: PersonFormValues) {
  const gy = parseYearInput(values.birthYearGregorian);
  const jy = values.birthBeforeChrist
    ? null
    : parseYearInput(values.birthYearJalali);
  const hy = values.birthBeforeChrist
    ? null
    : parseYearInput(values.birthYearHijri);
  const deathHijri =
    !values.deathEnabled || values.deathBeforeChrist
      ? null
      : parseYearInput(values.deathYearHijri);
  const birthPlace =
    values.birthPlace.trim() ||
    composePlace({
      city: values.birthCity,
      country: values.birthCountry,
    });
  const deathPlace =
    values.deathPlace.trim() ||
    composePlace({
      city: values.deathCity,
      country: values.deathCountry,
    });
  return {
    name: values.name.trim(),
    nameFa: values.name.trim(),
    nameEn: values.nameEn.trim(),
    roles: values.roles,
    personKind: (values.roles[0] as PersonKind) || "author",
    nationality: values.nationality || DEFAULT_NATIONALITY,
    birthYearGregorian: gy,
    birthYearJalali: jy,
    birthYearHijri: hy,
    birthIsBeforeChrist: values.birthBeforeChrist,
    deathYearHijri: deathHijri,
    deathIsBeforeChrist: values.deathEnabled && values.deathBeforeChrist,
    birthPlace,
    birthCountry: values.birthCountry.trim(),
    birthCity: values.birthCity.trim(),
    deathDate: deathDateFromForm(values),
    deathPlace: values.deathEnabled ? deathPlace : "",
    deathCountry: values.deathEnabled ? values.deathCountry.trim() : "",
    deathCity: values.deathEnabled ? values.deathCity.trim() : "",
    residenceCountry: values.residenceCountry.trim(),
    residenceCity: values.residenceCity.trim(),
    residence: values.residence.trim(),
    awards: values.awards,
    titles: values.titles,
    works: values.works,
    relatedLinksJson: serializeRelatedLinks(values.relatedLinks),
    mythicTier: values.mythicTier.trim(),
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
  if (code === "death_before_birth") return messages.personDeathBeforeBirth;
  if (code === "duplicate_name") return messages.sharedDuplicateName;
  if (code === "shared_readonly") return messages.sharedForbidden;
  return messages.personCreateError;
}

function DetailRow({
  label,
  value,
  empty,
  dir,
  countryCode,
}: {
  label: string;
  value?: string | null;
  empty: string;
  dir?: "ltr" | "rtl";
  countryCode?: string | null;
}) {
  const text = (value ?? "").trim();
  const flag = countryFlagSrc(countryCode);
  return (
    <div className="person-detail__row">
      <dt>{label}</dt>
      <dd dir={dir}>
        {text ? (
          <span className="person-detail__country">
            {flag ? <CountryFlag code={countryCode} /> : null}
            {text}
          </span>
        ) : (
          empty
        )}
      </dd>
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

export function PersonCard({
  person,
  messages,
  onUpdated,
  autoOpen = false,
  autoEdit = false,
  isAdmin = false,
  countryUsage,
  cityUsage,
  onClosed,
}: {
  person: PersonRow;
  messages: Messages;
  onUpdated: () => void;
  autoOpen?: boolean;
  autoEdit?: boolean;
  isAdmin?: boolean;
  countryUsage?: Record<string, number>;
  cityUsage?: Record<string, number>;
  onClosed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [libraryBooks, setLibraryBooks] = useState<PersonBook[] | null>(null);
  const [readingQueueBooks, setReadingQueueBooks] = useState<PersonBook[] | null>(
    null,
  );
  const [purchaseQueueBooks, setPurchaseQueueBooks] = useState<
    PersonBook[] | null
  >(null);
  const [allWorks, setAllWorks] = useState<PersonBookItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<PersonFormValues>(() =>
    formFromPerson(person),
  );
  const [photoPath, setPhotoPath] = useState(person.PhotoPath ?? null);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(formFromPerson(person));
    setPhotoPath(person.PhotoPath ?? null);
    setPhotoBroken(false);
  }, [person]);

  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoEdit) {
      void expand(true);
      setEditing(true);
      return;
    }
    if (autoOpen && !autoOpened.current) {
      autoOpened.current = true;
      void expand(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, autoEdit]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") void expand(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function expand(next: boolean) {
    setOpen(next);
    if (!next) onClosed?.();
    if (next && libraryBooks === null) {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/people/${encodeURIComponent(person.PersonID)}/books`,
        );
        const data = (await res.json()) as {
          books?: PersonBook[];
          libraryBooks?: PersonBook[];
          readingQueueBooks?: PersonBook[];
          purchaseQueueBooks?: PersonBook[];
          allWorks?: PersonBookItem[];
        };
        if (res.ok) {
          setLibraryBooks(data.libraryBooks ?? data.books ?? []);
          setReadingQueueBooks(data.readingQueueBooks ?? []);
          setPurchaseQueueBooks(data.purchaseQueueBooks ?? []);
          setAllWorks(data.allWorks ?? data.libraryBooks ?? data.books ?? []);
        }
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
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        queued?: boolean;
      };
      if (data.queued) {
        setEditing(false);
        setError(messages.personQueuedNotice);
        return;
      }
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

  const canEdit = isAdmin || person.CanEdit !== false;
  const photoUrl =
    photoPath && !photoBroken ? `/api/covers/${photoPath}` : null;
  const roles = rolesFromPerson(person);
  const displayName = person.NameFa || person.Name;
  const nationality = person.Nationality || DEFAULT_NATIONALITY;
  const flag = countryFlagSrc(nationality);
  const titles = parseTitleList(person.Titles);
  const awards = parseAwardList(person.Awards);
  const birthBeforeChrist = person.BirthIsBeforeChrist === true;
  const deathBeforeChrist = person.DeathIsBeforeChrist === true;
  const age = ageAtDeath(person.BirthYearGregorian, person.DeathDate, {
    birthBeforeChrist,
    deathBeforeChrist,
  });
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

  const sheetZIndex = useSheetZIndex(open);

  const card = (
    <article
      className={cn(
        "person-accordion",
        open && "is-open",
        editing && "is-editing",
      )}
      style={open && sheetZIndex ? { zIndex: sheetZIndex } : undefined}
    >
      {open ? (
        <button
          type="button"
          className="book-sheet__backdrop"
          aria-label={messages.personClose}
          onClick={() => void expand(false)}
        />
      ) : null}
      {person.DeathDate?.trim() || deathBeforeChrist ? (
        <span className="person-mourning" aria-label={messages.personDeceasedTag} />
      ) : null}
      {open ? (
        <button
          type="button"
          className="book-sheet__close person-accordion__close"
          aria-label={messages.personClose}
          onClick={() => void expand(false)}
        >
          <X size={22} strokeWidth={2.4} />
        </button>
      ) : null}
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
              <CoverThumbnailImage path={photoPath!} alt="" onError={() => setPhotoBroken(true)} />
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
            <BookCountBadge
              count={person.BookCount ?? 0}
              label={messages.personLibraryBooks}
            />
            {flag ? (
              <span
                className="directory-card__flag person-accordion__flag"
                title={countryLabel(nationality)}
                aria-label={countryLabel(nationality)}
              >
                <CountryFlag code={nationality} />
                <span className="person-accordion__flag-label">
                  {countryLabel(nationality)}
                </span>
              </span>
            ) : null}
            {person.MythicTier || awards.length > 0 ? (
              <span className="mark-row">
                <HonorMark
                  tier={person.MythicTier}
                  kind="person"
                  label={honorMarkLabel("person", person.MythicTier || "", messages)}
                />
                <AwardMarks names={awards} />
              </span>
            ) : null}
            <RatingBadge
              value={person.UserRating}
              label={messages.entityRating}
            />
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
              {messages.personClose}
            </Button>
          </div>
          <PersonFormFields
            values={form}
            messages={messages}
            disabled={busy}
            coreDisabled={!canEdit}
            autoFocusName
            countryUsage={countryUsage}
            cityUsage={cityUsage}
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
                  <img src={photoUrl} alt="" onError={() => setPhotoBroken(true)} />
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
              {messages.personClose}
            </Button>
          </div>
        </div>
      ) : open ? (
        <div className="person-accordion__panel">
          <div className="person-accordion__rating">
            <RatingWithHonor
              honor={
                <HonorPicker
                  title={messages.personHonorTitle}
                  value={person.MythicTier || ""}
                  scoreLabel={messages.personHonorScore}
                  goldLabel={messages.personHonorGold}
                  silverLabel={messages.personHonorSilver}
                  bronzeLabel={messages.personHonorBronze}
                  disabled={busy || !canEdit}
                  onChange={(mythicTier) => {
                    void (async () => {
                      const res = await fetch(
                        `/api/people/${person.PersonID}`,
                        {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mythicTier }),
                        },
                      );
                      const data = (await res.json().catch(() => ({}))) as {
                        queued?: boolean;
                      };
                      if (data.queued) {
                        setError(messages.personQueuedNotice);
                        return;
                      }
                      if (res.ok) onUpdated();
                    })();
                  }}
                />
              }
            >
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
            </RatingWithHonor>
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
              {birthBeforeChrist ? (
                <DetailRow
                  label={messages.personBeforeChristYear}
                  value={
                    person.BirthYearGregorian != null
                      ? String(person.BirthYearGregorian)
                      : ""
                  }
                  empty={messages.personDetailEmpty}
                  dir="ltr"
                />
              ) : (
                <>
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
                    label={messages.personBirthYearHijri}
                    value={
                      person.BirthYearHijri != null
                        ? String(person.BirthYearHijri)
                        : person.BirthYearGregorian != null
                          ? String(
                              gregorianYearToHijriYear(
                                person.BirthYearGregorian,
                              ) ?? "",
                            )
                          : ""
                    }
                    empty={messages.personDetailEmpty}
                    dir="ltr"
                  />
                </>
              )}
              {person.DeathDate ? (
                <>
                  <DetailRow
                    label={
                      deathBeforeChrist
                        ? messages.personBeforeChristYear
                        : messages.personDeathYearGregorian
                    }
                    value={
                      deathBeforeChrist
                        ? person.DeathDate
                        : deathLabel || person.DeathDate
                    }
                    empty={messages.personDetailEmpty}
                  />
                  {deathBeforeChrist ? null : (
                    <>
                      <DetailRow
                        label={messages.personDeathYearJalali}
                        value={(() => {
                          const gy = Number(
                            (/^(\d{1,4})/.exec(person.DeathDate) ?? [])[1],
                          );
                          const jy = Number.isInteger(gy)
                            ? gregorianYearToJalaliYear(gy)
                            : null;
                          return jy != null ? String(jy) : "";
                        })()}
                        empty={messages.personDetailEmpty}
                        dir="ltr"
                      />
                      <DetailRow
                        label={messages.personDeathYearHijri}
                        value={
                          person.DeathYearHijri != null
                            ? String(person.DeathYearHijri)
                            : (() => {
                                const gy = Number(
                                  (/^(\d{1,4})/.exec(person.DeathDate) ??
                                    [])[1],
                                );
                                const hy = Number.isInteger(gy)
                                  ? gregorianYearToHijriYear(gy)
                                  : null;
                                return hy != null ? String(hy) : "";
                              })()
                        }
                        empty={messages.personDetailEmpty}
                        dir="ltr"
                      />
                    </>
                  )}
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
                </>
              ) : null}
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
                countryCode={nationality}
              />
              <DetailRow
                label={messages.personResidenceCountry}
                value={
                  person.ResidenceCountry
                    ? countryLabel(person.ResidenceCountry)
                    : ""
                }
                empty={messages.personDetailEmpty}
                countryCode={person.ResidenceCountry}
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
              <div className="person-detail__row">
                <dt>{messages.personAwards}</dt>
                <dd>
                  {awards.length > 0 ? (
                    <span className="person-detail__awards">
                      <AwardMarks names={awards} />
                    </span>
                  ) : (
                    messages.personDetailEmpty
                  )}
                </dd>
              </div>
            </dl>
            {parseRelatedLinks(person.RelatedLinks).length > 0 ? (
              <ul className="person-links">
                {parseRelatedLinks(person.RelatedLinks).map((link, i) => (
                  <li key={`${link.Url}-${i}`}>
                    {link.Url ? (
                      <a href={link.Url} target="_blank" rel="noreferrer">
                        {link.Label || link.Url}
                      </a>
                    ) : (
                      link.Label
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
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

          <PersonBookGroups
            messages={messages}
            loading={loading}
            libraryBooks={libraryBooks}
            readingQueueBooks={readingQueueBooks}
            purchaseQueueBooks={purchaseQueueBooks}
            allWorks={allWorks}
          />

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
          <div className="person-accordion__panel-close">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => void expand(false)}
            >
              {messages.personClose}
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );

  if (open && typeof document !== "undefined") {
    return createPortal(card, document.body);
  }
  return card;
}

export function PeoplePanel({
  messages,
  initialQuery = "",
  initialEdit = false,
  isAdmin = false,
}: {
  messages: Messages;
  initialQuery?: string;
  initialEdit?: boolean;
  isAdmin?: boolean;
}) {
  const [roles, setRoles] = useState<PersonKind[]>([]);
  const [scorePicks, setScorePicks] = useState<string[]>([]);
  const [awardFilter, setAwardFilter] = useState<string[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [sort, setSort] = useState<"random" | "rating" | "name" | "country">(
    "random",
  );
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [form, setForm] = useState<PersonFormValues>(emptyPersonFormValues);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [createdReview, setCreatedReview] = useState<{
    PersonID: string;
    Name: string;
    Roles: string[];
    UserRating: number | null;
  } | null>(null);
  const [focusPersonID, setFocusPersonID] = useState<string | null>(null);
  const [countryUsage, setCountryUsage] = useState<Record<string, number>>({});
  const [cityUsage, setCityUsage] = useState<Record<string, number>>({});
  const [pageSize, setPageSize] = useState(20);
  const [listLoading, setListLoading] = useState(true);
  const pages =
    pageSize === 0 ? 1 : Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    void Promise.all([
      fetch("/api/places/usage?kind=country").then((r) => r.json()),
      fetch("/api/places/usage?kind=city").then((r) => r.json()),
    ])
      .then(
        ([countries, cities]: Array<{ usage?: Record<string, number> }>) => {
          if (countries.usage) setCountryUsage(countries.usage);
          if (cities.usage) setCityUsage(cities.usage);
        },
      )
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (roles.length) params.set("roles", roles.join(","));
    if (scorePicks.length) params.set("scores", scorePicks.join(","));
    if (awardFilter.length) params.set("awards", awardFilter.join(","));
    if (query.trim()) params.set("q", query.trim());
    params.set("sort", sort);
    if (sort === "random") params.set("seed", String(seed));
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    try {
      const res = await fetch(`/api/people?${params.toString()}`);
      const data = (await res.json()) as {
        people?: PersonRow[];
        total?: number;
      };
      if (res.ok) {
        setPeople(data.people ?? []);
        setTotal(Number(data.total ?? data.people?.length ?? 0));
      }
    } finally {
      setListLoading(false);
    }
  }, [roles, scorePicks, awardFilter, query, sort, seed, page, pageSize]);

  useEffect(() => {
    setSeed(Math.floor(Math.random() * 1_000_000_000));
  }, [roles, scorePicks, awardFilter, query, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(draftQuery);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [draftQuery]);

  useEffect(() => {
    if (!pendingPhoto) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingPhoto);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingPhoto]);

  function clearSearch() {
    setDraftQuery("");
    setQuery("");
    setRoles([]);
    setScorePicks([]);
    setAwardFilter([]);
    setPage(1);
  }

  async function create(andAdd: boolean) {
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
        queued?: boolean;
      };
      if (data.queued) {
        setNotice(messages.personQueuedNotice);
        setCreatedReview(null);
        setForm(emptyPersonFormValues());
        setPendingPhoto(null);
        if (!andAdd) setShowCreate(false);
        return;
      }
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
      const created = data.person;
      const review = {
        PersonID: created.PersonID,
        Name: created.Name,
        Roles: rolesFromPerson(created),
        UserRating: created.UserRating ?? form.userRating,
      };
      setForm(emptyPersonFormValues());
      setPendingPhoto(null);
      setNotice(data.existing ? messages.sharedReusedNotice : null);
      if (!andAdd) {
        setShowCreate(false);
        setCreatedReview(review);
      } else {
        setCreatedReview(null);
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  function FormActions({
    onSave,
    onSaveAdd,
    onClose,
  }: {
    onSave: () => void;
    onSaveAdd?: () => void;
    onClose: () => void;
  }) {
    return (
      <div className="directory-create__actions person-form__actions">
        <Button type="button" disabled={busy} onClick={onSave}>
          {busy ? messages.personCreating : messages.personSave}
        </Button>
        {onSaveAdd ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onSaveAdd}
          >
            {messages.saveAndAdd}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          {messages.personClose}
        </Button>
      </div>
    );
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
            value={draftQuery}
            placeholder={messages.personSearchPlaceholder}
            onChange={(e) => setDraftQuery(e.target.value)}
            aria-label={messages.personSearchPlaceholder}
          />
          {draftQuery ||
          query ||
          roles.length ||
          scorePicks.length ||
          awardFilter.length ? (
            <button
              type="button"
              className="directory-card__text-btn"
              onClick={clearSearch}
            >
              {messages.personSearchClear}
            </button>
          ) : null}
        </div>
        <div className="directory-toolbar__filters" role="group">
          <CheckFilter
            label={messages.personFilterRoles}
            options={PERSON_KINDS.map((kind) => ({
              id: kind,
              label: personKindLabel(kind, messages),
            }))}
            selected={roles}
            onChange={(ids) => {
              setRoles(ids as PersonKind[]);
              setPage(1);
            }}
          />
          <CheckFilter
            label={messages.personFilterRating}
            options={[
              ...Array.from({ length: 11 }, (_, index) => {
                const score = 10 - index;
                return {
                  id: String(score),
                  label: new Intl.NumberFormat("fa-IR").format(score),
                };
              }),
              { id: "gold", label: messages.personHonorGold },
              { id: "silver", label: messages.personHonorSilver },
              { id: "bronze", label: messages.personHonorBronze },
              { id: "legend-gold", label: messages.personLegendGold },
              { id: "legend-silver", label: messages.personLegendSilver },
              { id: "legend-bronze", label: messages.personLegendBronze },
            ]}
            selected={scorePicks}
            onChange={(ids) => {
              setScorePicks(ids);
              setPage(1);
            }}
          />
          <CheckFilter
            label={messages.personFilterAwards}
            options={MAJOR_AWARDS.map((name) => ({ id: name, label: name }))}
            selected={awardFilter}
            onChange={(ids) => {
              setAwardFilter(ids);
              setPage(1);
            }}
          />
          <label className="person-sort">
            <span className="sr-only">{messages.personSortLabel}</span>
            <select
              className="scheme-select"
              value={sort}
              aria-label={messages.personSortLabel}
              onChange={(e) => {
                setSort(
                  e.target.value as "random" | "rating" | "name" | "country",
                );
                setPage(1);
              }}
            >
              <option value="random">{messages.personSortRandom}</option>
              <option value="rating">{messages.personSortRating}</option>
              <option value="name">{messages.personSortName}</option>
              <option value="country">{messages.personSortCountry}</option>
            </select>
          </label>
          <label className="person-sort">
            <span className="sr-only">{messages.personPageSize}</span>
            <select
              className="scheme-select"
              aria-label={messages.personPageSize}
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value="20">۲۰</option>
              <option value="50">۵۰</option>
              <option value="100">۱۰۰</option>
              <option value="0">{messages.personPageAll}</option>
            </select>
          </label>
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
          <FormActions
            onSave={() => void create(false)}
            onSaveAdd={() => void create(true)}
            onClose={() => {
              setShowCreate(false);
              setError(null);
              setForm(emptyPersonFormValues());
              setPendingPhoto(null);
            }}
          />
          <PersonFormFields
            values={form}
            messages={messages}
            disabled={busy}
            autoFocusName
            countryUsage={countryUsage}
            cityUsage={cityUsage}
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
          <FormActions
            onSave={() => void create(false)}
            onSaveAdd={() => void create(true)}
            onClose={() => {
              setShowCreate(false);
              setError(null);
              setForm(emptyPersonFormValues());
              setPendingPhoto(null);
            }}
          />
        </div>
      ) : null}

      {createdReview ? (
        <section
          className="directory-create-review surface-panel"
          aria-live="polite"
        >
          <h2 className="directory-create-review__title">
            «{createdReview.Name}» {messages.createReviewSaved}
          </h2>
          <p className="directory-create-review__meta">
            {createdReview.Roles.map((r) => personKindLabel(r, messages)).join(
              " · ",
            )}
            {createdReview.UserRating != null
              ? ` · ${messages.entityRating}: ${createdReview.UserRating}`
              : ""}
          </p>
          <div className="directory-create-review__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFocusPersonID(createdReview.PersonID);
                setCreatedReview(null);
              }}
            >
              {messages.bookEdit}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreatedReview(null)}
            >
              {messages.personClose}
            </Button>
          </div>
        </section>
      ) : null}

      {notice ? <p className="directory-panel__hint">{notice}</p> : null}

      {listLoading ? (
        <ListLoading label={messages.bookDetailLoading} />
      ) : people.length === 0 ? (
        <p className="directory-empty">{messages.personEmpty}</p>
      ) : (
        <div className="directory-grid person-accordion-list">
          {people.map((p) => (
            <PersonCard
              key={p.PersonID}
              person={p}
              messages={messages}
              isAdmin={isAdmin}
              countryUsage={countryUsage}
              cityUsage={cityUsage}
              autoOpen={
                focusPersonID === p.PersonID ||
                (!!query.trim() &&
                  (people.length === 1 || p.Name.trim() === query.trim()))
              }
              autoEdit={
                focusPersonID === p.PersonID ||
                (initialEdit &&
                  !!query.trim() &&
                  (people.length === 1 || p.Name.trim() === query.trim()))
              }
              onUpdated={() => {
                if (focusPersonID === p.PersonID) setFocusPersonID(null);
                void load();
              }}
            />
          ))}
        </div>
      )}

      {!listLoading && total > 0 && pageSize !== 0 ? (
        <div className="person-pagination">
          <button
            type="button"
            className="directory-card__text-btn"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {messages.personPagePrev}
          </button>
          <span>
            {messages.personPageStatus
              .replace("{page}", String(page))
              .replace("{pages}", String(pages))
              .replace("{total}", String(total))}
          </span>
          <button
            type="button"
            className="directory-card__text-btn"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {messages.personPageNext}
          </button>
        </div>
      ) : null}
    </div>
  );
}
