"use client";

import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Click-to-upload image slot with preview. Used for covers and directory photos.
 */
export function ImageSlot({
  src,
  alt = "",
  onFile,
  disabled = false,
  busy = false,
  busyLabel,
  emptyLabel,
  changeLabel,
  className,
  shape = "cover",
  initial,
}: {
  src: string | null;
  alt?: string;
  onFile: (file: File) => void;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  emptyLabel?: string;
  changeLabel?: string;
  className?: string;
  shape?: "cover" | "avatar";
  /** Fallback glyph when no image (e.g. first letter). */
  initial?: string;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  const shown = src && !broken ? src : null;
  return (
    <label
      className={cn(
        "image-slot",
        shape === "avatar" && "image-slot--avatar",
        shown && "has-image",
        className,
      )}
    >
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={shown}
          alt={alt}
          draggable={false}
          onError={() => setBroken(true)}
        />
      ) : initial ? (
        <span className="image-slot__initial" aria-hidden>
          {initial.slice(0, 1)}
        </span>
      ) : (
        <span className="image-slot__empty">
          <Camera size={18} strokeWidth={1.75} aria-hidden />
          {emptyLabel ? <span>{emptyLabel}</span> : null}
        </span>
      )}
      <span className="image-slot__action">
        <Camera size={14} strokeWidth={2} aria-hidden />
        <span>{busy ? busyLabel ?? "…" : changeLabel ?? "…"}</span>
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        disabled={disabled || busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </label>
  );
}
