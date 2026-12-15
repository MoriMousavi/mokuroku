"use client";

import {
  useEffect,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  insertionIndexFromPoint,
  type DnDAxis,
} from "@/lib/dnd-insertion";

export type { DnDAxis } from "@/lib/dnd-insertion";
export { insertionIndexFromPoint } from "@/lib/dnd-insertion";

let dragActive = false;

if (typeof document !== "undefined") {
  document.addEventListener(
    "touchmove",
    (ev) => {
      if (dragActive && ev.cancelable) ev.preventDefault();
    },
    { passive: false },
  );
}

/**
 * Mobile browsers only let touchmove cancel scrolling when a non-passive
 * listener already covers the touched area at touchstart, so the drag
 * surface needs this registered up front.
 */
export function useTouchDragScrollLock(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onMove = (ev: TouchEvent) => {
      if (dragActive && ev.cancelable) ev.preventDefault();
    };
    el.addEventListener("touchmove", onMove, { passive: false });
    return () => el.removeEventListener("touchmove", onMove);
  }, [ref]);
}

/**
 * Insertion index (before-position) for a drop on a list/spine item.
 * Callers MUST pass the layout axis: spine row = `x`, list column = `y`.
 * Do not derive axis from spine aspect ratio — spines are tall/narrow and
 * would wrongly use Y, scrambling horizontal RTL drops.
 */
export function insertionIndex(
  item: HTMLElement,
  index: number,
  x: number,
  y: number,
  axis: DnDAxis,
) {
  const r = item.getBoundingClientRect();
  const rtl =
    axis === "x" &&
    (getComputedStyle(item).direction === "rtl" ||
      item.closest("[dir='rtl']") != null);
  return insertionIndexFromPoint({
    axis,
    rtl,
    index,
    rect: { left: r.left, top: r.top, width: r.width, height: r.height },
    x,
    y,
  });
}

const QUERY = "(pointer: coarse)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

function findScroller(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.body) {
    const oy = getComputedStyle(node).overflowY;
    if ((oy === "auto" || oy === "scroll") && node.scrollHeight > node.clientHeight + 4) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

type ArmOptions = {
  /** Long-press delay in ms; 0 starts the drag at once (drag handles). */
  delay: number;
  hoverSelector: string;
  onDrop: (target: Element | null, x: number, y: number) => void;
  onEnd?: () => void;
};

/**
 * Pointer-based drag for touch/pen. Moving before the long-press fires cancels
 * the drag so the page scrolls normally; once active, scrolling is suppressed
 * and the container auto-scrolls near its edges.
 */
export function armTouchDrag(
  e: ReactPointerEvent<HTMLElement>,
  options: ArmOptions,
) {
  if (e.pointerType === "mouse") return;
  const source = e.currentTarget;
  const pointerId = e.pointerId;
  const startX = e.clientX;
  const startY = e.clientY;
  let x = startX;
  let y = startY;
  let active = false;
  let timer = 0;
  let raf = 0;
  let ghost: HTMLElement | null = null;
  let over: Element | null = null;
  const scroller = findScroller(source);

  const blockScroll = (ev: TouchEvent) => {
    if (active && ev.cancelable) ev.preventDefault();
  };
  const blockMenu = (ev: Event) => ev.preventDefault();

  function setOver(next: Element | null) {
    if (over === next) return;
    over?.classList.remove("is-touch-over");
    over = next;
    over?.classList.add("is-touch-over");
  }

  function hit(): Element | null {
    return document.elementFromPoint(x, y);
  }

  function placeGhost() {
    if (!ghost) return;
    ghost.style.transform = `translate(${x - ghost.offsetWidth / 2}px, ${y - ghost.offsetHeight / 2}px)`;
  }

  function loop() {
    if (!active) return;
    const rect = scroller
      ? scroller.getBoundingClientRect()
      : { top: 0, bottom: window.innerHeight };
    const zone = 64;
    let dy = 0;
    if (y < rect.top + zone) dy = -Math.ceil(((rect.top + zone - y) / zone) * 14);
    else if (y > rect.bottom - zone) dy = Math.ceil(((y - (rect.bottom - zone)) / zone) * 14);
    if (dy !== 0) {
      if (scroller) scroller.scrollTop += dy;
      else window.scrollBy(0, dy);
    }
    setOver(hit()?.closest(options.hoverSelector) ?? null);
    raf = requestAnimationFrame(loop);
  }

  function cleanup() {
    window.clearTimeout(timer);
    cancelAnimationFrame(raf);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("touchmove", blockScroll);
    window.removeEventListener("contextmenu", blockMenu, true);
    setOver(null);
    ghost?.remove();
    ghost = null;
    document.documentElement.classList.remove("is-touch-dragging");
    if (active) {
      active = false;
      dragActive = false;
      options.onEnd?.();
    }
  }

  function activate() {
    active = true;
    dragActive = true;
    navigator.vibrate?.(12);
    const rect = source.getBoundingClientRect();
    ghost = source.cloneNode(true) as HTMLElement;
    ghost.removeAttribute("id");
    ghost.classList.add("touch-drag-ghost");
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    document.body.appendChild(ghost);
    document.documentElement.classList.add("is-touch-dragging");
    placeGhost();
    loop();
  }

  function onMove(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    x = ev.clientX;
    y = ev.clientY;
    if (!active) {
      if (Math.hypot(x - startX, y - startY) > 8) cleanup();
      return;
    }
    placeGhost();
  }

  function onUp(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    x = ev.clientX;
    y = ev.clientY;
    if (!active) {
      cleanup();
      return;
    }
    const target = hit();
    cleanup();
    options.onDrop(target, x, y);
  }

  function onCancel(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    cleanup();
  }

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("touchmove", blockScroll, { passive: false });
  window.addEventListener("contextmenu", blockMenu, true);

  if (options.delay <= 0) activate();
  else timer = window.setTimeout(activate, options.delay);
}
