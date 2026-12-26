"use client";

import React, { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { ROUNDING_MODE_LABELS } from "@/lib/constants";
import { useDigitMode } from "@/components/DigitModeContext";
import type { ClassroomSettings, ExamData } from "@/lib/types";

interface ExamsRulesManagerProps {
  classroomId: string;
  exams: ExamData[];
  settings: ClassroomSettings;
  onExamsChange: (exams: ExamData[]) => void;
  onSettingsChange: (settings: ClassroomSettings) => void;
}

export function ExamsRulesManager({
  classroomId,
  exams,
  settings,
  onExamsChange,
  onSettingsChange,
}: ExamsRulesManagerProps) {
  const { setUseBanglaDigits } = useDigitMode();
  const [newExamName, setNewExamName] = useState("");
  const [newEvalLabel, setNewEvalLabel] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const patchSettings = async (patch: Partial<ClassroomSettings>) => {
    const next = { ...settings, ...patch };
    onSettingsChange(next);
    if (patch.useBanglaDigits !== undefined) {
      setUseBanglaDigits(patch.useBanglaDigits);
    }
    const res = await fetch(`/api/classrooms/${classroomId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: patch }),
    });
    if (res.ok) {
      flash("নিয়ম সেভ হয়েছে");
    }
  };

  const patchExam = async (examId: string, patch: Partial<ExamData>) => {
    const res = await fetch(`/api/classrooms/${classroomId}/exams/${examId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.exam) {
      onExamsChange(exams.map((e) => (e.id === examId ? data.exam : e)));
      flash("পরীক্ষা আপডেট হয়েছে");
    }
  };

  const addExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamName.trim()) return;
    const res = await fetch(`/api/classrooms/${classroomId}/exams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newExamName.trim(),
        evalLabel: newEvalLabel.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok && data.exam) {
      onExamsChange([...exams, data.exam]);
      setNewExamName("");
      setNewEvalLabel("");
      flash("নতুন পরীক্ষা যোগ হয়েছে");
    }
  };

  const deleteExam = async (exam: ExamData) => {
    if (exams.length <= 1) return;
    if (!window.confirm(`"${exam.name}" এবং এর সকল নম্বর মুছে ফেলতে চান?`)) return;
    const res = await fetch(`/api/classrooms/${classroomId}/exams/${exam.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onExamsChange(exams.filter((e) => e.id !== exam.id));
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-800 text-xs font-medium">
          <Check className="w-3.5 h-3.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Result Calculation Rules */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3.5">
        <h3 className="text-sm font-bold text-[#111827]">ফলাফল ও গড়ের নিয়ম</h3>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            দশমিক / রাউন্ডিং পদ্ধতি
          </label>
          <select
            value={settings.roundingMode}
            onChange={(e) =>
              patchSettings({
                roundingMode: e.target.value as ClassroomSettings["roundingMode"],
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm bg-white"
          >
            {Object.entries(ROUNDING_MODE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            বার্ষিক গড় হিসাবের পদ্ধতি
          </label>
          <select
            value={settings.finalAvgMethod}
            onChange={(e) =>
              patchSettings({
                finalAvgMethod: e.target.value as ClassroomSettings["finalAvgMethod"],
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm bg-white"
          >
            <option value="grand_total_avg">মোট নম্বরের গড় (সর্বমোট ÷ পরীক্ষার সংখ্যা)</option>
            <option value="sum_of_subject_avgs">প্রতিটি বিষয়ের গড়ের যোগফল</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              মেধাস্থান থেকে বাদ (ন্যূনতম ফেল)
            </label>
            <select
              value={String(settings.maxFailExcludedFromRank)}
              onChange={(e) =>
                patchSettings({ maxFailExcludedFromRank: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm bg-white"
            >
              <option value="1">১+ বিষয়ে ফেল বাদ</option>
              <option value="2">২+ বিষয়ে ফেল বাদ</option>
              <option value="3">৩+ বিষয়ে ফেল বাদ</option>
              <option value="15">কাউকে বাদ নয়</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              সমান নম্বরে টাই-ব্রেকার
            </label>
            <select
              value={settings.tieBreaker}
              onChange={(e) =>
                patchSettings({
                  tieBreaker: e.target.value as ClassroomSettings["tieBreaker"],
                })
              }
              className="w-full px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm bg-white"
            >
              <option value="roll_asc">ছোট রোল এগিয়ে</option>
              <option value="math_english_desc">গণিত+ইংরেজীতে বেশি নম্বর</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5 pt-1 border-t border-[#E5E7EB]">
          <label className="flex items-center justify-between gap-3 text-sm text-[#111827] cursor-pointer">
            <span>ফাইনালে বিষয়ের গড় ≥ পাস হলে পাস (গড়ে পাস)</span>
            <input
              type="checkbox"
              checked={settings.useSubjectAverageForFinalPass}
              onChange={(e) =>
                patchSettings({ useSubjectAverageForFinalPass: e.target.checked })
              }
              className="w-4 h-4 accent-[#0F6B4A]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-[#111827] cursor-pointer">
            <span>কার্ডে গ্রেড ও GPA দেখান</span>
            <input
              type="checkbox"
              checked={settings.showGradeGpa}
              onChange={(e) => patchSettings({ showGradeGpa: e.target.checked })}
              className="w-4 h-4 accent-[#0F6B4A]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm text-[#111827] cursor-pointer">
            <span>সংখ্যা বাংলায় দেখান (১২৩)</span>
            <input
              type="checkbox"
              checked={settings.useBanglaDigits}
              onChange={(e) => patchSettings({ useBanglaDigits: e.target.checked })}
              className="w-4 h-4 accent-[#0F6B4A]"
            />
          </label>
        </div>
      </section>

      {/* Exams Management */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">পরীক্ষার তালিকা</h3>

        <div className="space-y-3">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="border border-[#E5E7EB] rounded-xl p-3 space-y-2.5 bg-[#F9FAFB]"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  defaultValue={exam.name}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== exam.name) patchExam(exam.id, { name: v });
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium"
                />
                {exams.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteExam(exam)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                    title="পরীক্ষা মুছুন"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    মূল্যায়ন লেবেল
                  </label>
                  <input
                    type="text"
                    defaultValue={exam.evalLabel}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== exam.evalLabel) patchExam(exam.id, { evalLabel: v });
                    }}
                    className="w-full px-2 py-1 rounded border border-[#E5E7EB] bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    মোট কার্যদিবস
                  </label>
                  <input
                    type="number"
                    defaultValue={exam.totalWorkingDays ?? ""}
                    placeholder="যেমন 71"
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      const next = val === "" ? null : Number(val);
                      if (next !== exam.totalWorkingDays) {
                        patchExam(exam.id, { totalWorkingDays: next });
                      }
                    }}
                    className="w-full px-2 py-1 rounded border border-[#E5E7EB] bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    ফল প্রকাশের তারিখ
                  </label>
                  <input
                    type="text"
                    defaultValue={exam.resultPublishDate ?? ""}
                    placeholder="১৪/০৫/২৬"
                    onBlur={(e) => {
                      const v = e.target.value.trim() || null;
                      if (v !== exam.resultPublishDate) {
                        patchExam(exam.id, { resultPublishDate: v });
                      }
                    }}
                    className="w-full px-2 py-1 rounded border border-[#E5E7EB] bg-white text-xs"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.includeInFinalAvg}
                  onChange={(e) =>
                    patchExam(exam.id, { includeInFinalAvg: e.target.checked })
                  }
                  className="accent-[#0F172A]"
                />
                <span>বার্ষিক ফাইনাল গড়ে যুক্ত হবে</span>
              </label>
            </div>
          ))}
        </div>

        <form onSubmit={addExam} className="pt-2 border-t border-[#E5E7EB] space-y-2">
          <div className="text-xs font-semibold text-slate-700">নতুন পরীক্ষা যোগ করুন</div>
          <div className="grid grid-cols-[1fr_110px] gap-2">
            <input
              type="text"
              value={newExamName}
              onChange={(e) => setNewExamName(e.target.value)}
              placeholder="পরীক্ষার নাম"
              className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm"
            />
            <input
              type="text"
              value={newEvalLabel}
              onChange={(e) => setNewEvalLabel(e.target.value)}
              placeholder="৪র্থ মূল্যায়ন"
              className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-xl border border-[#0F6B4A] bg-[#EAF6F0] text-[#0B4F36] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#d8efe3] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>পরীক্ষা যোগ করুন</span>
          </button>
        </form>
      </section>
    </div>
  );
}
