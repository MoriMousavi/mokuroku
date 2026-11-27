"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { AuthorLinks, BookLink } from "@/components/library/book-links";
import { cn } from "@/lib/utils";

type Kind = "characters" | "quotes" | "notes" | "entries" | "summaries";

type Hit = {
  Kind: Kind;
  ItemID: string;
  BookID: string;
  BookTitle: string;
  BookAuthor: string;
  Title: string;
  Text: string;
  Meta: string;
};

const KIND_LABEL: Record<Kind, string> = {
  characters: "عناصر کتاب",
  quotes: "نقل‌قول و شعر",
  notes: "نکات",
  entries: "ساختار محتوا",
  summaries: "تحلیل و خلاصه",
};

const KIND_SINGLE: Record<Kind, string> = {
  characters: "عنصر",
  quotes: "نقل‌قول",
  notes: "نکته",
  entries: "ساختار محتوا",
  summaries: "تحلیل",
};

const KINDS = Object.keys(KIND_LABEL) as Kind[];

function snippet(text: string, query: string, size = 220): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= size) return t;
  const i = query ? t.indexOf(query) : -1;
  if (i < 0) return `${t.slice(0, size)}…`;
  const start = Math.max(0, i - 60);
  return `${start > 0 ? "…" : ""}${t.slice(start, start + size)}…`;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const parts = text.split(q);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? <mark>{q}</mark> : null}
        </span>
      ))}
    </>
  );
}

/** Searchable list of every reading-study item (characters, quotes, notes…). */
export function StudyExplorer({
  initialQuery = "",
  compact = false,
}: {
  initialQuery?: string;
  compact?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<Kind | "">("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [counts, setCounts] = useState<Record<Kind, number> | null>(null);

  useEffect(() => setQuery(initialQuery), [initialQuery]);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (kind) params.set("kind", kind);
      if (compact) params.set("limit", "12");
      void fetch(`/api/study?${params.toString()}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { hits?: Hit[]; counts?: Record<Kind, number> }) => {
          setHits(d.hits ?? []);
          setCounts(d.counts ?? null);
        })
        .catch(() => {});
    }, 220);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [query, kind, compact]);

  const total = counts ? KINDS.reduce((s, k) => s + counts[k], 0) : 0;

  if (compact) {
    if (!query.trim() || !hits || hits.length === 0) return null;
    return (
      <section className="study-hits study-hits--compact">
        <h2 className="study-hits__heading">
          در اطلاعات مطالعه ({total.toLocaleString("fa-IR")})
        </h2>
        <ul className="study-hits__list">
          {hits.map((h) => (
            <StudyHitCard key={h.ItemID} hit={h} query={query} />
          ))}
        </ul>
      </section>
    );
  }

  return (
    <div className="study-hits">
      <label className="study-hits__search">
        <Search size={17} aria-hidden />
        <input
          type="search"
          value={query}
          placeholder="جستجو در عناصر، نکات، نقل‌قول‌ها، ساختار…"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="study-hits__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={kind === ""}
          className={cn("study-hits__tab", kind === "" && "is-active")}
          onClick={() => setKind("")}
        >
          همه
          {counts ? <span>{total.toLocaleString("fa-IR")}</span> : null}
        </button>
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={cn("study-hits__tab", kind === k && "is-active")}
            onClick={() => setKind(k)}
          >
            {KIND_LABEL[k]}
            {counts ? <span>{counts[k].toLocaleString("fa-IR")}</span> : null}
          </button>
        ))}
      </div>
      {hits === null ? (
        <p className="study-hits__empty">در حال بارگذاری…</p>
      ) : hits.length === 0 ? (
        <p className="study-hits__empty">
          {query.trim()
            ? "چیزی پیدا نشد."
            : "هنوز چیزی در پرونده‌های مطالعه ثبت نشده است."}
        </p>
      ) : (
        <ul className="study-hits__list">
          {hits.map((h) => (
            <StudyHitCard key={h.ItemID} hit={h} query={query} />
          ))}
        </ul>
      )}
    </div>
  );
}

function StudyHitCard({ hit, query }: { hit: Hit; query: string }) {
  const q = query.trim();
  return (
    <li className={cn("study-hit", `study-hit--${hit.Kind}`)}>
      <div className="study-hit__top">
        <span className="study-hit__kind">
          {hit.Kind === "summaries" ? KIND_SINGLE[hit.Kind] : hit.Meta || KIND_SINGLE[hit.Kind]}
        </span>
        {hit.Title ? (
          <strong className="study-hit__title">
            <Highlight text={hit.Title} query={q} />
          </strong>
        ) : null}
      </div>
      {hit.Text ? (
        <p className={cn("study-hit__text", hit.Kind === "quotes" && "is-quote")}>
          <Highlight text={snippet(hit.Text, q)} query={q} />
        </p>
      ) : null}
      <div className="study-hit__book">
        <BookOpen size={14} aria-hidden />
        <BookLink bookID={hit.BookID}>{hit.BookTitle}</BookLink>
        {hit.BookAuthor ? (
          <>
            <span aria-hidden>·</span>
            <AuthorLinks names={hit.BookAuthor} />
          </>
        ) : null}
        <Link
          className="study-hit__dossier"
          href={`/study/${encodeURIComponent(hit.BookID)}`}
        >
          پرونده مطالعه
        </Link>
      </div>
    </li>
  );
}
