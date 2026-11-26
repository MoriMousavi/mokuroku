"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  BookMarked,
  BookPlus,
  Building2,
  ChevronDown,
  Compass,
  HandHelping,
  Library,
  List,
  ListOrdered,
  LogOut,
  Plus,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { ThemePicker } from "@/components/layout/theme-picker";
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

type NavCounts = {
  books: number;
  readingQueue: number;
  lent: number;
  borrowed: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  active: boolean;
  count?: number;
};

function CountBadge({ value }: { value?: number }) {
  if (!value || value <= 0) return null;
  return <span className="app-drawer__count">{value > 99 ? "99+" : value}</span>;
}

function NavLink({
  item,
  onNavigate,
}: {
  item: NavItem;
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn("app-drawer__link", item.active && "is-active")}
      aria-current={item.active ? "page" : undefined}
      onClick={onNavigate}
    >
      <span className="app-drawer__tool">
        <Icon size={17} strokeWidth={item.active ? 2.15 : 1.75} aria-hidden />
        <span className="app-drawer__label">{item.label}</span>
      </span>
      <CountBadge value={item.count} />
    </Link>
  );
}

function NavGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app-drawer__group">
      <p className="app-drawer__section">{title}</p>
      <ul className="app-drawer__list">{children}</ul>
    </div>
  );
}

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
  const [libsOpen, setLibsOpen] = useState(false);
  const [counts, setCounts] = useState<NavCounts | null>(null);
  const titleId = useId();
  const libsId = useId();
  const pathname = usePathname();
  const { data: session } = useSession();

  useEffect(() => {
    if (!drawerOpen) setLibsOpen(false);
  }, [drawerOpen]);

  useEffect(() => {
    if (!libsOpen) return;
    const onDoc = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest(".app-drawer__libs")) setLibsOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, [libsOpen]);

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
    if (!activeLibraryID) {
      setCounts(null);
      return;
    }
    let cancelled = false;
    void fetch(`/api/nav/summary?libraryId=${encodeURIComponent(activeLibraryID)}`)
      .then(async (res) => {
        const data = (await res.json()) as { counts?: NavCounts };
        if (!cancelled && res.ok && data.counts) setCounts(data.counts);
      })
      .catch(() => {
        if (!cancelled) setCounts(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeLibraryID, pathname]);

  const closeDrawer = () => setDrawerOpen(false);

  const activeLibrary = useMemo(
    () =>
      libraries.find((l) => l.LibraryID === activeLibraryID) ??
      libraries.find((l) => l.IsDefault) ??
      libraries[0],
    [libraries, activeLibraryID],
  );

  const defaultLibrary = useMemo(
    () => libraries.find((l) => l.IsDefault) ?? libraries[0],
    [libraries],
  );

  const collectionHref = activeLibrary?.IsDefault
    ? "/"
    : activeLibrary
      ? `/libraries/${activeLibrary.LibraryID}`
      : "/";

  const onLibraryHome =
    pathname === "/" || pathname.startsWith("/libraries/");

  const libraryItems: NavItem[] = [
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
      active: pathname === "/explore" || pathname.startsWith("/explore/"),
    },
    {
      href: collectionHref,
      label: labels.collection,
      icon: Library,
      active: onLibraryHome,
      count: counts?.books,
    },
    {
      href: "/lists",
      label: labels.lists,
      icon: List,
      active: pathname === "/lists",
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
  ];

  const readingItems: NavItem[] = [
    {
      href: "/reading",
      label: labels.readingQueue,
      icon: ListOrdered,
      active: pathname === "/reading",
      count: counts?.readingQueue,
    },
    {
      href: "/lending/out",
      label: labels.lent,
      icon: HandHelping,
      active: pathname === "/lending/out",
      count: counts?.lent,
    },
    {
      href: "/lending/in",
      label: labels.borrowed,
      icon: BookMarked,
      active: pathname === "/lending/in",
      count: counts?.borrowed,
    },
  ];

  const manageItems: NavItem[] = [
    {
      href: "/users",
      label: labels.users,
      icon: Users,
      active: pathname === "/users",
    },
    {
      href: "/settings",
      label: labels.settings,
      icon: Settings,
      active: pathname === "/settings",
    },
  ];

  const librarySwitcher = (
    <div className="app-drawer__libs">
      <p className="app-drawer__section">{labels.myLibraries}</p>
      <div
        className={cn(
          "app-drawer__lib-trigger app-drawer__lib-trigger--split",
          libsOpen && "is-open",
        )}
      >
        <Link
          href="/"
          className="app-drawer__lib-trigger-main"
          onClick={() => {
            setLibsOpen(false);
            closeDrawer();
          }}
        >
          <Library size={16} strokeWidth={1.85} aria-hidden />
          <span className="app-drawer__lib-name">
            {defaultLibrary?.Name ?? labels.libraries}
          </span>
          <span className="app-drawer__badge">{labels.defaultBadge}</span>
        </Link>
        <button
          type="button"
          className="app-drawer__lib-toggle"
          aria-expanded={libsOpen}
          aria-controls={libsId}
          aria-label={labels.myLibraries}
          onClick={() => setLibsOpen((v) => !v)}
        >
          <ChevronDown
            size={16}
            strokeWidth={2}
            className={cn("app-drawer__chevron", libsOpen && "is-open")}
            aria-hidden
          />
        </button>
      </div>

      <div
        id={libsId}
        className={cn("app-drawer__lib-panel", libsOpen && "is-open")}
        aria-hidden={!libsOpen}
      >
        <ul className="app-drawer__list app-drawer__list--libs">
          {libraries.map((lib) => {
            const href = lib.IsDefault ? "/" : `/libraries/${lib.LibraryID}`;
            const active = lib.LibraryID === activeLibraryID;
            return (
              <li key={lib.LibraryID}>
                <Link
                  href={href}
                  className={cn(
                    "app-drawer__link app-drawer__link--lib",
                    active && "is-active",
                  )}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setLibsOpen(false);
                    closeDrawer();
                  }}
                >
                  <span className="app-drawer__lib-name">{lib.Name}</span>
                  {lib.IsDefault ? (
                    <span className="app-drawer__badge">
                      {labels.defaultBadge}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link
          href="/libraries/new"
          className="app-drawer__add"
          onClick={() => {
            setLibsOpen(false);
            closeDrawer();
          }}
        >
          <Plus size={15} strokeWidth={2} aria-hidden />
          <span>{labels.addLibrary}</span>
        </Link>
      </div>
    </div>
  );

  const navBody = (
    <>
      {librarySwitcher}

      <NavGroup title={labels.sectionLibrary}>
        {libraryItems.map((item) => (
          <li key={`${item.href}-${item.label}`}>
            <NavLink item={item} onNavigate={closeDrawer} />
          </li>
        ))}
      </NavGroup>

      <NavGroup title={labels.sectionReading}>
        {readingItems.map((item) => (
          <li key={item.href}>
            <NavLink item={item} onNavigate={closeDrawer} />
          </li>
        ))}
      </NavGroup>

      <NavGroup title={labels.sectionManage}>
        {manageItems.map((item) => (
          <li key={item.href}>
            <NavLink item={item} onNavigate={closeDrawer} />
          </li>
        ))}
      </NavGroup>
    </>
  );

  const userName = session?.user?.name?.trim() || "";
  const userEmail = session?.user?.email?.trim() || "";

  const footer = (
    <div className="app-drawer__foot">
      {userName || userEmail ? (
        <div className="app-drawer__user">
          {userName ? (
            <p className="app-drawer__user-name">{userName}</p>
          ) : null}
          {userEmail ? (
            <p className="app-drawer__user-email" dir="ltr">
              {userEmail}
            </p>
          ) : null}
        </div>
      ) : null}
      <ThemePicker label={labels.theme} className="app-drawer__theme" />
      <button
        type="button"
        className="app-drawer__logout"
        onClick={() => signOut({ callbackUrl: "/login" })}
      >
        <LogOut size={16} strokeWidth={1.85} aria-hidden />
        <span>{labels.logout}</span>
      </button>
    </div>
  );

  return (
    <div className="app-shell">
      <div className="auth-orb auth-orb--navy" aria-hidden />
      <div className="auth-orb auth-orb--sand" aria-hidden />

      <aside className="app-sidebar" aria-label={labels.libraries}>
        <div className="app-sidebar__brand">
          <BrandLogo size={34} />
          <div>
            <p className="app-sidebar__title">{brand.APP_NAME}</p>
            <p className="app-sidebar__sub" lang="en">
              {brand.APP_NAME_EN}
            </p>
          </div>
        </div>
        <nav className="app-sidebar__nav" aria-label={labels.sectionLibrary}>
          {navBody}
        </nav>
        {footer}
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
            <BrandLogo size={34} className="app-topbar__menu-logo" />
          </button>

          <Link href="/" className="app-topbar__brand">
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
              <BrandLogo size={36} />
              <div>
                <p id={titleId} className="app-drawer__title">
                  {brand.APP_NAME}
                </p>
                <p className="app-drawer__sub" lang="en">
                  {brand.APP_NAME_EN}
                </p>
              </div>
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
            {navBody}
          </nav>
          {footer}
        </aside>

        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
