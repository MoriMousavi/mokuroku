"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  BookPlus,
  Trash2,
  ChevronDown,
  Building2,
  ClipboardList,
  Compass,
  HandHelping,
  Library,
  List,
  ListOrdered,
  NotebookPen,
  ShoppingBag,
  Store,
  LogOut,
  Menu,
  Palette,
  Plus,
  Repeat2,
  Search,
  Settings,
  Tags,
  UserCog,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { signOutAndClearCache } from "@/lib/client-cache";
import dynamic from "next/dynamic";
import { ThemePicker } from "@/components/layout/theme-picker";
import { useInitialProfile } from "@/components/providers/session-provider";
import { BrandLogo } from "@/components/brand/logo";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { brand } from "@/lib/brand";
import type { AppShellLabels } from "@/lib/nav";
import { NAV_REFRESH_EVENT } from "@/lib/nav-events";
import { cn } from "@/lib/utils";

const GlobalBookSheet = dynamic(
  () =>
    import("@/components/library/global-book-sheet").then((m) => ({
      default: m.GlobalBookSheet,
    })),
  { ssr: false },
);

const GlobalEntitySheets = dynamic(
  () =>
    import("@/components/library/global-entity-sheets").then((m) => ({
      default: m.GlobalEntitySheets,
    })),
  { ssr: false },
);

const NAV_OPEN_EVENT = "mokuroku:nav-open";

export type NavLibrary = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
  AccessLevel?: string;
};

type NavCounts = {
  books: number;
  readingQueue: number;
  purchaseQueue: number;
  lent: number;
  borrowed: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  active: boolean;
  count?: number;
  /** Use the shelf icon badge for book-related counts. */
  bookCount?: boolean;
};

function CountBadge({
  value,
  bookCount,
}: {
  value?: number;
  bookCount?: boolean;
}) {
  if (value == null || value <= 0) return null;
  if (bookCount) {
    return (
      <BookCountBadge
        count={value}
        className="app-drawer__book-count"
      />
    );
  }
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
  const router = useRouter();
  const prefetch = () => router.prefetch(item.href);
  return (
    <Link
      href={item.href}
      prefetch={false}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      onTouchStart={prefetch}
      className={cn("app-drawer__link", item.active && "is-active")}
      aria-current={item.active ? "page" : undefined}
      onClick={onNavigate}
    >
      <span className="app-drawer__tool">
        <Icon size={17} strokeWidth={item.active ? 2.15 : 1.75} aria-hidden />
        <span className="app-drawer__label">{item.label}</span>
      </span>
      <CountBadge value={item.count} bookCount={item.bookCount} />
    </Link>
  );
}

function AccGroup({
  title,
  icon: Icon,
  open,
  onToggle,
  children,
}: {
  title: string;
  icon: NavItem["icon"];
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("nav-acc__group", open && "is-open")}>
      <button
        type="button"
        className="nav-acc__head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Icon size={18} strokeWidth={1.9} aria-hidden />
        <span className="nav-acc__title">{title}</span>
        <ChevronDown size={16} strokeWidth={2} className="nav-acc__chev" aria-hidden />
      </button>
      {open ? <ul className="app-drawer__list nav-acc__body">{children}</ul> : null}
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
  const [counts, setCounts] = useState<NavCounts | null>(null);
  const titleId = useId();
  const pathname = usePathname();
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const drawerRef = useRef<HTMLElement | null>(null);
  const initialProfile = useInitialProfile();
  const initialName =
    initialProfile &&
    (!session?.user?.id || session.user.id === initialProfile.userID)
      ? initialProfile.displayName
      : null;
  const [profileName, setProfileName] = useState<string | null>(initialName);
  const hasInitialName = initialName !== null;

  useEffect(() => {
    let cancelled = false;
    if (!hasInitialName) {
      void fetch("/api/me/profile")
        .then(async (res) => {
          const data = (await res.json()) as { profile?: { DisplayName?: string } };
          if (!cancelled && res.ok && data.profile?.DisplayName) {
            setProfileName(data.profile.DisplayName);
          }
        })
        .catch(() => {});
    }
    const onUpdated = (e: Event) => {
      const name = (e as CustomEvent<string>).detail;
      if (typeof name === "string" && name) setProfileName(name);
    };
    window.addEventListener("mokuroku:profile-updated", onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("mokuroku:profile-updated", onUpdated);
    };
  }, [hasInitialName]);

  const shownName =
    initialName ||
    profileName ||
    session?.user?.name?.trim() ||
    session?.user?.email?.trim() ||
    "";

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const drawer = drawerRef.current;
      if (drawer && e.target instanceof Node && !drawer.contains(e.target)) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (!activeLibraryID) {
      setCounts(null);
      return;
    }
    let cancelled = false;
    let lastFetchedAt = 0;
    let idleID: number | undefined;
    let timerID: number | undefined;

    const cancelDeferred = () => {
      if (idleID !== undefined) window.cancelIdleCallback(idleID);
      if (timerID !== undefined) window.clearTimeout(timerID);
      idleID = undefined;
      timerID = undefined;
    };

    const load = (force = false) => {
      const now = Date.now();
      if (!force && lastFetchedAt && now - lastFetchedAt < 30_000) return;
      cancelDeferred();
      lastFetchedAt = now;
      void fetch(`/api/nav/summary?libraryId=${encodeURIComponent(activeLibraryID)}`)
        .then(async (res) => {
          const data = (await res.json()) as { counts?: NavCounts };
          if (!cancelled && res.ok && data.counts) setCounts(data.counts);
        })
        .catch(() => {
          if (!cancelled) setCounts(null);
        });
    };

    const startDeferred = () => {
      if (cancelled || lastFetchedAt) return;
      load(true);
    };
    const schedule = () => {
      if (cancelled || lastFetchedAt) return;
      if (typeof window.requestIdleCallback === "function") {
        idleID = window.requestIdleCallback(startDeferred, { timeout: 1500 });
      } else {
        timerID = window.setTimeout(startDeferred, 300);
      }
    };
    const onLoad = () => {
      timerID = undefined;
      schedule();
    };
    if (document.readyState === "complete") {
      schedule();
    } else {
      window.addEventListener("load", onLoad, { once: true });
      // Don't leave counts missing if another resource delays the load event.
      timerID = window.setTimeout(startDeferred, 2500);
    }

    const onMenuIntent = () => {
      if (!lastFetchedAt) load(true);
    };
    const onRefresh = () => load(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") load(false);
    };
    window.addEventListener(NAV_REFRESH_EVENT, onRefresh);
    window.addEventListener(NAV_OPEN_EVENT, onMenuIntent);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      cancelDeferred();
      window.removeEventListener("load", onLoad);
      window.removeEventListener(NAV_REFRESH_EVENT, onRefresh);
      window.removeEventListener(NAV_OPEN_EVENT, onMenuIntent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeLibraryID]);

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

  const onLibraryHome =
    pathname === "/" || pathname.startsWith("/libraries/");

  const view = searchParams.get("view");

  const libraryItems: NavItem[] = [
    ...(defaultLibrary ? [defaultLibrary] : []),
    ...libraries.filter((l) => l.LibraryID !== defaultLibrary?.LibraryID),
  ].map((lib) => {
    const isActiveLib = lib.LibraryID === activeLibrary?.LibraryID;
    return {
      href: lib.IsDefault ? "/" : `/libraries/${lib.LibraryID}`,
      label: lib.Name,
      icon: Library,
      active: onLibraryHome && isActiveLib,
      count: isActiveLib ? counts?.books : undefined,
      bookCount: true,
    };
  });

  const queueParam = searchParams.get("queue");

  const myBooksItems: NavItem[] = [
    {
      href: "/lists?view=books",
      label: "کتاب‌ها",
      icon: BookOpen,
      active: pathname === "/lists" && view === "books",
    },
    {
      href: "/books/deleted",
      label: "کتاب‌های حذف‌شده",
      icon: Trash2,
      active: pathname === "/books/deleted",
    },
    {
      href: "/reading?queue=reading",
      label: "صف مطالعه",
      icon: ListOrdered,
      active: pathname === "/reading" && queueParam !== "purchase",
      count: counts?.readingQueue,
      bookCount: true,
    },
    {
      href: "/reading?queue=purchase",
      label: "صف خرید",
      icon: ShoppingBag,
      active: pathname === "/reading" && queueParam === "purchase",
      count: counts?.purchaseQueue,
      bookCount: true,
    },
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
  ];

  const readingItems: NavItem[] = [
    {
      href: "/reading/stats",
      label: labels.readingStats,
      icon: BarChart3,
      active: pathname === "/reading/stats",
    },
    {
      href: "/study",
      label: "دفتر مطالعه",
      icon: NotebookPen,
      active: pathname === "/study",
    },
    {
      href: "/explore",
      label: "تبادل کتاب",
      icon: Repeat2,
      active: pathname === "/explore" || pathname.startsWith("/explore/"),
    },
    {
      href: "/search",
      label: "کاوش",
      icon: Compass,
      active: false,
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

  const catalogItems: NavItem[] = [
    {
      href: "/lists?view=books",
      label: "کتاب‌ها",
      icon: BookOpen,
      active: pathname === "/lists" && view === "books",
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
      href: "/keywords",
      label: "کلیدواژه‌ها",
      icon: Tags,
      active: pathname === "/keywords",
    },
    {
      href: "/bookstores",
      label: "کتابفروشی‌ها",
      icon: Store,
      active: pathname === "/bookstores",
    },
    {
      href: "/admin/categories",
      label: labels.adminCategories,
      icon: Tags,
      active: pathname.startsWith("/admin/categories"),
    },
    {
      href: "/admin/base",
      label: labels.adminBase,
      icon: ListOrdered,
      active: pathname.startsWith("/admin/base"),
    },
    {
      href: "/admin/book-types",
      label: labels.bookTypes,
      icon: Library,
      active: pathname.startsWith("/admin/book-types"),
    },
    {
      href: "/admin/catalog",
      label: labels.adminCatalog,
      icon: ClipboardList,
      active: pathname.startsWith("/admin/catalog"),
    },
  ];

  const settingsItems: NavItem[] = [
    {
      href: "/users",
      label: labels.users,
      icon: Users,
      active: pathname === "/users",
    },
    {
      href: "/settings/profile",
      label: "مشخصات کاربر",
      icon: UserCog,
      active: pathname === "/settings/profile",
    },
    {
      href: "/settings",
      label: "تنظیمات کتابخانه",
      icon: Settings,
      active: pathname === "/settings",
    },
  ];

  /** Drawer groups stay closed until the user opens one; never auto-expand. */
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const renderItems = (items: NavItem[]) =>
    items.map((item) => (
      <li key={`${item.href}-${item.label}`}>
        <NavLink item={item} onNavigate={closeDrawer} />
      </li>
    ));

  const navBody = (
    <div className="nav-acc">
      <AccGroup
        title="کتابخانه من"
        icon={Library}
        open={openGroup === "libraries"}
        onToggle={() => setOpenGroup((g) => (g === "libraries" ? null : "libraries"))}
      >
        {renderItems(libraryItems)}
        <li>
          <Link
            href="/libraries/new"
            className="app-drawer__add"
            onClick={closeDrawer}
          >
            <Plus size={15} strokeWidth={2} aria-hidden />
            <span>{labels.addLibrary}</span>
          </Link>
        </li>
      </AccGroup>

      <AccGroup
        title="کتاب‌های من"
        icon={BookOpen}
        open={openGroup === "books"}
        onToggle={() => setOpenGroup((g) => (g === "books" ? null : "books"))}
      >
        {renderItems(myBooksItems)}
      </AccGroup>

      <AccGroup
        title="مطالعه و امانت"
        icon={BookMarked}
        open={openGroup === "reading"}
        onToggle={() => setOpenGroup((g) => (g === "reading" ? null : "reading"))}
      >
        {renderItems(readingItems)}
      </AccGroup>

      <AccGroup
        title="فهرست‌ها"
        icon={List}
        open={openGroup === "catalog"}
        onToggle={() => setOpenGroup((g) => (g === "catalog" ? null : "catalog"))}
      >
        {renderItems(catalogItems)}
      </AccGroup>

      <AccGroup
        title="تنظیمات"
        icon={Settings}
        open={openGroup === "settings"}
        onToggle={() => setOpenGroup((g) => (g === "settings" ? null : "settings"))}
      >
        {renderItems(settingsItems)}
        <li className="nav-theme">
          <p className="nav-theme__title">
            <Palette size={17} strokeWidth={1.75} aria-hidden />
            <span>انتخاب رنگ</span>
          </p>
          <ThemePicker label="انتخاب رنگ" variant="swatches" />
        </li>
      </AccGroup>
    </div>
  );

  const footer = (
    <div className="app-drawer__foot">
      {shownName ? (
        <div className="app-drawer__user">
          <p className="app-drawer__user-name" dir="auto">
            {shownName}
          </p>
        </div>
      ) : null}
      <button
        type="button"
        className="app-drawer__logout"
        onClick={() => void signOutAndClearCache()}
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
        <Link
          href={
            defaultLibrary
              ? defaultLibrary.IsDefault
                ? "/"
                : `/libraries/${defaultLibrary.LibraryID}`
              : "/"
          }
          className="app-sidebar__brand"
          aria-label={brand.APP_NAME}
        >
          <BrandLogo size={34} />
          <div>
            <p className="app-sidebar__title">{brand.APP_NAME}</p>
            <p className="app-sidebar__name-en brand-en" lang="en" dir="ltr">
              {brand.APP_NAME_EN}
            </p>
            <p className="app-sidebar__sub" dir="ltr">
              {brand.APP_TAGLINE_EN}
            </p>
          </div>
        </Link>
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
            onPointerEnter={() => window.dispatchEvent(new Event(NAV_OPEN_EVENT))}
            onFocus={() => window.dispatchEvent(new Event(NAV_OPEN_EVENT))}
            onClick={() => {
              window.dispatchEvent(new Event(NAV_OPEN_EVENT));
              setDrawerOpen(true);
            }}
          >
            <Menu size={22} strokeWidth={2.25} aria-hidden />
          </button>

          <Link
            href={
              defaultLibrary
                ? defaultLibrary.IsDefault
                  ? "/"
                  : `/libraries/${defaultLibrary.LibraryID}`
                : "/"
            }
            className="app-topbar__brand"
            aria-label={brand.APP_NAME}
          >
            <BrandLogo size={34} className="app-topbar__menu-logo" />
            <span className="app-topbar__brand-stack">
              <span className="app-topbar__brand-text">{brand.APP_NAME}</span>
              <span className="app-topbar__brand-en brand-en" lang="en" dir="ltr">
                {brand.APP_NAME_EN}
              </span>
            </span>
          </Link>

          <span className="app-topbar__spacer" aria-hidden />
          {shownName ? (
            <Link href="/settings/profile" prefetch={false} className="app-topbar__user" dir="auto">
              {shownName}
            </Link>
          ) : null}
        </header>

        <div
          className={cn("app-drawer-backdrop", drawerOpen && "is-open")}
          onClick={closeDrawer}
          aria-hidden={!drawerOpen}
        />

        <aside
          ref={drawerRef}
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
                <p className="app-drawer__name-en brand-en" lang="en" dir="ltr">
                  {brand.APP_NAME_EN}
                </p>
                <p className="app-drawer__sub" dir="ltr">
                  {brand.APP_TAGLINE_EN}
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
          <GlobalBookSheet />
          <GlobalEntitySheets />
        </aside>

        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
