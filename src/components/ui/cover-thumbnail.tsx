"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from "react";
import { coverThumbnailUrl } from "@/lib/cover-thumbnail-url";

type CoverThumbnailImageProps = Omit<ComponentProps<"img">, "src" | "alt"> & {
  path: string;
  alt: string;
};

export function CoverThumbnailImage({
  path,
  alt,
  onError,
  ...props
}: CoverThumbnailImageProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const failed = failedPath === path;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      alt={alt}
      src={failed ? `/api/covers/${path}` : coverThumbnailUrl(path)}
      loading="lazy"
      decoding="async"
      onError={(event) => {
        if (!failed) setFailedPath(path);
        else onError?.(event);
      }}
    />
  );
}

const listeners = new Map<Element, () => void>();
let observer: IntersectionObserver | null = null;

function observe(element: Element, callback: () => void) {
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const listener = listeners.get(entry.target);
          if (!listener) continue;
          listeners.delete(entry.target);
          observer?.unobserve(entry.target);
          listener();
        }
      },
      { rootMargin: "400px" },
    );
    window.addEventListener("beforeprint", () => {
      const pending = Array.from(listeners.values());
      listeners.forEach((_, target) => observer?.unobserve(target));
      listeners.clear();
      pending.forEach((listener) => listener());
    });
  }
  listeners.set(element, callback);
  observer.observe(element);
  return () => {
    listeners.delete(element);
    observer?.unobserve(element);
  };
}

/** Keeps the existing shelf element while deferring its CSS background image. */
export function LazyShelfCover({
  coverPath,
  style,
  ...props
}: ComponentProps<"div"> & { coverPath: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || !coverPath || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisible(true);
      return;
    }
    return observe(element, () => setVisible(true));
  }, [coverPath, visible]);

  const background =
    coverPath && visible
      ? { ["--shelf-cover"]: `url("${coverThumbnailUrl(coverPath)}")` }
      : {};

  return (
    <div
      {...props}
      ref={ref}
      style={{ ...background, ...style } as CSSProperties}
    />
  );
}
