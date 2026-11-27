"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";

export function PageClose({ fallbackHref = "/" }: { fallbackHref?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="page-close"
      aria-label="بستن"
      title="بستن"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
    >
      <X size={22} strokeWidth={2.4} aria-hidden />
    </button>
  );
}