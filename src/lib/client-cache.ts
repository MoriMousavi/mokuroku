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

export async function signOutAndClearCache(): Promise<void> {
  await clearUserCache();
  const result = await signOut({ callbackUrl: "/login", redirect: false });
  await clearUserCache();
  window.location.assign(result?.url || "/login");
}
