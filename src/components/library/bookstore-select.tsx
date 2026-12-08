"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CreatableSearchSelect,
  type CreatableSelectOption,
} from "@/components/ui/creatable-search-select";
import { BookRating } from "@/components/ui/book-rating";
import { ImageSlot } from "@/components/ui/image-slot";
import { BUILTIN_BOOKSTORE_NAMES } from "@/lib/catalogs/bookstores";
import type { Messages } from "@/lib/i18n";
import { normalizeNameKey } from "@/lib/name-key";
import { normalizeRating } from "@/lib/rating";

type BookstoreRow = {
  BookstoreID: string;
  Name: string;
  PhotoPath?: string | null;
  UserRating?: number | null;
  IsBuiltin?: boolean;
  CanEdit?: boolean;
};

export function BookstoreSelect({
  value,
  onChange,
  messages,
  disabled = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  messages: Messages;
  disabled?: boolean;
  id?: string;
}) {
  const [options, setOptions] = useState<CreatableSelectOption[]>(() =>
    BUILTIN_BOOKSTORE_NAMES.map((name) => ({ value: name, label: name })),
  );
  const [rows, setRows] = useState<BookstoreRow[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/bookstores");
      const data = (await res.json()) as { bookstores?: BookstoreRow[] };
      if (!res.ok) return;
      const list = data.bookstores ?? [];
      setRows(list);
      const mapped = list.map((r) => ({
        value: r.Name,
        label: r.Name,
        meta: r.IsBuiltin ? messages.defaultBadge : undefined,
      }));
      const have = new Set(mapped.map((m) => m.value));
      for (const name of BUILTIN_BOOKSTORE_NAMES) {
        if (!have.has(name)) {
          mapped.unshift({
            value: name,
            label: name,
            meta: messages.defaultBadge,
          });
        }
      }
      setOptions(mapped);
    } catch {
      /* keep builtins */
    }
  }, [messages.defaultBadge]);

  useEffect(() => {
    void load();
  }, [load]);

  const valueKey = normalizeNameKey(value);
  const selected =
    rows.find((r) => r.Name === value) ??
    (valueKey
      ? rows.find((r) => normalizeNameKey(r.Name) === valueKey)
      : undefined) ??
    null;
  const photoUrl = selected?.PhotoPath
    ? `/api/covers/${selected.PhotoPath}`
    : null;

  async function uploadPhoto(file: File) {
    if (!selected) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(
        `/api/bookstores/${encodeURIComponent(selected.BookstoreID)}/photo`,
        { method: "POST", body },
      );
      if (res.ok) await load();
    } finally {
      setUploading(false);
    }
  }

  async function saveRating(userRating: number | null) {
    if (!selected) return;
    const res = await fetch(
      `/api/bookstores/${encodeURIComponent(selected.BookstoreID)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRating: normalizeRating(userRating) }),
      },
    );
    if (res.ok) await load();
  }

  return (
    <div className="bookstore-select">
      <div className="bookstore-select__row">
        <CreatableSearchSelect
          id={id}
          value={value}
          options={options}
          disabled={disabled}
          placeholder={messages.bookBookstorePlaceholder}
          searchPlaceholder={messages.bookBookstoreSearch}
          emptyLabel={messages.bookBookstoreEmpty}
          addLabel={(q) => `${messages.bookBookstoreAdd} «${q}»`}
          onChange={(next) => {
            onChange(next);
            if (next && !options.some((o) => o.value === next)) {
              setOptions((prev) => [{ value: next, label: next }, ...prev]);
              void fetch("/api/bookstores", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: next }),
              })
                .then((r) => (r.ok ? load() : undefined))
                .catch(() => {});
            }
          }}
        />
        {selected && selected.CanEdit !== false ? (
          <div className="bookstore-select__photo">
            <ImageSlot
              shape="avatar"
              src={photoUrl}
              initial={selected.Name}
              disabled={disabled}
              busy={uploading}
              busyLabel={messages.bookBookstorePhotoUploading}
              changeLabel={messages.bookBookstorePhotoChange}
              emptyLabel={messages.bookBookstorePhoto}
              onFile={(file) => void uploadPhoto(file)}
            />
          </div>
        ) : null}
      </div>
      {selected ? (
        <div className="bookstore-select__rating">
          <BookRating
            value={selected.UserRating ?? null}
            disabled={disabled}
            clearLabel={messages.entityRatingClear}
            onChange={(next) => void saveRating(next)}
          />
        </div>
      ) : null}
    </div>
  );
}
