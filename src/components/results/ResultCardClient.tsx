"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Maximize2,
  Printer,
  Smartphone,
} from "lucide-react";
import {
  formatNumber,
  formatPercent,
  getActiveComponents,
  getShortExamLabel,
  parseNumericInput,
  toBanglaDigits,
} from "@/lib/format";
import { calculateFinalResults, generateRemarkSuggestions } from "@/lib/result-engine";
import { useDigitMode } from "@/components/DigitModeContext";
import type {
  ClassroomBundle,
  ScoreMap,
  StudentExamMetaData,
  SubjectComponent,
  SubjectData,
} from "@/lib/types";
import { LandscapeResultCard } from "./LandscapeResultCard";
import { QuickMarkEditorSheet } from "./QuickMarkEditorSheet";

function formatRankLabel(rank: number, useBanglaDigits: boolean): string {
  const num = formatNumber(rank, useBanglaDigits);
  if (!useBanglaDigits) return `Rank ${num}`;
  if (rank === 1) return `মেধাস্থান ${num}ম`;
  if (rank === 2 || rank === 3) return `মেধাস্থান ${num}য়`;
  return `মেধাস্থান ${num}`;
}

export function ResultCardClient({
  initialBundle,
  studentId,
  initialTab,
}: {
  initialBundle: ClassroomBundle;
  studentId: string;
  initialTab?: string;
}) {
  const router = useRouter();
  const { useBanglaDigits, toggleDigits } = useDigitMode();
  const { classroom, exams, subjects, students } = initialBundle;

  const [markEntries, setMarkEntries] = useState(initialBundle.markEntries);
  const [studentMetas, setStudentMetas] = useState(initialBundle.studentMetas);
  const [hideEmptyRows, setHideEmptyRows] = useState(false);
  const [showFullCard, setShowFullCard] = useState(false);
  const [editingSubject, setEditingSubject] = useState<{
    subject: SubjectData;
    examId: string;
  } | null>(null);

  const student = students.find((s) => s.id === studentId);
  const orderedStudents = useMemo(
    () =>
      [...students]
        .filter((s) => s.status === "active" || s.id === studentId)
        .sort((a, b) => a.roll - b.roll),
    [students, studentId]
  );
  const currentIdx = orderedStudents.findIndex((s) => s.id === studentId);
  const prevStudent = currentIdx > 0 ? orderedStudents[currentIdx - 1] : null;
  const nextStudent =
    currentIdx >= 0 && currentIdx < orderedStudents.length - 1
      ? orderedStudents[currentIdx + 1]
      : null;

  const [activeTab, setActiveTab] = useState<string>(() => {
    if (initialTab === "final" || exams.some((e) => e.id === initialTab)) {
      return initialTab!;
    }
    return exams.length > 0 ? exams[0].id : "final";
  });

  // Keep Screen Wake Lock active while viewing Result Card
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    let active = true;
    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (type: "screen") => Promise<{ release: () => Promise<void> }>;
          };
        };
        if (nav.wakeLock && document.visibilityState === "visible" && active) {
          wakeLockRef.current = await nav.wakeLock.request("screen");
        }
      } catch {
        // Wake Lock not supported or denied
      }
    };

    requestLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible") requestLock();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  const finalResults = useMemo(
    () =>
      calculateFinalResults({
        exams,
        subjects,
        students,
        markEntries,
        settings: { ...classroom.settings, useBanglaDigits },
      }),
    [exams, subjects, students, markEntries, classroom.settings, useBanglaDigits]
  );

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  // Determine dynamic component columns for single-exam table
  const singleExamColumns = useMemo<SubjectComponent[]>(() => {
    if (activeTab === "final") return [];
    const exCalc = finalResults.examCalculations[activeTab];
    const targetSubjects =
      exCalc && exCalc.activeSubjectIds.length > 0
        ? subjects.filter((s) => exCalc.activeSubjectIds.includes(s.id))
        : subjects.slice(0, 1);

    const seen = new Map<string, SubjectComponent>();
    for (const sub of targetSubjects) {
      for (const comp of getActiveComponents(sub.components)) {
        if (!seen.has(comp.key)) {
          seen.set(comp.key, comp);
        }
      }
    }
    return Array.from(seen.values());
  }, [activeTab, finalResults.examCalculations, subjects]);

  if (!student) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        শিক্ষার্থী পাওয়া যায়নি।
      </div>
    );
  }

  const studentFinal = finalResults.studentResultMap[student.id];
  const activeExamId =
    activeTab === "final" ? exams[exams.length - 1]?.id ?? "" : activeTab;
  const activeExam = exams.find((e) => e.id === activeExamId) ?? exams[0];
  const activeExamCalc =
    activeTab !== "final" ? finalResults.examCalculations[activeTab] : null;
  const activeExamResult = activeExamCalc?.studentResultMap[student.id] ?? null;

  const previousExamIdx = exams.findIndex((e) => e.id === activeExamId) - 1;
  const previousExamResult =
    previousExamIdx >= 0
      ? finalResults.examCalculations[exams[previousExamIdx].id]?.studentResultMap[
          student.id
        ] ?? null
      : null;

  const currentMeta: StudentExamMetaData = studentMetas.find(
    (m) => m.examId === activeExamId && m.studentId === student.id
  ) ?? {
    examId: activeExamId,
    studentId: student.id,
    daysPresent: null,
    teacherRemark: null,
    cardCopied: false,
  };

  const decimals =
    classroom.settings.roundingMode === "decimal_2"
      ? 2
      : classroom.settings.roundingMode === "decimal_1"
      ? 1
      : 0;

  const fmtAvg = (val: number | null | undefined) =>
    val === null || val === undefined
      ? "–"
      : formatNumber(val, useBanglaDigits, { decimals, trimTrailingZeros: true });

  const updateMeta = async (patch: Partial<StudentExamMetaData>) => {
    if (!activeExamId) return;
    setStudentMetas((prev) => {
      const idx = prev.findIndex(
        (m) => m.examId === activeExamId && m.studentId === student.id
      );
      const nextItem: StudentExamMetaData = {
        ...currentMeta,
        ...patch,
      };
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = nextItem;
        return copy;
      }
      return [...prev, nextItem];
    });

    try {
      await fetch(`/api/classrooms/${classroom.id}/student-meta`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: activeExamId,
          studentId: student.id,
          daysPresent: patch.daysPresent,
          teacherRemark: patch.teacherRemark,
          cardCopied: patch.cardCopied,
        }),
      });
    } catch {
      // optimistic UI stays
    }
  };

  const remarkSuggestions = generateRemarkSuggestions({
    subjects,
    studentExamResult: activeTab !== "final" ? activeExamResult : null,
    previousExamResult: activeTab !== "final" ? previousExamResult : null,
    studentFinalResult: activeTab === "final" ? studentFinal : null,
    daysPresent: currentMeta.daysPresent,
    totalWorkingDays: activeExam?.totalWorkingDays,
  });

  const handleMarkSaved = (entry: {
    examId: string;
    studentId: string;
    subjectId: string;
    scores: ScoreMap;
    isAbsent: boolean;
  }) => {
    setMarkEntries((prev) => {
      const key = `${entry.examId}::${entry.studentId}::${entry.subjectId}`;
      const map = new Map(
        prev.map((m) => [`${m.examId}::${m.studentId}::${m.subjectId}`, m])
      );
      const hasScore = Object.values(entry.scores).some(
        (v) => typeof v === "number" && Number.isFinite(v)
      );
      if (!entry.isAbsent && !hasScore) {
        map.delete(key);
      } else {
        map.set(key, entry);
      }
      return Array.from(map.values());
    });
  };

  const visibleSubjects = hideEmptyRows
    ? subjects.filter((s) =>
        activeTab === "final"
          ? finalResults.finalActiveSubjectIds.includes(s.id)
          : activeExamCalc?.activeSubjectIds.includes(s.id)
      )
    : subjects;

  const editingExam = editingSubject
    ? exams.find((e) => e.id === editingSubject.examId)
    : null;
  const editingExisting =
    editingSubject && editingExam
      ? markEntries.find(
          (m) =>
            m.examId === editingExam.id &&
            m.studentId === student.id &&
            m.subjectId === editingSubject.subject.id
        )
      : undefined;

  // Fail reason summary
  const activeFailedIds =
    activeTab === "final"
      ? studentFinal?.failedSubjectIds ?? []
      : activeExamResult?.failedSubjectIds ?? [];
  const activeFailedNames = activeFailedIds
    .map((id) => subjectMap.get(id)?.name)
    .filter((n): n is string => Boolean(n));

  const activeTotalPct =
    activeTab !== "final" && activeExamResult && activeExamResult.fullMarksTotal > 0
      ? formatPercent(
          activeExamResult.grandTotal,
          activeExamResult.fullMarksTotal,
          useBanglaDigits
        )
      : null;

  const yearLabel = useBanglaDigits
    ? toBanglaDigits(classroom.academicYear)
    : classroom.academicYear;

  return (
    <div className="min-h-screen bg-[#F6F8F6] pb-24">
      {/* Sticky Top Student Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8E4] shadow-xs no-print">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/class/${classroom.id}/results`}
              className="p-1.5 -ml-1 rounded-lg text-slate-600 hover:bg-[#EAF6F0] hover:text-[#0B4F36] shrink-0"
              aria-label="তালিকায় ফিরুন"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#111827] truncate">
                {student.name}
              </div>
              <div className="text-[11px] text-[#0F6B4A] font-medium truncate">
                রোল {formatNumber(student.roll, useBanglaDigits)} • {classroom.name} -{" "}
                {classroom.section}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleDigits}
              className="px-2.5 py-1 rounded-lg border border-[#E2E8E4] bg-white text-xs font-semibold text-[#0B4F36] hover:bg-[#EAF6F0] cursor-pointer"
            >
              {useBanglaDigits ? "১২৩" : "123"}
            </button>
            <button
              type="button"
              onClick={() => setShowFullCard((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                showFullCard
                  ? "bg-[#0F6B4A] text-white border-[#0F6B4A]"
                  : "bg-white text-[#0B4F36] border-[#E2E8E4] hover:bg-[#EAF6F0]"
              }`}
              title={showFullCard ? "সংক্ষিপ্ত কার্ড ভিউ" : "পূর্ণ ৩ পরীক্ষার কার্ড"}
            >
              {showFullCard ? (
                <>
                  <Smartphone className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">সংক্ষিপ্ত</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">পূর্ণ কার্ড</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="p-1.5 rounded-lg border border-[#E2E8E4] text-[#0B4F36] hover:bg-[#EAF6F0] cursor-pointer"
              title="প্রিন্ট"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3.5 space-y-3.5">
        {/* Student Identity Banner */}
        <section className="no-print bg-[#EAF6F0] border border-[#BCE3D0] rounded-2xl p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#0F6B4A] text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                <span className="text-[9px] font-medium opacity-90">রোল</span>
                <span className="text-base font-extrabold leading-none">
                  {formatNumber(student.roll, useBanglaDigits)}
                </span>
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center flex-wrap gap-2">
                  <h1 className="text-base sm:text-lg font-extrabold text-[#0B4F36]">
                    {student.name}
                  </h1>
                  {studentFinal?.meritRank ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[11px] font-bold">
                      {formatRankLabel(studentFinal.meritRank, useBanglaDigits)}
                    </span>
                  ) : studentFinal && studentFinal.failCount > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] text-[11px] font-bold">
                      {formatNumber(studentFinal.failCount, useBanglaDigits)} বিষয়ে ফেল
                    </span>
                  ) : null}
                </div>
                {(student.fatherName || student.motherName) && (
                  <p className="text-xs text-slate-700">
                    {student.fatherName ? `পিতা: ${student.fatherName}` : ""}
                    {student.fatherName && student.motherName ? " • " : ""}
                    {student.motherName ? `মাতা: ${student.motherName}` : ""}
                  </p>
                )}
                <p className="text-[11px] text-[#0F6B4A] font-medium">
                  শ্রেণি: {classroom.name} - {classroom.section}
                  {classroom.groupName ? ` (${classroom.groupName})` : ""} • শিক্ষাবর্ষ{" "}
                  {yearLabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center shrink-0">
              <div className="bg-white border border-[#BCE3D0] rounded-xl px-3 py-2 text-center min-w-[110px]">
                <div className="text-[10px] font-semibold text-slate-500">
                  {activeTab === "final" ? "মোট (সব পরীক্ষা)" : "সর্বমোট নম্বর"}
                </div>
                <div className="text-base font-extrabold text-[#0B4F36]">
                  {activeTab === "final"
                    ? studentFinal
                      ? formatNumber(studentFinal.sumOfExamTotals, useBanglaDigits)
                      : "–"
                    : activeExamResult && activeExamResult.enteredSubjectCount > 0
                    ? formatNumber(activeExamResult.grandTotal, useBanglaDigits)
                    : "–"}
                </div>
              </div>
              <div className="bg-white border border-[#BCE3D0] rounded-xl px-3 py-2 text-center min-w-[110px]">
                <div className="text-[10px] font-semibold text-slate-500">ফাইনাল গড়</div>
                <div className="text-base font-extrabold text-[#0F6B4A]">
                  {fmtAvg(studentFinal?.finalAverage)}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Controls Bar */}
        <div className="flex items-center justify-between gap-2 no-print flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
            {!showFullCard && (
              <>
                {exams.map((ex, idx) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setActiveTab(ex.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                      activeTab === ex.id
                        ? "bg-[#0F6B4A] text-white border-[#0F6B4A] shadow-xs"
                        : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0] hover:text-[#0B4F36]"
                    }`}
                  >
                    {getShortExamLabel(ex.name, idx)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveTab("final")}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === "final"
                      ? "bg-[#0F6B4A] text-white border-[#0F6B4A] shadow-xs"
                      : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0] hover:text-[#0B4F36]"
                  }`}
                >
                  সারা বাৎসরিক (ফাইনাল)
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHideEmptyRows((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8E4] bg-white text-[11px] font-semibold text-[#0B4F36] hover:bg-[#EAF6F0] shrink-0 cursor-pointer"
          >
            {hideEmptyRows ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>সব ১৫টি বিষয় দেখান</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>ফাঁকা লুকান</span>
              </>
            )}
          </button>
        </div>

        {/* Full 3-Exam Landscape Mirror (Expanded or Print) */}
        <div className={showFullCard ? "block" : "hidden print:block"}>
          <LandscapeResultCard
            classroom={classroom}
            student={student}
            exams={exams}
            subjects={subjects}
            finalResults={finalResults}
            studentMetas={studentMetas}
            useBanglaDigits={useBanglaDigits}
            hideEmptyRows={hideEmptyRows}
          />
        </div>

        {/* Authentic Tabbed School Result Card Table (Visible on both Mobile & Desktop) */}
        <div className={`${showFullCard ? "hidden" : "block"} print:hidden space-y-3.5`}>
          <div className="bg-[#FCFBF7] border border-[#B8CEC3] rounded-2xl shadow-xs overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#0F6B4A] text-white flex items-center justify-between gap-2">
              <div className="text-sm font-bold truncate">
                {activeTab === "final"
                  ? "সারা বাৎসরিক ফলাফল (গড়)"
                  : activeExam?.name ?? "ফলাফল পত্র"}
              </div>
              {activeTab !== "final" && (
                <span className="text-[11px] opacity-90 whitespace-nowrap">
                  নম্বর বদলাতে বিষয়ের উপর ট্যাপ করুন
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              {activeTab === "final" ? (
                <table className="w-full border-collapse text-xs min-w-[460px]">
                  <thead>
                    <tr className="bg-[#E6F4EC] text-[#0B4F36] border-b border-[#B8CEC3]">
                      <th className="py-2 px-2.5 text-left font-bold border-r border-[#CBE0D5]">
                        বিষয়
                      </th>
                      {exams.slice(0, 3).map((ex, idx) => (
                        <th
                          key={ex.id}
                          className="py-2 px-2 text-center font-bold border-r border-[#CBE0D5] w-14"
                          title={ex.name}
                        >
                          {formatNumber(idx + 1, useBanglaDigits)}
                          {idx === 0 ? "ম" : "য়"}
                        </th>
                      ))}
                      <th className="py-2 px-2 text-center font-bold border-r border-[#CBE0D5] w-16 bg-[#D4ECE0]">
                        গড়
                      </th>
                      <th className="py-2 px-2 text-center font-bold w-22">স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSubjects.map((subject, rIdx) => {
                      const fSub = studentFinal?.subjectResults[subject.id];
                      const isUsed = finalResults.finalActiveSubjectIds.includes(subject.id);

                      return (
                        <tr
                          key={subject.id}
                          className={`border-b border-[#CBE0D5] last:border-b-0 ${
                            rIdx % 2 === 0 ? "bg-[#FCFBF7]" : "bg-[#F5F9F6]"
                          }`}
                        >
                          <td className="py-2 px-2.5 border-r border-[#CBE0D5]">
                            <span className="text-[#0F6B4A] font-semibold mr-1.5">
                              {formatNumber(subject.displayOrder, useBanglaDigits)}.
                            </span>
                            <span
                              className={
                                isUsed ? "font-medium text-[#111827]" : "text-slate-400"
                              }
                            >
                              {subject.name}
                            </span>
                          </td>
                          {exams.slice(0, 3).map((ex) => {
                            const val = fSub?.examTotals[ex.id];
                            const passed = fSub?.examPassed[ex.id];
                            return (
                              <td
                                key={ex.id}
                                className={`py-2 px-2 text-center border-r border-[#CBE0D5] font-medium ${
                                  passed === false
                                    ? "text-[#BE123C] bg-[#FFF1F2]"
                                    : "text-slate-700"
                                }`}
                              >
                                {val !== null && val !== undefined
                                  ? formatNumber(val, useBanglaDigits)
                                  : ""}
                              </td>
                            );
                          })}
                          <td
                            className={`py-2 px-2 text-center border-r border-[#CBE0D5] font-extrabold ${
                              fSub?.isPassed === false
                                ? "text-[#BE123C] bg-[#FFF1F2]"
                                : isUsed
                                ? "text-[#0B4F36] bg-[#EAF6F0]/70"
                                : "text-slate-300"
                            }`}
                          >
                            {isUsed && fSub && fSub.subjectAverage !== null
                              ? fmtAvg(fSub.subjectAverage)
                              : "–"}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {isUsed && fSub?.isPassed === true ? (
                              fSub.recoveredByAverage ? (
                                <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[10px] font-bold">
                                  গড়ে পাস
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[10px] font-bold">
                                  পাস
                                </span>
                              )
                            ) : isUsed && fSub?.isPassed === false ? (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] text-[10px] font-bold">
                                ফেল
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#64748B] text-[10px]">
                                বাকি
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-collapse text-xs min-w-[460px]">
                  <thead>
                    <tr className="bg-[#E6F4EC] text-[#0B4F36] border-b border-[#B8CEC3]">
                      <th className="py-2 px-2.5 text-left font-bold border-r border-[#CBE0D5]">
                        বিষয়
                      </th>
                      {singleExamColumns.map((col) => (
                        <th
                          key={col.key}
                          className="py-2 px-1.5 text-center font-bold border-r border-[#CBE0D5] w-14"
                        >
                          {col.label}
                        </th>
                      ))}
                      <th className="py-2 px-1.5 text-center font-bold border-r border-[#CBE0D5] w-14 bg-[#D4ECE0]">
                        মোট
                      </th>
                      <th className="py-2 px-1.5 text-center font-bold border-r border-[#CBE0D5] w-14">
                        সর্বোচ্চ
                      </th>
                      <th className="py-2 px-1.5 text-center font-bold w-20">স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSubjects.map((subject, rIdx) => {
                      const sr = activeExamResult?.subjectResults[subject.id];
                      const isUsed = activeExamCalc?.activeSubjectIds.includes(subject.id) ?? false;
                      const high = activeExamCalc?.subjectHighest[subject.id];

                      return (
                        <tr
                          key={subject.id}
                          onClick={() =>
                            setEditingSubject({ subject, examId: activeTab })
                          }
                          className={`border-b border-[#CBE0D5] last:border-b-0 cursor-pointer transition-colors hover:bg-[#EAF6F0]/70 ${
                            rIdx % 2 === 0 ? "bg-[#FCFBF7]" : "bg-[#F5F9F6]"
                          }`}
                        >
                          <td className="py-2 px-2.5 border-r border-[#CBE0D5]">
                            <span className="text-[#0F6B4A] font-semibold mr-1.5">
                              {formatNumber(subject.displayOrder, useBanglaDigits)}.
                            </span>
                            <span
                              className={
                                isUsed ? "font-medium text-[#111827]" : "text-slate-400"
                              }
                            >
                              {subject.name}
                            </span>
                          </td>
                          {singleExamColumns.map((col) => {
                            const val =
                              sr?.status === "graded" ? sr.scores[col.key] : null;
                            return (
                              <td
                                key={col.key}
                                className="py-2 px-1.5 text-center border-r border-[#CBE0D5] text-slate-700 font-medium"
                              >
                                {typeof val === "number" && Number.isFinite(val)
                                  ? formatNumber(val, useBanglaDigits)
                                  : ""}
                              </td>
                            );
                          })}
                          <td
                            className={`py-2 px-1.5 text-center border-r border-[#CBE0D5] font-extrabold ${
                              sr?.isPassed === false || sr?.status === "absent"
                                ? "text-[#BE123C] bg-[#FFF1F2]"
                                : sr?.status === "graded"
                                ? "text-[#0B4F36] bg-[#EAF6F0]/70"
                                : "text-slate-300"
                            }`}
                          >
                            {sr?.status === "absent"
                              ? "অনু"
                              : sr?.status === "graded" && sr.total !== null
                              ? formatNumber(sr.total, useBanglaDigits)
                              : "–"}
                          </td>
                          <td className="py-2 px-1.5 text-center border-r border-[#CBE0D5] text-slate-600 font-semibold">
                            {high !== null && high !== undefined
                              ? formatNumber(high, useBanglaDigits)
                              : ""}
                          </td>
                          <td className="py-2 px-1.5 text-center">
                            {sr?.status === "absent" ? (
                              <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] text-[10px] font-bold">
                                অনুপস্থিত
                              </span>
                            ) : sr?.status === "graded" && sr.isPassed === true ? (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[10px] font-bold">
                                পাস
                              </span>
                            ) : sr?.status === "graded" && sr.isPassed === false ? (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] text-[10px] font-bold">
                                ফেল
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#64748B] text-[10px]">
                                বাকি
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Card Footer Box (always visible below the table) */}
          <section className="bg-white border border-[#BCE3D0] rounded-2xl p-4 shadow-xs space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="bg-[#EAF6F0] border border-[#BCE3D0] rounded-xl p-3">
                <div className="text-[11px] font-semibold text-[#0B4F36]">
                  সর্বমোট প্রাপ্ত নম্বর
                </div>
                <div className="text-lg font-extrabold text-[#0B4F36] mt-0.5">
                  {activeTab === "final"
                    ? studentFinal
                      ? formatNumber(studentFinal.sumOfExamTotals, useBanglaDigits)
                      : "–"
                    : activeExamResult && activeExamResult.enteredSubjectCount > 0
                    ? `${formatNumber(activeExamResult.grandTotal, useBanglaDigits)} / ${formatNumber(
                        activeExamResult.fullMarksTotal,
                        useBanglaDigits
                      )}`
                    : "–"}
                </div>
                {activeTotalPct && (
                  <div className="text-[11px] font-semibold text-[#047857]">
                    শতকরা: {activeTotalPct}
                  </div>
                )}
              </div>

              <div className="bg-[#FCFBF7] border border-[#CBE0D5] rounded-xl p-3">
                <div className="text-[11px] font-semibold text-slate-600">
                  সারা বাৎসরিক গড়
                </div>
                <div className="text-lg font-extrabold text-[#0F6B4A] mt-0.5">
                  {fmtAvg(studentFinal?.finalAverage)}
                </div>
                {classroom.settings.showGradeGpa && studentFinal?.gpa !== null && (
                  <div className="text-[11px] font-semibold text-slate-600">
                    গ্রেড {studentFinal?.grade} (GPA{" "}
                    {formatNumber(studentFinal?.gpa, useBanglaDigits, { decimals: 2 })})
                  </div>
                )}
              </div>

              <div
                className={`rounded-xl p-3 border ${
                  activeFailedNames.length > 0
                    ? "bg-[#FFF1F2] border-[#FECDD3]"
                    : "bg-[#ECFDF5] border-[#A7F3D0]"
                }`}
              >
                <div
                  className={`text-[11px] font-semibold ${
                    activeFailedNames.length > 0 ? "text-[#BE123C]" : "text-[#047857]"
                  }`}
                >
                  মেধাস্থান / ফলাফল
                </div>
                <div
                  className={`text-sm font-extrabold mt-0.5 ${
                    activeFailedNames.length > 0 ? "text-[#BE123C]" : "text-[#047857]"
                  }`}
                >
                  {activeFailedNames.length > 0
                    ? `ফেল (${formatNumber(activeFailedNames.length, useBanglaDigits)} বিষয়: ${activeFailedNames.join(", ")})`
                    : activeTab === "final"
                    ? studentFinal?.meritRank
                      ? formatRankLabel(studentFinal.meritRank, useBanglaDigits)
                      : "পাস"
                    : activeExamResult?.meritRank
                    ? formatRankLabel(activeExamResult.meritRank, useBanglaDigits)
                    : activeExamResult && activeExamResult.enteredSubjectCount > 0
                    ? "পাস"
                    : "নম্বর তোলা বাকি"}
                </div>
              </div>
            </div>

            {/* Attendance & Teacher Remark */}
            <div className="pt-2 border-t border-[#E2E8E4] space-y-3">
              <div className="grid grid-cols-[1fr_110px] gap-2 items-center">
                <label className="text-xs font-semibold text-slate-700">
                  মোট উপস্থিতি ({activeExam?.name})
                  {activeExam?.totalWorkingDays ? (
                    <span className="ml-1.5 text-slate-500 font-normal">
                      / কার্যদিবস {formatNumber(activeExam.totalWorkingDays, useBanglaDigits)} দিন
                    </span>
                  ) : null}
                  {activeExam?.totalWorkingDays && currentMeta.daysPresent !== null ? (
                    <span className="ml-1.5 text-[#0F6B4A] font-bold">
                      (
                      {formatPercent(
                        currentMeta.daysPresent,
                        activeExam.totalWorkingDays,
                        useBanglaDigits
                      )}
                      )
                    </span>
                  ) : null}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={currentMeta.daysPresent !== null ? String(currentMeta.daysPresent) : ""}
                  onChange={(e) => {
                    const val = parseNumericInput(e.target.value);
                    if (val === null) updateMeta({ daysPresent: null });
                    else if (!Number.isNaN(val) && val >= 0) {
                      updateMeta({ daysPresent: Math.round(val) });
                    }
                  }}
                  placeholder="দিন"
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E8E4] text-sm text-center font-semibold focus:outline-none focus:border-[#0F6B4A]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  শ্রেণি শিক্ষকের মন্তব্য
                </label>
                <input
                  type="text"
                  value={currentMeta.teacherRemark ?? ""}
                  onChange={(e) => updateMeta({ teacherRemark: e.target.value })}
                  placeholder="মন্তব্য লিখুন অথবা নিচে থেকে ট্যাপ করে বেছে নিন..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
                />

                {remarkSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {remarkSuggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateMeta({ teacherRemark: s })}
                        className="px-2.5 py-1 rounded-lg bg-[#EAF6F0] hover:bg-[#d8efe3] border border-[#BCE3D0] text-[11px] font-medium text-[#0B4F36] text-left cursor-pointer transition-colors"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Sticky Bottom Transcription Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8E4] safe-bottom no-print shadow-xs">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2 flex items-center gap-2">
          <button
            type="button"
            disabled={!prevStudent}
            onClick={() =>
              prevStudent &&
              router.push(
                `/class/${classroom.id}/results/${prevStudent.id}?tab=${encodeURIComponent(
                  activeTab
                )}`
              )
            }
            className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-[#E2E8E4] text-slate-700 text-xs font-semibold hover:bg-[#F6F8F6] disabled:opacity-30 cursor-pointer"
            aria-label="আগের রোল"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">আগের রোল</span>
          </button>

          <button
            type="button"
            onClick={() => updateMeta({ cardCopied: !currentMeta.cardCopied })}
            className={`flex-1 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              currentMeta.cardCopied
                ? "bg-[#047857] text-white"
                : "bg-[#EAF6F0] border border-[#0F6B4A] text-[#0B4F36] hover:bg-[#d8efe3]"
            }`}
          >
            {currentMeta.cardCopied ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>কার্ডে লেখা শেষ ✓</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>কার্ডে লেখা শেষ</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!nextStudent}
            onClick={() =>
              nextStudent &&
              router.push(
                `/class/${classroom.id}/results/${nextStudent.id}?tab=${encodeURIComponent(
                  activeTab
                )}`
              )
            }
            className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold disabled:opacity-30 cursor-pointer transition-colors"
          >
            <span>পরের রোল</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Inline Mark Editor Bottom Sheet */}
      {editingSubject && editingExam && (
        <QuickMarkEditorSheet
          classroomId={classroom.id}
          studentId={student.id}
          studentName={student.name}
          studentRoll={student.roll}
          exam={editingExam}
          subject={editingSubject.subject}
          existingEntry={editingExisting}
          onClose={() => setEditingSubject(null)}
          onSaved={handleMarkSaved}
        />
      )}
    </div>
  );
}
