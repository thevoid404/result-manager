"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ClipboardList, PenLine, Settings } from "lucide-react";
import { toBanglaDigits } from "@/lib/format";
import { DigitModeProvider, useDigitMode } from "./DigitModeContext";

interface ClassShellProps {
  classroomId: string;
  name: string;
  section: string;
  groupName: string | null;
  academicYear: string;
  initialUseBanglaDigits: boolean;
  children: React.ReactNode;
}

function ClassShellInner({
  classroomId,
  name,
  section,
  groupName,
  academicYear,
  children,
}: Omit<ClassShellProps, "initialUseBanglaDigits">) {
  const pathname = usePathname();
  const { useBanglaDigits, toggleDigits } = useDigitMode();

  const isMarks = pathname.startsWith(`/class/${classroomId}/marks`);
  const isResults = pathname.startsWith(`/class/${classroomId}/results`);
  const isSettings = pathname.startsWith(`/class/${classroomId}/settings`);
  const isCardDetail =
    isResults && pathname !== `/class/${classroomId}/results`;

  const yearLabel = useBanglaDigits ? toBanglaDigits(academicYear) : academicYear;

  const navItems = [
    {
      href: `/class/${classroomId}/marks`,
      label: "নম্বর তুলুন",
      active: isMarks,
      Icon: PenLine,
    },
    {
      href: `/class/${classroomId}/results`,
      label: "রেজাল্ট ও কার্ড",
      active: isResults,
      Icon: ClipboardList,
    },
    {
      href: `/class/${classroomId}/settings`,
      label: "সেটিংস",
      active: isSettings,
      Icon: Settings,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8F6] flex flex-col">
      {!isCardDetail && (
        <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8E4] shadow-xs no-print">
          <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href="/"
                className="p-1.5 -ml-1 rounded-lg text-slate-600 hover:bg-[#EAF6F0] hover:text-[#0B4F36] transition-colors shrink-0"
                aria-label="সকল শ্রেণি"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-[#111827] truncate leading-tight">
                  {name} - {section}
                  {groupName ? ` (${groupName})` : ""}
                </h1>
                <p className="text-[11px] text-[#0F6B4A] font-medium leading-tight">
                  শিক্ষাবর্ষ {yearLabel}
                </p>
              </div>
            </div>

            {/* Desktop / Tablet floating pill nav */}
            <nav
              aria-label="প্রধান নেভিগেশন"
              className="hidden md:flex items-center gap-1 bg-[#F1F5F3] p-1 rounded-full border border-[#E2E8E4]"
            >
              {navItems.map(({ href, label, active, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#0F6B4A] text-white shadow-xs"
                      : "text-slate-600 hover:text-[#0B4F36] hover:bg-white/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>

            <button
              type="button"
              onClick={toggleDigits}
              className="px-2.5 py-1 rounded-lg border border-[#E2E8E4] bg-white text-xs font-semibold text-[#0B4F36] hover:bg-[#EAF6F0] hover:border-[#BCE3D0] transition-colors shrink-0 cursor-pointer"
              title="সংখ্যা দেখানোর ভাষা পরিবর্তন করুন"
            >
              {useBanglaDigits ? "১২৩" : "123"}
            </button>
          </div>
        </header>
      )}

      <main className={`flex-1 ${!isCardDetail ? "pb-20 md:pb-8" : ""}`}>
        {children}
      </main>

      {/* Mobile-only bottom navigation */}
      {!isCardDetail && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8E4] safe-bottom no-print">
          <div className="grid grid-cols-3 h-15 px-1">
            {navItems.map(({ href, label, active, Icon }) => (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors rounded-xl my-1 mx-0.5 ${
                  active
                    ? "text-[#0F6B4A] bg-[#EAF6F0]"
                    : "text-slate-500 hover:text-[#0B4F36]"
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "stroke-[2.2]" : "stroke-[1.7]"}`} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

export function ClassShell(props: ClassShellProps) {
  return (
    <DigitModeProvider
      classroomId={props.classroomId}
      initialUseBanglaDigits={props.initialUseBanglaDigits}
    >
      <ClassShellInner
        classroomId={props.classroomId}
        name={props.name}
        section={props.section}
        groupName={props.groupName}
        academicYear={props.academicYear}
      >
        {props.children}
      </ClassShellInner>
    </DigitModeProvider>
  );
}
