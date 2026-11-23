import type { Messages } from "@/lib/i18n";

export function appShellLabels(messages: Messages) {
  return {
    openMenu: messages.openMenu,
    closeMenu: messages.closeMenu,
    libraries: messages.navLibraries,
    addLibrary: messages.navAddLibrary,
    comingSoon: messages.navComingSoon,
    explore: messages.navExplore,
    reading: messages.navReading,
    lending: messages.navLending,
    logout: messages.logout,
  };
}
