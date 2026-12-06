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
      <circle className="mark-ring" cx="20" cy="20" r="18" />
      <circle className="mark-face" cx="20" cy="20" r="15.2" />
      {children}
    </svg>
  );
}

const BOOKER_SEAL =
  "M20 4.6Q23.2 1.7 25.3 5.5Q29.3 3.9 29.9 8.2Q34.2 8 33.3 12.3Q37.5 13.6 35.2 17.3Q38.6 20 35.2 22.7Q37.5 26.4 33.3 27.7Q34.2 32 29.9 31.8Q29.3 36.1 25.3 34.5Q23.2 38.3 20 35.4Q16.8 38.3 14.7 34.5Q10.7 36.1 10.1 31.8Q5.8 32 6.7 27.7Q2.5 26.4 4.8 22.7Q1.4 20 4.8 17.3Q2.5 13.6 6.7 12.3Q5.8 8 10.1 8.2Q10.7 3.9 14.7 5.5Q16.8 1.7 20 4.6Z";

function HonorGlyph({ kind }: { kind: "person" | "book" }) {
  if (kind === "book") {
    return (
      <Disc>
        <path className="mark-ink" d="M12.5 12.5h15v16h-15z" />
        <path className="mark-light" d="M13.6 13.7h6.2v13.6h-6.2z" />
        <path className="mark-face" d="M19.8 13.7h.9v13.6h-.9z" />
      </Disc>
    );
  }
  return (
    <Disc>
      <path className="mark-ink" d="M20 8.5 25.2 23.2c-1.4 2.6-8.8 2.6-10.4 0Z" />
      <path className="mark-light" d="M19.4 15.2h1.2V24h-1.2z" />
      <circle className="mark-face" cx="20" cy="20.2" r="1.15" />
    </Disc>
  );
}

function AwardGlyph({ kind }: { kind: AwardKind }) {
  if (kind === "nobel") {
    return (
      <Disc>
        <path
          className="mark-ink"
          d="M24.2 11.2c-2.4.2-4.2 2-4.8 3.8L15.2 17.2l2.8 1.2c-.6 1.2-.4 2.6 1 3.6-1 1.4-.6 3 1.4 4.2L16.4 30h14.2l-2.2-4.2c1.6-1.2 2.6-3.2 2.2-5.4-.4-1.6-1.6-2.8-2.2-3.4.4-2.6-.6-5.2-4.2-5.8z"
        />
      </Disc>
    );
  }
  if (kind === "pulitzer") {
    return (
      <Disc>
        <path className="mark-ink" d="M14.2 12.8h11.6v2.2H14.2zM15.4 15h9.2v1.6h-9.2zM17.2 16.6h5.6v9.2h-5.6zM15.2 25.8h9.6v1.8h-9.6z" />
      </Disc>
    );
  }
  if (kind === "booker" || kind === "manbooker") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path className="mark-ring" d={BOOKER_SEAL} />
        <circle className="mark-face" cx="20" cy="20" r="12.4" />
        <path className="mark-stroke" d="M13.6 13.2h12.8v13.6H13.6z" />
        <path className="mark-stroke" d="M16.2 16.4h7.6M16.2 19.2h7.6M16.2 22h5.2" />
      </svg>
    );
  }
  if (kind === "hugo") {
    return (
      <Disc>
        <path className="mark-ink" d="M20 8.2c2.6 3.4 3.6 6.6 3.6 9.4h-7.2c0-2.8 1-6 3.6-9.4z" />
        <path className="mark-ink" d="M16.2 17.6h7.6v8.2h-7.6z" />
        <circle className="mark-light" cx="20" cy="15.4" r="1.35" />
        <path className="mark-ink" d="M13.4 23.2 16.2 20.4v5.2zM26.6 23.2 23.8 20.4v5.2z" />
      </Disc>
    );
  }
  if (kind === "newbery") {
    return (
      <Disc>
        <path className="mark-ink" d="M11.5 16.2h8.2c.4 2 .4 6.4 0 8.4h-8.2z" />
        <path className="mark-ink" d="M20.3 16.2h8.2v8.4h-8.2c-.4-2-.4-6.4 0-8.4z" />
        <path className="mark-light" d="M19.5 16.8v7.2" />
      </Disc>
    );
  }
  if (kind === "goncourt") {
    return (
      <Disc>
        <path
          className="mark-ink"
          d="M22.4 10.2c1.6 2.2 2.2 5.4 1.2 8.6-2.4-1.2-4.2-3.4-4.8-6.2 1.2-.6 2.4-1.4 3.6-2.4z"
        />
        <path className="mark-ink" d="M18.8 12.4c.4 6.2.2 11.2-.6 15.2h2.2c.2-4 .4-9 .2-15.2h-1.8z" />
      </Disc>
    );
  }
  if (kind === "jalal") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path className="mark-ring" d="M20 2.8 35.6 20 20 37.2 4.4 20Z" />
        <path className="mark-face" d="M20 7.2 31.2 20 20 32.8 8.8 20Z" />
        <path className="mark-ink" d="M14.2 18.2h11.6v8.2H14.2z" />
        <path className="mark-light" d="M15.4 19.6h9.2v1.15h-9.2zM15.4 22h6.4v1.1h-6.4z" />
      </svg>
    );
  }
  if (kind === "bookyear") {
    return (
      <Disc>
        <path className="mark-ink" d="M20 9.2 21.3 12.6h3.6L22.2 14.6 23.2 18 20 16.2 16.8 18 17.8 14.6 15.1 12.6h3.6z" />
        <path className="mark-ink" d="M13 20.2h14v8.4H13z" />
        <path className="mark-light" d="M14.4 21.6h11.2v1.15H14.4zM14.4 24h8v1.1h-8z" />
      </Disc>
    );
  }
  return (
    <Disc>
      <path
        className="mark-stroke"
        d="M13.2 22c2.2-4 4.4-5.6 6.8-5.6S24.6 18 26.8 22"
      />
      <path
        className="mark-stroke"
        d="M13.2 18c2.2 4 4.4 5.6 6.8 5.6s4.6-1.6 6.8-5.6"
      />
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
