"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { titleDirection } from "@/lib/text-direction";
import { cn } from "@/lib/utils";

/**
 * Single-line label that shrinks font until the text fits the box,
 * then ellipsizes if still too long at the minimum size.
 * Caches by text + parent box size so desktop shelves don't "breathe".
 */
export function FitText({
  text,
  className,
  minPx = 6,
  maxPx,
  style,
  lang,
}: {
  text: string;
  className?: string;
  minPx?: number;
  /** Cap for starting size; defaults to computed font-size. */
  maxPx?: number;
  style?: CSSProperties;
  lang?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const cacheKeyRef = useRef("");
  const dir = titleDirection(text);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const parent = el.parentElement;
    if (!parent) return;

    const fit = () => {
      const boxW = parent.clientWidth;
      const boxH = parent.clientHeight;
      const key = `${text}|${boxW}x${boxH}|${minPx}|${maxPx ?? ""}`;
      if (key === cacheKeyRef.current && el.style.fontSize) return;
      cacheKeyRef.current = key;

      const cs = getComputedStyle(el);
      const start =
        maxPx ??
        Math.max(minPx, Number.parseFloat(cs.fontSize) || minPx);
      let lo = minPx;
      let hi = start;
      el.style.whiteSpace = "nowrap";
      el.style.maxWidth = "100%";
      el.style.maxHeight = "100%";
      el.style.fontSize = `${hi}px`;

      const overflows = () =>
        el.scrollWidth > el.clientWidth + 0.5 ||
        el.scrollHeight > el.clientHeight + 0.5 ||
        el.scrollWidth > boxW + 0.5 ||
        el.scrollHeight > boxH + 0.5;

      if (!overflows()) {
        el.style.fontSize = "";
        return;
      }

      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        el.style.fontSize = `${mid}px`;
        if (overflows()) hi = mid;
        else lo = mid;
      }
      el.style.fontSize = `${Math.max(minPx, lo)}px`;
    };

    fit();
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    ro.observe(parent);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [text, minPx, maxPx]);

  return (
    <span
      ref={ref}
      className={cn(className)}
      dir={dir}
      lang={lang ?? (dir === "rtl" ? "fa" : "en")}
      style={style}
      title={text}
    >
      {text}
    </span>
  );
}
