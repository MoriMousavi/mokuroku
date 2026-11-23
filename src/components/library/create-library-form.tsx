"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import { LIBRARY_ACCESS_LEVELS } from "@/lib/db/schema";

function buildSchema(m: Messages) {
  return z.object({
    name: z
      .string()
      .min(1, m.libraryNameRequired)
      .max(120, m.libraryNameTooLong),
    accessLevel: z.enum(LIBRARY_ACCESS_LEVELS),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function CreateLibraryForm({ messages }: { messages: Messages }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = buildSchema(messages);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", accessLevel: "private" },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const res = await fetch("/api/libraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as {
        error?: string;
        library?: { LibraryID: string };
      };

      if (!res.ok) {
        if (data.error === "name_rejected") {
          setFormError(messages.libraryNameRejected);
          return;
        }
        if (data.error === "rate_limited") {
          setFormError(messages.rateLimited);
          return;
        }
        setFormError(messages.libraryCreateError);
        return;
      }

      const id = data.library?.LibraryID;
      if (!id) {
        setFormError(messages.libraryCreateError);
        return;
      }

      router.push(`/libraries/${id}`);
      router.refresh();
    } catch {
      setFormError(messages.libraryCreateError);
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="mt-6 flex w-full flex-col gap-5"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">{messages.libraryName}</Label>
        <Input
          id="name"
          autoComplete="off"
          maxLength={120}
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {errors.name.message}
          </p>
        ) : null}
        <p className="text-xs leading-6 text-[var(--color-muted-foreground)]">
          {messages.libraryNameHint}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">{messages.libraryAccess}</legend>
        <div className="flex flex-col gap-2">
          {(
            [
              ["private", messages.accessPrivate],
              ["restricted", messages.accessRestricted],
              ["public", messages.accessPublic],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-solid)] px-3 py-2.5"
            >
              <input
                type="radio"
                value={value}
                className="accent-[var(--color-accent)]"
                {...register("accessLevel")}
              />
              <span className="text-sm">{label}</span>
            </label>
          ))}
        </div>
        <p className="text-xs leading-6 text-[var(--color-muted-foreground)]">
          {messages.libraryAccessHint}
        </p>
      </fieldset>

      {formError ? (
        <p className="text-sm text-[var(--color-danger)]" role="alert">
          {formError}
        </p>
      ) : null}

      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? messages.libraryCreating : messages.libraryCreateSubmit}
      </Button>
    </form>
  );
}
