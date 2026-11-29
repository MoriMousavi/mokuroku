"use client";

import { useEffect, useState } from "react";
import { BookRating } from "@/components/ui/book-rating";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import { normalizeRating } from "@/lib/rating";
import { splitNames } from "@/components/library/name-picker";

export type TranslatorCredit = {
  PersonID: string;
  Name: string;
  UserRating: number | null;
};

/** Rate each translator (person) linked to this edition. */
export function TranslatorRatings({
  translatorNames,
  people,
  messages,
  disabled = false,
  onPersonRated,
}: {
  /** Free-text translator field (may include unsaved names). */
  translatorNames: string;
  people: TranslatorCredit[];
  messages: Messages;
  disabled?: boolean;
  onPersonRated?: (personID: string, rating: number | null) => void;
}) {
  const names = splitNames(translatorNames);
  const [busyID, setBusyID] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, number | null>>({});

  useEffect(() => {
    const next: Record<string, number | null> = {};
    for (const p of people) {
      next[p.PersonID] = normalizeRating(p.UserRating);
    }
    setLocal(next);
  }, [people]);

  const linked = names
    .map((name) => {
      const person = people.find(
        (p) => p.Name.trim().toLocaleLowerCase("fa") === name.toLocaleLowerCase("fa"),
      );
      return { name, person };
    })
    .filter((row) => row.person);

  if (names.length === 0) return null;

  async function rate(personID: string, next: number | null) {
    setBusyID(personID);
    setError(null);
    const previous = local[personID] ?? null;
    setLocal((m) => ({ ...m, [personID]: next }));
    try {
      const res = await fetch(`/api/people/${encodeURIComponent(personID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRating: normalizeRating(next) }),
      });
      if (!res.ok) {
        setLocal((m) => ({ ...m, [personID]: previous }));
        setError(messages.bookRatingError);
        return;
      }
      onPersonRated?.(personID, normalizeRating(next));
    } catch {
      setLocal((m) => ({ ...m, [personID]: previous }));
      setError(messages.bookRatingError);
    } finally {
      setBusyID(null);
    }
  }

  return (
    <div className="translator-ratings">
      <Label>{messages.translatorRatingsTitle}</Label>
      <p className="book-lang__hint">{messages.translatorRatingHint}</p>
      {linked.length === 0 ? (
        <p className="book-lang__hint">
          پس از ذخیرهٔ کتاب، امتیاز هر مترجم اینجا فعال می‌شود.
        </p>
      ) : (
        <ul className="translator-ratings__list">
          {linked.map(({ name, person }) => (
            <li key={person!.PersonID} className="translator-ratings__item">
              <div className="translator-ratings__name">{name}</div>
              <BookRating
                value={local[person!.PersonID] ?? null}
                disabled={disabled || busyID === person!.PersonID}
                clearLabel={messages.entityRatingClear}
                onChange={(next) => void rate(person!.PersonID, next)}
              />
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p className="book-sheet__inline-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
