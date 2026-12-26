"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Camera, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { formatNumber, parseNumericInput } from "@/lib/format";
import { useDigitMode } from "@/components/DigitModeContext";
import type { StudentData } from "@/lib/types";

interface DraftRow {
  localId: string;
  roll: string;
  name: string;
  fatherName: string;
  motherName: string;
}

interface AiRosterImportModalProps {
  classroomId: string;
  onClose: () => void;
  onSaved: (students: StudentData[]) => void;
}

export function AiRosterImportModal({
  classroomId,
  onClose,
  onSaved,
}: AiRosterImportModalProps) {
  const { useBanglaDigits } = useDigitMode();
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [saveMode, setSaveMode] = useState<"upsert_by_roll" | "append">("upsert_by_roll");

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;
    setError(null);
    setFiles((prev) => [...prev, ...selected].slice(0, 10));
    const newUrls = selected.slice(0, 10).map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newUrls].slice(0, 10));
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setPreviews((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleExtract = async () => {
    if (files.length === 0) {
      setError("অন্তত একটি ছবি নির্বাচন করুন।");
      return;
    }
    setExtracting(true);
    setError(null);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append("files", f));
      const res = await fetch("/api/ai/extract-roster", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "ছবি থেকে তালিকা বের করা যায়নি।");
        return;
      }

      const extracted = (data.students ?? []) as Array<{
        roll: number;
        name: string;
        fatherName?: string;
        motherName?: string;
      }>;

      if (extracted.length === 0) {
        setError("ছবিতে কোনো শিক্ষার্থীর নাম পাওয়া যায়নি। পরিষ্কার ছবি দিন।");
        return;
      }

      setRows(
        extracted.map((s, idx) => ({
          localId: `ai_${Date.now()}_${idx}`,
          roll: s.roll > 0 ? String(s.roll) : "",
          name: s.name ?? "",
          fatherName: s.fatherName ?? "",
          motherName: s.motherName ?? "",
        }))
      );
    } catch {
      setError("সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।");
    } finally {
      setExtracting(false);
    }
  };

  const analysis = useMemo(() => {
    if (!rows) return { duplicateRolls: new Set<number>(), missingRolls: [] as number[], invalidCount: 0 };
    const counts = new Map<number, number>();
    let invalidCount = 0;
    const validRolls: number[] = [];

    for (const r of rows) {
      const parsed = parseNumericInput(r.roll);
      if (parsed === null || Number.isNaN(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        invalidCount += 1;
        continue;
      }
      counts.set(parsed, (counts.get(parsed) ?? 0) + 1);
      validRolls.push(parsed);
    }

    const duplicateRolls = new Set<number>();
    for (const [roll, count] of counts.entries()) {
      if (count > 1) duplicateRolls.add(roll);
    }

    const missingRolls: number[] = [];
    if (validRolls.length > 0) {
      const minRoll = Math.min(...validRolls);
      const maxRoll = Math.max(...validRolls);
      const present = new Set(validRolls);
      // Show skipped rolls between 1 (or min) and max, capped for readability
      const start = minRoll <= 3 ? 1 : minRoll;
      for (let i = start; i <= maxRoll && missingRolls.length < 40; i++) {
        if (!present.has(i)) missingRolls.push(i);
      }
    }

    return { duplicateRolls, missingRolls, invalidCount };
  }, [rows]);

  const updateRow = (localId: string, field: keyof Omit<DraftRow, "localId">, val: string) => {
    setRows((prev) =>
      prev ? prev.map((r) => (r.localId === localId ? { ...r, [field]: val } : r)) : prev
    );
  };

  const addRow = () => {
    setRows((prev) => {
      const list = prev ?? [];
      const maxRoll = list.reduce((m, r) => {
        const n = parseNumericInput(r.roll);
        return n !== null && !Number.isNaN(n) && n > m ? Math.floor(n) : m;
      }, 0);
      return [
        ...list,
        {
          localId: `manual_${Date.now()}_${Math.random()}`,
          roll: String(maxRoll + 1),
          name: "",
          fatherName: "",
          motherName: "",
        },
      ];
    });
  };

  const deleteRow = (localId: string) => {
    setRows((prev) => (prev ? prev.filter((r) => r.localId !== localId) : prev));
  };

  const handleSave = async () => {
    if (!rows || rows.length === 0) return;
    setError(null);

    const payloadStudents = [];
    for (const r of rows) {
      const roll = parseNumericInput(r.roll);
      if (roll === null || Number.isNaN(roll) || roll <= 0) {
        setError("সব সারিতে সঠিক রোল নম্বর দিন।");
        return;
      }
      if (!r.name.trim()) {
        setError("সব সারিতে শিক্ষার্থীর নাম দিন।");
        return;
      }
      payloadStudents.push({
        roll: Math.round(roll),
        name: r.name.trim(),
        fatherName: r.fatherName.trim() || null,
        motherName: r.motherName.trim() || null,
      });
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/students/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: saveMode,
          students: payloadStudents,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "তালিকা সেভ করা যায়নি।");
        return;
      }
      onSaved(data.students);
      onClose();
    } catch {
      setError("সেভ করতে সমস্যা হয়েছে।");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] flex flex-col">
        <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              ছবি থেকে শিক্ষার্থী তালিকা (AI)
            </h2>
            <p className="text-[11px] text-slate-500">
              হাজিরা খাতা বা অ্যাডমিট কার্ডের ছবি দিন — সেভের আগে যাচাই করে নিন
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!rows ? (
            <>
              <label className="block border border-dashed border-slate-300 rounded-xl p-6 text-center bg-[#F9FAFB] hover:border-slate-500 transition-colors cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFilesChange}
                  className="hidden"
                />
                <div className="w-11 h-11 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center mx-auto mb-2.5">
                  <Camera className="w-5 h-5 text-slate-700" />
                </div>
                <p className="text-sm font-semibold text-[#111827]">
                  ছবি নির্বাচন করুন বা ক্যামেরায় তুলুন
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  এক সাথে সর্বোচ্চ ১০টি JPG/PNG/WEBP ছবি দেওয়া যাবে
                </p>
              </label>

              {previews.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {previews.map((url, idx) => (
                    <div
                      key={url}
                      className="relative aspect-[3/4] rounded-lg overflow-hidden border border-[#E5E7EB] bg-slate-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`পৃষ্ঠা ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-3">
                <div className="text-sm font-semibold text-[#111827]">
                  মোট পাওয়া গেছে:{" "}
                  <span className="text-[#0F172A]">
                    {formatNumber(rows.length, useBanglaDigits)} জন
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRows(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    নতুন ছবি দিন
                  </button>
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#111827] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন সারি যোগ করুন</span>
                  </button>
                </div>
              </div>

              {(analysis.duplicateRolls.size > 0 ||
                analysis.missingRolls.length > 0 ||
                analysis.invalidCount > 0) && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs text-red-800">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>যাচাই সতর্কতা (লাল রঙের সারি ঠিক করুন)</span>
                  </div>
                  {analysis.duplicateRolls.size > 0 && (
                    <p>
                      ডুপ্লিকেট রোল:{" "}
                      {Array.from(analysis.duplicateRolls)
                        .sort((a, b) => a - b)
                        .map((r) => formatNumber(r, useBanglaDigits))
                        .join(", ")}
                    </p>
                  )}
                  {analysis.missingRolls.length > 0 && (
                    <p>
                      বাদ পড়া রোল:{" "}
                      {analysis.missingRolls
                        .map((r) => formatNumber(r, useBanglaDigits))
                        .join(", ")}
                    </p>
                  )}
                  {analysis.invalidCount > 0 && (
                    <p>
                      {formatNumber(analysis.invalidCount, useBanglaDigits)}টি সারিতে সঠিক রোল নেই।
                    </p>
                  )}
                </div>
              )}

              <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[540px]">
                  <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-xs text-slate-600">
                    <tr>
                      <th className="py-2 px-2 text-left w-16">রোল</th>
                      <th className="py-2 px-2 text-left">শিক্ষার্থীর নাম</th>
                      <th className="py-2 px-2 text-left">পিতার নাম</th>
                      <th className="py-2 px-2 text-left">মাতার নাম</th>
                      <th className="py-2 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const numRoll = parseNumericInput(row.roll);
                      const isInvalid =
                        numRoll === null || Number.isNaN(numRoll) || numRoll <= 0;
                      const isDup =
                        !isInvalid && analysis.duplicateRolls.has(Math.round(numRoll));
                      const highlight = isInvalid || isDup;

                      return (
                        <tr
                          key={row.localId}
                          className={`border-b border-[#E5E7EB] last:border-b-0 ${
                            highlight ? "bg-red-50" : "bg-white"
                          }`}
                        >
                          <td className="p-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={row.roll}
                              onChange={(e) => updateRow(row.localId, "roll", e.target.value)}
                              className={`w-full px-2 py-1.5 rounded border text-sm font-medium ${
                                highlight
                                  ? "border-red-500 bg-white text-red-700"
                                  : "border-[#E5E7EB]"
                              }`}
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRow(row.localId, "name", e.target.value)}
                              placeholder="নাম"
                              className="w-full px-2 py-1.5 rounded border border-[#E5E7EB] text-sm"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.fatherName}
                              onChange={(e) =>
                                updateRow(row.localId, "fatherName", e.target.value)
                              }
                              placeholder="ঐচ্ছিক"
                              className="w-full px-2 py-1.5 rounded border border-[#E5E7EB] text-sm"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.motherName}
                              onChange={(e) =>
                                updateRow(row.localId, "motherName", e.target.value)
                              }
                              placeholder="ঐচ্ছিক"
                              className="w-full px-2 py-1.5 rounded border border-[#E5E7EB] text-sm"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => deleteRow(row.localId)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              title="সারি মুছুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="saveMode"
                    checked={saveMode === "upsert_by_roll"}
                    onChange={() => setSaveMode("upsert_by_roll")}
                  />
                  <span>একই রোল থাকলে তথ্য আপডেট করুন</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="saveMode"
                    checked={saveMode === "append"}
                    onChange={() => setSaveMode("append")}
                  />
                  <span>সবগুলো নতুন হিসেবে যোগ করুন</span>
                </label>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#E5E7EB] flex gap-2 shrink-0 bg-white rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-[#E5E7EB] text-sm font-medium text-slate-700 cursor-pointer"
          >
            বাতিল
          </button>
          {!rows ? (
            <button
              type="button"
              disabled={extracting || files.length === 0}
              onClick={handleExtract}
              className="flex-1 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>ছবি পড়া হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>তালিকা বের করুন</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving || rows.length === 0}
              onClick={handleSave}
              className="flex-1 py-2.5 rounded-xl bg-[#0F6B4A] hover:bg-[#0B5339] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>সেভ হচ্ছে...</span>
                </>
              ) : (
                <span>তালিকা সেভ করুন</span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
