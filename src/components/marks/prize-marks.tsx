"use client";

import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { normalizeHonorTier } from "@/lib/honor-tier";
import { cn } from "@/lib/utils";

type AwardKind =
  | "nobel"
  | "pulitzer"
  | "booker"
  | "manbooker"
  | "goncourt"
  | "hugo"
  | "newbery"
  | "jalal"
  | "bookyear"
  | "generic";

function awardKind(name: string): AwardKind {
  const n = name
    .replace(/\u200c/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, "")
    .toLowerCase();
  if (n.includes("نوبل") || n.includes("nobel")) return "nobel";
  if (n.includes("پولیتزر") || n.includes("pulitzer")) return "pulitzer";
  if (n.includes("مانبوکر") || n.includes("manbooker")) return "manbooker";
  if (n.includes("بوکر") || n.includes("booker")) return "booker";
  if (n.includes("گونکور") || n.includes("goncourt")) return "goncourt";
  if (n.includes("هوگو") || n.includes("hugo")) return "hugo";
  if (n.includes("نیوبری") || n.includes("newbery")) return "newbery";
  if (n.includes("جلال")) return "jalal";
  if (n.includes("کتابسال") || n.includes("bookoftheyear")) return "bookyear";
  return "generic";
}

function Disc({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle className="mark-ring" cx="20" cy="20" r="18.2" />
      <circle className="mark-face" cx="20" cy="20" r="15.2" />
      <ellipse className="mark-shine" cx="14.5" cy="13" rx="6" ry="3.2" />
      {children}
    </svg>
  );
}

function HonorGlyph({ kind }: { kind: "person" | "book" }) {
  if (kind === "book") {
    return (
      <Disc>
        <path
          className="mark-ink"
          d="M11.5 14.5h8.2c.6 1.6.6 9.2 0 11H11.5z"
        />
        <path
          className="mark-ink"
          d="M20.3 14.5h8.2v11h-8.2c-.6-1.8-.6-9.4 0-11z"
        />
        <path className="mark-light" d="M20 15.2v9.6" />
      </Disc>
    );
  }
  return (
    <Disc>
      <path className="mark-ink" d="M15 27.2 25.4 13.2l2.2 1.6L17.2 28.8z" />
      <path className="mark-light" d="M25.2 12.2 29 10.2l-1.4 4.2z" />
      <path className="mark-ink" d="M14.2 26.2h6.2v1.6h-6.2z" />
    </Disc>
  );
}

function AwardGlyph({ kind }: { kind: AwardKind }) {
  if (kind === "nobel") {
    return (
      <Disc>
        <path
          className="mark-ink"
          d="M9.2 18.2c.2-1.6 1.2-2.6 2.2-2.2.3 1-.1 1.8-.8 2.4-.6.1-1 .5-1.2.9.6.2 1.1.6 1.4 1.1-.6.5-1.3.7-2 .5.1-.8 0-1.5-.6-2.2.4-.2.7-.3 1-.5zm21.6 0c-.2-1.6-1.2-2.6-2.2-2.2-.3 1 .1 1.8.8 2.4.6.1 1 .5 1.2.9-.6.2-1.1.6-1.4 1.1.6.5 1.3.7 2 .5-.1-.8 0-1.5.6-2.2-.4-.2-.7-.3-1-.5z"
        />
        <circle className="mark-ink" cx="23.2" cy="15.2" r="3.7" />
        <path className="mark-ink" d="M19.6 15.6 14.6 17.2 19.8 19.2z" />
        <path className="mark-ink" d="M20.4 18.6c.2 1.8-.4 3.4-1.8 5.6h7.4c-.4-2.2-1.4-3.8-1.6-5.6z" />
      </Disc>
    );
  }
  if (kind === "pulitzer") {
    return (
      <Disc>
        <path className="mark-ink" d="M16.2 26.5h7.6v1.4h-7.6z" />
        <path className="mark-ink" d="M17.4 16.2h5.2v10.3h-5.2z" />
        <path className="mark-light" d="M18.4 17.4h1.1v8.2h-1.1zM20.5 17.4h1.1v8.2h-1.1z" />
        <path className="mark-ink" d="M15.2 14.6h9.6v2.2h-9.6z" />
        <path className="mark-ink" d="M14.2 13.2h11.6v1.6h-11.6z" />
      </Disc>
    );
  }
  if (kind === "booker" || kind === "manbooker") {
    return (
      <Disc>
        <circle className="mark-ink" cx="20" cy="12.8" r="2.7" />
        <path className="mark-ink" d="M16.4 16.4h7.2l1.6 10.2h-10.4z" />
        {kind === "manbooker" ? (
          <path className="mark-light" d="M14.2 26.8h11.6v1.5H14.2zM16 25.2h8v1.4h-8z" />
        ) : null}
      </Disc>
    );
  }
  if (kind === "hugo") {
    return (
      <Disc>
        <path className="mark-ink" d="M20 9.2 24.2 20.2 20 18.2 15.8 20.2z" />
        <path className="mark-ink" d="M17.4 18.6h5.2l.6 8.2h-6.4z" />
        <path className="mark-light" d="M19.3 12.8h1.4v10.6h-1.4z" />
        <path className="mark-ink" d="M14.2 24.2 17.2 22.4v4.2zM25.8 24.2 22.8 22.4v4.2z" />
      </Disc>
    );
  }
  if (kind === "newbery") {
    return (
      <Disc>
        <path className="mark-ink" d="M12 16.2h7.4v10.2H12z" />
        <path className="mark-ink" d="M20.6 16.2H28v10.2h-7.4z" />
        <path className="mark-light" d="M19.6 16.6v9.4" />
        <path className="mark-light" d="M20 11.2 21.1 13.6 23.7 13.8 21.7 15.4 22.3 18 20 16.6 17.7 18 18.3 15.4 16.3 13.8 18.9 13.6z" />
      </Disc>
    );
  }
  if (kind === "goncourt") {
    return (
      <Disc>
        <path
          className="mark-ink"
          d="M20 11.2c.6 2.2.4 3.6 0 5.2-.4-1.6-.6-3 0-5.2zM14.8 16.4c2 .8 3.2 1.2 5.2 1.4-2 .4-3.4 1-5.2 2.2.6-1.2.8-2.4 0-3.6zm10.4 0c-.6 1.2-.8 2.4 0 3.6-1.8-1.2-3.2-1.8-5.2-2.2 2-.2 3.2-.6 5.2-1.4z"
        />
        <path className="mark-ink" d="M18.6 21.2h2.8l.6 6.2h-4z" />
      </Disc>
    );
  }
  if (kind === "jalal") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path
          className="mark-ring"
          d="M20 3.2 33.2 10.4 36.8 24.2 27.2 36.2 12.8 36.2 3.2 24.2 6.8 10.4z"
        />
        <path
          className="mark-face"
          d="M20 7.2 30.2 12.8 32.8 23.6 25.6 32.4 14.4 32.4 7.2 23.6 9.8 12.8z"
        />
        <path className="mark-ink" d="M20 13.2 26.2 20 20 26.8 13.8 20z" />
        <path className="mark-light" d="M20 16.4 23.2 20 20 23.6 16.8 20z" />
      </svg>
    );
  }
  if (kind === "bookyear") {
    return (
      <Disc>
        <path className="mark-ink" d="M12.2 13.4h15.6v13.2H12.2z" />
        <path className="mark-light" d="M14 16h12v1.3H14zM14 18.6h9.2v1.2H14zM14 21.1h10.4v1.2H14z" />
        <path className="mark-light" d="M20 11.2 21.2 13.4h-2.4z" />
      </Disc>
    );
  }
  return (
    <Disc>
      <path
        className="mark-ink"
        d="M11 20.2c2.4-2.6 4.6-3.6 7.2-3.8-2.2 1.2-3.6 2.8-4.4 4.8 1.6-.2 3-.8 4.2-1.8-1.2 2-3 3.4-5.2 4.2-.4-1.1-.9-2.2-1.8-3.4zm18 0c-2.4-2.6-4.6-3.6-7.2-3.8 2.2 1.2 3.6 2.8 4.4 4.8-1.6-.2-3-.8-4.2-1.8 1.2 2 3 3.4 5.2 4.2.4-1.1.9-2.2 1.8-3.4z"
      />
      <circle className="mark-light" cx="20" cy="20" r="2.1" />
    </Disc>
  );
}

function MarkTag({
  className,
  label,
  children,
}: {
  className: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("mark-tag", className)} title={label} aria-label={label}>
      {children}
      <span className="mark-tag__tip" role="tooltip">
        {label}
      </span>
    </span>
  );
}

export function honorMarkLabel(
  kind: "person" | "book",
  tier: string,
  messages: Messages,
): string {
  const metal = normalizeHonorTier(tier);
  if (kind === "book") {
    if (metal === "gold") return messages.bookHonorGold;
    if (metal === "silver") return messages.bookHonorSilver;
    if (metal === "bronze") return messages.bookHonorBronze;
    return "";
  }
  if (metal === "gold") return messages.personHonorGold;
  if (metal === "silver") return messages.personHonorSilver;
  if (metal === "bronze") return messages.personHonorBronze;
  return "";
}

export function HonorMark({
  tier,
  kind,
  label,
}: {
  tier: string | null | undefined;
  kind: "person" | "book";
  label: string;
}) {
  const metal = normalizeHonorTier(tier);
  if (!metal || !label) return null;
  return (
    <MarkTag className={cn(`is-${metal}`, kind === "book" ? "is-book" : "is-person")} label={label}>
      <HonorGlyph kind={kind} />
    </MarkTag>
  );
}

export function AwardMarks({ names }: { names: string[] }) {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  return (
    <>
      {unique.map((name) => {
        const kind = awardKind(name);
        return (
          <MarkTag key={name} className={cn("is-award", `is-${kind}`)} label={name}>
            <AwardGlyph kind={kind} />
          </MarkTag>
        );
      })}
    </>
  );
}
