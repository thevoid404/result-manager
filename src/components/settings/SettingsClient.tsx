"use client";

import React, { useState } from "react";
import type { ClassroomBundle } from "@/lib/types";
import { StudentsManager } from "./StudentsManager";
import { SubjectsManager } from "./SubjectsManager";
import { ExamsRulesManager } from "./ExamsRulesManager";
import { BackupManager } from "./BackupManager";

type SectionTab = "students" | "subjects" | "rules" | "backup";

export function SettingsClient({ initialBundle }: { initialBundle: ClassroomBundle }) {
  const [bundle, setBundle] = useState<ClassroomBundle>(initialBundle);
  const [activeTab, setActiveTab] = useState<SectionTab>("students");

  const tabs: Array<{ id: SectionTab; label: string }> = [
    { id: "students", label: "শিক্ষার্থী" },
    { id: "subjects", label: "বিষয় ও নম্বর" },
    { id: "rules", label: "পরীক্ষা ও নিয়ম" },
    { id: "backup", label: "ব্যাকআপ" },
  ];

  const classroomLabel = `${bundle.classroom.name} - ${bundle.classroom.section}`;

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-3.5 space-y-3">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === tab.id
                ? "bg-[#0F6B4A] text-white border-[#0F6B4A] shadow-xs"
                : "bg-white text-slate-700 border-[#E2E8E4] hover:border-[#BCE3D0] hover:text-[#0B4F36]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "students" && (
        <StudentsManager
          classroomId={bundle.classroom.id}
          exams={bundle.exams}
          students={bundle.students}
          onStudentsChange={(students) => setBundle((prev) => ({ ...prev, students }))}
        />
      )}

      {activeTab === "subjects" && (
        <SubjectsManager
          classroomId={bundle.classroom.id}
          subjects={bundle.subjects}
          onSubjectsChange={(subjects) => setBundle((prev) => ({ ...prev, subjects }))}
        />
      )}

      {activeTab === "rules" && (
        <ExamsRulesManager
          classroomId={bundle.classroom.id}
          exams={bundle.exams}
          settings={bundle.classroom.settings}
          onExamsChange={(exams) => setBundle((prev) => ({ ...prev, exams }))}
          onSettingsChange={(settings) =>
            setBundle((prev) => ({
              ...prev,
              classroom: { ...prev.classroom, settings },
            }))
          }
        />
      )}

      {activeTab === "backup" && (
        <BackupManager classroomId={bundle.classroom.id} classroomLabel={classroomLabel} />
      )}
    </div>
  );
}
