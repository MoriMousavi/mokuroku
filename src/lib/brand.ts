/**
 * Central brand / product config.
 * UI and metadata must import from here — do not hardcode the product name elsewhere.
 */
export const brand = {
  APP_NAME: "سروش",
  APP_NAME_EN: "Soroush",
  APP_TAGLINE_FA: "کتابخانه شخصی و گردش کتاب",
  APP_TAGLINE_EN: "Personal libraries and book circulation",
  DEFAULT_LOCALE: "fa" as const,
  SUPPORT_LOCALES: ["fa", "en"] as const,
} as const;

export type AppLocale = (typeof brand.SUPPORT_LOCALES)[number];
