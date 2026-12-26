"use client";

import React from "react";
import { formatNumber, formatPercent, toBanglaDigits } from "@/lib/format";
import type {
  ClassroomData,
  ExamData,
  FinalCalculationOutput,
  StudentData,
  StudentExamMetaData,
  SubjectData,
} from "@/lib/types";

interface LandscapeResultCardProps {
  classroom: ClassroomData;
  student: StudentData;
  exams: ExamData[];
  subjects: SubjectData[];
  finalResults: FinalCalculationOutput;
  studentMetas: StudentExamMetaData[];
  useBanglaDigits: boolean;
  hideEmptyRows: boolean;
}

export function LandscapeResultCard({
  classroom,
  student,
  exams,
  subjects,
  finalResults,
  studentMetas,
  useBanglaDigits,
  hideEmptyRows,
}: LandscapeResultCardProps) {
  const cardExams = exams.slice(0, 3);
  const showGrade = classroom.settings.showGradeGpa;
  const studentFinal = finalResults.studentResultMap[student.id];

  const decimals =
    classroom.settings.roundingMode === "decimal_2"
      ? 2
      : classroom.settings.roundingMode === "decimal_1"
      ? 1
      : 0;

  const getMeta = (examId: string) =>
    studentMetas.find((m) => m.examId === examId && m.studentId === student.id);

  const visibleSubjects = hideEmptyRows
    ? subjects.filter((s) => finalResults.finalActiveSubjectIds.includes(s.id))
    : subjects;

  const fmt = (val: number | null | undefined, isAvg = false) => {
    if (val === null || val === undefined) return "";
    if (isAvg) {
      return formatNumber(val, useBanglaDigits, { decimals, trimTrailingZeros: true });
    }
    return formatNumber(val, useBanglaDigits);
  };

  const examSubCols = showGrade ? 7 : 5;
  const yearLabel = useBanglaDigits
    ? toBanglaDigits(classroom.academicYear)
    : classroom.academicYear;

  return (
    <div className="print-card-wrapper bg-[#FCFBF7] border border-[#B8CEC3] rounded-2xl p-3.5 shadow-xs overflow-x-auto">
      {/* Authentic Card Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 mb-2.5 border-b-2 border-[#0F6B4A] text-xs">
        <div className="flex items-center flex-wrap gap-x-4 gap-y-1">
          <span className="font-extrabold text-sm text-[#0B4F36]">{student.name}</span>
          <span className="px-2 py-0.5 rounded bg-[#EAF6F0] border border-[#BCE3D0] text-[#0B4F36] font-bold">
            রোল: {formatNumber(student.roll, useBanglaDigits)}
          </span>
          {(student.fatherName || student.motherName) && (
            <span className="text-slate-600">
              {student.fatherName ? `পিতা: ${student.fatherName}` : ""}
              {student.fatherName && student.motherName ? " • " : ""}
              {student.motherName ? `মাতা: ${student.motherName}` : ""}
            </span>
          )}
        </div>
        <div className="text-[#0B4F36] font-semibold">
          শ্রেণি: {classroom.name} - {classroom.section}
          {classroom.groupName ? ` (${classroom.groupName})` : ""} • শিক্ষাবর্ষ {yearLabel}
        </div>
      </div>

      <table className="w-full border-collapse text-[11px] leading-tight min-w-[940px]">
        <thead>
          <tr>
            <th
              rowSpan={2}
              className="border border-[#0F6B4A]/60 bg-[#0F6B4A] text-white px-2 py-2 text-left font-bold min-w-[160px]"
            >
              বিষয়
            </th>
            {cardExams.map((ex) => (
              <th
                key={ex.id}
                colSpan={examSubCols}
                className="border border-[#0F6B4A]/60 bg-[#0F6B4A] text-white px-1.5 py-1.5 text-center font-bold"
              >
                {ex.name}
              </th>
            ))}
            <th
              colSpan={2}
              className="border border-[#0F6B4A]/60 bg-[#0B5339] text-white px-1.5 py-1.5 text-center font-bold"
            >
              সারা বাৎসরিক ফলাফল (গড়)
            </th>
          </tr>
          <tr className="text-[10px]">
            {cardExams.map((ex) => (
              <React.Fragment key={`${ex.id}_sub`}>
                <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-10">
                  {ex.evalLabel}
                </th>
                <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-9">
                  সৃজন
                </th>
                <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-8">
                  বহুঃ
                </th>
                <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-8">
                  ব্যবঃ
                </th>
                <th className="border border-[#B8CEC3] bg-[#D4ECE0] text-[#0B4F36] px-1 py-1 font-bold w-10">
                  মোট
                </th>
                {showGrade && (
                  <>
                    <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-8">
                      গ্রেড
                    </th>
                    <th className="border border-[#B8CEC3] bg-[#E6F4EC] text-[#0B4F36] px-1 py-1 font-semibold w-8">
                      GPA
                    </th>
                  </>
                )}
              </React.Fragment>
            ))}
            <th className="border border-[#B8CEC3] bg-[#D4ECE0] text-[#0B4F36] px-1 py-1 font-bold w-14">
              {formatNumber(cardExams.length, useBanglaDigits)} পরীক্ষার গড়
            </th>
            <th className="border border-[#B8CEC3] bg-[#D4ECE0] text-[#0B4F36] px-1 py-1 font-bold w-16">
              ফলাফল
            </th>
          </tr>
        </thead>

        <tbody>
          {visibleSubjects.map((subject, rIdx) => {
            const fSub = studentFinal?.subjectResults[subject.id];
            return (
              <tr
                key={subject.id}
                className={rIdx % 2 === 0 ? "bg-[#FCFBF7]" : "bg-[#F5F9F6]"}
              >
                <td className="border border-[#B8CEC3] px-2 py-1.5 font-medium text-[#111827]">
                  <span className="text-[#0F6B4A] font-semibold mr-1">
                    {formatNumber(subject.displayOrder, useBanglaDigits)}.
                  </span>
                  {subject.name}
                </td>
                {cardExams.map((ex) => {
                  const exRes = finalResults.examCalculations[ex.id]?.studentResultMap[student.id];
                  const sr = exRes?.subjectResults[subject.id];
                  const isAbsent = sr?.status === "absent";
                  const isGraded = sr?.status === "graded";
                  const evalVal = sr?.scores?.eval;
                  const cqVal = sr?.scores?.cq;
                  const mcqVal = sr?.scores?.mcq;
                  const pracVal = sr?.scores?.prac;

                  return (
                    <React.Fragment key={`${ex.id}_${subject.id}`}>
                      <td className="border border-[#B8CEC3] px-1 py-1 text-center text-slate-700">
                        {isGraded ? fmt(evalVal as number) : ""}
                      </td>
                      <td className="border border-[#B8CEC3] px-1 py-1 text-center text-slate-700">
                        {isGraded ? fmt(cqVal as number) : ""}
                      </td>
                      <td className="border border-[#B8CEC3] px-1 py-1 text-center text-slate-700">
                        {isGraded ? fmt(mcqVal as number) : ""}
                      </td>
                      <td className="border border-[#B8CEC3] px-1 py-1 text-center text-slate-700">
                        {isGraded ? fmt(pracVal as number) : ""}
                      </td>
                      <td
                        className={`border border-[#B8CEC3] px-1 py-1 text-center font-bold ${
                          sr?.isPassed === false
                            ? "text-[#BE123C] bg-[#FFF1F2]"
                            : "text-[#0B4F36] bg-[#EAF6F0]/50"
                        }`}
                      >
                        {isAbsent ? "অনু" : isGraded ? fmt(sr.total) : ""}
                      </td>
                      {showGrade && (
                        <>
                          <td className="border border-[#B8CEC3] px-1 py-1 text-center">
                            {isGraded || isAbsent ? sr?.grade ?? "" : ""}
                          </td>
                          <td className="border border-[#B8CEC3] px-1 py-1 text-center">
                            {isGraded || isAbsent
                              ? sr?.gpa !== null && sr?.gpa !== undefined
                                ? formatNumber(sr.gpa, useBanglaDigits, { decimals: 1 })
                                : ""
                              : ""}
                          </td>
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
                <td
                  className={`border border-[#B8CEC3] px-1 py-1 text-center font-bold ${
                    fSub?.isPassed === false
                      ? "text-[#BE123C] bg-[#FFF1F2]"
                      : "text-[#0B4F36] bg-[#EAF6F0]/60"
                  }`}
                >
                  {fSub?.subjectAverage !== null && fSub?.subjectAverage !== undefined
                    ? fmt(fSub.subjectAverage, true)
                    : ""}
                </td>
                <td className="border border-[#B8CEC3] px-1 py-1 text-center text-[10px]">
                  {fSub?.isPassed === true ? (
                    fSub.recoveredByAverage ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] font-semibold">
                        গড়ে পাস
                      </span>
                    ) : (
                      <span className="text-[#047857] font-semibold">পাস</span>
                    )
                  ) : fSub?.isPassed === false ? (
                    <span className="text-[#BE123C] font-bold">ফেল</span>
                  ) : (
                    ""
                  )}
                </td>
              </tr>
            );
          })}

          {/* Grand Total Row */}
          <tr className="bg-[#E6F4EC] font-bold text-[#0B4F36]">
            <td className="border border-[#0F6B4A]/50 px-2 py-2">
              সর্বমোট প্রাপ্ত নম্বর / G.P.A
            </td>
            {cardExams.map((ex) => {
              const exRes = finalResults.examCalculations[ex.id]?.studentResultMap[student.id];
              return (
                <React.Fragment key={`tot_${ex.id}`}>
                  <td colSpan={4} className="border border-[#0F6B4A]/50 px-1 py-1.5" />
                  <td className="border border-[#0F6B4A]/50 px-1 py-1.5 text-center text-xs">
                    {exRes && exRes.enteredSubjectCount > 0 ? fmt(exRes.grandTotal) : ""}
                  </td>
                  {showGrade && (
                    <>
                      <td className="border border-[#0F6B4A]/50 px-1 py-1.5 text-center">
                        {exRes?.grade ?? ""}
                      </td>
                      <td className="border border-[#0F6B4A]/50 px-1 py-1.5 text-center">
                        {exRes?.gpa !== null && exRes?.gpa !== undefined
                          ? formatNumber(exRes.gpa, useBanglaDigits, { decimals: 2 })
                          : ""}
                      </td>
                    </>
                  )}
                </React.Fragment>
              );
            })}
            <td className="border border-[#0F6B4A]/50 px-1 py-1.5 text-center text-xs font-extrabold">
              {studentFinal ? fmt(studentFinal.finalAverage, true) : ""}
            </td>
            <td
              className={`border border-[#0F6B4A]/50 px-1 py-1.5 text-center text-[10px] font-bold ${
                studentFinal && studentFinal.failCount > 0 ? "text-[#BE123C]" : "text-[#047857]"
              }`}
            >
              {studentFinal
                ? studentFinal.failCount === 0
                  ? studentFinal.meritRank
                    ? `মেধা: ${formatNumber(studentFinal.meritRank, useBanglaDigits)}`
                    : "পাস"
                  : `${formatNumber(studentFinal.failCount, useBanglaDigits)} ফেল`
                : ""}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 6-Row Footer mirroring physical card */}
      <div
        className="grid gap-0 mt-2.5 border border-[#0F6B4A]/60 text-[10px] min-w-[940px] bg-white"
        style={{ gridTemplateColumns: `repeat(${cardExams.length}, minmax(0, 1fr))` }}
      >
        {cardExams.map((ex, idx) => {
          const exCalc = finalResults.examCalculations[ex.id];
          const exRes = exCalc?.studentResultMap[student.id];
          const meta = getMeta(ex.id);
          const attRate = formatPercent(meta?.daysPresent, ex.totalWorkingDays, useBanglaDigits);

          return (
            <div
              key={`footer_${ex.id}`}
              className={`${
                idx < cardExams.length - 1 ? "border-r border-[#0F6B4A]/60" : ""
              } divide-y divide-[#B8CEC3]`}
            >
              <div className="grid grid-cols-2">
                <div className="px-2 py-1 border-r border-[#B8CEC3]">
                  মোট শিক্ষার্থী:{" "}
                  <strong>
                    {formatNumber(exCalc?.activeStudentCount ?? 0, useBanglaDigits)} জন
                  </strong>
                </div>
                <div className="px-2 py-1">
                  কার্যদিবস:{" "}
                  <strong>
                    {ex.totalWorkingDays
                      ? `${formatNumber(ex.totalWorkingDays, useBanglaDigits)} দিন`
                      : ""}
                  </strong>
                </div>
              </div>
              <div className="grid grid-cols-2">
                <div className="px-2 py-1 border-r border-[#B8CEC3]">
                  উপস্থিতি:{" "}
                  <strong>
                    {meta?.daysPresent !== null && meta?.daysPresent !== undefined
                      ? `${formatNumber(meta.daysPresent, useBanglaDigits)} দিন`
                      : ""}
                  </strong>
                </div>
                <div className="px-2 py-1">
                  উপস্থিতির হার: <strong>{attRate}</strong>
                </div>
              </div>
              <div className="grid grid-cols-2">
                <div className="px-2 py-1 border-r border-[#B8CEC3]">
                  প্রকাশের তারিখ: <strong>{ex.resultPublishDate ?? ""}</strong>
                </div>
                <div className="px-2 py-1">
                  মেধাস্থান:{" "}
                  <strong>
                    {exRes?.meritRank
                      ? formatNumber(exRes.meritRank, useBanglaDigits)
                      : exRes && exRes.failCount > 0
                      ? `${formatNumber(exRes.failCount, useBanglaDigits)} ফেল`
                      : ""}
                  </strong>
                </div>
              </div>
              <div className="px-2 py-2.5 text-slate-600">অভিভাবকের স্বাক্ষর:</div>
              <div className="px-2 py-1.5 min-h-[34px]">
                <span className="text-slate-600">শিক্ষকের মন্তব্যসহ স্বাক্ষর: </span>
                <span className="text-[#0B4F36] font-semibold">
                  {meta?.teacherRemark ?? ""}
                </span>
              </div>
              <div className="px-2 py-2.5 text-slate-600">প্রধান শিক্ষক:</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
