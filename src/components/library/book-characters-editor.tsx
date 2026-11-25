"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BOOK_CHARACTER_GENDERS,
  BOOK_CHARACTER_ROLES,
  emptyBookCharacter,
  type BookCharacter,
} from "@/lib/catalogs/book-characters";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function BookCharactersEditor({
  value,
  onChange,
  messages,
  disabled = false,
  className,
}: {
  value: BookCharacter[];
  onChange: (next: BookCharacter[]) => void;
  messages: Messages;
  disabled?: boolean;
  className?: string;
}) {
  function patchAt(index: number, partial: Partial<BookCharacter>) {
    onChange(
      value.map((row, i) => (i === index ? { ...row, ...partial } : row)),
    );
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div className={cn("char-editor", className)}>
      {value.length === 0 ? (
        <p className="char-editor__empty">{messages.bookCharactersEmpty}</p>
      ) : (
        <ul className="char-editor__list">
          {value.map((row, index) => (
            <li key={row.id} className="char-editor__card">
              <div className="char-editor__card-head">
                <span className="char-editor__index">{index + 1}</span>
                <button
                  type="button"
                  className="char-editor__remove"
                  disabled={disabled}
                  aria-label={messages.bookCharactersRemove}
                  onClick={() => removeAt(index)}
                >
                  <Trash2 size={14} strokeWidth={2} />
                </button>
              </div>
              <div className="char-editor__grid">
                <div className="char-editor__field">
                  <Label htmlFor={`char-name-${row.id}`}>
                    {messages.bookCharacterName}
                  </Label>
                  <Input
                    id={`char-name-${row.id}`}
                    value={row.name}
                    maxLength={120}
                    disabled={disabled}
                    onChange={(e) => patchAt(index, { name: e.target.value })}
                  />
                </div>
                <div className="char-editor__field">
                  <Label htmlFor={`char-role-${row.id}`}>
                    {messages.bookCharacterRole}
                  </Label>
                  <select
                    id={`char-role-${row.id}`}
                    className="scheme-select"
                    value={row.role}
                    disabled={disabled}
                    onChange={(e) =>
                      patchAt(index, {
                        role: e.target.value as BookCharacter["role"],
                      })
                    }
                  >
                    <option value="">—</option>
                    {BOOK_CHARACTER_ROLES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="char-editor__field">
                  <Label htmlFor={`char-gender-${row.id}`}>
                    {messages.bookCharacterGender}
                  </Label>
                  <select
                    id={`char-gender-${row.id}`}
                    className="scheme-select"
                    value={row.gender}
                    disabled={disabled}
                    onChange={(e) =>
                      patchAt(index, {
                        gender: e.target.value as BookCharacter["gender"],
                      })
                    }
                  >
                    <option value="">—</option>
                    {BOOK_CHARACTER_GENDERS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="char-editor__field">
                  <Label htmlFor={`char-age-${row.id}`}>
                    {messages.bookCharacterAge}
                  </Label>
                  <Input
                    id={`char-age-${row.id}`}
                    value={row.age}
                    maxLength={40}
                    disabled={disabled}
                    placeholder={messages.bookCharacterAgeHint}
                    onChange={(e) => patchAt(index, { age: e.target.value })}
                  />
                </div>
                <div className="char-editor__field char-editor__field--wide">
                  <Label htmlFor={`char-note-${row.id}`}>
                    {messages.bookCharacterNote}
                  </Label>
                  <Input
                    id={`char-note-${row.id}`}
                    value={row.note}
                    maxLength={500}
                    disabled={disabled}
                    placeholder={messages.bookCharacterNoteHint}
                    onChange={(e) => patchAt(index, { note: e.target.value })}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled || value.length >= 40}
        className="char-editor__add"
        onClick={() => onChange([...value, emptyBookCharacter()])}
      >
        <Plus size={14} strokeWidth={2} aria-hidden />
        {messages.bookCharactersAdd}
      </Button>
    </div>
  );
}
