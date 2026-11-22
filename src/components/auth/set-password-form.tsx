"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

function buildSchema(m: Messages) {
  return z
    .object({
      password: z
        .string()
        .min(1, m.passwordRequired)
        .min(8, m.passwordMin)
        .max(128),
      confirmPassword: z.string().min(1, m.passwordRequired).max(128),
    })
    .refine((v) => v.password === v.confirmPassword, {
      message: m.passwordMismatch,
      path: ["confirmPassword"],
    });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function SetPasswordForm({ messages }: { messages: Messages }) {
  const router = useRouter();
  const { update } = useSession();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = buildSchema(messages);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        setFormError(messages.setPasswordError);
        return;
      }
      await update({ mustChangePassword: false });
      router.replace("/");
      router.refresh();
    } catch {
      setFormError(messages.setPasswordError);
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="mt-6 flex w-full flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{messages.newPassword}</Label>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          className="text-left"
          {...register("password")}
        />
        {errors.password ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmPassword">{messages.confirmPassword}</Label>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          className="text-left"
          {...register("confirmPassword")}
        />
        {errors.confirmPassword ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.confirmPassword.message}
          </p>
        ) : null}
      </div>

      {formError ? (
        <p className="text-sm text-[var(--color-danger)]" role="alert">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? messages.savingPassword : messages.savePassword}
      </Button>
    </form>
  );
}
