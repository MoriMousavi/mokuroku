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
import { toPersianDigits } from "@/lib/persian-digits";
import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["ش", "ی", "د", "س", "چ", "پ", "ج"] as const;

/** Saturday=0 … Friday=6 for Jalali calendar grids. */
function jalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  const iso = jalaliToIso(jy, jm, jd);
  if (!iso) return 0;
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  // JS: Sun=0 … Sat=6 → shift so Sat=0.
  return (date.getUTCDay() + 1) % 7;
}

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

  useEffect(() => {
    const next = isoToJalali(value);
    if (!next) return;
    setJy(next.jy);
    setJm(next.jm);
  }, [value]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  const maxDay = daysInJalaliMonth(jy, jm);
  const years = useMemo(() => {
    const start = today.jy - 120;
    const end = today.jy + 5;
    const list: number[] = [];
    for (let y = end; y >= start; y--) list.push(y);
    return list;
  }, [today.jy]);

  const selected = parsed;
  const lead = jalaliWeekdayIndex(jy, jm, 1);

  function pickDay(day: number) {
    const iso = jalaliToIso(jy, jm, day);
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
                  {toPersianDigits(y)}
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
          </div>

          {selected ? (
            <p className="jalali-picker__selected" dir="rtl">
              انتخاب‌شده: {formatJalaliDisplay(value)}
            </p>
          ) : null}

          <div className="jalali-picker__weekdays" aria-hidden>
            {WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="jalali-picker__grid" role="grid">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`pad-${i}`} className="jalali-picker__day is-empty" />
            ))}
            {Array.from({ length: maxDay }, (_, i) => {
              const day = i + 1;
              const isSelected =
                !!selected &&
                selected.jy === jy &&
                selected.jm === jm &&
                selected.jd === day;
              const isToday =
                today.jy === jy && today.jm === jm && today.jd === day;
              return (
                <button
                  key={day}
                  type="button"
                  role="gridcell"
                  className={cn(
                    "jalali-picker__day",
                    isSelected && "is-selected",
                    isToday && "is-today",
                  )}
                  aria-selected={isSelected}
                  onClick={() => pickDay(day)}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>

          <div className="jalali-picker__actions">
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
