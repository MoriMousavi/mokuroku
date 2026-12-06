"use client";

import type { ReactNode } from "react";
import { normalizeHonorTier, type HonorTier } from "@/lib/honor-tier";

export function RatingWithHonor({
  children,
  honor,
}: {
  children: ReactNode;
  honor: ReactNode;
}) {
  return (
    <div className="rating-honor">
      <div className="rating-honor__score">{children}</div>
      {honor}
    </div>
  );
}

export function HonorPicker({
  title,
  value,
  scoreLabel,
  goldLabel,
  silverLabel,
  bronzeLabel,
  disabled,
  onChange,
}: {
  title: string;
  value: string;
  scoreLabel: string;
  goldLabel: string;
  silverLabel: string;
  bronzeLabel: string;
  disabled?: boolean;
  onChange: (next: HonorTier) => void;
}) {
  const current = normalizeHonorTier(value);
  return (
    <label className="rating-honor__tier">
      <span className="rating-honor__title">{title}</span>
      <select
        className="scheme-select"
        value={current}
        disabled={disabled}
        aria-label={title}
        onChange={(e) => onChange(normalizeHonorTier(e.target.value))}
      >
        <option value="">{scoreLabel}</option>
        <option value="gold">{goldLabel}</option>
        <option value="silver">{silverLabel}</option>
        <option value="bronze">{bronzeLabel}</option>
      </select>
    </label>
  );
}
