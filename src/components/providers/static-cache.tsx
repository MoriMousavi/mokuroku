"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef } from "react";
import { clearUserCache } from "@/lib/client-cache";

export function StaticCache() {
  const { status } = useSession();
  const previous = useRef(status);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }
    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // The app continues to work normally without a service worker.
        });
    };
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  useEffect(() => {
    if (previous.current === "authenticated" && status === "unauthenticated") {
      void clearUserCache();
    }
    previous.current = status;
  }, [status]);

  return null;
}
