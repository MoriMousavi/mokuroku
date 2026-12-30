"use client";

import { useState } from "react";
import { claimSheetZIndex } from "@/lib/sheet-stack";

/** Claim a higher z-index whenever this sheet becomes the top record. */
export function useSheetZIndex(active: boolean): number | undefined {
  const [wasActive, setWasActive] = useState(active);
  const [zIndex, setZIndex] = useState<number | undefined>(() =>
    active ? claimSheetZIndex() : undefined,
  );

  if (active !== wasActive) {
    setWasActive(active);
    setZIndex(active ? claimSheetZIndex() : undefined);
  }

  return zIndex;
}
