"use client";

import { useSession } from "next-auth/react";
import { signOutAndClearCache } from "@/lib/client-cache";
import { useEffect, useRef } from "react";
import {
  ACTIVITY_PING_MS,
  IDLE_TIMEOUT_MS,
  LAST_ACTIVITY_KEY,
} from "@/lib/idle";

const ACTIVITY_EVENTS = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
  "touchmove",
  "scroll",
] as const;

function readLastActivity(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeLastActivity(at: number) {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(at));
  } catch {
    /* storage unavailable */
  }
}

export function IdleLogout() {
  const { data: session, status, update } = useSession();
  const remembered = session?.user?.remember === true;
  const loggingOut = useRef(false);
  const lastPing = useRef(0);
  const lastWrite = useRef(0);
  const wasAuthenticated = useRef(false);

  useEffect(() => {
    if (status === "authenticated") {
      wasAuthenticated.current = true;
      return;
    }
    if (status === "unauthenticated" && wasAuthenticated.current) {
      wasAuthenticated.current = false;
      if (!loggingOut.current) window.location.assign("/login");
    }
  }, [status]);

  useEffect(() => {
    if (status !== "authenticated" || remembered) return;

    function expire() {
      if (loggingOut.current) return;
      loggingOut.current = true;
      try {
        window.localStorage.removeItem(LAST_ACTIVITY_KEY);
      } catch {
        /* ignore */
      }
      void signOutAndClearCache();
    }

    function checkIdle() {
      const last = readLastActivity();
      if (last !== null && Date.now() - last >= IDLE_TIMEOUT_MS) expire();
    }

    function markActivity() {
      if (loggingOut.current) return;
      const now = Date.now();
      const last = readLastActivity();
      if (last !== null && now - last >= IDLE_TIMEOUT_MS) {
        expire();
        return;
      }
      if (now - lastWrite.current > 1000) {
        lastWrite.current = now;
        writeLastActivity(now);
      }
      if (now - lastPing.current > ACTIVITY_PING_MS) {
        lastPing.current = now;
        void update({ activity: true });
      }
    }

    const last = readLastActivity();
    if (last !== null && Date.now() - last >= IDLE_TIMEOUT_MS) {
      expire();
      return;
    }
    writeLastActivity(Date.now());
    lastPing.current = Date.now();

    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, markActivity, {
        passive: true,
        capture: true,
      });
    }
    const interval = window.setInterval(checkIdle, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkIdle();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", checkIdle);
    window.addEventListener("pageshow", checkIdle);

    return () => {
      for (const name of ACTIVITY_EVENTS) {
        window.removeEventListener(name, markActivity, true);
      }
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", checkIdle);
      window.removeEventListener("pageshow", checkIdle);
    };
  }, [status, update, remembered]);

  return null;
}
