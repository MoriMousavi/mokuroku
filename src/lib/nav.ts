import type { Messages } from "@/lib/i18n";

export function appShellLabels(messages: Messages) {
  return {
    openMenu: messages.openMenu,
    closeMenu: messages.closeMenu,
    libraries: messages.navLibraries,
    myLibraries: messages.navMyLibraries,
    addLibrary: messages.navAddLibrary,
    logout: messages.logout,
    tools: messages.navTools,
    sectionLibrary: messages.navSectionLibrary,
    sectionReading: messages.navSectionReading,
    sectionManage: messages.navSectionManage,
    sectionBrowse: messages.navSectionBrowse,
    collection: messages.navCollection,
    search: messages.navSearch,
    readingQueue: messages.navReadingQueue,
    readingStats: messages.navReadingStats,
    lent: messages.navLent,
    borrowed: messages.navBorrowed,
    explore: messages.navExplore,
    people: messages.navPeople,
    adminCatalog: messages.navAdminCatalog,
    adminBase: messages.navAdminBase,
    adminCategories: messages.navAdminCategories,
    bookTypes: messages.navBookTypes,
    publishers: messages.navPublishers,
    lists: messages.navLists,
    users: messages.navUsers,
    settings: messages.navSettings,
    theme: messages.themeLabel,
    addBook: messages.addBook,
    searchPlaceholder: messages.searchPlaceholder,
    searchAllLibraries: messages.searchAllLibraries,
    searchEmpty: messages.searchEmpty,
    searchMatchTitle: messages.searchMatchTitle,
    searchMatchAuthor: messages.searchMatchAuthor,
    defaultBadge: messages.defaultBadge,
  };
}

export type AppShellLabels = ReturnType<typeof appShellLabels>;
