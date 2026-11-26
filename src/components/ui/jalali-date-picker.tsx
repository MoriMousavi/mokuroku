"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import {
  daysInJalaliMonth,
  formatJalaliDisplay,
  isoToJalali,
  jalaliToIso,
  JALALI_MONTH_NAMES_FA,
  todayJalali,
} from "@/lib/dates/jalali";
import { cn } from "@/lib/utils";

export function JalaliDatePicker({
  value,
  onChange,
  disabled = false,
  placeholder = "انتخاب تاریخ",
  clearLabel = "پاک کردن",
  id,
  className,
}: {
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  placeholder?: string;
  clearLabel?: string;
  id?: string;
  className?: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const parsed = isoToJalali(value);
  const today = todayJalali();
  const [open, setOpen] = useState(false);
  const [jy, setJy] = useState(parsed?.jy ?? today.jy);
  const [jm, setJm] = useState(parsed?.jm ?? today.jm);
  const [jd, setJd] = useState(parsed?.jd ?? today.jd);

  useEffect(() => {
    const next = isoToJalali(value);
    if (!next) return;
    setJy(next.jy);
    setJm(next.jm);
    setJd(next.jd);
  }, [value]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  const maxDay = daysInJalaliMonth(jy, jm);
  const day = Math.min(jd, maxDay);

  const years = useMemo(() => {
    const start = today.jy - 120;
    const end = today.jy + 5;
    const list: number[] = [];
    for (let y = end; y >= start; y--) list.push(y);
    return list;
  }, [today.jy]);

  function commit(nextJy: number, nextJm: number, nextJd: number) {
    const iso = jalaliToIso(nextJy, nextJm, nextJd);
    if (!iso) return;
    onChange(iso);
    setOpen(false);
  }

  return (
    <div
      ref={rootRef}
      className={cn("jalali-picker", open && "is-open", className)}
    >
      <button
        id={id}
        type="button"
        className="jalali-picker__trigger scheme-select"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
      >
        <span className={cn(!value && "is-placeholder")}>
          {value ? formatJalaliDisplay(value) : placeholder}
        </span>
        <CalendarDays size={14} strokeWidth={2} aria-hidden />
      </button>

      {open ? (
        <div className="jalali-picker__pop" id={listId} role="dialog">
          <div className="jalali-picker__row">
            <select
              className="scheme-select"
              value={jy}
              aria-label="سال"
              onChange={(e) => setJy(Number(e.target.value))}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              className="scheme-select"
              value={jm}
              aria-label="ماه"
              onChange={(e) => setJm(Number(e.target.value))}
            >
              {JALALI_MONTH_NAMES_FA.map((name, index) => (
                <option key={name} value={index + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              className="scheme-select"
              value={day}
              aria-label="روز"
              onChange={(e) => setJd(Number(e.target.value))}
            >
              {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="jalali-picker__actions">
            <button
              type="button"
              className="shelf-board__action"
              onClick={() => commit(jy, jm, day)}
            >
              تأیید
            </button>
            <button
              type="button"
              className="shelf-board__action"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              {clearLabel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
