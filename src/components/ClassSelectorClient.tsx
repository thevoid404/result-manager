"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  PenLine,
  Plus,
  Users,
  X,
} from "lucide-react";
import {
  QUICK_CLASS_NAMES,
  QUICK_GROUPS,
  QUICK_SECTIONS,
} from "@/lib/constants";
import { toBanglaDigits } from "@/lib/format";

export interface ClassroomSummary {
  id: string;
  academicYear: string;
  name: string;
  section: string;
  groupName: string | null;
  activeStudentCount: number;
  examCount: number;
  activeSubjectsCount?: number;
  completionPct?: number;
}

export function ClassSelectorClient({
  initialClassrooms,
  dbError,
}: {
  initialClassrooms: ClassroomSummary[];
  dbError: string | null;
}) {
  const router = useRouter();
  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>(initialClassrooms);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const currentYear = String(new Date().getFullYear());
  const [name, setName] = useState("৬ষ্ঠ");
  const [section, setSection] = useState("খ");
  const [groupName, setGroupName] = useState("");
  const [academicYear, setAcademicYear] = useState(currentYear);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const years = useMemo(() => {
    const set = new Set(classrooms.map((c) => c.academicYear));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [classrooms]);

  const filtered = useMemo(() => {
    if (selectedYear === "all") return classrooms;
    return classrooms.filter((c) => c.academicYear === selectedYear);
  }, [classrooms, selectedYear]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !section.trim() || !academicYear.trim()) {
      setFormError("শ্রেণি, শাখা এবং শিক্ষাবর্ষ দিন।");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          section: section.trim(),
          groupName: groupName.trim() || null,
          academicYear: academicYear.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "শ্রেণি তৈরি করা যায়নি।");
        return;
      }
      const created: ClassroomSummary = {
        id: data.classroom.id,
        academicYear: data.classroom.academicYear,
        name: data.classroom.name,
        section: data.classroom.section,
        groupName: data.classroom.groupName,
        activeStudentCount: data.classroom.activeStudentCount ?? 0,
        examCount: data.classroom.examCount ?? 3,
        activeSubjectsCount: 0,
        completionPct: 0,
      };
      setClassrooms((prev) => [created, ...prev]);
      setIsModalOpen(false);
      router.push(`/class/${created.id}/settings`);
    } catch {
      setFormError("সার্ভারের সাথে সংযোগ হয়নি।");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6]">
      <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8E4] shadow-xs">
        <div className="max-w-4xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EAF6F0] border border-[#BCE3D0] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-[#0F6B4A]" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-[#111827] leading-tight">
                রেজাল্ট ট্র্যাকার
              </h1>
              <p className="text-[11px] text-[#0F6B4A] font-medium leading-tight">
                শ্রেণিভিত্তিক নম্বর ও রেজাল্ট কার্ড
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন শ্রেণি</span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {dbError && (
          <div className="mb-4 p-3.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] text-sm font-medium">
            {dbError}
          </div>
        )}

        {years.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-2">
            <button
              type="button"
              onClick={() => setSelectedYear("all")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                selectedYear === "all"
                  ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                  : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0]"
              }`}
            >
              সব বছর
            </button>
            {years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                  selectedYear === yr
                    ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                    : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0]"
                }`}
              >
                {toBanglaDigits(yr)}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl p-8 text-center mt-4">
            <div className="w-14 h-14 rounded-2xl bg-[#EAF6F0] border border-[#BCE3D0] flex items-center justify-center mx-auto mb-3.5">
              <BookOpen className="w-7 h-7 text-[#0F6B4A]" />
            </div>
            <h2 className="text-base font-bold text-[#111827] mb-1">
              এখনো কোনো শ্রেণি যোগ করা হয়নি
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto mb-5">
              নতুন শ্রেণি তৈরি করলে ৩টি পরীক্ষা এবং ১৫টি বিষয়ের মাস্টার কার্ড স্বয়ংক্রিয়ভাবে যুক্ত হয়ে যাবে।
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>প্রথম শ্রেণি তৈরি করুন</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filtered.map((cls) => {
              const pct = cls.completionPct ?? 0;
              return (
                <div
                  key={cls.id}
                  className="bg-white border border-[#E2E8E4] border-l-4 border-l-[#0F6B4A] rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3.5 hover:border-[#BCE3D0] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-bold text-[#111827]">
                            {cls.name} - {cls.section}
                          </h2>
                          {cls.groupName && (
                            <span className="px-2 py-0.5 rounded-md bg-[#EAF6F0] text-[#0B4F36] text-xs font-semibold border border-[#BCE3D0]">
                              {cls.groupName}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-3.5 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#0F6B4A]" />
                            {toBanglaDigits(cls.activeStudentCount)} জন শিক্ষার্থী
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5 text-[#0F6B4A]" />
                            {toBanglaDigits(cls.examCount)} টি পরীক্ষা
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#F1F5F3] border border-[#E2E8E4] text-[11px] font-semibold text-slate-600 shrink-0">
                        {toBanglaDigits(cls.academicYear)}
                      </span>
                    </div>

                    {/* Completion Progress Bar */}
                    <div className="mt-3.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 font-medium">
                          নম্বর এন্ট্রি অগ্রগতি
                          {cls.activeSubjectsCount ? (
                            <span className="ml-1 text-slate-400">
                              ({toBanglaDigits(cls.activeSubjectsCount)} চালু বিষয়)
                            </span>
                          ) : null}
                        </span>
                        <span className="font-bold text-[#047857]">
                          {toBanglaDigits(pct)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#EAF6F0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0F6B4A] rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Direct Quick Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link
                      href={`/class/${cls.id}/marks`}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-xs font-semibold transition-colors"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      <span>নম্বর তুলুন</span>
                    </Link>
                    <Link
                      href={`/class/${cls.id}/results`}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#EAF6F0] hover:bg-[#d8efe3] text-[#0B4F36] border border-[#BCE3D0] text-xs font-semibold transition-colors"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>রেজাল্ট</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E2E8E4] p-5 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#111827]">নতুন শ্রেণি তৈরি করুন</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  শ্রেণি
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_CLASS_NAMES.map((cn) => (
                    <button
                      key={cn}
                      type="button"
                      onClick={() => setName(cn)}
                      className={`px-3 py-1 rounded-lg text-sm font-medium border cursor-pointer transition-colors ${
                        name === cn
                          ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                          : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0]"
                      }`}
                    >
                      {cn}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="যেমন: ৬ষ্ঠ"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    শাখা
                  </label>
                  <div className="flex gap-1 mb-1.5">
                    {QUICK_SECTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSection(sec)}
                        className={`flex-1 py-1 rounded-lg text-sm font-medium border cursor-pointer transition-colors ${
                          section === sec
                            ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                            : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0]"
                        }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    placeholder="শাখা"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    শিক্ষাবর্ষ
                  </label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  বিভাগ (ঐচ্ছিক, যেমন: বিজ্ঞান)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {QUICK_GROUPS.map((grp) => (
                    <button
                      key={grp || "none"}
                      type="button"
                      onClick={() => setGroupName(grp)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                        groupName === grp
                          ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                          : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0]"
                      }`}
                    >
                      {grp || "নেই"}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="বিজ্ঞান / মানবিক / ব্যবসায় শিক্ষা"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
                />
              </div>

              {formError && (
                <p className="text-xs text-[#BE123C] font-medium">{formError}</p>
              )}

              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E2E8E4] text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "তৈরি হচ্ছে..." : "শ্রেণি তৈরি করুন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
