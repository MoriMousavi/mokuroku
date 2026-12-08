import { auth } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { isInviteEnabled, isRegistrationEnabled } from "@/lib/password";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginAbout } from "@/components/auth/login-about";
import { LoginForm } from "@/components/auth/login-form";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect(session.user.mustChangePassword ? "/set-password" : "/");
  }

  const messages = t("fa");

  return (
    <AuthShell slogan={brand.APP_TAGLINE_EN}>
      <LoginForm
        messages={messages}
        inviteEnabled={isInviteEnabled()}
        registerEnabled={isRegistrationEnabled()}
      />
      <LoginAbout />
    </AuthShell>
  );
}
