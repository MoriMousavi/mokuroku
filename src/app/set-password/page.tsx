import { auth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { AuthShell } from "@/components/auth/auth-shell";
import { SetPasswordForm } from "@/components/auth/set-password-form";
import { redirect } from "next/navigation";

export default async function SetPasswordPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  if (!session.user.mustChangePassword) {
    redirect("/");
  }

  const messages = t("fa");

  return (
    <AuthShell
      title={messages.setPasswordTitle}
      subtitle={messages.setPasswordSubtitle}
      hint={messages.brandMotionHint}
    >
      <SetPasswordForm messages={pickMessages(messages, "src/components/auth/set-password-form")} />
    </AuthShell>
  );
}
