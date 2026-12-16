"use client";

import { LAST_ACTIVITY_KEY } from "@/lib/idle";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

const LAST_EMAIL_KEY = "mokuroku.lastEmail";

type PasswordCredentialCtor = new (data: {
  id: string;
  password: string;
  name?: string;
}) => Credential;

async function storeBrowserCredential(email: string, password: string) {
  const Ctor = (window as unknown as { PasswordCredential?: PasswordCredentialCtor })
    .PasswordCredential;
  if (!Ctor || !navigator.credentials?.store) return;
  try {
    await navigator.credentials.store(new Ctor({ id: email, password, name: email }));
  } catch {
    /* browser declined; session cookie still keeps the user signed in */
  }
}

function buildSchema(m: Messages, mode: "login" | "register") {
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
    displayName: z.string().max(120).optional(),
    remember: z.boolean(),
  }).superRefine((values, ctx) => {
    if (mode === "register" && values.displayName && values.displayName.length > 120) {
      ctx.addIssue({
        code: "custom",
        path: ["displayName"],
        message: m.displayName,
      });
    }
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function LoginForm({
  messages,
  inviteEnabled = true,
  registerEnabled = true,
}: {
  messages: Messages;
  inviteEnabled?: boolean;
  registerEnabled?: boolean;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [devTemp, setDevTemp] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const schema = buildSchema(messages, mode);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", displayName: "", remember: true },
  });

  useEffect(() => {
    const saved = window.localStorage.getItem(LAST_EMAIL_KEY);
    if (saved) setValue("email", saved);
  }, [setValue]);

  useEffect(() => {
    setFormError(null);
    setInfo(null);
    setDevTemp(null);
  }, [mode]);

  useEffect(() => {
    if (!registerEnabled && mode === "register") setMode("login");
  }, [registerEnabled, mode]);

  async function finishSignIn(email: string, password: string, remember: boolean) {
    const result = await signIn("credentials", {
      email,
      password,
      remember: String(remember),
      redirect: false,
    });
    if (result?.error) {
      setFormError(messages.invalidCredentials);
      return false;
    }
    if (remember) {
      window.localStorage.setItem(LAST_EMAIL_KEY, email);
      // Don't block navigation on the Password Credential API.
      void storeBrowserCredential(email, password);
    } else {
      window.localStorage.removeItem(LAST_EMAIL_KEY);
    }
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    window.location.assign("/");
    return true;
  }

  async function onSubmit(values: FormValues) {
    setFormError(null);
    setInfo(null);
    const email = values.email.trim().toLowerCase();

    if (mode === "register") {
      if (!registerEnabled) {
        setMode("login");
        return;
      }
      try {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password: values.password,
            displayName: values.displayName?.trim() || undefined,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (res.status === 409) {
          setFormError(messages.registerExists);
          setMode("login");
          return;
        }
        if (res.status === 429) {
          setFormError(messages.rateLimited);
          return;
        }
        if (!res.ok) {
          setFormError(messages.registerError);
          return;
        }
        setInfo(messages.registerSuccess);
        await finishSignIn(email, values.password, values.remember);
      } catch {
        setFormError(messages.registerError);
      }
      return;
    }

    await finishSignIn(email, values.password, values.remember);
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
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          dir="ltr"
          className="text-left"
          placeholder="name@example.com"
          onFocus={(e) => e.currentTarget.select()}
          {...register("email")}
        />
        {errors.email ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      {mode === "register" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="displayName">
            {messages.displayName}{" "}
            <span className="text-[var(--color-muted-foreground)]">
              ({messages.displayNameOptional})
            </span>
          </Label>
          <Input
            id="displayName"
            type="text"
            autoComplete="nickname"
            maxLength={120}
            {...register("displayName")}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">{messages.password}</Label>
        <div className="login-password-row">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            dir="ltr"
            className="text-left"
            {...register("password")}
          />
          <button
            type="button"
            className="login-password-toggle"
            aria-label={showPassword ? messages.hidePassword : messages.showPassword}
            onClick={() => setShowPassword((v) => !v)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.password ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.password.message}
          </p>
        ) : null}
        {mode === "login" ? (
          <div className="login-extras">
            <label className="login-remember">
              <input type="checkbox" {...register("remember")} />
              <span>{messages.rememberMe}</span>
            </label>
            {inviteEnabled ? (
              <button
                type="button"
                className="login-forgot"
                disabled={isSubmitting || inviting}
                onClick={() => void onRequestTemp(true)}
              >
                {inviting ? messages.forgotPasswordSending : messages.forgotPassword}
              </button>
            ) : null}
          </div>
        ) : (
          <label className="login-remember">
            <input type="checkbox" {...register("remember")} />
            <span>{messages.rememberMe}</span>
          </label>
        )}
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
        {mode === "register"
          ? isSubmitting
            ? messages.registering
            : messages.registerSubmit
          : isSubmitting
            ? messages.loggingIn
            : messages.submit}
      </Button>

      {registerEnabled ? (
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting || inviting}
          className="w-full"
          onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
        >
          {mode === "login" ? messages.goToRegister : messages.goToLogin}
        </Button>
      ) : null}

      {mode === "login" && inviteEnabled ? (
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting || inviting}
          className="w-full"
          onClick={() => void onRequestTemp(false)}
        >
          {inviting ? messages.requestingTemp : messages.requestTemp}
        </Button>
      ) : null}
    </form>
  );
}
