import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect(session.user.mustChangePassword ? "/set-password" : "/");
  }

  const messages = t("fa");

  return (
    <AuthShell
      title={messages.loginTitle}
      subtitle={messages.loginSubtitle}
      hint={messages.brandMotionHint}
    >
      <LoginForm messages={messages} />
    </AuthShell>
  );
}
