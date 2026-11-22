import { auth } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { LoginForm } from "@/components/auth/login-form";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect("/");
  }

  const messages = t("fa");

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-8 px-6 py-16">
      <header className="text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-[var(--color-primary)]">
          {brand.APP_NAME}
        </h1>
        <p className="mt-2 text-[var(--color-muted-foreground)]">
          {brand.APP_TAGLINE_FA}
        </p>
      </header>

      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-[var(--color-foreground)]">
            {messages.loginTitle}
          </h2>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {messages.loginSubtitle}
          </p>
        </div>
        <LoginForm messages={messages} />
      </section>
    </main>
  );
}
