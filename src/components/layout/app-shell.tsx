"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  BookPlus,
  Compass,
  Handshake,
  ListOrdered,
  ListTree,
  Menu,
  Plus,
  Search,
  Settings,
  UserRound,
  Users,
  Building2,
  X,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { BrandLogo } from "@/components/brand/logo";
import { brand } from "@/lib/brand";
import type { AppShellLabels } from "@/lib/nav";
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
  labels: AppShellLabels;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const titleId = useId();
  const pathname = usePathname();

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

  const closeDrawer = () => setDrawerOpen(false);

  const toolLinks = [
    {
      href: "/books/new",
      label: labels.addBook,
      icon: BookPlus,
      active: pathname === "/books/new",
    },
    {
      href: "/search",
      label: labels.search,
      icon: Search,
      active: pathname === "/search",
    },
    {
      href: "/explore",
      label: labels.explore,
      icon: Compass,
      active:
        pathname === "/explore" || pathname.startsWith("/explore/"),
    },
    {
      href: "/people",
      label: labels.people,
      icon: UserRound,
      active: pathname === "/people",
    },
    {
      href: "/publishers",
      label: labels.publishers,
      icon: Building2,
      active: pathname === "/publishers",
    },
    {
      href: "/lists",
      label: labels.lists,
      icon: ListTree,
      active: pathname === "/lists",
    },
    {
      href: "/users",
      label: labels.users,
      icon: Users,
      active: pathname === "/users",
    },
    {
      href: "/reading",
      label: labels.readingQueue,
      icon: ListOrdered,
      active: pathname === "/reading",
    },
    {
      href: "/lending/out",
      label: labels.lent,
      icon: Handshake,
      active: pathname === "/lending/out",
    },
    {
      href: "/lending/in",
      label: labels.borrowed,
      icon: BookMarked,
      active: pathname === "/lending/in",
    },
    {
      href: "/settings",
      label: labels.settings,
      icon: Settings,
      active: pathname === "/settings",
    },
  ];

  const nav = (
    <>
      <p className="app-drawer__section">{labels.libraries}</p>
      <ul className="app-drawer__list">
        {libraries.map((lib) => {
          const href = lib.IsDefault ? "/" : `/libraries/${lib.LibraryID}`;
          const active =
            lib.LibraryID === activeLibraryID &&
            (pathname === "/" || pathname.startsWith("/libraries/"));
          return (
            <li key={lib.LibraryID}>
              <Link
                href={href}
                className={cn("app-drawer__link", active && "is-active")}
                onClick={closeDrawer}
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
        onClick={closeDrawer}
      >
        <Plus size={18} strokeWidth={2} />
        <span>{labels.addLibrary}</span>
      </Link>

      <p className="app-drawer__section">{labels.tools}</p>
      <ul className="app-drawer__list">
        {toolLinks.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn("app-drawer__link", item.active && "is-active")}
                onClick={closeDrawer}
              >
                <span className="app-drawer__tool">
                  <Icon size={16} strokeWidth={2} aria-hidden />
                  <span>{item.label}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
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

          <span className="app-topbar__spacer" aria-hidden />
        </header>

        <div
          className={cn("app-drawer-backdrop", drawerOpen && "is-open")}
          onClick={closeDrawer}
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
              onClick={closeDrawer}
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
