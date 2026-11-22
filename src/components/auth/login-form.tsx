"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

function buildSchema(m: Messages) {
  return z.object({
    email: z
      .string()
      .min(1, m.emailRequired)
      .email(m.emailInvalid)
      .max(320),
    password: z
      .string()
      .min(1, m.passwordRequired)
      .min(8, m.passwordMin)
      .max(128),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function LoginForm({ messages }: { messages: Messages }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = buildSchema(messages);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    const result = await signIn("credentials", {
      email: values.email.trim().toLowerCase(),
      password: values.password,
      redirect: false,
    });

    if (result?.error) {
      setFormError(messages.invalidCredentials);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex w-full flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">{messages.email}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          dir="ltr"
          className="text-left"
          {...register("email")}
        />
        {errors.email ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{messages.password}</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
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

      {formError ? (
        <p className="text-sm text-[var(--color-danger)]" role="alert">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? messages.loggingIn : messages.submit}
      </Button>
    </form>
  );
}
