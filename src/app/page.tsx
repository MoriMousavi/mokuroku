import { auth } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { LogoutButton } from "@/components/auth/logout-button";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const messages = t("fa");
  const displayName = session.user.name ?? session.user.email ?? "";

  return (
    <main className="mx-auto flex min-h-full w-full max-w-2xl flex-col gap-8 px-6 py-16">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {brand.APP_NAME}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--color-primary)]">
            {messages.homeWelcome}
            {displayName ? `، ${displayName}` : ""}
          </h1>
        </div>
        <LogoutButton label={messages.logout} />
      </header>

      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
        <p className="leading-8 text-[var(--color-muted-foreground)]">
          {messages.homePlaceholder}
        </p>
      </section>
    </main>
  );
}
