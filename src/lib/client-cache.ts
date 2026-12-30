"use client";

import { signOut } from "next-auth/react";

export async function clearUserCache(): Promise<void> {
  try {
    if ("caches" in window) {
      const names = await window.caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("mokuroku-"))
          .map((name) => window.caches.delete(name)),
      );
    }
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const worker = navigator.serviceWorker.controller || registration?.active;
      if (worker) {
        await new Promise<void>((resolve) => {
          const channel = new MessageChannel();
          const timer = window.setTimeout(resolve, 1000);
          channel.port1.onmessage = () => {
            window.clearTimeout(timer);
            channel.port1.close();
            resolve();
          };
          worker.postMessage({ type: "MOKUROKU_CLEAR_CACHE" }, [channel.port2]);
        });
      }
    }
  } catch {
    // Cache access can be unavailable; logging out must still succeed.
  }
}

async function sessionStillActive(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { user?: unknown } | null;
    return Boolean(data?.user);
  } catch {
    return false;
  }
}

export async function signOutAndClearCache(): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await signOut({ callbackUrl: "/login", redirect: false });
    } catch {
      /* Retry below if a session read restored the cookie. */
    }
    if (!(await sessionStillActive())) break;
  }
  window.location.assign("/login");
  void clearUserCache();
}
