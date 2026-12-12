"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Search, X } from "lucide-react";
import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";

export type GenreOption = {
  GenreID: string;
  Title: string;
  GenreGroupID: string;
  GroupTitle: string;
  IsActive: boolean;
};

type GenreGroupPayload = {
  GenreGroupID: string;
  Title: string;
  IsActive: boolean;
  Genres: Array<{
    GenreID: string;
    Title: string;
    GenreGroupID: string;
    GroupTitle?: string;
    IsActive: boolean;
  }>;
};

/** Cascading genre picker: group first, then multi-select subgenres (RTL). */
export function GenreMultiSelect({
  id,
  values,
  onChange,
  disabled = false,
  /** Keep these inactive genres visible (already on the book). */
  keepGenreIDs = [],
  className,
}: {
  id?: string;
  values: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  keepGenreIDs?: string[];
  className?: string;
}) {
  const [groups, setGroups] = useState<GenreGroupPayload[]>([]);
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [activeGroupID, setActiveGroupID] = useState<string | null>(null);

  useEffect(() => {
    const needAll = keepGenreIDs.length > 0;
    void fetch(`/api/genres${needAll ? "?all=1" : ""}`)
      .then((r) => r.json())
      .then((d: { groups?: GenreGroupPayload[] }) => {
        setGroups(d.groups ?? []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [keepGenreIDs.length]);

  const allGenres = useMemo(() => {
    const list: GenreOption[] = [];
    for (const g of groups) {
      for (const genre of g.Genres) {
        list.push({
          GenreID: genre.GenreID,
          Title: genre.Title,
          GenreGroupID: genre.GenreGroupID,
          GroupTitle: genre.GroupTitle || g.Title,
          IsActive: !!genre.IsActive,
        });
      }
    }
    return list;
  }, [groups]);

  const byID = useMemo(() => {
    const map = new Map<string, GenreOption>();
    for (const g of allGenres) map.set(g.GenreID, g);
    return map;
  }, [allGenres]);

  const keepSet = useMemo(() => new Set(keepGenreIDs), [keepGenreIDs]);
  const selectedSet = useMemo(() => new Set(values), [values]);
  const q = query.trim().toLowerCase();
  const searching = q.length > 0;

  const visibleGroups = useMemo(() => {
    return groups
      .map((group) => {
        const genres = group.Genres.filter((genre) => {
          const keep =
            selectedSet.has(genre.GenreID) || keepSet.has(genre.GenreID);
          if (!genre.IsActive && !keep) return false;
          if (!group.IsActive && !keep) return false;
          if (!searching) return true;
          return (
            genre.Title.toLowerCase().includes(q) ||
            group.Title.toLowerCase().includes(q)
          );
        });
        return { ...group, Genres: genres };
      })
      .filter((g) => {
        if (searching) return g.Genres.length > 0;
        const keepGroup =
          g.IsActive ||
          g.Genres.some(
            (genre) =>
              selectedSet.has(genre.GenreID) || keepSet.has(genre.GenreID),
          );
        return keepGroup;
      });
  }, [groups, searching, q, selectedSet, keepSet]);

  // Keep active group valid when catalog/filter changes.
  useEffect(() => {
    if (searching) return;
    if (
      activeGroupID &&
      !visibleGroups.some((g) => g.GenreGroupID === activeGroupID)
    ) {
      setActiveGroupID(null);
    }
  }, [activeGroupID, searching, visibleGroups]);

  const activeGroup = useMemo(() => {
    if (searching) return null;
    return (
      visibleGroups.find((g) => g.GenreGroupID === activeGroupID) ?? null
    );
  }, [visibleGroups, activeGroupID, searching]);

  function toggle(genreID: string) {
    if (disabled) return;
    if (values.includes(genreID)) {
      onChange(values.filter((id) => id !== genreID));
    } else {
      onChange([...values, genreID].slice(0, 40));
    }
  }

  function renderGenreChips(
    genres: GenreGroupPayload["Genres"],
  ): ReactNode {
    return (
      <div className="chip-select genre-select__chips-row">
        {genres.map((genre) => {
          const active = selectedSet.has(genre.GenreID);
          return (
            <button
              key={genre.GenreID}
              type="button"
              className={cn(
                "chip-select__item",
                active && "is-active",
                !genre.IsActive && "is-inactive",
              )}
              disabled={disabled}
              aria-pressed={active}
              onClick={() => toggle(genre.GenreID)}
            >
              {active ? (
                <Check size={14} strokeWidth={3} aria-hidden />
              ) : null}
              <span>{genre.Title}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn("genre-select", className)} dir="rtl">
      {values.length > 0 ? (
        <ul className="multi-select__chips genre-select__chips">
          {values.map((id) => {
            const opt = byID.get(id);
            const label = opt?.Title ?? id;
            return (
              <li key={id} className="multi-select__chip">
                <span>
                  {label}
                  {opt && !opt.IsActive ? " (غیرفعال)" : ""}
                </span>
                <button
                  type="button"
                  aria-label={`حذف ${label}`}
                  disabled={disabled}
                  onClick={() => onChange(values.filter((x) => x !== id))}
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <label className="genre-select__search" htmlFor={id}>
        <Search size={15} strokeWidth={2} aria-hidden />
        <input
          id={id}
          type="search"
          value={query}
          disabled={disabled}
          placeholder="جستجوی ژانر…"
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </label>

      <div className="genre-select__groups" role="group" aria-label="ژانر">
        {!loaded ? (
          <p className="genre-select__hint">در حال بارگذاری…</p>
        ) : visibleGroups.length === 0 ? (
          <p className="genre-select__hint">ژانری یافت نشد.</p>
        ) : searching ? (
          visibleGroups.map((group) => (
            <section key={group.GenreGroupID} className="genre-select__group">
              <h4 className="genre-select__group-title">{group.Title}</h4>
              {renderGenreChips(group.Genres)}
            </section>
          ))
        ) : (
          <>
            <div
              className="chip-select genre-select__group-picker"
              role="listbox"
              aria-label="گروه ژانر"
            >
              {visibleGroups.map((group) => {
                const selected = activeGroupID === group.GenreGroupID;
                const selectedInGroup = group.Genres.filter((g) =>
                  selectedSet.has(g.GenreID),
                ).length;
                return (
                  <button
                    key={group.GenreGroupID}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={cn(
                      "chip-select__item",
                      selected && "is-active",
                      !group.IsActive && "is-inactive",
                    )}
                    disabled={disabled}
                    onClick={() =>
                      setActiveGroupID(selected ? null : group.GenreGroupID)
                    }
                  >
                    <span>{group.Title}</span>
                    {selectedInGroup > 0 ? (
                      <span className="genre-select__group-count">
                        {toPersianDigits(selectedInGroup)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {activeGroup ? (
              <section className="genre-select__group">
                <h4 className="genre-select__group-title">
                  زیرژانرهای «{activeGroup.Title}»
                </h4>
                {activeGroup.Genres.length === 0 ? (
                  <p className="genre-select__hint">ژانری در این گروه نیست.</p>
                ) : (
                  renderGenreChips(activeGroup.Genres)
                )}
              </section>
            ) : (
              <p className="genre-select__hint">
                ابتدا یک گروه ژانر را انتخاب کنید.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
