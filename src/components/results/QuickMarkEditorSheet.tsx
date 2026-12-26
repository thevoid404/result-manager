"use client";

import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import {
  formatNumber,
  getActiveComponents,
  parseNumericInput,
} from "@/lib/format";
import { useDigitMode } from "@/components/DigitModeContext";
import type { ExamData, MarkEntryData, ScoreMap, SubjectData } from "@/lib/types";

interface QuickMarkEditorSheetProps {
  classroomId: string;
  studentId: string;
  studentName: string;
  studentRoll: number;
  exam: ExamData;
  subject: SubjectData;
  existingEntry?: MarkEntryData;
  onClose: () => void;
  onSaved: (entry: {
    examId: string;
    studentId: string;
    subjectId: string;
    scores: ScoreMap;
    isAbsent: boolean;
  }) => void;
}

export function QuickMarkEditorSheet({
  classroomId,
  studentId,
  studentName,
  studentRoll,
  exam,
  subject,
  existingEntry,
  onClose,
  onSaved,
}: QuickMarkEditorSheetProps) {
  const { useBanglaDigits } = useDigitMode();
  const components = getActiveComponents(subject.components);

  const [rawScores, setRawScores] = useState<Record<string, string>>(() => {
    const obj: Record<string, string> = {};
    for (const c of components) {
      const val = existingEntry?.scores?.[c.key];
      obj[c.key] = typeof val === "number" && Number.isFinite(val) ? String(val) : "";
    }
    return obj;
  });
  const [isAbsent, setIsAbsent] = useState(existingEntry?.isAbsent ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const scores: ScoreMap = {};

    if (!isAbsent) {
      for (const c of components) {
        const parsed = parseNumericInput(rawScores[c.key] ?? "");
        if (parsed === null) {
          scores[c.key] = null;
        } else if (Number.isNaN(parsed) || parsed < 0 || parsed > c.max) {
          setError(`${c.label} এর নম্বর ০ থেকে ${c.max} এর মধ্যে হতে হবে।`);
          return;
        } else {
          scores[c.key] = parsed;
        }
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/marks/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: exam.id,
          subjectId: subject.id,
          entries: [{ studentId, scores, isAbsent }],
        }),
      });
      if (!res.ok) {
        setError("সেভ করা যায়নি। আবার চেষ্টা করুন।");
        return;
      }
      onSaved({ examId: exam.id, studentId, subjectId: subject.id, scores, isAbsent });
      onClose();
    } catch {
      setError("নেটওয়ার্ক সমস্যা।");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <form
        onSubmit={handleSave}
        className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-[#E2E8E4] p-4 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#111827]">{subject.name}</h3>
            <p className="text-xs text-[#0F6B4A] font-medium">
              {exam.name} • {studentName} (রোল {formatNumber(studentRoll, useBanglaDigits)})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="flex items-center justify-between p-2.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2]/60 text-sm cursor-pointer">
          <span className="font-semibold text-[#BE123C]">অনুপস্থিত (Absent)</span>
          <input
            type="checkbox"
            checked={isAbsent}
            onChange={(e) => setIsAbsent(e.target.checked)}
            className="w-4 h-4 accent-[#BE123C]"
          />
        </label>

        {!isAbsent && (
          <div className="grid grid-cols-2 gap-2.5">
            {components.map((comp) => (
              <div key={comp.key}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {comp.label} (সর্বোচ্চ {formatNumber(comp.max, useBanglaDigits)})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rawScores[comp.key] ?? ""}
                  onChange={(e) =>
                    setRawScores((prev) => ({ ...prev, [comp.key]: e.target.value }))
                  }
                  placeholder="ফাঁকা"
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8E4] text-base font-bold text-center focus:outline-none focus:border-[#0F6B4A] focus:ring-2 focus:ring-[#EAF6F0]"
                />
              </div>
            ))}
          </div>
        )}

        {error && (
          <p className="text-xs text-[#BE123C] font-medium bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-2.5 py-1.5">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-[#E2E8E4] text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>সেভ করুন</span>
          </button>
        </div>
      </form>
    </div>
  );
}
