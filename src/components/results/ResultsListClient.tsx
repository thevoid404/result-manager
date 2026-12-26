"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Search,
} from "lucide-react";
import { formatNumber, getShortExamLabel, toEnglishDigits } from "@/lib/format";
import { calculateFinalResults } from "@/lib/result-engine";
import { useDigitMode } from "@/components/DigitModeContext";
import type { ClassroomBundle } from "@/lib/types";

type FilterMode = "all" | "pass" | "fail_1" | "fail_2" | "fail_all" | "custom";

interface DisplayStudentRow {
  studentId: string;
  roll: number;
  name: string;
  score: number;
  fullMarksTotal: number;
  failCount: number;
  failedSubjectNames: string[];
  meritRank: number | null;
  gpa: number | null;
  grade: string | null;
  recoveredCount: number;
  examBreakdowns: Array<{ label: string; total: number | null }>;
}

function formatRankOrdinal(rank: number, useBanglaDigits: boolean): string {
  if (!useBanglaDigits) return `${rank}`;
  const num = formatNumber(rank, true);
  if (rank === 1) return `${num}ম`;
  if (rank === 2) return `${num}য়`;
  if (rank === 3) return `${num}য়`;
  return num;
}

export function ResultsListClient({ initialBundle }: { initialBundle: ClassroomBundle }) {
  const { useBanglaDigits } = useDigitMode();
  const { classroom, exams, subjects, students, markEntries, studentMetas } = initialBundle;

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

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

  const [selectedView, setSelectedView] = useState<string>(() => {
    if (finalResults.includedExamIds.length >= 2) return "final";
    const lastIncluded = finalResults.includedExamIds[finalResults.includedExamIds.length - 1];
    return lastIncluded ?? exams[0]?.id ?? "final";
  });

  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [maxFailCutoff, setMaxFailCutoff] = useState<number>(1);
  const [query, setQuery] = useState("");
  const [showUnmarked, setShowUnmarked] = useState(true);

  const copiedExamId =
    selectedView === "final"
      ? exams[exams.length - 1]?.id ?? ""
      : selectedView;

  const copiedSet = useMemo(() => {
    const set = new Set<string>();
    for (const meta of studentMetas) {
      if (meta.examId === copiedExamId && meta.cardCopied) {
        set.add(meta.studentId);
      }
    }
    return set;
  }, [studentMetas, copiedExamId]);

  const includedExamObjects = useMemo(
    () =>
      exams.filter((e) => finalResults.includedExamIds.includes(e.id)),
    [exams, finalResults.includedExamIds]
  );

  const activeData = useMemo(() => {
    const mapFailedNames = (ids: string[]) =>
      ids
        .map((id) => subjectMap.get(id)?.name)
        .filter((n): n is string => Boolean(n));

    if (selectedView === "final") {
      const toRow = (s: (typeof finalResults.studentResults)[number]): DisplayStudentRow => ({
        studentId: s.studentId,
        roll: s.roll,
        name: s.name,
        score: s.finalAverage,
        fullMarksTotal: 0,
        failCount: s.failCount,
        failedSubjectNames: mapFailedNames(s.failedSubjectIds),
        meritRank: s.meritRank,
        gpa: s.gpa,
        grade: s.grade,
        recoveredCount: s.recoveredSubjectIds.length,
        examBreakdowns: includedExamObjects.map((ex, idx) => ({
          label: `${formatNumber(idx + 1, useBanglaDigits)}${idx === 0 ? "ম" : idx === 1 ? "য়" : "য়"}`,
          total: s.examGrandTotals[ex.id] ?? null,
        })),
      });

      const rankedIds = new Set(finalResults.rankedStudents.map((s) => s.studentId));
      const bucketIds = new Set(
        finalResults.failBuckets.flatMap((b) => b.students.map((s) => s.studentId))
      );
      const unmarked = finalResults.studentResults
        .filter((s) => !rankedIds.has(s.studentId) && !bucketIds.has(s.studentId))
        .map((s) => ({ studentId: s.studentId, roll: s.roll, name: s.name }));

      return {
        isFinal: true,
        totalStudents: finalResults.activeStudentCount,
        passCount: finalResults.passCount,
        failCount: finalResults.failCount,
        ranked: finalResults.rankedStudents.map(toRow),
        buckets: finalResults.failBuckets.map((b) => ({
          failCount: b.failCount,
          label: b.label,
          students: b.students.map(toRow),
        })),
        unmarked,
      };
    }

    const exCalc = finalResults.examCalculations[selectedView];
    if (!exCalc) {
      return {
        isFinal: false,
        totalStudents: 0,
        passCount: 0,
        failCount: 0,
        ranked: [] as DisplayStudentRow[],
        buckets: [] as Array<{ failCount: number; label: string; students: DisplayStudentRow[] }>,
        unmarked: [] as Array<{ studentId: string; roll: number; name: string }>,
      };
    }

    const toExamRow = (s: (typeof exCalc.studentResults)[number]): DisplayStudentRow => ({
      studentId: s.studentId,
      roll: s.roll,
      name: s.name,
      score: s.grandTotal,
      fullMarksTotal: s.fullMarksTotal,
      failCount: s.failCount,
      failedSubjectNames: mapFailedNames(s.failedSubjectIds),
      meritRank: s.meritRank,
      gpa: s.gpa,
      grade: s.grade,
      recoveredCount: 0,
      examBreakdowns: [],
    });

    const rankedIds = new Set(exCalc.rankedStudents.map((s) => s.studentId));
    const bucketIds = new Set(
      exCalc.failBuckets.flatMap((b) => b.students.map((s) => s.studentId))
    );
    const unmarked = exCalc.studentResults
      .filter((s) => !rankedIds.has(s.studentId) && !bucketIds.has(s.studentId))
      .map((s) => ({ studentId: s.studentId, roll: s.roll, name: s.name }));

    return {
      isFinal: false,
      totalStudents: exCalc.activeStudentCount,
      passCount: exCalc.passCount,
      failCount: exCalc.failCount,
      ranked: exCalc.rankedStudents.map(toExamRow),
      buckets: exCalc.failBuckets.map((b) => ({
        failCount: b.failCount,
        label: b.label,
        students: b.students.map(toExamRow),
      })),
      unmarked,
    };
  }, [selectedView, finalResults, subjectMap, includedExamObjects, useBanglaDigits]);

  const matchesSearch = (roll: number, name: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const normalizedQ = toEnglishDigits(q);
    return name.toLowerCase().includes(q) || String(roll).includes(normalizedQ);
  };

  const matchesFilter = (failCount: number) => {
    switch (filterMode) {
      case "pass":
        return failCount === 0;
      case "fail_1":
        return failCount === 1;
      case "fail_2":
        return failCount === 2;
      case "fail_all":
        return failCount > 0;
      case "custom":
        return failCount <= maxFailCutoff;
      default:
        return true;
    }
  };

  const visibleRanked = activeData.ranked.filter(
    (s) => matchesSearch(s.roll, s.name) && matchesFilter(s.failCount)
  );
  const visibleBuckets = activeData.buckets
    .map((b) => ({
      ...b,
      students: b.students.filter(
        (s) => matchesSearch(s.roll, s.name) && matchesFilter(s.failCount)
      ),
    }))
    .filter((b) => b.students.length > 0);
  const visibleUnmarked = activeData.unmarked.filter((s) =>
    matchesSearch(s.roll, s.name)
  );

  const copiedCount = [
    ...activeData.ranked,
    ...activeData.buckets.flatMap((b) => b.students),
    ...activeData.unmarked,
  ].filter((s) => copiedSet.has(s.studentId)).length;
  const copiedPct =
    activeData.totalStudents > 0
      ? Math.round((copiedCount / activeData.totalStudents) * 100)
      : 0;

  const formatScore = (val: number) => {
    if (activeData.isFinal) {
      const decimals =
        classroom.settings.roundingMode === "decimal_2"
          ? 2
          : classroom.settings.roundingMode === "decimal_1"
          ? 1
          : 0;
      return formatNumber(val, useBanglaDigits, {
        decimals,
        trimTrailingZeros: true,
      });
    }
    return formatNumber(val, useBanglaDigits);
  };

  const filterPills: Array<{ id: FilterMode; label: string }> = [
    { id: "all", label: "সবাই" },
    { id: "pass", label: "পাস" },
    { id: "fail_1", label: "১ বিষয় ফেল" },
    { id: "fail_2", label: "২ বিষয় ফেল" },
    { id: "fail_all", label: "ফেল (সব)" },
  ];

  const cardHref = (studentId: string) =>
    `/class/${classroom.id}/results/${studentId}?tab=${encodeURIComponent(selectedView)}`;

  const renderStudentCard = (st: DisplayStudentRow, isFailBucket = false) => {
    const isCopied = copiedSet.has(st.studentId);
    const isTopThree = !isFailBucket && st.meritRank !== null && st.meritRank <= 3;

    return (
      <Link
        key={st.studentId}
        href={cardHref(st.studentId)}
        className={`flex items-center justify-between gap-3 px-3.5 py-3 transition-colors ${
          isFailBucket ? "hover:bg-[#FFF1F2]/60" : "hover:bg-[#F6F8F6]"
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {isFailBucket ? (
            <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-[10px] font-bold flex flex-col items-center justify-center shrink-0 leading-tight">
              <span className="text-xs font-extrabold">
                {formatNumber(st.failCount, useBanglaDigits)}
              </span>
              <span>ফেল</span>
            </span>
          ) : (
            <span
              className={`w-10 h-10 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 border ${
                isTopThree
                  ? "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]"
                  : "bg-[#0F6B4A] border-[#0F6B4A] text-white"
              }`}
            >
              {st.meritRank ? formatRankOrdinal(st.meritRank, useBanglaDigits) : "–"}
            </span>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-bold text-[#111827] truncate">
                {st.name}
              </span>
              <span className="px-1.5 py-0 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-semibold">
                রোল {formatNumber(st.roll, useBanglaDigits)}
              </span>
              {isCopied && (
                <CheckCircle2
                  className="w-4 h-4 text-[#047857] shrink-0"
                  aria-label="কার্ডে লেখা শেষ"
                />
              )}
            </div>

            {/* Concrete Breakdown Line */}
            <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-600">
              {activeData.isFinal ? (
                st.examBreakdowns.some((b) => b.total !== null) && (
                  <span className="text-slate-600">
                    {st.examBreakdowns
                      .filter((b) => b.total !== null)
                      .map((b) => `${b.label}: ${formatNumber(b.total, useBanglaDigits)}`)
                      .join(" • ")}
                  </span>
                )
              ) : (
                st.fullMarksTotal > 0 && (
                  <span className="text-slate-600">
                    মোট: {formatNumber(st.score, useBanglaDigits)} /{" "}
                    {formatNumber(st.fullMarksTotal, useBanglaDigits)}
                  </span>
                )
              )}

              {st.recoveredCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[10px] font-semibold">
                  গড়ে পাস
                </span>
              )}

              {classroom.settings.showGradeGpa && st.gpa !== null && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#EAF6F0] text-[#0B4F36] border border-[#BCE3D0] text-[10px] font-semibold">
                  {st.grade} ({formatNumber(st.gpa, useBanglaDigits, { decimals: 2 })})
                </span>
              )}
            </div>

            {/* Failed Subject Name Pills */}
            {st.failedSubjectNames.length > 0 && (
              <div className="flex items-center flex-wrap gap-1 pt-0.5">
                {st.failedSubjectNames.slice(0, 3).map((subName) => (
                  <span
                    key={subName}
                    className="px-1.5 py-0.5 rounded-md bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3] text-[10px] font-semibold"
                  >
                    ফেল: {subName}
                  </span>
                ))}
                {st.failedSubjectNames.length > 3 && (
                  <span className="text-[10px] font-semibold text-[#BE123C]">
                    +{formatNumber(st.failedSubjectNames.length - 3, useBanglaDigits)}টি
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right">
            <div
              className={`text-base font-extrabold leading-tight ${
                isFailBucket ? "text-[#BE123C]" : "text-[#0B4F36]"
              }`}
            >
              {formatScore(st.score)}
            </div>
            <div className="text-[10px] font-medium text-slate-400">
              {activeData.isFinal ? "গড় নম্বর" : "মোট নম্বর"}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>
      </Link>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-3.5 space-y-3.5">
      {/* View Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {exams.map((ex, idx) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => setSelectedView(ex.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
              selectedView === ex.id
                ? "bg-[#0F6B4A] text-white border-[#0F6B4A] shadow-xs"
                : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0] hover:text-[#0B4F36]"
            }`}
          >
            {getShortExamLabel(ex.name, idx)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSelectedView("final")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
            selectedView === "final"
              ? "bg-[#0F6B4A] text-white border-[#0F6B4A] shadow-xs"
              : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0] hover:text-[#0B4F36]"
          }`}
        >
          ফাইনাল (গড়)
        </button>
      </div>

      {/* Colorful 4-Card Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl p-3">
          <div className="text-[11px] font-medium text-[#64748B]">মোট শিক্ষার্থী</div>
          <div className="text-xl font-extrabold text-[#111827] mt-0.5">
            {formatNumber(activeData.totalStudents, useBanglaDigits)}
          </div>
        </div>

        <div className="bg-[#ECFDF5] border border-[#A7F3D0] shadow-xs rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#047857]">পাস</div>
          <div className="text-xl font-extrabold text-[#047857] mt-0.5">
            {formatNumber(activeData.passCount, useBanglaDigits)}
          </div>
        </div>

        <div className="bg-[#FFF1F2] border border-[#FECDD3] shadow-xs rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#BE123C]">ফেল</div>
          <div className="text-xl font-extrabold text-[#BE123C] mt-0.5">
            {formatNumber(activeData.failCount, useBanglaDigits)}
          </div>
        </div>

        <div className="bg-white border border-[#BCE3D0] shadow-xs rounded-2xl p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B4F36]">
            <span>কার্ড লেখা শেষ</span>
            <span>{formatNumber(copiedPct, useBanglaDigits)}%</span>
          </div>
          <div className="text-lg font-extrabold text-[#0F6B4A] mt-0.5 leading-tight">
            {formatNumber(copiedCount, useBanglaDigits)}/
            {formatNumber(activeData.totalStudents, useBanglaDigits)}
          </div>
          <div className="h-1.5 w-full bg-[#EAF6F0] rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-[#0F6B4A] rounded-full transition-all"
              style={{ width: `${copiedPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Search & Filter Card */}
      <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="নাম বা রোল খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E2E8E4] text-sm focus:outline-none focus:border-[#0F6B4A]"
            />
          </div>
          <select
            value={filterMode === "custom" ? String(maxFailCutoff) : ""}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "") {
                setFilterMode("all");
              } else {
                setMaxFailCutoff(Number(v));
                setFilterMode("custom");
              }
            }}
            className="px-2.5 py-2 rounded-xl border border-[#E2E8E4] bg-white text-xs font-medium text-slate-700"
            title="সর্বোচ্চ ফেল ফিল্টার"
          >
            <option value="">ফেল সীমা</option>
            <option value="0">০ ফেল</option>
            <option value="1">সর্বোচ্চ ১ ফেল</option>
            <option value="2">সর্বোচ্চ ২ ফেল</option>
            <option value="3">সর্বোচ্চ ৩ ফেল</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {filterPills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterMode(pill.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                filterMode === pill.id
                  ? "bg-[#EAF6F0] text-[#0B4F36] border-[#BCE3D0]"
                  : "bg-[#F6F8F6] text-slate-600 border-[#E2E8E4] hover:border-[#BCE3D0]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ranked Students */}
      {visibleRanked.length > 0 && (
        <div className="space-y-1.5">
          <div className="px-1 text-xs font-bold text-[#0B4F36] flex items-center justify-between">
            <span>মেধাতালিকা</span>
            <span>{formatNumber(visibleRanked.length, useBanglaDigits)} জন</span>
          </div>
          <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl overflow-hidden divide-y divide-[#E2E8E4]">
            {visibleRanked.map((st) => renderStudentCard(st, false))}
          </div>
        </div>
      )}

      {/* Fail Buckets */}
      {visibleBuckets.map((bucket) => (
        <div key={bucket.failCount} className="space-y-1.5">
          <div className="px-1 text-xs font-bold text-[#BE123C] flex items-center justify-between">
            <span>{bucket.label}</span>
            <span>{formatNumber(bucket.students.length, useBanglaDigits)} জন</span>
          </div>
          <div className="bg-white border border-[#FECDD3] shadow-xs rounded-2xl overflow-hidden divide-y divide-[#FECDD3]/70">
            {bucket.students.map((st) => renderStudentCard(st, true))}
          </div>
        </div>
      ))}

      {/* Empty state only when nothing at all matches */}
      {visibleRanked.length === 0 &&
        visibleBuckets.length === 0 &&
        visibleUnmarked.length === 0 && (
          <div className="bg-white border border-[#E2E8E4] rounded-2xl p-8 text-center text-sm text-slate-500">
            এই ফিল্টারে কোনো শিক্ষার্থীর ফলাফল পাওয়া যায়নি।
          </div>
        )}

      {/* Unmarked Students — Never Hide Silently */}
      {visibleUnmarked.length > 0 && (
        <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowUnmarked((v) => !v)}
            className="w-full px-3.5 py-2.5 bg-[#F1F5F9] border-b border-[#E2E8E4] flex items-center justify-between text-xs font-bold text-[#475569] cursor-pointer"
          >
            <span>
              নম্বর তোলা বাকি — {formatNumber(visibleUnmarked.length, useBanglaDigits)} জন
            </span>
            {showUnmarked ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showUnmarked && (
            <div className="divide-y divide-[#E2E8E4]">
              {visibleUnmarked.map((st) => (
                <Link
                  key={st.studentId}
                  href={cardHref(st.studentId)}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#F6F8F6] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#F1F5F9] border border-slate-200 text-[#64748B] text-xs font-bold flex items-center justify-center shrink-0">
                      {formatNumber(st.roll, useBanglaDigits)}
                    </span>
                    <span className="text-sm font-medium text-slate-700 truncate">
                      {st.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#64748B] border border-slate-200 text-[10px] font-semibold">
                      নম্বর নেই
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
