"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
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

/** Grouped multi-select with search + removable chips (RTL). */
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

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .map((group) => {
        const genres = group.Genres.filter((genre) => {
          const keep =
            selectedSet.has(genre.GenreID) || keepSet.has(genre.GenreID);
          if (!genre.IsActive && !keep) return false;
          if (!group.IsActive && !keep) return false;
          if (!q) return true;
          return (
            genre.Title.toLowerCase().includes(q) ||
            group.Title.toLowerCase().includes(q)
          );
        });
        return { ...group, Genres: genres };
      })
      .filter((g) => g.Genres.length > 0);
  }, [groups, query, selectedSet, keepSet]);

  function toggle(genreID: string) {
    if (disabled) return;
    if (values.includes(genreID)) {
      onChange(values.filter((id) => id !== genreID));
    } else {
      onChange([...values, genreID].slice(0, 40));
    }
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
        ) : filteredGroups.length === 0 ? (
          <p className="genre-select__hint">ژانری یافت نشد.</p>
        ) : (
          filteredGroups.map((group) => (
            <section key={group.GenreGroupID} className="genre-select__group">
              <h4 className="genre-select__group-title">{group.Title}</h4>
              <div className="chip-select genre-select__chips-row">
                {group.Genres.map((genre) => {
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
            </section>
          ))
        )}
      </div>
    </div>
  );
}
