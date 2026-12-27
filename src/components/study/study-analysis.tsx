"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { BookRating } from "@/components/ui/book-rating";
import type { Messages } from "@/lib/i18n";
import { normalizeRating } from "@/lib/rating";
import { FormButtons } from "@/components/study/study-shared";

export type AnalysisBook = {
  StudyIntro?: string;
  CoreIdea?: string;
  PlotSummary: string;
  PersonalEvaluation?: string;
  StudyCritique?: string;
  ReaderTakeaways: string;
  LastingImpression?: string;
  StudyConclusion?: string;
  UserRating: number | null;
};

type AnalysisForm = {
  studyIntro: string;
  coreIdea: string;
  plotSummary: string;
  personalEvaluation: string;
  studyCritique: string;
  readerTakeaways: string;
  lastingImpression: string;
  studyConclusion: string;
};

function toForm(book: AnalysisBook): AnalysisForm {
  return {
    studyIntro: book.StudyIntro ?? "",
    coreIdea: book.CoreIdea ?? "",
    plotSummary: book.PlotSummary ?? "",
    personalEvaluation: book.PersonalEvaluation ?? "",
    studyCritique: book.StudyCritique ?? "",
    readerTakeaways: book.ReaderTakeaways ?? "",
    lastingImpression: book.LastingImpression ?? "",
    studyConclusion: book.StudyConclusion ?? "",
  };
}

export function analysisFields(m: Messages): Array<[keyof AnalysisForm, string, number]> {
  return [
    ["studyIntro", m.studyAnalysisIntro, 2],
    ["coreIdea", m.studyAnalysisCore, 2],
    ["plotSummary", m.studyAnalysisSummary, 4],
    ["personalEvaluation", m.studyAnalysisPersonal, 3],
    ["studyCritique", m.studyAnalysisCritique, 3],
    ["readerTakeaways", m.studyAnalysisLearned, 3],
    ["lastingImpression", m.studyAnalysisImpact, 2],
    ["studyConclusion", m.studyAnalysisConclusion, 3],
  ];
}

/** Optional, fill-as-you-go analysis; every field saves together with the rating. */
export function AnalysisEditor({
  book,
  messages,
  busy,
  onSave,
}: {
  book: AnalysisBook;
  messages: Messages;
  busy: boolean;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState<AnalysisForm>(() => toForm(book));
  const [rating, setRating] = useState<number | null>(book.UserRating);
  const sourceKey = JSON.stringify(toForm(book));
  useEffect(() => {
    setForm(JSON.parse(sourceKey) as AnalysisForm);
  }, [sourceKey]);
  useEffect(() => setRating(book.UserRating), [book.UserRating]);

  const dirty =
    JSON.stringify(form) !== sourceKey || normalizeRating(rating) !== book.UserRating;

  return (
    <div className="study-form study-analysis">
      {analysisFields(messages).map(([key, label, rows]) => (
        <div key={key} className="study-field">
          <Label>{label}</Label>
          <textarea
            className="book-sheet__textarea"
            rows={rows}
            value={form[key]}
            maxLength={8000}
            disabled={busy}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          />
        </div>
      ))}
      <div className="study-field">
        <Label>{messages.studyRating}</Label>
        <BookRating
          value={rating}
          disabled={busy}
          clearLabel={messages.bookUserRatingClear}
          onChange={setRating}
        />
      </div>
      <FormButtons
        messages={messages}
        busy={busy}
        disabled={!dirty}
        onSave={() => void onSave({ ...form, userRating: normalizeRating(rating) })}
      />
    </div>
  );
}
