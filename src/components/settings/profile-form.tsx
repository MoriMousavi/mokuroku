"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Profile } from "@/lib/profile";

export const PROFILE_EVENT = "mokuroku:profile-updated";

export function ProfileForm({ initial }: { initial: Profile }) {
  const [fullName, setFullName] = useState(initial.FullName);
  const [displayName, setDisplayName] = useState(
    initial.DisplayName === initial.Email ? "" : initial.DisplayName,
  );
  const [mobile, setMobile] = useState(initial.MobileNumber);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function saveProfile() {
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          FullName: fullName,
          DisplayName: displayName,
          MobileNumber: mobile,
        }),
      });
      const data = (await res.json()) as { profile?: Profile };
      if (!res.ok || !data.profile) {
        setProfileMsg({ ok: false, text: "ذخیره انجام نشد. شماره موبایل را بررسی کنید." });
        return;
      }
      setDisplayName(
        data.profile.DisplayName === data.profile.Email
          ? ""
          : data.profile.DisplayName,
      );
      window.dispatchEvent(
        new CustomEvent(PROFILE_EVENT, { detail: data.profile.DisplayName }),
      );
      setProfileMsg({ ok: true, text: "مشخصات ذخیره شد." });
    } finally {
      setProfileBusy(false);
    }
  }

  async function changePassword() {
    setPwMsg(null);
    if (next.length < 8) {
      setPwMsg({ ok: false, text: "رمز جدید باید حداقل ۸ نویسه باشد." });
      return;
    }
    if (next !== confirm) {
      setPwMsg({ ok: false, text: "رمز جدید و تکرار آن یکی نیستند." });
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch("/api/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ CurrentPassword: current, NewPassword: next }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setPwMsg({
          ok: false,
          text:
            data.error === "wrong_password"
              ? "رمز فعلی درست نیست."
              : data.error === "same_password"
                ? "رمز جدید باید با رمز فعلی فرق داشته باشد."
                : "تغییر رمز انجام نشد.",
        });
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setPwMsg({ ok: true, text: "رمز تغییر کرد." });
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <>
      <section className="settings-card">
        <h2 className="settings-card__title">مشخصات</h2>
        <div className="people-create__grid">
          <div>
            <Label htmlFor="pf-name">نام</Label>
            <Input
              id="pf-name"
              value={fullName}
              maxLength={120}
              autoComplete="name"
              disabled={profileBusy}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pf-display">نام نمایشی</Label>
            <Input
              id="pf-display"
              value={displayName}
              maxLength={60}
              placeholder={initial.Email}
              disabled={profileBusy}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pf-email">ایمیل</Label>
            <Input id="pf-email" dir="ltr" value={initial.Email} readOnly disabled />
          </div>
          <div>
            <Label htmlFor="pf-mobile">شماره موبایل</Label>
            <Input
              id="pf-mobile"
              dir="ltr"
              inputMode="tel"
              autoComplete="tel"
              value={mobile}
              maxLength={20}
              disabled={profileBusy}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>
        </div>
        <p className="settings-card__hint">
          اگر نام نمایشی را خالی بگذارید، ایمیل ورود نمایش داده می‌شود.
        </p>
        {profileMsg ? (
          <p className={profileMsg.ok ? "settings-card__body" : "settings-card__error"}>
            {profileMsg.text}
          </p>
        ) : null}
        <div className="settings-card__actions">
          <Button type="button" disabled={profileBusy} onClick={() => void saveProfile()}>
            {profileBusy ? "در حال ذخیره…" : "ذخیره"}
          </Button>
        </div>
      </section>

      <section className="settings-card">
        <h2 className="settings-card__title">تغییر رمز عبور</h2>
        <div className="people-create__grid">
          <div className="people-create__wide">
            <Label htmlFor="pf-cur">رمز فعلی</Label>
            <Input
              id="pf-cur"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={current}
              disabled={pwBusy}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pf-new">رمز جدید</Label>
            <Input
              id="pf-new"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              value={next}
              disabled={pwBusy}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="pf-confirm">تکرار رمز جدید</Label>
            <Input
              id="pf-confirm"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              value={confirm}
              disabled={pwBusy}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>
        {pwMsg ? (
          <p className={pwMsg.ok ? "settings-card__body" : "settings-card__error"}>
            {pwMsg.text}
          </p>
        ) : null}
        <div className="settings-card__actions">
          <Button
            type="button"
            disabled={pwBusy || !current || !next}
            onClick={() => void changePassword()}
          >
            {pwBusy ? "در حال تغییر…" : "تغییر رمز"}
          </Button>
        </div>
      </section>
    </>
  );
}
