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
    remember: z.boolean(),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function LoginForm({ messages }: { messages: Messages }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [devTemp, setDevTemp] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const schema = buildSchema(messages);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "demo@mokuroku.local", password: "", remember: true },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    setInfo(null);

    const result = await signIn("credentials", {
      email: values.email.trim().toLowerCase(),
      password: values.password,
      remember: String(values.remember),
      redirect: false,
    });

    if (result?.error) {
      setFormError(messages.invalidCredentials);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  async function onRequestTemp(reset = false) {
    setFormError(null);
    setInfo(null);
    setDevTemp(null);

    const emailOk = await trigger("email");
    if (!emailOk) return;

    const email = getValues("email").trim().toLowerCase();
    setInviting(true);
    try {
      const res = await fetch("/api/auth/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, reset }),
      });
      const data = (await res.json()) as {
        status?: string;
        error?: string;
        devTempPassword?: string;
      };

      if (res.status === 404) {
        setFormError(messages.forgotPasswordNoAccount);
        return;
      }
      if (res.status === 429) {
        setFormError(messages.rateLimited);
        return;
      }
      if (!res.ok) {
        setFormError(messages.inviteError);
        return;
      }

      if (data.status === "has_password") {
        setInfo(messages.hasPasswordHint);
        return;
      }

      setInfo(
        reset && data.devTempPassword
          ? messages.forgotPasswordLocal
          : reset
            ? messages.forgotPasswordSent
            : messages.tempIssued,
      );
      if (data.devTempPassword) {
        setDevTemp(data.devTempPassword);
        setValue("password", data.devTempPassword);
      }
    } catch {
      setFormError(messages.inviteError);
    } finally {
      setInviting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="mt-6 flex w-full flex-col gap-5"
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
        <div className="login-extras">
          <label className="login-remember">
            <input type="checkbox" {...register("remember")} />
            <span>{messages.rememberMe}</span>
          </label>
          <button
            type="button"
            className="login-forgot"
            disabled={isSubmitting || inviting}
            onClick={() => void onRequestTemp(true)}
          >
            {inviting ? messages.forgotPasswordSending : messages.forgotPassword}
          </button>
        </div>
      </div>

      {info ? (
        <p
          className="rounded-md bg-[var(--color-accent-soft)] px-3 py-2 text-sm leading-6 text-[var(--color-primary)]"
          role="status"
        >
          {info}
        </p>
      ) : null}

      {devTemp ? (
        <p
          className="rounded-md border border-dashed border-[var(--color-sand-deep)] bg-[var(--color-muted)] px-3 py-2 text-sm"
          dir="ltr"
          role="status"
        >
          <span className="block text-[var(--color-muted-foreground)]">
            {messages.tempPasswordLabel}
          </span>
          <strong className="mt-1 block font-mono text-base tracking-wide text-[var(--color-primary)]">
            {devTemp}
          </strong>
        </p>
      ) : null}

      {formError ? (
        <p className="text-sm text-[var(--color-danger)]" role="alert">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={isSubmitting || inviting} className="w-full">
        {isSubmitting ? messages.loggingIn : messages.submit}
      </Button>

      <Button
        type="button"
        variant="outline"
        disabled={isSubmitting || inviting}
        className="w-full"
        onClick={() => void onRequestTemp(false)}
      >
        {inviting ? messages.requestingTemp : messages.requestTemp}
      </Button>
    </form>
  );
}
