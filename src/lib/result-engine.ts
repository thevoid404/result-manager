import { getActiveComponents, getFailBucketLabel } from "./format";
import type {
  ClassroomSettings,
  ExamCalculationOutput,
  ExamData,
  FailBucket,
  FinalCalculationOutput,
  FinalSubjectResult,
  MarkEntryData,
  RoundingMode,
  ScoreMap,
  StudentData,
  StudentExamResult,
  StudentFinalResult,
  SubjectData,
  SubjectExamResult,
  SubjectMarkStatus,
} from "./types";

const EPSILON = 1e-9;

export function applyRounding(value: number, mode: RoundingMode): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);

  switch (mode) {
    case "decimal_2":
      return sign * (Math.round((abs + EPSILON) * 100) / 100);
    case "decimal_1":
      return sign * (Math.round((abs + EPSILON) * 10) / 10);
    case "round":
      return sign * Math.round(abs + EPSILON);
    case "ceil":
      return Math.ceil(value - EPSILON);
    case "floor":
      return Math.floor(value + EPSILON);
    default:
      return sign * (Math.round((abs + EPSILON) * 100) / 100);
  }
}

export function computeGradeGpa(
  score: number,
  fullMarks: number,
  isPassed: boolean
): { grade: string; gpa: number } {
  if (!isPassed || fullMarks <= 0) {
    return { grade: "F", gpa: 0 };
  }
  const pct = ((score + EPSILON) / fullMarks) * 100;
  if (pct >= 80) return { grade: "A+", gpa: 5.0 };
  if (pct >= 70) return { grade: "A", gpa: 4.0 };
  if (pct >= 60) return { grade: "A-", gpa: 3.5 };
  if (pct >= 50) return { grade: "B", gpa: 3.0 };
  if (pct >= 40) return { grade: "C", gpa: 2.0 };
  if (pct >= 33) return { grade: "D", gpa: 1.0 };
  return { grade: "F", gpa: 0 };
}

export function gpaToGrade(gpa: number, hasFail: boolean): string {
  if (hasFail) return "F";
  if (gpa + EPSILON >= 5.0) return "A+";
  if (gpa + EPSILON >= 4.0) return "A";
  if (gpa + EPSILON >= 3.5) return "A-";
  if (gpa + EPSILON >= 3.0) return "B";
  if (gpa + EPSILON >= 2.0) return "C";
  if (gpa + EPSILON >= 1.0) return "D";
  return "F";
}

export function isStudentActiveInExam(student: StudentData, examOrder: number): boolean {
  if (student.status === "active") return true;
  if (student.leftAfterExamOrder === null || student.leftAfterExamOrder === undefined) {
    return false;
  }
  return student.leftAfterExamOrder >= examOrder;
}

export function isValidNumericScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function hasEntryMark(entry: MarkEntryData | undefined, subject: SubjectData): boolean {
  if (!entry) return false;
  if (entry.isAbsent) return true;
  const activeComponents = getActiveComponents(subject.components);
  if (activeComponents.length === 0) return false;
  return activeComponents.some((comp) => isValidNumericScore(entry.scores?.[comp.key]));
}

export function computeRawComponentSum(scores: ScoreMap, subject: SubjectData): number {
  const activeComponents = getActiveComponents(subject.components);
  let total = 0;
  for (const comp of activeComponents) {
    const val = scores?.[comp.key];
    if (isValidNumericScore(val)) {
      total += val;
    }
  }
  // avoid floating point drift like 0.1 + 0.2 = 0.30000000000000004
  return Math.round((total + EPSILON) * 100) / 100;
}

function getMathEnglishTieScore(
  subjects: SubjectData[],
  getSubjectScore: (subjectId: string) => number | null
): number {
  let sum = 0;
  for (const s of subjects) {
    // Match Math (গণিত, not Higher Math উচ্চতর গণিত) and English 1st/2nd paper
    const isMath = s.name.includes("গণিত") && !s.name.includes("উচ্চতর");
    const isEnglish = s.name.includes("ইংরেজী") || s.name.includes("ইংরেজি");
    if (isMath || isEnglish) {
      const val = getSubjectScore(s.id);
      if (val !== null) sum += val;
    }
  }
  return sum;
}

function compareStudentsForRank<
  T extends { roll: number; score: number; mathEnglishScore: number }
>(a: T, b: T, tieBreaker: ClassroomSettings["tieBreaker"]): number {
  if (Math.abs(b.score - a.score) > EPSILON) {
    return b.score - a.score;
  }
  if (tieBreaker === "math_english_desc") {
    if (Math.abs(b.mathEnglishScore - a.mathEnglishScore) > EPSILON) {
      return b.mathEnglishScore - a.mathEnglishScore;
    }
  }
  return a.roll - b.roll;
}

function buildFailBuckets<
  T extends { failCount: number; roll: number }
>(
  excluded: T[],
  getScore: (item: T) => number,
  useBanglaDigits: boolean
): FailBucket<T>[] {
  const groups = new Map<number, T[]>();
  for (const item of excluded) {
    const fc = item.failCount;
    const arr = groups.get(fc) ?? [];
    arr.push(item);
    groups.set(fc, arr);
  }

  return Array.from(groups.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([failCount, list]) => {
      const sorted = [...list].sort((a, b) => {
        const diff = getScore(b) - getScore(a);
        if (Math.abs(diff) > EPSILON) return diff;
        return a.roll - b.roll;
      });
      return {
        failCount,
        label: getFailBucketLabel(failCount, useBanglaDigits),
        students: sorted,
      };
    });
}

export interface CalculateExamParams {
  exam: ExamData;
  subjects: SubjectData[];
  students: StudentData[];
  markEntries: MarkEntryData[];
  settings: ClassroomSettings;
}

export function calculateExamResults(params: CalculateExamParams): ExamCalculationOutput {
  const { exam, subjects, students, markEntries, settings } = params;

  const sortedSubjects = [...subjects].sort((a, b) => a.displayOrder - b.displayOrder);
  const enabledSubjects = sortedSubjects.filter((s) => s.isEnabled);

  const activeStudents = [...students]
    .filter((st) => isStudentActiveInExam(st, exam.order))
    .sort((a, b) => a.roll - b.roll);

  const activeStudentIds = new Set(activeStudents.map((s) => s.id));

  // Build entry lookup for this exam
  const entryMap = new Map<string, MarkEntryData>();
  for (const entry of markEntries) {
    if (entry.examId === exam.id) {
      entryMap.set(`${entry.studentId}::${entry.subjectId}`, entry);
    }
  }

  // Active Subject Detection: only subjects where at least one active student has a mark entered or is absent
  const activeSubjects = enabledSubjects.filter((subject) =>
    activeStudents.some((st) => {
      const entry = entryMap.get(`${st.id}::${subject.id}`);
      return hasEntryMark(entry, subject);
    })
  );
  const activeSubjectIds = activeSubjects.map((s) => s.id);
  const activeSubjectSet = new Set(activeSubjectIds);

  const subjectHighest: Record<string, number | null> = {};
  for (const subject of sortedSubjects) {
    subjectHighest[subject.id] = null;
  }

  const studentResults: StudentExamResult[] = [];
  const studentResultMap: Record<string, StudentExamResult> = {};

  for (const student of activeStudents) {
    const subjectResults: Record<string, SubjectExamResult> = {};
    let grandTotal = 0;
    let fullMarksTotal = 0;
    let failCount = 0;
    let enteredSubjectCount = 0;
    const missingSubjectIds: string[] = [];
    const failedSubjectIds: string[] = [];
    let gpaSum = 0;
    let gpaSubjectCount = 0;

    for (const subject of sortedSubjects) {
      if (!activeSubjectSet.has(subject.id)) {
        subjectResults[subject.id] = {
          subjectId: subject.id,
          status: "not_entered",
          scores: {},
          total: null,
          isPassed: null,
          failedComponents: [],
          grade: null,
          gpa: null,
        };
        continue;
      }

      const entry = entryMap.get(`${student.id}::${subject.id}`);
      if (!entry || !hasEntryMark(entry, subject)) {
        subjectResults[subject.id] = {
          subjectId: subject.id,
          status: "not_entered",
          scores: {},
          total: null,
          isPassed: null,
          failedComponents: [],
          grade: null,
          gpa: null,
        };
        missingSubjectIds.push(subject.id);
        continue;
      }

      enteredSubjectCount += 1;
      fullMarksTotal += subject.fullMarks;

      if (entry.isAbsent) {
        failCount += 1;
        failedSubjectIds.push(subject.id);
        gpaSubjectCount += 1;
        subjectResults[subject.id] = {
          subjectId: subject.id,
          status: "absent",
          scores: {},
          total: 0,
          isPassed: false,
          failedComponents: [],
          grade: "F",
          gpa: 0,
        };
        continue;
      }

      const total = computeRawComponentSum(entry.scores ?? {}, subject);
      grandTotal += total;

      const activeComponents = getActiveComponents(subject.components);
      const failedComponents: string[] = [];
      let isPassed = total + EPSILON >= subject.passMark;

      if (subject.passRule === "individual") {
        for (const comp of activeComponents) {
          if (comp.passMark > 0) {
            const compScore = isValidNumericScore(entry.scores?.[comp.key])
              ? (entry.scores[comp.key] as number)
              : 0;
            if (compScore + EPSILON < comp.passMark) {
              failedComponents.push(comp.key);
              isPassed = false;
            }
          }
        }
      }

      if (!isPassed) {
        failCount += 1;
        failedSubjectIds.push(subject.id);
      }

      const { grade, gpa } = computeGradeGpa(total, subject.fullMarks, isPassed);
      gpaSum += gpa;
      gpaSubjectCount += 1;

      if (activeStudentIds.has(student.id)) {
        const currentHigh = subjectHighest[subject.id];
        if (currentHigh === null || total > currentHigh) {
          subjectHighest[subject.id] = total;
        }
      }

      subjectResults[subject.id] = {
        subjectId: subject.id,
        status: "graded",
        scores: { ...(entry.scores ?? {}) },
        total,
        isPassed,
        failedComponents,
        grade,
        gpa,
      };
    }

    grandTotal = Math.round((grandTotal + EPSILON) * 100) / 100;

    let overallGpa: number | null = null;
    let overallGrade: string | null = null;
    if (gpaSubjectCount > 0) {
      if (failCount > 0) {
        overallGpa = 0;
        overallGrade = "F";
      } else {
        overallGpa = Math.round((gpaSum / gpaSubjectCount + EPSILON) * 100) / 100;
        overallGrade = gpaToGrade(overallGpa, false);
      }
    }

    const res: StudentExamResult = {
      studentId: student.id,
      roll: student.roll,
      name: student.name,
      status: student.status,
      subjectResults,
      enteredSubjectCount,
      missingSubjectIds,
      grandTotal,
      fullMarksTotal,
      failCount,
      failedSubjectIds,
      gpa: overallGpa,
      grade: overallGrade,
      meritRank: null,
      isExcludedFromRank: false,
    };

    studentResults.push(res);
    studentResultMap[student.id] = res;
  }

  // Ranking & Fail Buckets
  const rankEligible: StudentExamResult[] = [];
  const excluded: StudentExamResult[] = [];

  for (const r of studentResults) {
    // Only exclude students who actually have entered marks in active subjects if maxFailExcludedFromRank > 0
    if (activeSubjectIds.length > 0 && r.enteredSubjectCount === 0) {
      r.isExcludedFromRank = true;
      continue;
    }
    if (r.failCount < settings.maxFailExcludedFromRank) {
      rankEligible.push(r);
    } else {
      r.isExcludedFromRank = true;
      excluded.push(r);
    }
  }

  const rankedStudents = [...rankEligible].sort((a, b) =>
    compareStudentsForRank(
      {
        roll: a.roll,
        score: a.grandTotal,
        mathEnglishScore: getMathEnglishTieScore(
          activeSubjects,
          (sid) => a.subjectResults[sid]?.total ?? null
        ),
      },
      {
        roll: b.roll,
        score: b.grandTotal,
        mathEnglishScore: getMathEnglishTieScore(
          activeSubjects,
          (sid) => b.subjectResults[sid]?.total ?? null
        ),
      },
      settings.tieBreaker
    )
  );

  rankedStudents.forEach((student, idx) => {
    student.meritRank = idx + 1;
    student.isExcludedFromRank = false;
  });

  const failBuckets = buildFailBuckets(
    excluded,
    (s) => s.grandTotal,
    settings.useBanglaDigits
  );

  const passCount = studentResults.filter(
    (s) => s.enteredSubjectCount > 0 && s.failCount === 0
  ).length;
  const failCount = studentResults.filter((s) => s.failCount > 0).length;

  return {
    examId: exam.id,
    activeStudentCount: activeStudents.length,
    activeSubjectIds,
    subjectHighest,
    studentResults,
    studentResultMap,
    rankedStudents,
    failBuckets,
    passCount,
    failCount,
  };
}

export interface CalculateFinalParams {
  exams: ExamData[];
  subjects: SubjectData[];
  students: StudentData[];
  markEntries: MarkEntryData[];
  settings: ClassroomSettings;
}

export function calculateFinalResults(params: CalculateFinalParams): FinalCalculationOutput {
  const { exams, subjects, students, markEntries, settings } = params;

  const sortedExams = [...exams].sort((a, b) => a.order - b.order);
  const sortedSubjects = [...subjects].sort((a, b) => a.displayOrder - b.displayOrder);
  const enabledSubjects = sortedSubjects.filter((s) => s.isEnabled);

  const examCalculations: Record<string, ExamCalculationOutput> = {};
  for (const exam of sortedExams) {
    examCalculations[exam.id] = calculateExamResults({
      exam,
      subjects,
      students,
      markEntries,
      settings,
    });
  }

  // Included exams: includeInFinalAvg === true AND has at least one active subject (marks exist)
  const includedExams = sortedExams.filter(
    (exam) =>
      exam.includeInFinalAvg && (examCalculations[exam.id]?.activeSubjectIds.length ?? 0) > 0
  );
  const includedExamIds = includedExams.map((e) => e.id);

  // Final active subjects: enabled subjects active in at least one included exam
  const finalActiveSubjects = enabledSubjects.filter((subject) =>
    includedExams.some((exam) =>
      examCalculations[exam.id]?.activeSubjectIds.includes(subject.id)
    )
  );
  const finalActiveSubjectIds = finalActiveSubjects.map((s) => s.id);
  const finalActiveSubjectSet = new Set(finalActiveSubjectIds);

  // Final results track currently active students
  const activeStudents = [...students]
    .filter((s) => s.status === "active")
    .sort((a, b) => a.roll - b.roll);

  const finalSubjectHighest: Record<string, number | null> = {};
  for (const subject of sortedSubjects) {
    finalSubjectHighest[subject.id] = null;
  }

  const studentResults: StudentFinalResult[] = [];
  const studentResultMap: Record<string, StudentFinalResult> = {};

  for (const student of activeStudents) {
    const examGrandTotals: Record<string, number | null> = {};
    let sumOfExamTotals = 0;
    let examsWithAnyEntry = 0;

    for (const exam of includedExams) {
      const exRes = examCalculations[exam.id]?.studentResultMap[student.id];
      if (exRes && exRes.enteredSubjectCount > 0) {
        examGrandTotals[exam.id] = exRes.grandTotal;
        sumOfExamTotals += exRes.grandTotal;
        examsWithAnyEntry += 1;
      } else {
        examGrandTotals[exam.id] = null;
      }
    }

    const subjectResults: Record<string, FinalSubjectResult> = {};
    let failCount = 0;
    const failedSubjectIds: string[] = [];
    const recoveredSubjectIds: string[] = [];
    let sumOfSubjectAvgs = 0;
    let gpaSum = 0;
    let gpaSubjectCount = 0;

    for (const subject of sortedSubjects) {
      if (!finalActiveSubjectSet.has(subject.id)) {
        subjectResults[subject.id] = {
          subjectId: subject.id,
          examTotals: {},
          examStatuses: {},
          examPassed: {},
          examCountConsidered: 0,
          rawAverage: null,
          subjectAverage: null,
          isPassed: null,
          recoveredByAverage: false,
          grade: null,
          gpa: null,
        };
        continue;
      }

      const examTotals: Record<string, number | null> = {};
      const examStatuses: Record<string, SubjectMarkStatus> = {};
      const examPassed: Record<string, boolean | null> = {};

      let activeExamsForSubject = 0;
      let totalAcrossExams = 0;
      let hasAnyStudentMark = false;
      let failedInAnyExam = false;
      let passedAllTestedExams = true;

      for (const exam of includedExams) {
        const calc = examCalculations[exam.id];
        const isSubjectActiveInExam = calc?.activeSubjectIds.includes(subject.id) ?? false;
        const subRes = calc?.studentResultMap[student.id]?.subjectResults[subject.id];

        if (!isSubjectActiveInExam) {
          examTotals[exam.id] = null;
          examStatuses[exam.id] = "not_entered";
          examPassed[exam.id] = null;
          continue;
        }

        activeExamsForSubject += 1;

        if (!subRes || subRes.status === "not_entered") {
          examTotals[exam.id] = null;
          examStatuses[exam.id] = "not_entered";
          examPassed[exam.id] = null;
          continue;
        }

        hasAnyStudentMark = true;
        examTotals[exam.id] = subRes.total;
        examStatuses[exam.id] = subRes.status;
        examPassed[exam.id] = subRes.isPassed;

        if (subRes.total !== null) {
          totalAcrossExams += subRes.total;
        }
        if (subRes.isPassed === false) {
          failedInAnyExam = true;
          passedAllTestedExams = false;
        }
      }

      if (!hasAnyStudentMark || activeExamsForSubject === 0) {
        subjectResults[subject.id] = {
          subjectId: subject.id,
          examTotals,
          examStatuses,
          examPassed,
          examCountConsidered: 0,
          rawAverage: null,
          subjectAverage: null,
          isPassed: null,
          recoveredByAverage: false,
          grade: null,
          gpa: null,
        };
        continue;
      }

      const rawAverage = totalAcrossExams / activeExamsForSubject;
      const subjectAverage = applyRounding(rawAverage, settings.roundingMode);
      sumOfSubjectAvgs += subjectAverage;

      let isPassed: boolean;
      let recoveredByAverage = false;

      if (settings.useSubjectAverageForFinalPass) {
        isPassed = rawAverage + EPSILON >= subject.passMark;
        recoveredByAverage = isPassed && failedInAnyExam;
      } else {
        isPassed = passedAllTestedExams;
        recoveredByAverage = false;
      }

      if (!isPassed) {
        failCount += 1;
        failedSubjectIds.push(subject.id);
      }
      if (recoveredByAverage) {
        recoveredSubjectIds.push(subject.id);
      }

      const { grade, gpa } = computeGradeGpa(rawAverage, subject.fullMarks, isPassed);
      gpaSum += gpa;
      gpaSubjectCount += 1;

      const currentHigh = finalSubjectHighest[subject.id];
      if (currentHigh === null || subjectAverage > currentHigh) {
        finalSubjectHighest[subject.id] = subjectAverage;
      }

      subjectResults[subject.id] = {
        subjectId: subject.id,
        examTotals,
        examStatuses,
        examPassed,
        examCountConsidered: activeExamsForSubject,
        rawAverage,
        subjectAverage,
        isPassed,
        recoveredByAverage,
        grade,
        gpa,
      };
    }

    const divisor = includedExams.length > 0 ? includedExams.length : 1;
    const rawFinalAverage =
      settings.finalAvgMethod === "sum_of_subject_avgs"
        ? sumOfSubjectAvgs
        : sumOfExamTotals / divisor;

    const finalAverage = applyRounding(rawFinalAverage, settings.roundingMode);
    sumOfExamTotals = Math.round((sumOfExamTotals + EPSILON) * 100) / 100;

    let overallGpa: number | null = null;
    let overallGrade: string | null = null;
    if (gpaSubjectCount > 0) {
      if (failCount > 0) {
        overallGpa = 0;
        overallGrade = "F";
      } else {
        overallGpa = Math.round((gpaSum / gpaSubjectCount + EPSILON) * 100) / 100;
        overallGrade = gpaToGrade(overallGpa, false);
      }
    }

    const res: StudentFinalResult = {
      studentId: student.id,
      roll: student.roll,
      name: student.name,
      examGrandTotals,
      sumOfExamTotals,
      rawFinalAverage,
      finalAverage,
      subjectResults,
      failCount,
      failedSubjectIds,
      recoveredSubjectIds,
      gpa: overallGpa,
      grade: overallGrade,
      meritRank: null,
      isExcludedFromRank: examsWithAnyEntry === 0,
    };

    studentResults.push(res);
    studentResultMap[student.id] = res;
  }

  // Ranking & Fail Buckets
  const rankEligible: StudentFinalResult[] = [];
  const excluded: StudentFinalResult[] = [];

  for (const r of studentResults) {
    if (r.isExcludedFromRank && r.sumOfExamTotals === 0 && r.failCount === 0) {
      continue;
    }
    if (r.failCount < settings.maxFailExcludedFromRank) {
      rankEligible.push(r);
    } else {
      r.isExcludedFromRank = true;
      excluded.push(r);
    }
  }

  const rankedStudents = [...rankEligible].sort((a, b) =>
    compareStudentsForRank(
      {
        roll: a.roll,
        score: a.finalAverage,
        mathEnglishScore: getMathEnglishTieScore(
          finalActiveSubjects,
          (sid) => a.subjectResults[sid]?.rawAverage ?? null
        ),
      },
      {
        roll: b.roll,
        score: b.finalAverage,
        mathEnglishScore: getMathEnglishTieScore(
          finalActiveSubjects,
          (sid) => b.subjectResults[sid]?.rawAverage ?? null
        ),
      },
      settings.tieBreaker
    )
  );

  rankedStudents.forEach((student, idx) => {
    student.meritRank = idx + 1;
    student.isExcludedFromRank = false;
  });

  const failBuckets = buildFailBuckets(
    excluded,
    (s) => s.finalAverage,
    settings.useBanglaDigits
  );

  const passCount = studentResults.filter(
    (s) => s.failCount === 0 && Object.values(s.subjectResults).some((sr) => sr.examCountConsidered > 0)
  ).length;
  const failCount = studentResults.filter((s) => s.failCount > 0).length;

  return {
    includedExamIds,
    finalActiveSubjectIds,
    activeStudentCount: activeStudents.length,
    finalSubjectHighest,
    examCalculations,
    studentResults,
    studentResultMap,
    rankedStudents,
    failBuckets,
    passCount,
    failCount,
  };
}

export interface RemarkSuggestionInput {
  subjects: SubjectData[];
  studentExamResult?: StudentExamResult | null;
  previousExamResult?: StudentExamResult | null;
  studentFinalResult?: StudentFinalResult | null;
  daysPresent?: number | null;
  totalWorkingDays?: number | null;
}

export function generateRemarkSuggestions(input: RemarkSuggestionInput): string[] {
  const {
    subjects,
    studentExamResult,
    previousExamResult,
    studentFinalResult,
    daysPresent,
    totalWorkingDays,
  } = input;

  const suggestions: string[] = [];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Check failed or weakest subject in current exam or final
  if (studentExamResult) {
    const failed = studentExamResult.failedSubjectIds
      .map((id) => subjectMap.get(id)?.name)
      .filter((n): n is string => Boolean(n));

    if (failed.length === 1) {
      suggestions.push(`${failed[0]} বিষয়ে দুর্বল, জোর দিতে হবে`);
    } else if (failed.length >= 2) {
      suggestions.push(`${failed[0]} ও ${failed[1]} বিষয়ে বিশেষ যত্ন প্রয়োজন`);
    } else if (studentExamResult.enteredSubjectCount > 0) {
      // find lowest percentage subject
      let weakestName = "";
      let lowestPct = Infinity;
      for (const s of subjects) {
        const sr = studentExamResult.subjectResults[s.id];
        if (sr && sr.status === "graded" && sr.total !== null && s.fullMarks > 0) {
          const pct = sr.total / s.fullMarks;
          if (pct < lowestPct) {
            lowestPct = pct;
            weakestName = s.name;
          }
        }
      }
      if (weakestName && lowestPct < 0.5) {
        suggestions.push(`${weakestName} বিষয়ে আরও মনোযোগ দেওয়া প্রয়োজন`);
      }
      if (studentExamResult.meritRank !== null && studentExamResult.meritRank <= 5) {
        suggestions.push("ফলাফল চমৎকার হয়েছে, ধারাবাহিকতা বজায় রাখতে হবে");
      } else if (lowestPct >= 0.6) {
        suggestions.push("ফলাফল ভালো হয়েছে, ধারাবাহিকতা বজায় রাখতে হবে");
      } else {
        suggestions.push("আরও ভালো করতে হবে");
      }
    }

    // Score trend vs previous exam
    if (previousExamResult && previousExamResult.enteredSubjectCount > 0) {
      const diff = studentExamResult.grandTotal - previousExamResult.grandTotal;
      if (diff >= 20) {
        suggestions.push("আগের পরীক্ষার তুলনায় প্রশংসনীয় উন্নতি হয়েছে");
      } else if (diff <= -20) {
        suggestions.push("আগের পরীক্ষার চেয়ে নম্বর কমেছে, নিয়মিত পড়াশোনা প্রয়োজন");
      }
    }
  } else if (studentFinalResult) {
    if (studentFinalResult.failCount === 0) {
      if (studentFinalResult.recoveredSubjectIds.length > 0) {
        suggestions.push("গড়ে উত্তীর্ণ হয়েছে, দুর্বল বিষয়গুলোতে আরও জোর দিতে হবে");
      } else if (studentFinalResult.meritRank !== null && studentFinalResult.meritRank <= 5) {
        suggestions.push("বাৎসরিক ফলাফল চমৎকার হয়েছে, পরবর্তী শ্রেণির জন্য শুভকামনা");
      } else {
        suggestions.push("ফলাফল সন্তোষজনক, ধারাবাহিকতা বজায় রাখতে হবে");
      }
    } else {
      const firstFail = subjectMap.get(studentFinalResult.failedSubjectIds[0])?.name;
      if (firstFail) {
        suggestions.push(`${firstFail} বিষয়ে দুর্বল, নিয়মিত অনুশীলন জরুরি`);
      } else {
        suggestions.push("পরীক্ষায় আরও মনোযোগ ও নিয়মিত প্রস্তুতি প্রয়োজন");
      }
    }
  }

  // Attendance suggestion
  if (
    daysPresent !== null &&
    daysPresent !== undefined &&
    totalWorkingDays !== null &&
    totalWorkingDays !== undefined &&
    totalWorkingDays > 0
  ) {
    const rate = daysPresent / totalWorkingDays;
    if (rate < 0.75) {
      suggestions.push("বিদ্যালয়ে উপস্থিতি কম, নিয়মিত উপস্থিত থাকা জরুরি");
    }
  }

  // Deduplicate while preserving order
  return Array.from(new Set(suggestions)).slice(0, 4);
}
