/**
 * Central brand / product config.
 * UI and metadata must import from here — do not hardcode the product name elsewhere.
 *
 * Mokuroku (目録) — Japanese for catalog / list of sources; temporary product name.
 */
export const brand = {
  APP_NAME: "موکوروکو",
  APP_NAME_EN: "Mokuroku",
  APP_TAGLINE_FA: "فهرست کتابخانهٔ شخصی شما",
  APP_TAGLINE_EN: "Your personal library catalog",
  LOGIN_SLOGAN_FA: "سیاهه‌ای به وسعت یک کتابخانه، و فراتر از آن.",
  APP_LOGO: "/brand/mokuroku-mark.svg",
  DEFAULT_LIBRARY_NAME: "کتابخانه من",
  DEFAULT_LOCALE: "fa" as const,
  SUPPORT_LOCALES: ["fa", "en"] as const,
} as const;

export type AppLocale = (typeof brand.SUPPORT_LOCALES)[number];
