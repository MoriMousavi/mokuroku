"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { CoverThumbnailImage } from "@/components/ui/cover-thumbnail";
import { getCoverColor, hashCoverTone } from "@/lib/catalogs/cover-colors";
import { cn } from "@/lib/utils";

type EntityThumbProps = {
  kind: "book" | "person" | "publisher" | "bookstore";
  name: string;
  path?: string | null;
  coverColor?: string | null;
  size?: "xs" | "sm" | "md";
  className?: string;
};

function initialOf(name: string) {
  const trimmed = name.trim();
  return trimmed ? Array.from(trimmed)[0]! : "؟";
}

export function EntityThumb({
  kind,
  name,
  path,
  coverColor,
  size = "sm",
  className,
}: EntityThumbProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [path]);
  const url = path && !broken ? `/api/covers/${path}` : null;
  const palette = kind === "book" ? getCoverColor(coverColor) : null;
  const hash = hashCoverTone(name);
  const style: CSSProperties | undefined =
    !url && palette ? { backgroundColor: palette.hex } : undefined;
  const inkLight = palette ? palette.luminance < 0.38 : false;

  return (
    <span
      className={cn(
        "entity-thumb",
        `entity-thumb--${kind}`,
        `entity-thumb--${size}`,
        url && "has-photo",
        !url && !palette && hash.className,
        !url && palette && (inkLight ? "ink-light" : "ink-dark"),
        className,
      )}
      style={style}
      aria-hidden
    >
      {url ? (
        <CoverThumbnailImage
          path={path!}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
        />
      ) : (
        initialOf(name)
      )}
    </span>
  );
}
