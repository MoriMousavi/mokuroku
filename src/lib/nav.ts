import type { Messages } from "@/lib/i18n";

export function appShellLabels(messages: Messages) {
  return {
    openMenu: messages.openMenu,
    closeMenu: messages.closeMenu,
    libraries: messages.navLibraries,
    addLibrary: messages.navAddLibrary,
    logout: messages.logout,
    tools: messages.navTools,
    search: messages.navSearch,
    readingQueue: messages.navReadingQueue,
    lent: messages.navLent,
    borrowed: messages.navBorrowed,
    explore: messages.navExplore,
    people: messages.navPeople,
    publishers: messages.navPublishers,
    lists: messages.navLists,
    users: messages.navUsers,
    settings: messages.navSettings,
    addBook: messages.addBook,
    searchPlaceholder: messages.searchPlaceholder,
    searchAllLibraries: messages.searchAllLibraries,
    searchEmpty: messages.searchEmpty,
    searchMatchTitle: messages.searchMatchTitle,
    searchMatchAuthor: messages.searchMatchAuthor,
  };
}

export type AppShellLabels = ReturnType<typeof appShellLabels>;
