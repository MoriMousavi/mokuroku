"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { BrandLogo } from "@/components/brand/logo";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

export type NavLibrary = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
};

export function AppShell({
  libraries,
  activeLibraryID,
  labels,
  children,
}: {
  libraries: NavLibrary[];
  activeLibraryID?: string;
  labels: {
    openMenu: string;
    closeMenu: string;
    libraries: string;
    comingSoon: string;
    explore: string;
    reading: string;
    lending: string;
    logout: string;
  };
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="app-shell">
      <div className="auth-orb auth-orb--navy" aria-hidden />
      <div className="auth-orb auth-orb--teal" aria-hidden />
      <div className="auth-orb auth-orb--sand" aria-hidden />

      <header className="app-topbar">
        <button
          type="button"
          className="app-icon-btn"
          aria-label={labels.openMenu}
          aria-expanded={open}
          aria-controls="app-drawer"
          onClick={() => setOpen(true)}
        >
          <Menu size={22} strokeWidth={2} />
        </button>

        <Link href="/" className="app-topbar__brand">
          <BrandLogo size={36} />
          <span>{brand.APP_NAME}</span>
        </Link>

        <span className="app-topbar__spacer" aria-hidden />
      </header>

      <div
        className={cn("app-drawer-backdrop", open && "is-open")}
        onClick={() => setOpen(false)}
        aria-hidden={!open}
      />

      <aside
        id="app-drawer"
        className={cn("app-drawer", open && "is-open")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!open}
      >
        <div className="app-drawer__head">
          <div className="app-drawer__brand">
            <BrandLogo size={40} />
            <div>
              <p id={titleId} className="app-drawer__title">
                {brand.APP_NAME}
              </p>
              <p className="app-drawer__sub">{brand.APP_NAME_EN}</p>
            </div>
          </div>
          <button
            type="button"
            className="app-icon-btn"
            aria-label={labels.closeMenu}
            onClick={() => setOpen(false)}
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <nav className="app-drawer__nav" aria-label={labels.libraries}>
          <p className="app-drawer__section">{labels.libraries}</p>
          <ul className="app-drawer__list">
            {libraries.map((lib) => {
              const active = lib.LibraryID === activeLibraryID;
              return (
                <li key={lib.LibraryID}>
                  <Link
                    href="/"
                    className={cn("app-drawer__link", active && "is-active")}
                    onClick={() => setOpen(false)}
                  >
                    <span>{lib.Name}</span>
                    {lib.IsDefault ? (
                      <span className="app-drawer__badge">پیش‌فرض</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>

          <p className="app-drawer__section">{labels.comingSoon}</p>
          <ul className="app-drawer__list">
            {[labels.explore, labels.reading, labels.lending].map((label) => (
              <li key={label}>
                <button type="button" className="app-drawer__link is-disabled" disabled>
                  <span>{label}</span>
                  <span className="app-drawer__soon">به‌زودی</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="app-drawer__foot">
          <button
            type="button"
            className="app-drawer__logout"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            {labels.logout}
          </button>
        </div>
      </aside>

      <main className="app-main">{children}</main>
    </div>
  );
}
