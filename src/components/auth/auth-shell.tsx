import { BrandLogo } from "@/components/brand/logo";
import { brand } from "@/lib/brand";

export function AuthShell({
  title,
  subtitle,
  slogan,
  children,
}: {
  title?: string;
  subtitle?: string;
  slogan?: string;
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
        <p className="auth-brand__name-en" lang="en" dir="ltr">
          {brand.APP_NAME_EN}
        </p>
        {slogan ? <p className="auth-brand__tag">{slogan}</p> : null}
      </header>

      <section className="auth-panel">
        {title ? <h2 className="auth-panel__title">{title}</h2> : null}
        {subtitle ? <p className="auth-panel__sub">{subtitle}</p> : null}
        {children}
      </section>
    </main>
  );
}
