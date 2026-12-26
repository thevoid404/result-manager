"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  formatNumber,
  getActiveComponents,
  parseNumericInput,
} from "@/lib/format";
import { isStudentActiveInExam } from "@/lib/result-engine";
import {
  clearOfflineDraft,
  readOfflineDraft,
  saveOfflineDraft,
  type DraftMarkItem,
} from "@/lib/offline-draft";
import { useDigitMode } from "@/components/DigitModeContext";
import type { ClassroomBundle, ScoreMap, SubjectComponent } from "@/lib/types";

interface RowInputState {
  rawScores: Record<string, string>;
  isAbsent: boolean;
}

function normalizeRowForCompare(
  row: RowInputState | undefined,
  components: SubjectComponent[]
): string {
  if (!row) return JSON.stringify({ isAbsent: false, scores: {} });
  if (row.isAbsent) return JSON.stringify({ isAbsent: true, scores: {} });
  const scores: Record<string, string | number | null> = {};
  for (const c of components) {
    const raw = (row.rawScores[c.key] ?? "").trim();
    if (raw === "") {
      scores[c.key] = null;
    } else {
      const parsed = parseNumericInput(raw);
      scores[c.key] = parsed === null || Number.isNaN(parsed) ? `INVALID:${raw}` : parsed;
    }
  }
  return JSON.stringify({ isAbsent: false, scores });
}

export function MarkEntryClient({ initialBundle }: { initialBundle: ClassroomBundle }) {
  const { useBanglaDigits } = useDigitMode();
  const { classroom, exams, subjects, students } = initialBundle;

  const [markEntries, setMarkEntries] = useState(initialBundle.markEntries);
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? "");

  const usedSubjectIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of markEntries) {
      if (m.examId === selectedExamId) {
        set.add(m.subjectId);
      }
    }
    return set;
  }, [markEntries, selectedExamId]);

  const enabledSubjects = useMemo(
    () => subjects.filter((s) => s.isEnabled).sort((a, b) => a.displayOrder - b.displayOrder),
    [subjects]
  );

  const [showAllSubjects, setShowAllSubjects] = useState(usedSubjectIds.size === 0);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    const firstUsed = enabledSubjects.find((s) =>
      initialBundle.markEntries.some(
        (m) => m.examId === (exams[0]?.id ?? "") && m.subjectId === s.id
      )
    );
    return firstUsed?.id ?? enabledSubjects[0]?.id ?? "";
  });

  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? exams[0];
  const selectedSubject =
    subjects.find((s) => s.id === selectedSubjectId) ?? enabledSubjects[0];
  const activeComponents = useMemo(
    () => (selectedSubject ? getActiveComponents(selectedSubject.components) : []),
    [selectedSubject]
  );

  const activeStudents = useMemo(() => {
    if (!selectedExam) return [];
    return [...students]
      .filter((st) => isStudentActiveInExam(st, selectedExam.order))
      .sort((a, b) => a.roll - b.roll);
  }, [students, selectedExam]);

  const displayedSubjects = useMemo(() => {
    if (showAllSubjects || usedSubjectIds.size === 0) return enabledSubjects;
    const used = enabledSubjects.filter((s) => usedSubjectIds.has(s.id));
    if (!used.some((s) => s.id === selectedSubjectId)) {
      const current = enabledSubjects.find((s) => s.id === selectedSubjectId);
      if (current) return [current, ...used];
    }
    return used;
  }, [enabledSubjects, usedSubjectIds, showAllSubjects, selectedSubjectId]);

  const [savedStates, setSavedStates] = useState<Record<string, RowInputState>>({});
  const [rowStates, setRowStates] = useState<Record<string, RowInputState>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Initialize baseline + restore localStorage draft when exam or subject changes
  useEffect(() => {
    if (!selectedExamId || !selectedSubjectId || !selectedSubject) return;

    const baseline: Record<string, RowInputState> = {};
    for (const st of activeStudents) {
      const found = markEntries.find(
        (m) =>
          m.examId === selectedExamId &&
          m.subjectId === selectedSubjectId &&
          m.studentId === st.id
      );
      const rawScores: Record<string, string> = {};
      for (const comp of activeComponents) {
        const val = found?.scores?.[comp.key];
        rawScores[comp.key] =
          typeof val === "number" && Number.isFinite(val) ? String(val) : "";
      }
      baseline[st.id] = {
        rawScores,
        isAbsent: found?.isAbsent ?? false,
      };
    }

    const working: Record<string, RowInputState> = {};
    for (const [k, v] of Object.entries(baseline)) {
      working[k] = { rawScores: { ...v.rawScores }, isAbsent: v.isAbsent };
    }

    const draft = readOfflineDraft(classroom.id, selectedExamId, selectedSubjectId);
    if (draft && draft.entries.length > 0) {
      for (const item of draft.entries) {
        if (!working[item.studentId]) continue;
        const rawScores: Record<string, string> = {};
        for (const comp of activeComponents) {
          const val = item.scores?.[comp.key];
          rawScores[comp.key] =
            typeof val === "number" && Number.isFinite(val) ? String(val) : "";
        }
        working[item.studentId] = {
          rawScores,
          isAbsent: item.isAbsent,
        };
      }
      setRestoredDraft(true);
    } else {
      setRestoredDraft(false);
    }

    setSavedStates(baseline);
    setRowStates(working);
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroom.id, selectedExamId, selectedSubjectId]);

  // Compute dirty students & invalid rows
  const { dirtyStudentIds, invalidStudentIds } = useMemo(() => {
    const dirty = new Set<string>();
    const invalid = new Set<string>();

    for (const st of activeStudents) {
      const cur = rowStates[st.id];
      const base = savedStates[st.id];

      if (
        normalizeRowForCompare(cur, activeComponents) !==
        normalizeRowForCompare(base, activeComponents)
      ) {
        dirty.add(st.id);
      }

      if (cur && !cur.isAbsent) {
        for (const comp of activeComponents) {
          const raw = (cur.rawScores[comp.key] ?? "").trim();
          if (raw === "") continue;
          const parsed = parseNumericInput(raw);
          if (parsed === null || Number.isNaN(parsed) || parsed < 0 || parsed > comp.max) {
            invalid.add(st.id);
            break;
          }
        }
      }
    }

    return { dirtyStudentIds: dirty, invalidStudentIds: invalid };
  }, [activeStudents, activeComponents, rowStates, savedStates]);

  const dirtyCount = dirtyStudentIds.size;
  const hasInvalidDirty = useMemo(() => {
    for (const id of dirtyStudentIds) {
      if (invalidStudentIds.has(id)) return true;
    }
    return false;
  }, [dirtyStudentIds, invalidStudentIds]);

  // Warn on browser tab close / reload when unsaved edits exist
  useEffect(() => {
    if (dirtyCount === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirtyCount]);

  // Mirror dirty edits to localStorage immediately (zero API calls)
  const syncDraftToLocalStorage = (nextStates: Record<string, RowInputState>) => {
    if (!selectedExamId || !selectedSubjectId) return;
    const draftEntries: DraftMarkItem[] = [];

    for (const st of activeStudents) {
      const cur = nextStates[st.id];
      const base = savedStates[st.id];
      if (
        normalizeRowForCompare(cur, activeComponents) ===
        normalizeRowForCompare(base, activeComponents)
      ) {
        continue;
      }
      const scores: ScoreMap = {};
      if (cur && !cur.isAbsent) {
        for (const comp of activeComponents) {
          const parsed = parseNumericInput(cur.rawScores[comp.key] ?? "");
          scores[comp.key] =
            parsed !== null && !Number.isNaN(parsed) && parsed >= 0 && parsed <= comp.max
              ? parsed
              : null;
        }
      }
      draftEntries.push({
        studentId: st.id,
        scores,
        isAbsent: cur?.isAbsent ?? false,
      });
    }

    if (draftEntries.length > 0) {
      saveOfflineDraft({
        classroomId: classroom.id,
        examId: selectedExamId,
        subjectId: selectedSubjectId,
        entries: draftEntries,
        savedAt: new Date().toISOString(),
      });
    } else {
      clearOfflineDraft(classroom.id, selectedExamId, selectedSubjectId);
      setRestoredDraft(false);
    }
  };

  const handleScoreChange = (studentId: string, compKey: string, value: string) => {
    setSaveError(null);
    setRowStates((prev) => {
      const current = prev[studentId] ?? { rawScores: {}, isAbsent: false };
      const next = {
        ...prev,
        [studentId]: {
          ...current,
          isAbsent: false,
          rawScores: {
            ...current.rawScores,
            [compKey]: value,
          },
        },
      };
      syncDraftToLocalStorage(next);
      return next;
    });
  };

  const handleToggleAbsent = (studentId: string) => {
    setSaveError(null);
    setRowStates((prev) => {
      const current = prev[studentId] ?? { rawScores: {}, isAbsent: false };
      const nextAbsent = !current.isAbsent;
      const next = {
        ...prev,
        [studentId]: {
          rawScores: nextAbsent
            ? Object.fromEntries(activeComponents.map((c) => [c.key, ""]))
            : current.rawScores,
          isAbsent: nextAbsent,
        },
      };
      syncDraftToLocalStorage(next);
      return next;
    });
  };

  const handleDiscard = () => {
    if (
      dirtyCount > 0 &&
      !window.confirm("সব অসংরক্ষিত পরিবর্তন বাতিল করতে চান?")
    ) {
      return;
    }
    const copy: Record<string, RowInputState> = {};
    for (const [k, v] of Object.entries(savedStates)) {
      copy[k] = { rawScores: { ...v.rawScores }, isAbsent: v.isAbsent };
    }
    setRowStates(copy);
    clearOfflineDraft(classroom.id, selectedExamId, selectedSubjectId);
    setRestoredDraft(false);
    setSaveError(null);
  };

  const handleBulkSave = async () => {
    if (dirtyCount === 0 || hasInvalidDirty || !selectedExamId || !selectedSubjectId) {
      return;
    }

    const entries: DraftMarkItem[] = [];
    for (const studentId of dirtyStudentIds) {
      const row = rowStates[studentId];
      if (!row) continue;
      const scores: ScoreMap = {};
      if (!row.isAbsent) {
        for (const comp of activeComponents) {
          const parsed = parseNumericInput(row.rawScores[comp.key] ?? "");
          if (parsed === null) {
            scores[comp.key] = null;
          } else if (Number.isNaN(parsed) || parsed < 0 || parsed > comp.max) {
            setSaveError("লাল রঙের ঘরে সঠিক সীমার মধ্যে নম্বর দিন।");
            return;
          } else {
            scores[comp.key] = parsed;
          }
        }
      }
      entries.push({ studentId, scores, isAbsent: row.isAbsent });
    }

    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/classrooms/${classroom.id}/marks/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: selectedExamId,
          subjectId: selectedSubjectId,
          entries,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "সেভ করা যায়নি। ড্রাফট নিরাপদে রাখা আছে।");
        return;
      }

      // Update local markEntries cache
      setMarkEntries((prev) => {
        const map = new Map(
          prev.map((m) => [`${m.examId}::${m.studentId}::${m.subjectId}`, m])
        );
        for (const item of entries) {
          const key = `${selectedExamId}::${item.studentId}::${selectedSubjectId}`;
          const hasScore = Object.values(item.scores).some(
            (v) => typeof v === "number" && Number.isFinite(v)
          );
          if (!item.isAbsent && !hasScore) {
            map.delete(key);
          } else {
            map.set(key, {
              examId: selectedExamId,
              studentId: item.studentId,
              subjectId: selectedSubjectId,
              scores: item.scores,
              isAbsent: item.isAbsent,
            });
          }
        }
        return Array.from(map.values());
      });

      // Sync baseline to match saved rows
      const nextSaved: Record<string, RowInputState> = {};
      for (const [k, v] of Object.entries(rowStates)) {
        nextSaved[k] = { rawScores: { ...v.rawScores }, isAbsent: v.isAbsent };
      }
      setSavedStates(nextSaved);
      clearOfflineDraft(classroom.id, selectedExamId, selectedSubjectId);
      setRestoredDraft(false);

      setToast("সফলভাবে সেভ হয়েছে");
      setTimeout(() => setToast(null), 2600);
    } catch {
      setSaveError("নেটওয়ার্ক সমস্যা। পরিবর্তনগুলো ড্রাফট হিসেবে সংরক্ষিত আছে।");
    } finally {
      setSaving(false);
    }
  };

  const confirmAndSwitchExam = (nextExamId: string) => {
    if (nextExamId === selectedExamId) return;
    if (
      dirtyCount > 0 &&
      !window.confirm(
        `${formatNumber(dirtyCount, useBanglaDigits)}টি পরিবর্তন এখনো সেভ করা হয়নি। পরীক্ষা পরিবর্তন করতে চান?`
      )
    ) {
      return;
    }
    setSelectedExamId(nextExamId);
  };

  const confirmAndSwitchSubject = (nextSubjectId: string) => {
    if (nextSubjectId === selectedSubjectId) return;
    if (
      dirtyCount > 0 &&
      !window.confirm(
        `${formatNumber(dirtyCount, useBanglaDigits)}টি পরিবর্তন এখনো সেভ করা হয়নি। বিষয় পরিবর্তন করতে চান?`
      )
    ) {
      return;
    }
    setSelectedSubjectId(nextSubjectId);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    studentIdx: number,
    compIdx: number
  ) => {
    if (e.key !== "Enter") return;
    e.preventDefault();

    if (compIdx + 1 < activeComponents.length) {
      const st = activeStudents[studentIdx];
      const nextComp = activeComponents[compIdx + 1];
      const target = inputRefs.current.get(`${st.id}::${nextComp.key}`);
      if (target && !target.disabled) {
        target.focus();
        target.select();
        return;
      }
    }

    for (let i = studentIdx + 1; i < activeStudents.length; i++) {
      const nextStudent = activeStudents[i];
      if (rowStates[nextStudent.id]?.isAbsent) continue;
      const firstComp = activeComponents[0];
      if (!firstComp) break;
      const target = inputRefs.current.get(`${nextStudent.id}::${firstComp.key}`);
      if (target && !target.disabled) {
        target.focus();
        target.select();
        return;
      }
    }
  };

  const scrollToStudent = (studentId: string) => {
    const rowEl = rowRefs.current.get(studentId);
    rowEl?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedStudentId(studentId);
    setTimeout(() => setHighlightedStudentId(null), 1600);
    const firstComp = activeComponents[0];
    if (firstComp) {
      setTimeout(() => {
        const input = inputRefs.current.get(`${studentId}::${firstComp.key}`);
        input?.focus();
        input?.select();
      }, 260);
    }
  };

  const progress = useMemo(() => {
    let entered = 0;
    const missing: Array<{ id: string; roll: number }> = [];

    for (const st of activeStudents) {
      const r = rowStates[st.id];
      if (r?.isAbsent) {
        entered += 1;
        continue;
      }
      const hasAny = activeComponents.some((c) => {
        const val = parseNumericInput(r?.rawScores?.[c.key] ?? "");
        return val !== null && !Number.isNaN(val);
      });
      if (hasAny) {
        entered += 1;
      } else {
        missing.push({ id: st.id, roll: st.roll });
      }
    }
    return {
      entered,
      total: activeStudents.length,
      missing,
    };
  }, [activeStudents, activeComponents, rowStates]);

  if (exams.length === 0) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center text-sm text-slate-500">
        কোনো পরীক্ষা পাওয়া যায়নি। সেটিংস থেকে পরীক্ষা যোগ করুন।
      </div>
    );
  }

  if (activeStudents.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl p-6 text-center">
          <h2 className="text-base font-bold text-[#111827] mb-1">
            এখনো কোনো শিক্ষার্থী যোগ করা হয়নি
          </h2>
          <p className="text-sm text-slate-500 mb-4">
            নম্বর তোলার আগে সেটিংস থেকে শিক্ষার্থী তালিকা যোগ করুন বা হাজিরা খাতার ছবি আপলোড করুন।
          </p>
          <Link
            href={`/class/${classroom.id}/settings`}
            className="inline-flex px-4 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold"
          >
            শিক্ষার্থী যোগ করুন →
          </Link>
        </div>
      </div>
    );
  }

  const pct = progress.total > 0 ? Math.round((progress.entered / progress.total) * 100) : 0;

  return (
    <div className={`max-w-4xl mx-auto px-3 sm:px-4 py-3.5 space-y-3 ${dirtyCount > 0 ? "pb-24" : ""}`}>
      {/* Toast notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#0F6B4A] text-white text-xs font-semibold shadow-md inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Selectors Card */}
      <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              পরীক্ষা
            </label>
            <select
              value={selectedExamId}
              onChange={(e) => confirmAndSwitchExam(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8E4] bg-white text-sm font-semibold text-[#111827] focus:outline-none focus:border-[#0F6B4A]"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-600">বিষয়</label>
              {usedSubjectIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllSubjects((v) => !v)}
                  className="text-[11px] font-semibold text-[#0F6B4A] hover:underline underline-offset-2 cursor-pointer"
                >
                  {showAllSubjects ? "শুধু চালু বিষয়" : "সব ১৫টি বিষয়"}
                </button>
              )}
            </div>
            <select
              value={selectedSubjectId}
              onChange={(e) => confirmAndSwitchSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E2E8E4] bg-white text-sm font-semibold text-[#111827] focus:outline-none focus:border-[#0F6B4A]"
            >
              {displayedSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {formatNumber(sub.displayOrder, useBanglaDigits)}. {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Progress */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#111827]">
              {formatNumber(progress.entered, useBanglaDigits)}/
              {formatNumber(progress.total, useBanglaDigits)} এন্ট্রি হয়েছে
              <span className="ml-1.5 text-[#047857]">
                ({formatNumber(pct, useBanglaDigits)}%)
              </span>
            </span>

            {dirtyCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB]">
                <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                {formatNumber(dirtyCount, useBanglaDigits)}টি পরিবর্তন অসংরক্ষিত
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                সব সেভ করা আছে
              </span>
            )}
          </div>

          <div className="h-2 w-full bg-[#EAF6F0] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0F6B4A] rounded-full transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>

          {progress.missing.length > 0 && (
            <div className="flex items-center flex-wrap gap-1 pt-0.5 text-[11px] text-slate-600">
              <span className="font-medium">বাকি রোল:</span>
              {progress.missing.slice(0, 25).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => scrollToStudent(m.id)}
                  className="px-2 py-0.5 rounded-md bg-[#F1F5F9] hover:bg-[#EAF6F0] hover:text-[#0B4F36] border border-slate-200 hover:border-[#BCE3D0] text-slate-700 font-semibold transition-colors cursor-pointer"
                  title="এই রোলে যান"
                >
                  {formatNumber(m.roll, useBanglaDigits)}
                </button>
              ))}
              {progress.missing.length > 25 && (
                <span className="text-slate-400">
                  +{formatNumber(progress.missing.length - 25, useBanglaDigits)} জন
                </span>
              )}
            </div>
          )}

          {restoredDraft && (
            <p className="text-[11px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
              আগের অসংরক্ষিত ড্রাফট পুনরুদ্ধার করা হয়েছে। নিচের &ldquo;সেভ করুন&rdquo; বাটনে চাপ দিলে ডাটাবেসে সংরক্ষিত হবে।
            </p>
          )}

          {saveError && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-2.5 py-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}
        </div>
      </div>

      {/* Mark Entry Table */}
      <div className="bg-white border border-[#E2E8E4] shadow-xs rounded-2xl overflow-hidden">
        <div className="px-3 py-2.5 bg-[#E6F4EC] border-b border-[#BCE3D0] flex items-center justify-between text-[11px] font-bold text-[#0B4F36]">
          <span>রোল ও শিক্ষার্থী</span>
          <div className="flex items-center gap-1.5">
            {activeComponents.map((comp) => (
              <span key={comp.key} className="w-14 text-center leading-tight">
                {comp.label}
                <span className="block text-[9px] font-medium text-[#0F6B4A]">
                  ({formatNumber(comp.max, useBanglaDigits)})
                </span>
              </span>
            ))}
            <span className="w-11 text-center">মোট</span>
            <span className="w-11 text-center">অনু.</span>
          </div>
        </div>

        <div className="divide-y divide-[#E2E8E4]">
          {activeStudents.map((st, sIdx) => {
            const row = rowStates[st.id] ?? { rawScores: {}, isAbsent: false };
            const isDirty = dirtyStudentIds.has(st.id);
            const isHighlighted = highlightedStudentId === st.id;

            let total = 0;
            let hasScore = false;
            let hasInvalid = false;

            for (const comp of activeComponents) {
              const raw = (row.rawScores[comp.key] ?? "").trim();
              if (raw === "") continue;
              const parsed = parseNumericInput(raw);
              if (parsed === null || Number.isNaN(parsed) || parsed < 0 || parsed > comp.max) {
                hasInvalid = true;
              } else {
                total += parsed;
                hasScore = true;
              }
            }

            const roundedTotal = Math.round((total + 1e-9) * 100) / 100;
            const isFailed =
              selectedSubject &&
              hasScore &&
              !row.isAbsent &&
              roundedTotal < selectedSubject.passMark;

            return (
              <div
                key={st.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(st.id, el);
                  else rowRefs.current.delete(st.id);
                }}
                className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                  isHighlighted
                    ? "bg-[#EAF6F0] ring-2 ring-inset ring-[#0F6B4A]"
                    : isDirty
                    ? "border-l-4 border-l-[#2563EB] bg-blue-50/40"
                    : row.isAbsent
                    ? "bg-[#FFF1F2]/60"
                    : "bg-white hover:bg-[#F6F8F6]"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`w-8 h-8 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 ${
                      isDirty
                        ? "bg-blue-50 border-blue-300 text-[#2563EB]"
                        : "bg-[#F1F5F3] border-[#E2E8E4] text-[#0B4F36]"
                    }`}
                  >
                    {formatNumber(st.roll, useBanglaDigits)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111827] truncate">
                      {st.name}
                    </div>
                    {isDirty && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2563EB]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                        অসংরক্ষিত
                      </span>
                    )}
                    {!isDirty && hasInvalid && (
                      <span className="text-[10px] font-semibold text-[#BE123C]">
                        সীমার বাইরে
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeComponents.map((comp, cIdx) => {
                    const rawVal = row.rawScores[comp.key] ?? "";
                    const parsed = parseNumericInput(rawVal);
                    const invalid =
                      !row.isAbsent &&
                      rawVal.trim() !== "" &&
                      (parsed === null ||
                        Number.isNaN(parsed) ||
                        parsed < 0 ||
                        parsed > comp.max);

                    return (
                      <input
                        key={comp.key}
                        ref={(el) => {
                          if (el) inputRefs.current.set(`${st.id}::${comp.key}`, el);
                          else inputRefs.current.delete(`${st.id}::${comp.key}`);
                        }}
                        type="text"
                        inputMode="decimal"
                        disabled={row.isAbsent}
                        value={rawVal}
                        onChange={(e) => handleScoreChange(st.id, comp.key, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, sIdx, cIdx)}
                        placeholder="–"
                        className={`w-14 h-9 text-center rounded-lg border text-sm font-semibold focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 transition-colors ${
                          invalid
                            ? "border-[#BE123C] bg-[#FFF1F2] text-[#BE123C]"
                            : "border-[#E2E8E4] focus:border-[#0F6B4A] focus:ring-2 focus:ring-[#EAF6F0] bg-white"
                        }`}
                      />
                    );
                  })}

                  <div
                    className={`w-11 text-center text-sm font-bold ${
                      row.isAbsent || isFailed || hasInvalid
                        ? "text-[#BE123C]"
                        : hasScore
                        ? "text-[#047857]"
                        : "text-slate-300"
                    }`}
                  >
                    {row.isAbsent
                      ? "অনু"
                      : hasScore
                      ? formatNumber(roundedTotal, useBanglaDigits)
                      : "–"}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleAbsent(st.id)}
                    className={`w-11 h-9 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      row.isAbsent
                        ? "bg-[#BE123C] text-white border-[#BE123C]"
                        : "bg-white text-slate-600 border-[#E2E8E4] hover:bg-[#FFF1F2] hover:text-[#BE123C] hover:border-[#FECDD3]"
                    }`}
                    title="অনুপস্থিত"
                  >
                    {useBanglaDigits ? "অনু" : "Abs"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Floating Batch Save Bar */}
      {dirtyCount > 0 && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-0 z-40 px-3 no-print pointer-events-none">
          <div className="max-w-4xl mx-auto pointer-events-auto bg-white border border-[#BCE3D0] shadow-lg rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0 animate-pulse" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[#111827] truncate">
                  {formatNumber(dirtyCount, useBanglaDigits)}টি পরিবর্তন সেভ বাকি
                </div>
                {hasInvalidDirty && (
                  <div className="text-[10px] font-semibold text-[#BE123C]">
                    আগে লাল রঙের নম্বর ঠিক করুন
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={handleDiscard}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#E2E8E4] bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>বাতিল</span>
              </button>

              <button
                type="button"
                disabled={saving || hasInvalidDirty}
                onClick={handleBulkSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? "সেভ হচ্ছে..." : "সেভ করুন"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
