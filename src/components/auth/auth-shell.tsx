import { BrandLogo } from "@/components/brand/logo";
import { brand } from "@/lib/brand";

export function AuthShell({
  title,
  subtitle,
  children,
  hint,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <main className="auth-shell">
      <div className="auth-orb auth-orb--navy" aria-hidden />
      <div className="auth-orb auth-orb--teal" aria-hidden />
      <div className="auth-orb auth-orb--sand" aria-hidden />

      <header className="auth-brand">
        <BrandLogo size={112} priority className="mx-auto auth-brand__hero" />
        <h1 className="auth-brand__name">{brand.APP_NAME}</h1>
        <p className="auth-brand__en" dir="ltr">
          {brand.APP_NAME_EN}
        </p>
        <p className="auth-brand__tag">{hint ?? brand.APP_TAGLINE_FA}</p>
      </header>

      <section className="auth-panel">
        <h2 className="auth-panel__title">{title}</h2>
        <p className="auth-panel__sub">{subtitle}</p>
        {children}
      </section>
    </main>
  );
}
