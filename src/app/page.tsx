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
  if (session.user.mustChangePassword) {
    redirect("/set-password");
  }

  const messages = t("fa");
  const displayName = session.user.name ?? session.user.email ?? "";

  return (
    <main className="auth-shell">
      <div className="auth-orb auth-orb--navy" aria-hidden />
      <div className="auth-orb auth-orb--teal" aria-hidden />
      <div className="auth-orb auth-orb--sand" aria-hidden />

      <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
        <header className="auth-brand" style={{ marginBottom: 0, textAlign: "right" }}>
          <div className="flex items-start justify-between gap-4">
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
          </div>
        </header>

        <section className="auth-panel" style={{ width: "100%" }}>
          <p className="leading-8 text-[var(--color-muted-foreground)]">
            {messages.homePlaceholder}
          </p>
        </section>
      </div>
    </main>
  );
}
