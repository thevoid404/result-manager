"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react";
import { ALL_COMPONENT_PRESETS } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { useDigitMode } from "@/components/DigitModeContext";
import type { PassRule, SubjectComponent, SubjectData } from "@/lib/types";

interface SubjectsManagerProps {
  classroomId: string;
  subjects: SubjectData[];
  onSubjectsChange: (subjects: SubjectData[]) => void;
}

function getMergedComponents(existing: SubjectComponent[]): SubjectComponent[] {
  const byKey = new Map(existing.map((c) => [c.key, c]));
  return ALL_COMPONENT_PRESETS.map((preset) => {
    const found = byKey.get(preset.key);
    if (found) {
      return {
        ...preset,
        ...found,
        enabled: found.enabled !== false,
      };
    }
    return { ...preset, enabled: false };
  });
}

export function SubjectsManager({
  classroomId,
  subjects,
  onSubjectsChange,
}: SubjectsManagerProps) {
  const { useBanglaDigits } = useDigitMode();
  const [expandedId, setExpandedId] = useState<string | null>(subjects[0]?.id ?? null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 2500);
  };

  const patchSubject = async (
    subjectId: string,
    payload: Partial<{
      isEnabled: boolean;
      fullMarks: number;
      passMark: number;
      passRule: PassRule;
      components: SubjectComponent[];
    }>
  ) => {
    setSavingId(subjectId);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}/subjects`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId, ...payload }),
      });
      const data = await res.json();
      if (res.ok && data.subjects) {
        onSubjectsChange(data.subjects);
        showNotice("সংরক্ষিত হয়েছে");
      }
    } finally {
      setSavingId(null);
    }
  };

  const applyToAll = async (subject: SubjectData) => {
    if (
      !window.confirm(
        `"${subject.name}" বিষয়ের নম্বর বণ্টন ও পাস নিয়ম কি সব ১৫টি বিষয়ে প্রয়োগ করতে চান?`
      )
    ) {
      return;
    }
    setSavingId("all");
    try {
      const enabledComps = subject.components.filter((c) => c.enabled !== false);
      const res = await fetch(`/api/classrooms/${classroomId}/subjects`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applyToAll: true,
          fullMarks: subject.fullMarks,
          passMark: subject.passMark,
          passRule: subject.passRule,
          components: enabledComps,
        }),
      });
      const data = await res.json();
      if (res.ok && data.subjects) {
        onSubjectsChange(data.subjects);
        showNotice("সব ১৫টি বিষয়ে প্রয়োগ করা হয়েছে");
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-3 text-xs text-slate-600 leading-relaxed">
        রেজাল্ট কার্ডে ১৫টি বিষয় সবসময় একই ক্রমে থাকে। যেসব বিষয়ে নম্বর এন্ট্রি করা হয় না, সেগুলো স্বয়ংক্রিয়ভাবে মোট নম্বর ও পাস-ফেল হিসাবের বাইরে থাকে।
      </div>

      {message && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-800 text-xs font-medium">
          <Check className="w-3.5 h-3.5" />
          <span>{message}</span>
        </div>
      )}

      <div className="space-y-2">
        {subjects.map((subject) => {
          const isOpen = expandedId === subject.id;
          const mergedComps = getMergedComponents(subject.components);
          const activeComps = subject.components.filter((c) => c.enabled !== false);

          const saveLocalComponents = (nextMerged: SubjectComponent[]) => {
            const enabledOnly = nextMerged.filter((c) => c.enabled);
            if (enabledOnly.length === 0) return;
            patchSubject(subject.id, { components: enabledOnly });
          };

          return (
            <div
              key={subject.id}
              className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden"
            >
              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : subject.id)}
                  className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center justify-center shrink-0">
                    {formatNumber(subject.displayOrder, useBanglaDigits)}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium truncate ${
                        subject.isEnabled ? "text-[#111827]" : "text-slate-400 line-through"
                      }`}
                    >
                      {subject.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {activeComps
                        .map(
                          (c) =>
                            `${c.label} ${formatNumber(c.max, useBanglaDigits)}`
                        )
                        .join(" + ")}{" "}
                      • পাস {formatNumber(subject.passMark, useBanglaDigits)} (
                      {subject.passRule === "individual" ? "আলাদা পাস" : "মোট পাস"})
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={subject.isEnabled}
                      onChange={(e) =>
                        patchSubject(subject.id, { isEnabled: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:bg-[#0F6B4A] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : subject.id)}
                    className="p-1 text-slate-500 cursor-pointer"
                  >
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-3 pb-3 pt-2 border-t border-[#E5E7EB] bg-[#F9FAFB] space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        পূর্ণমান
                      </label>
                      <input
                        type="number"
                        defaultValue={subject.fullMarks}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v > 0 && v !== subject.fullMarks) {
                            patchSubject(subject.id, { fullMarks: v });
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        মোট পাস নম্বর
                      </label>
                      <input
                        type="number"
                        defaultValue={subject.passMark}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v >= 0 && v !== subject.passMark) {
                            patchSubject(subject.id, { passMark: v });
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        পাস নিয়ম
                      </label>
                      <select
                        value={subject.passRule}
                        onChange={(e) =>
                          patchSubject(subject.id, {
                            passRule:
                              e.target.value === "individual" ? "individual" : "combined",
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs"
                      >
                        <option value="combined">মোট নম্বর</option>
                        <option value="individual">আলাদা পাস</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      নম্বর বিভাজন (অংশ)
                    </div>
                    {mergedComps.map((comp, idx) => (
                      <div
                        key={comp.key}
                        className="grid grid-cols-[1fr_72px_72px] gap-2 items-center bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5"
                      >
                        <label className="flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={comp.enabled !== false}
                            onChange={(e) => {
                              const next = mergedComps.map((c, i) =>
                                i === idx ? { ...c, enabled: e.target.checked } : c
                              );
                              saveLocalComponents(next);
                            }}
                          />
                          <span>{comp.label}</span>
                        </label>
                        <div>
                          <span className="block text-[9px] text-slate-400">সর্বোচ্চ</span>
                          <input
                            type="number"
                            defaultValue={comp.max}
                            disabled={comp.enabled === false}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v >= 0 && v !== comp.max) {
                                const next = mergedComps.map((c, i) =>
                                  i === idx ? { ...c, max: v } : c
                                );
                                saveLocalComponents(next);
                              }
                            }}
                            className="w-full px-1.5 py-1 rounded border border-[#E5E7EB] text-xs disabled:opacity-40"
                          />
                        </div>
                        <div>
                          <span className="block text-[9px] text-slate-400">পাস</span>
                          <input
                            type="number"
                            defaultValue={comp.passMark}
                            disabled={comp.enabled === false}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v >= 0 && v !== comp.passMark) {
                                const next = mergedComps.map((c, i) =>
                                  i === idx ? { ...c, passMark: v } : c
                                );
                                saveLocalComponents(next);
                              }
                            }}
                            className="w-full px-1.5 py-1 rounded border border-[#E5E7EB] text-xs disabled:opacity-40"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={savingId !== null}
                    onClick={() => applyToAll(subject)}
                    className="w-full py-2 rounded-xl border border-[#BCE3D0] bg-[#EAF6F0] text-xs font-semibold text-[#0B4F36] inline-flex items-center justify-center gap-1.5 hover:bg-[#d8efe3] cursor-pointer disabled:opacity-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>এই নম্বর বণ্টন সব বিষয়ে প্রয়োগ করুন</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
