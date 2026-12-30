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

/** Survives React Strict Mode remounts so a stale idle stamp is not treated as a new visit. */
let idleLogoutStarted = false;

function readLastActivity(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function isIdle(last: number | null, now = Date.now()): boolean {
  return last !== null && now - last >= IDLE_TIMEOUT_MS;
}

function writeLastActivity(at: number) {
  try {
    if (isIdle(readLastActivity(), at)) return;
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(at));
  } catch {
    /* storage unavailable */
  }
}

export function IdleLogout() {
  const { status, update } = useSession();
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
      if (!idleLogoutStarted) window.location.assign("/login");
    }
  }, [status]);

  useEffect(() => {
    if (status !== "authenticated") return;

    function expire() {
      if (idleLogoutStarted) return;
      idleLogoutStarted = true;
      void signOutAndClearCache();
    }

    function checkIdle() {
      if (isIdle(readLastActivity())) expire();
    }

    function markActivity() {
      if (idleLogoutStarted) return;
      const now = Date.now();
      if (isIdle(readLastActivity(), now)) {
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

    if (isIdle(readLastActivity())) {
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
  }, [status, update]);

  return null;
}
