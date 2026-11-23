"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Menu, Plus, Search, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { BrandLogo } from "@/components/brand/logo";
import { LibrarySearch } from "@/components/search/library-search";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

export type NavLibrary = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
  AccessLevel?: string;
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
    addLibrary: string;
    logout: string;
    searchPlaceholder: string;
    searchAllLibraries: string;
    searchEmpty: string;
    searchMatchTitle: string;
    searchMatchAuthor: string;
    searchOpen?: string;
  };
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  const nav = (
    <>
      <p className="app-drawer__section">{labels.libraries}</p>
      <ul className="app-drawer__list">
        {libraries.map((lib) => {
          const active = lib.LibraryID === activeLibraryID;
          const href = lib.IsDefault ? "/" : `/libraries/${lib.LibraryID}`;
          return (
            <li key={lib.LibraryID}>
              <Link
                href={href}
                className={cn("app-drawer__link", active && "is-active")}
                onClick={() => setDrawerOpen(false)}
              >
                <span className="app-drawer__lib-name">{lib.Name}</span>
                {lib.IsDefault ? (
                  <span className="app-drawer__badge">پیش‌فرض</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href="/libraries/new"
        className="app-drawer__add"
        onClick={() => setDrawerOpen(false)}
      >
        <Plus size={18} strokeWidth={2} />
        <span>{labels.addLibrary}</span>
      </Link>
    </>
  );

  return (
    <div className="app-shell">
      <div className="auth-orb auth-orb--navy" aria-hidden />
      <div className="auth-orb auth-orb--sand" aria-hidden />

      <aside className="app-sidebar" aria-label={labels.libraries}>
        <div className="app-sidebar__brand">
          <BrandLogo size={36} />
          <div>
            <p className="app-sidebar__title">{brand.APP_NAME}</p>
            <p className="app-sidebar__sub" lang="en">
              {brand.APP_NAME_EN}
            </p>
          </div>
        </div>
        <nav className="app-sidebar__nav">{nav}</nav>
        <button
          type="button"
          className="app-drawer__logout"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          {labels.logout}
        </button>
      </aside>

      <div className="app-frame">
        <header className="app-topbar">
          <button
            type="button"
            className="app-icon-btn app-topbar__menu"
            aria-label={labels.openMenu}
            aria-expanded={drawerOpen}
            aria-controls="app-drawer"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu size={22} strokeWidth={2} />
          </button>

          <Link href="/" className="app-topbar__brand">
            <BrandLogo size={32} />
            <span className="app-topbar__brand-text">{brand.APP_NAME}</span>
          </Link>

          <div className="app-topbar__tools">
            <button
              type="button"
              className={cn("app-icon-btn", searchOpen && "is-active")}
              aria-label={labels.searchOpen ?? labels.searchPlaceholder}
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen((v) => !v)}
            >
              <Search size={20} strokeWidth={2} />
            </button>
            <Link
              href="/libraries/new"
              className="app-icon-btn"
              aria-label={labels.addLibrary}
            >
              <Plus size={20} strokeWidth={2} />
            </Link>
          </div>
        </header>

        {searchOpen ? (
          <div className="app-search-panel">
            <LibrarySearch
              activeLibraryID={activeLibraryID}
              autoFocus
              labels={{
                placeholder: labels.searchPlaceholder,
                allLibraries: labels.searchAllLibraries,
                empty: labels.searchEmpty,
                matchTitle: labels.searchMatchTitle,
                matchAuthor: labels.searchMatchAuthor,
              }}
            />
          </div>
        ) : null}

        <div
          className={cn("app-drawer-backdrop", drawerOpen && "is-open")}
          onClick={() => setDrawerOpen(false)}
          aria-hidden={!drawerOpen}
        />

        <aside
          id="app-drawer"
          className={cn("app-drawer", drawerOpen && "is-open")}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-hidden={!drawerOpen}
        >
          <div className="app-drawer__head">
            <div className="app-drawer__brand">
              <BrandLogo size={40} />
              <p id={titleId} className="app-drawer__title">
                {brand.APP_NAME}
              </p>
            </div>
            <button
              type="button"
              className="app-icon-btn"
              aria-label={labels.closeMenu}
              onClick={() => setDrawerOpen(false)}
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
          <nav className="app-drawer__nav" aria-label={labels.libraries}>
            {nav}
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
    </div>
  );
}
