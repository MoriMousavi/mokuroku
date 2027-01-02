"use client";

import { useState } from "react";
import { countryFlagSrc } from "@/lib/catalogs/person-fields";
import { cn } from "@/lib/utils";

/** Drawn flag image. Never falls back to ISO letters such as IR. */
export function CountryFlag({
  code,
  className,
}: {
  code: string | null | undefined;
  className?: string;
}) {
  const src = countryFlagSrc(code);
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={cn("country-flag", className)}
      src={src}
      alt=""
      width={22}
      height={16}
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}
