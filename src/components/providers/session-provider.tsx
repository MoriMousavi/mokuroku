"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";
import { createContext, useContext, useEffect, useState } from "react";
import { IdleLogout } from "./idle-logout";
import { StaticCache } from "./static-cache";

export type InitialProfile = { userID: string; displayName: string } | null;

const ProfileContext = createContext<InitialProfile>(null);

export function useInitialProfile() {
  return useContext(ProfileContext);
}

export function AuthSessionProvider({
  children,
  initialSession,
  initialProfile = null,
}: {
  children: React.ReactNode;
  initialSession?: Session | null;
  initialProfile?: InitialProfile;
}) {
  const [profile, setProfile] = useState<InitialProfile>(initialProfile);
  const [previousInitialProfile, setPreviousInitialProfile] =
    useState<InitialProfile>(initialProfile);
  if (previousInitialProfile !== initialProfile) {
    setPreviousInitialProfile(initialProfile);
    setProfile(initialProfile);
  }

  useEffect(() => {
    const onUpdated = (e: Event) => {
      const name = (e as CustomEvent<string>).detail;
      if (typeof name === "string" && name) {
        setProfile((current) =>
          current ? { ...current, displayName: name } : current,
        );
      }
    };
    window.addEventListener("mokuroku:profile-updated", onUpdated);
    return () => window.removeEventListener("mokuroku:profile-updated", onUpdated);
  }, []);

  return (
    <SessionProvider session={initialSession}>
      <ProfileContext.Provider value={profile}>
        <StaticCache />
        <IdleLogout />
        {children}
      </ProfileContext.Provider>
    </SessionProvider>
  );
}