import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { appShellLabels } from "@/lib/nav";
import {
  ensureDefaultScheme,
  listLibrarySchemes,
} from "@/lib/schemes";
import { AppShell } from "@/components/layout/app-shell";
import { ThemePicker } from "@/components/layout/theme-picker";
import { BookExcelTransfer } from "@/components/settings/book-excel-transfer";
import { LibraryExport } from "@/components/settings/library-export";
import { LibraryPrivacySettings } from "@/components/settings/library-privacy-settings";
import { ShelfGridSettings } from "@/components/settings/shelf-grid-settings";
import type { LibraryAccessLevel } from "@/lib/db/schema";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const messages = t("fa");
  const defaultLibrary = await ensureDefaultLibrary(session.user.id);
  const libraries = await listOwnerLibraries(session.user.id);
  const schemes = await listLibrarySchemes(defaultLibrary.LibraryID);
  let defaultScheme =
    schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;
  if (!defaultScheme) {
    defaultScheme = await ensureDefaultScheme(
      defaultLibrary.LibraryID,
      session.user.id,
    );
  }

  return (
    <AppShell
      libraries={libraries.map((lib) => ({
        LibraryID: lib.LibraryID,
        Name: lib.Name,
        IsDefault: !!lib.IsDefault,
        AccessLevel: lib.AccessLevel,
      }))}
      activeLibraryID={defaultLibrary.LibraryID}
      labels={appShellLabels(messages)}
    >
      <section className="library-hero">
        <h1 className="library-hero__title">{messages.settingsTitle}</h1>
        <p className="library-hero__meta">{messages.settingsSubtitle}</p>
      </section>

      <section className="settings-card" aria-labelledby="theme-title">
        <h2 id="theme-title" className="settings-card__title">
          {messages.themeLabel}
        </h2>
        <p className="settings-card__body">{messages.themeHint}</p>
        <ThemePicker label={messages.themeLabel} variant="grid" />
      </section>

      <LibraryPrivacySettings
        libraryID={defaultLibrary.LibraryID}
        libraryName={defaultLibrary.Name}
        initialAccess={defaultLibrary.AccessLevel as LibraryAccessLevel}
        messages={pickMessages(messages, "src/components/settings/library-privacy-settings")}
      />

      <ShelfGridSettings
        schemeID={defaultScheme.ShelfSchemeID}
        schemeName={defaultScheme.Name}
        gridColumns={defaultScheme.GridColumns ?? 1}
        gridRows={defaultScheme.GridRows ?? 0}
        useCoverImageOnSpine={defaultScheme.UseCoverImageOnSpine ?? true}
        messages={pickMessages(messages, "src/components/settings/shelf-grid-settings")}
      />

      <LibraryExport
        libraryID={defaultLibrary.LibraryID}
        libraryName={defaultLibrary.Name}
        messages={pickMessages(messages, "src/components/settings/library-export")}
      />

      <BookExcelTransfer messages={pickMessages(messages, "src/components/settings/book-excel-transfer")} />
    </AppShell>
  );
}
