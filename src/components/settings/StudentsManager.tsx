"use client";

import React, { useMemo, useState } from "react";
import { Camera, ClipboardPaste, Edit2, Plus, Trash2, UserCheck, UserMinus, X } from "lucide-react";
import { formatNumber, parseNumericInput } from "@/lib/format";
import { useDigitMode } from "@/components/DigitModeContext";
import type { ExamData, StudentData } from "@/lib/types";
import { AiRosterImportModal } from "./AiRosterImportModal";

interface StudentsManagerProps {
  classroomId: string;
  exams: ExamData[];
  students: StudentData[];
  onStudentsChange: (students: StudentData[]) => void;
}

export function StudentsManager({
  classroomId,
  exams,
  students,
  onStudentsChange,
}: StudentsManagerProps) {
  const { useBanglaDigits } = useDigitMode();
  const [showAiModal, setShowAiModal] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add student state
  const nextSuggestedRoll = useMemo(() => {
    const max = students.reduce((m, s) => (s.roll > m ? s.roll : m), 0);
    return String(max + 1);
  }, [students]);
  const [newRoll, setNewRoll] = useState(nextSuggestedRoll);
  const [newName, setNewName] = useState("");
  const [newFather, setNewFather] = useState("");
  const [newMother, setNewMother] = useState("");
  const [adding, setAdding] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRoll, setEditRoll] = useState("");
  const [editName, setEditName] = useState("");
  const [editFather, setEditFather] = useState("");
  const [editMother, setEditMother] = useState("");
  const [editStatus, setEditStatus] = useState<"active" | "left">("active");
  const [editLeftAfter, setEditLeftAfter] = useState<string>("");

  const activeCount = students.filter((s) => s.status === "active").length;
  const leftCount = students.length - activeCount;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedRoll = parseNumericInput(newRoll);
    if (parsedRoll === null || Number.isNaN(parsedRoll) || parsedRoll <= 0) {
      setError("সঠিক রোল নম্বর দিন।");
      return;
    }
    if (!newName.trim()) {
      setError("শিক্ষার্থীর নাম দিন।");
      return;
    }

    setAdding(true);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roll: Math.round(parsedRoll),
          name: newName.trim(),
          fatherName: newFather.trim() || null,
          motherName: newMother.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "যোগ করা যায়নি।");
        return;
      }
      const next = [...students, data.student as StudentData].sort((a, b) => a.roll - b.roll);
      onStudentsChange(next);
      setNewRoll(String(Math.round(parsedRoll) + 1));
      setNewName("");
      setNewFather("");
      setNewMother("");
    } catch {
      setError("সার্ভার ত্রুটি।");
    } finally {
      setAdding(false);
    }
  };

  const handleBulkPaste = async () => {
    setError(null);
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsedStudents: Array<{ roll: number; name: string }> = [];
    let autoRoll = students.reduce((m, s) => (s.roll > m ? s.roll : m), 0) + 1;

    for (const line of lines) {
      const parts = line.split(/[,\t|]+/).map((p) => p.trim());
      if (parts.length >= 2) {
        const r = parseNumericInput(parts[0]);
        if (r !== null && !Number.isNaN(r) && r > 0) {
          parsedStudents.push({ roll: Math.round(r), name: parts.slice(1).join(" ") });
          autoRoll = Math.max(autoRoll, Math.round(r) + 1);
          continue;
        }
      }
      // Try "1 Name" format
      const match = line.match(/^([0-9০-৯]+)[\.\)\s-]+(.+)$/);
      if (match) {
        const r = parseNumericInput(match[1]);
        if (r !== null && !Number.isNaN(r) && r > 0) {
          parsedStudents.push({ roll: Math.round(r), name: match[2].trim() });
          autoRoll = Math.max(autoRoll, Math.round(r) + 1);
          continue;
        }
      }
      parsedStudents.push({ roll: autoRoll++, name: line });
    }

    if (parsedStudents.length === 0) {
      setError("পেস্ট করা টেক্সটে কোনো নাম পাওয়া যায়নি।");
      return;
    }

    setPasteBusy(true);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/students/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "upsert_by_roll", students: parsedStudents }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "সেভ করা যায়নি।");
        return;
      }
      onStudentsChange(data.students);
      setPasteText("");
      setShowPasteModal(false);
    } catch {
      setError("সার্ভার ত্রুটি।");
    } finally {
      setPasteBusy(false);
    }
  };

  const startEdit = (st: StudentData) => {
    setEditingId(st.id);
    setEditRoll(String(st.roll));
    setEditName(st.name);
    setEditFather(st.fatherName ?? "");
    setEditMother(st.motherName ?? "");
    setEditStatus(st.status);
    setEditLeftAfter(st.leftAfterExamOrder != null ? String(st.leftAfterExamOrder) : "");
  };

  const saveEdit = async (studentId: string) => {
    const r = parseNumericInput(editRoll);
    if (r === null || Number.isNaN(r) || r <= 0 || !editName.trim()) {
      setError("সঠিক রোল ও নাম দিন।");
      return;
    }
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roll: Math.round(r),
          name: editName.trim(),
          fatherName: editFather.trim() || null,
          motherName: editMother.trim() || null,
          status: editStatus,
          leftAfterExamOrder:
            editStatus === "left" && editLeftAfter !== "" ? Number(editLeftAfter) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "আপডেট করা যায়নি।");
        return;
      }
      onStudentsChange(
        students
          .map((s) => (s.id === studentId ? (data.student as StudentData) : s))
          .sort((a, b) => a.roll - b.roll)
      );
      setEditingId(null);
    } catch {
      setError("আপডেট ব্যর্থ হয়েছে।");
    }
  };

  const handleDelete = async (st: StudentData) => {
    if (!window.confirm(`${st.name} (রোল ${st.roll})-কে তালিকা থেকে স্থায়ীভাবে মুছে ফেলতে চান? মাঝপথে চলে গেলে "চলে গেছে" হিসেবে মার্ক করা ভালো।`)) {
      return;
    }
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/students/${st.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        onStudentsChange(students.filter((s) => s.id !== st.id));
      }
    } catch {
      setError("মুছে ফেলা যায়নি।");
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Import Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setShowAiModal(true)}
          className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0F6B4A] text-white text-sm font-semibold hover:bg-[#0B5339] shadow-xs cursor-pointer transition-colors"
        >
          <Camera className="w-4 h-4 shrink-0" />
          <span>ছবি থেকে তুলুন (AI)</span>
        </button>
        <button
          type="button"
          onClick={() => setShowPasteModal(true)}
          className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white border border-[#E2E8E4] text-[#0B4F36] text-sm font-semibold hover:bg-[#EAF6F0] hover:border-[#BCE3D0] cursor-pointer transition-colors"
        >
          <ClipboardPaste className="w-4 h-4 shrink-0" />
          <span>একসাথে পেস্ট করুন</span>
        </button>
      </div>

      {/* Add Single Student */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 space-y-2.5"
      >
        <div className="text-xs font-semibold text-slate-700">নতুন শিক্ষার্থী যোগ করুন</div>
        <div className="grid grid-cols-[72px_1fr] gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={newRoll}
            onChange={(e) => setNewRoll(e.target.value)}
            placeholder="রোল"
            className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="শিক্ষার্থীর নাম"
            className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={newFather}
            onChange={(e) => setNewFather(e.target.value)}
            placeholder="পিতার নাম (ঐচ্ছিক)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-xs"
          />
          <input
            type="text"
            value={newMother}
            onChange={(e) => setNewMother(e.target.value)}
            placeholder="মাতার নাম (ঐচ্ছিক)"
            className="px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={adding}
          className="w-full py-2 rounded-xl border border-[#0F6B4A] bg-[#EAF6F0] text-[#0B4F36] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#d8efe3] cursor-pointer disabled:opacity-50 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{adding ? "যোগ হচ্ছে..." : "তালিকায় যোগ করুন"}</span>
        </button>
      </form>

      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          {error}
        </div>
      )}

      {/* Summary & List */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 bg-[#F9FAFB] border-b border-[#E5E7EB] flex items-center justify-between text-xs">
          <span className="font-semibold text-[#111827]">
            মোট সক্রিয়: {formatNumber(activeCount, useBanglaDigits)} জন
          </span>
          {leftCount > 0 && (
            <span className="text-slate-500">
              চলে গেছে: {formatNumber(leftCount, useBanglaDigits)} জন
            </span>
          )}
        </div>

        {students.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            এখনো কোনো শিক্ষার্থী যোগ করা হয়নি।
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {students.map((st) => {
              const isEditing = editingId === st.id;
              return (
                <div
                  key={st.id}
                  className={`p-3 ${st.status === "left" ? "bg-slate-50" : "bg-white"}`}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-[72px_1fr] gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editRoll}
                          onChange={(e) => setEditRoll(e.target.value)}
                          className="px-2 py-1.5 rounded border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="px-2 py-1.5 rounded border border-[#E5E7EB] text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editFather}
                          onChange={(e) => setEditFather(e.target.value)}
                          placeholder="পিতার নাম"
                          className="px-2 py-1.5 rounded border border-[#E5E7EB] text-xs"
                        />
                        <input
                          type="text"
                          value={editMother}
                          onChange={(e) => setEditMother(e.target.value)}
                          placeholder="মাতার নাম"
                          className="px-2 py-1.5 rounded border border-[#E5E7EB] text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(e.target.value === "left" ? "left" : "active")
                          }
                          className="px-2 py-1.5 rounded border border-[#E5E7EB] bg-white"
                        >
                          <option value="active">সক্রিয়</option>
                          <option value="left">চলে গেছে (Left)</option>
                        </select>
                        {editStatus === "left" && (
                          <select
                            value={editLeftAfter}
                            onChange={(e) => setEditLeftAfter(e.target.value)}
                            className="px-2 py-1.5 rounded border border-[#E5E7EB] bg-white"
                          >
                            <option value="">কোন পরীক্ষার পরে?</option>
                            <option value="0">১ম পরীক্ষার আগেই</option>
                            {exams.map((ex) => (
                              <option key={ex.id} value={String(ex.order)}>
                                {ex.name} এর পরে
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs text-slate-700 cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(st.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-xs font-semibold cursor-pointer"
                        >
                          সেভ করুন
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-slate-100 border border-[#E5E7EB] flex items-center justify-center text-xs font-bold text-[#111827] shrink-0">
                          {formatNumber(st.roll, useBanglaDigits)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-sm font-medium truncate ${
                                st.status === "left"
                                  ? "text-slate-500 line-through"
                                  : "text-[#111827]"
                              }`}
                            >
                              {st.name}
                            </span>
                            {st.status === "left" && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-medium">
                                চলে গেছে
                              </span>
                            )}
                          </div>
                          {(st.fatherName || st.motherName) && (
                            <p className="text-[11px] text-slate-500 truncate">
                              {[st.fatherName, st.motherName].filter(Boolean).join(" • ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(st)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                          title="সম্পাদনা"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            startEdit(st);
                            setEditStatus(st.status === "active" ? "left" : "active");
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title={st.status === "active" ? "চলে গেছে মার্ক করুন" : "সক্রিয় করুন"}
                        >
                          {st.status === "active" ? (
                            <UserMinus className="w-4 h-4" />
                          ) : (
                            <UserCheck className="w-4 h-4 text-green-700" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(st)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          title="মুছুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAiModal && (
        <AiRosterImportModal
          classroomId={classroomId}
          onClose={() => setShowAiModal(false)}
          onSaved={onStudentsChange}
        />
      )}

      {showPasteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111827]">একসাথে শিক্ষার্থী পেস্ট করুন</h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              প্রতি লাইনে একটি নাম লিখুন। যেমন: <code>১, তানভীর আহমেদ</code> অথবা শুধু নাম।
            </p>
            <textarea
              rows={8}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"1, তানভীর আহমেদ\n2, সাদিয়া ইসলাম\n3, রাফি হাসান"}
              className="w-full p-2.5 rounded-lg border border-[#E5E7EB] text-sm focus:outline-none focus:border-slate-800"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="flex-1 py-2.5 rounded-lg border border-[#E5E7EB] text-sm text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={pasteBusy}
                onClick={handleBulkPaste}
                className="flex-1 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {pasteBusy ? "সেভ হচ্ছে..." : "তালিকা সেভ করুন"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
