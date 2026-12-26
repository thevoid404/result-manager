import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLASSROOM_SETTINGS,
  DEFAULT_SUBJECT_COMPONENTS,
  MASTER_SUBJECTS,
} from "../constants";
import {
  applyRounding,
  calculateExamResults,
  calculateFinalResults,
  generateRemarkSuggestions,
} from "../result-engine";
import type {
  ClassroomSettings,
  ExamData,
  MarkEntryData,
  StudentData,
  SubjectData,
} from "../types";

const CLASSROOM_ID = "cls_test";

function makeSubjects(): SubjectData[] {
  return MASTER_SUBJECTS.map((name, idx) => ({
    id: `sub_${idx + 1}`,
    classroomId: CLASSROOM_ID,
    name,
    displayOrder: idx + 1,
    isEnabled: true,
    fullMarks: 100,
    passMark: 33,
    passRule: "combined",
    components: DEFAULT_SUBJECT_COMPONENTS,
  }));
}

function makeExams(): ExamData[] {
  return [
    {
      id: "exam_1",
      classroomId: CLASSROOM_ID,
      name: "প্রস্তুতিমূলক পরীক্ষা",
      order: 1,
      evalLabel: "১ম মূল্যায়ন",
      includeInFinalAvg: true,
      totalWorkingDays: 71,
      resultPublishDate: "14/05/26",
    },
    {
      id: "exam_2",
      classroomId: CLASSROOM_ID,
      name: "অর্ধ বার্ষিক / প্রাক নির্বাচনি পরীক্ষা",
      order: 2,
      evalLabel: "২য় মূল্যায়ন",
      includeInFinalAvg: true,
      totalWorkingDays: 64,
      resultPublishDate: "22/09/26",
    },
    {
      id: "exam_3",
      classroomId: CLASSROOM_ID,
      name: "বার্ষিক / নির্বাচনি পরীক্ষা",
      order: 3,
      evalLabel: "৩য় মূল্যায়ন",
      includeInFinalAvg: true,
      totalWorkingDays: null,
      resultPublishDate: "28/12/26",
    },
  ];
}

function makeStudents(): StudentData[] {
  return [
    {
      id: "st_1",
      classroomId: CLASSROOM_ID,
      roll: 1,
      name: "তানভীর",
      fatherName: null,
      motherName: null,
      status: "active",
      leftAfterExamOrder: null,
    },
    {
      id: "st_2",
      classroomId: CLASSROOM_ID,
      roll: 2,
      name: "সাদিয়া",
      fatherName: null,
      motherName: null,
      status: "active",
      leftAfterExamOrder: null,
    },
    {
      id: "st_3",
      classroomId: CLASSROOM_ID,
      roll: 3,
      name: "রাফি",
      fatherName: null,
      motherName: null,
      status: "active",
      leftAfterExamOrder: null,
    },
    {
      id: "st_4",
      classroomId: CLASSROOM_ID,
      roll: 4,
      name: "ইমরান",
      fatherName: null,
      motherName: null,
      status: "left",
      leftAfterExamOrder: 2,
    },
  ];
}

describe("applyRounding", () => {
  it("handles all 5 rounding modes accurately", () => {
    const val = 1868 / 3; // 622.6666666666666
    expect(applyRounding(val, "decimal_2")).toBe(622.67);
    expect(applyRounding(val, "decimal_1")).toBe(622.7);
    expect(applyRounding(val, "round")).toBe(623);
    expect(applyRounding(val, "ceil")).toBe(623);
    expect(applyRounding(val, "floor")).toBe(622);
    expect(applyRounding(622.0000000001, "ceil")).toBe(622);
  });
});

describe("calculateExamResults", () => {
  it("ignores unfilled master subjects and never treats them as 0 or fail", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents().slice(0, 2);
    const marks: MarkEntryData[] = [
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_1", scores: { eval: 20, cq: 33 }, isAbsent: false },
      { examId: "exam_1", studentId: "st_2", subjectId: "sub_1", scores: { eval: 25, cq: 45 }, isAbsent: false },
    ];

    const res = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: DEFAULT_CLASSROOM_SETTINGS,
    });

    expect(res.activeSubjectIds).toEqual(["sub_1"]);
    expect(res.subjectHighest["sub_1"]).toBe(70);
    expect(res.subjectHighest["sub_10"]).toBeNull();
    expect(res.studentResultMap["st_1"].grandTotal).toBe(53);
    expect(res.studentResultMap["st_1"].failCount).toBe(0);
    expect(res.studentResultMap["st_1"].subjectResults["sub_10"].status).toBe("not_entered");
    expect(res.studentResultMap["st_1"].subjectResults["sub_10"].isPassed).toBeNull();
  });

  it("strictly distinguishes null/missing, absent, and numeric zero", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents().slice(0, 3);
    const marks: MarkEntryData[] = [
      // st_1: missing (no entry)
      // st_2: absent
      { examId: "exam_1", studentId: "st_2", subjectId: "sub_1", scores: {}, isAbsent: true },
      // st_3: scored explicit zero
      { examId: "exam_1", studentId: "st_3", subjectId: "sub_1", scores: { eval: 0, cq: 0 }, isAbsent: false },
    ];

    const res = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: DEFAULT_CLASSROOM_SETTINGS,
    });

    expect(res.activeSubjectIds).toEqual(["sub_1"]);

    const r1 = res.studentResultMap["st_1"];
    expect(r1.subjectResults["sub_1"].status).toBe("not_entered");
    expect(r1.failCount).toBe(0);
    expect(r1.missingSubjectIds).toEqual(["sub_1"]);

    const r2 = res.studentResultMap["st_2"];
    expect(r2.subjectResults["sub_1"].status).toBe("absent");
    expect(r2.subjectResults["sub_1"].total).toBe(0);
    expect(r2.failCount).toBe(1);

    const r3 = res.studentResultMap["st_3"];
    expect(r3.subjectResults["sub_1"].status).toBe("graded");
    expect(r3.subjectResults["sub_1"].total).toBe(0);
    expect(r3.failCount).toBe(1);
  });

  it("enforces individual component pass marks when passRule is individual", () => {
    const subjects = makeSubjects();
    subjects[0] = {
      ...subjects[0],
      passRule: "individual",
      passMark: 33,
      components: [
        { key: "eval", label: "মূল্যায়ন", max: 30, passMark: 10, enabled: true },
        { key: "cq", label: "সৃজন", max: 70, passMark: 23, enabled: true },
      ],
    };
    const exams = makeExams();
    const students = makeStudents().slice(0, 2);
    const marks: MarkEntryData[] = [
      // Total 50 >= 33, but eval 9 < 10 -> FAIL
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_1", scores: { eval: 9, cq: 41 }, isAbsent: false },
      // Total 40 >= 33, eval 12 >= 10, cq 28 >= 23 -> PASS
      { examId: "exam_1", studentId: "st_2", subjectId: "sub_1", scores: { eval: 12, cq: 28 }, isAbsent: false },
    ];

    const res = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: DEFAULT_CLASSROOM_SETTINGS,
    });

    expect(res.studentResultMap["st_1"].subjectResults["sub_1"].isPassed).toBe(false);
    expect(res.studentResultMap["st_1"].subjectResults["sub_1"].failedComponents).toEqual(["eval"]);
    expect(res.studentResultMap["st_2"].subjectResults["sub_1"].isPassed).toBe(true);
  });

  it("preserves historical student count when a student left mid-year", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents(); // st_4 leftAfterExamOrder: 2
    const marks: MarkEntryData[] = [
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_1", scores: { eval: 20, cq: 40 }, isAbsent: false },
      { examId: "exam_1", studentId: "st_4", subjectId: "sub_1", scores: { eval: 18, cq: 35 }, isAbsent: false },
      { examId: "exam_2", studentId: "st_1", subjectId: "sub_1", scores: { eval: 20, cq: 45 }, isAbsent: false },
      { examId: "exam_2", studentId: "st_4", subjectId: "sub_1", scores: { eval: 18, cq: 38 }, isAbsent: false },
      { examId: "exam_3", studentId: "st_1", subjectId: "sub_1", scores: { eval: 22, cq: 48 }, isAbsent: false },
    ];

    const finalRes = calculateFinalResults({
      exams,
      subjects,
      students,
      markEntries: marks,
      settings: DEFAULT_CLASSROOM_SETTINGS,
    });

    expect(finalRes.examCalculations["exam_1"].activeStudentCount).toBe(4);
    expect(finalRes.examCalculations["exam_2"].activeStudentCount).toBe(4);
    expect(finalRes.examCalculations["exam_3"].activeStudentCount).toBe(3);
    expect(finalRes.activeStudentCount).toBe(3);
  });
});

describe("calculateFinalResults — 3-Exam Average Pass Recovery & Rounding", () => {
  it("recovers English 2nd paper (29/42/31 -> avg 34 >= 33) and computes 622.67 grand avg", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents().slice(0, 1);

    // Exact totals from the physical result card photo: 566 / 635 / 667 -> 622.67
    const rows: Array<[string, [number, number], [number, number], [number, number]]> = [
      ["sub_1", [20, 33], [23, 40], [21, 42]],
      ["sub_2", [12, 22], [11, 27], [11, 25]],
      ["sub_3", [15, 41], [23, 44], [22, 48]],
      ["sub_4", [9, 20], [9, 33], [12, 19]], // 29, 42, 31 => avg 34 (গড়ে পাস!)
      ["sub_5", [23, 41], [25, 49], [27, 43]],
      ["sub_6", [25, 43], [10, 49], [22, 53]],
      ["sub_7", [12, 27], [15, 35], [11, 32]],
      ["sub_8", [23, 35], [23, 51], [24, 49]],
      ["sub_9", [18, 38], [18, 46], [24, 52]],
      ["sub_13", [18, 46], [20, 51], [20, 55]], // 64, 71, 75
      ["sub_15", [13, 32], [12, 21], [13, 32]], // 45, 33, 45
      // adjust sub_7 e3 to [21, 32] (53) so exam 3 sums to exactly 667 -> (566+635+667)/3 = 622.67
    ];
    rows[6] = ["sub_7", [12, 27], [15, 35], [21, 32]];

    const marks: MarkEntryData[] = [];
    for (const [subjectId, e1, e2, e3] of rows) {
      marks.push(
        { examId: "exam_1", studentId: "st_1", subjectId, scores: { eval: e1[0], cq: e1[1] }, isAbsent: false },
        { examId: "exam_2", studentId: "st_1", subjectId, scores: { eval: e2[0], cq: e2[1] }, isAbsent: false },
        { examId: "exam_3", studentId: "st_1", subjectId, scores: { eval: e3[0], cq: e3[1] }, isAbsent: false }
      );
    }

    const resRecovered = calculateFinalResults({
      exams,
      subjects,
      students,
      markEntries: marks,
      settings: {
        ...DEFAULT_CLASSROOM_SETTINGS,
        useSubjectAverageForFinalPass: true,
        roundingMode: "decimal_2",
        finalAvgMethod: "grand_total_avg",
      },
    });

    expect(resRecovered.finalActiveSubjectIds).toHaveLength(11);
    const st1 = resRecovered.studentResultMap["st_1"];
    expect(st1.examGrandTotals["exam_1"]).toBe(566);
    expect(st1.examGrandTotals["exam_2"]).toBe(635);
    expect(st1.examGrandTotals["exam_3"]).toBe(667);
    expect(st1.finalAverage).toBe(622.67);
    expect(st1.subjectResults["sub_4"].subjectAverage).toBe(34);
    expect(st1.subjectResults["sub_4"].isPassed).toBe(true);
    expect(st1.subjectResults["sub_4"].recoveredByAverage).toBe(true);
    expect(st1.failCount).toBe(0);
    expect(st1.meritRank).toBe(1);

    // Without pass recovery -> fails sub_4
    const resStrict = calculateFinalResults({
      exams,
      subjects,
      students,
      markEntries: marks,
      settings: {
        ...DEFAULT_CLASSROOM_SETTINGS,
        useSubjectAverageForFinalPass: false,
      },
    });
    const st1Strict = resStrict.studentResultMap["st_1"];
    expect(st1Strict.subjectResults["sub_4"].isPassed).toBe(false);
    expect(st1Strict.subjectResults["sub_4"].recoveredByAverage).toBe(false);
    expect(st1Strict.failCount).toBe(1);
    expect(st1Strict.meritRank).toBeNull();
  });

  it("supports sum_of_subject_avgs method", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents().slice(0, 1);
    const marks: MarkEntryData[] = [
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_1", scores: { eval: 10, cq: 21 }, isAbsent: false }, // 31
      { examId: "exam_2", studentId: "st_1", subjectId: "sub_1", scores: { eval: 10, cq: 22 }, isAbsent: false }, // 32
      { examId: "exam_3", studentId: "st_1", subjectId: "sub_1", scores: { eval: 10, cq: 22 }, isAbsent: false }, // 32 => avg 31.67
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_2", scores: { eval: 10, cq: 30 }, isAbsent: false }, // 40
      { examId: "exam_2", studentId: "st_1", subjectId: "sub_2", scores: { eval: 10, cq: 30 }, isAbsent: false }, // 40
      { examId: "exam_3", studentId: "st_1", subjectId: "sub_2", scores: { eval: 10, cq: 31 }, isAbsent: false }, // 41 => avg 40.33
    ];

    const res = calculateFinalResults({
      exams,
      subjects,
      students,
      markEntries: marks,
      settings: {
        ...DEFAULT_CLASSROOM_SETTINGS,
        finalAvgMethod: "sum_of_subject_avgs",
        roundingMode: "decimal_2",
      },
    });

    expect(res.studentResultMap["st_1"].finalAverage).toBe(72);
  });
});

describe("ranking, tie-breakers, and fail buckets", () => {
  it("groups excluded students into fail buckets and applies tie-breakers", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students: StudentData[] = [
      { id: "a", classroomId: CLASSROOM_ID, roll: 1, name: "A", fatherName: null, motherName: null, status: "active", leftAfterExamOrder: null },
      { id: "b", classroomId: CLASSROOM_ID, roll: 2, name: "B", fatherName: null, motherName: null, status: "active", leftAfterExamOrder: null },
      { id: "c", classroomId: CLASSROOM_ID, roll: 3, name: "C", fatherName: null, motherName: null, status: "active", leftAfterExamOrder: null },
      { id: "d", classroomId: CLASSROOM_ID, roll: 4, name: "D", fatherName: null, motherName: null, status: "active", leftAfterExamOrder: null },
      { id: "e", classroomId: CLASSROOM_ID, roll: 5, name: "E", fatherName: null, motherName: null, status: "active", leftAfterExamOrder: null },
    ];

    const marks: MarkEntryData[] = [
      // A: total 120, Math (sub_5) = 60, Bangla (sub_1) = 60
      { examId: "exam_1", studentId: "a", subjectId: "sub_1", scores: { eval: 20, cq: 40 }, isAbsent: false },
      { examId: "exam_1", studentId: "a", subjectId: "sub_5", scores: { eval: 20, cq: 40 }, isAbsent: false },
      // B: total 120, Math (sub_5) = 75, Bangla (sub_1) = 45 (wins math_english_desc tie-breaker)
      { examId: "exam_1", studentId: "b", subjectId: "sub_1", scores: { eval: 15, cq: 30 }, isAbsent: false },
      { examId: "exam_1", studentId: "b", subjectId: "sub_5", scores: { eval: 25, cq: 50 }, isAbsent: false },
      // C: 1 fail, total 95
      { examId: "exam_1", studentId: "c", subjectId: "sub_1", scores: { eval: 25, cq: 50 }, isAbsent: false },
      { examId: "exam_1", studentId: "c", subjectId: "sub_5", scores: { eval: 5, cq: 15 }, isAbsent: false },
      // D: 1 fail, total 105 (above C in 1-fail bucket)
      { examId: "exam_1", studentId: "d", subjectId: "sub_1", scores: { eval: 25, cq: 60 }, isAbsent: false },
      { examId: "exam_1", studentId: "d", subjectId: "sub_5", scores: { eval: 5, cq: 15 }, isAbsent: false },
      // E: 2 fails, total 50
      { examId: "exam_1", studentId: "e", subjectId: "sub_1", scores: { eval: 10, cq: 15 }, isAbsent: false },
      { examId: "exam_1", studentId: "e", subjectId: "sub_5", scores: { eval: 10, cq: 15 }, isAbsent: false },
    ];

    const mathTieSettings: ClassroomSettings = {
      ...DEFAULT_CLASSROOM_SETTINGS,
      tieBreaker: "math_english_desc",
      maxFailExcludedFromRank: 1,
    };

    const res = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: mathTieSettings,
    });

    expect(res.rankedStudents.map((s) => s.studentId)).toEqual(["b", "a"]);
    expect(res.rankedStudents[0].meritRank).toBe(1);
    expect(res.rankedStudents[1].meritRank).toBe(2);
    expect(res.failBuckets).toHaveLength(2);
    expect(res.failBuckets[0].failCount).toBe(1);
    expect(res.failBuckets[0].students.map((s) => s.studentId)).toEqual(["d", "c"]);
    expect(res.failBuckets[1].failCount).toBe(2);
    expect(res.failBuckets[1].students.map((s) => s.studentId)).toEqual(["e"]);

    // With maxFailExcludedFromRank = 2, 1-fail students get ranked below 0-fail? Wait: sorted by total descending
    const relaxedRes = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: { ...DEFAULT_CLASSROOM_SETTINGS, maxFailExcludedFromRank: 2 },
    });
    expect(relaxedRes.rankedStudents.map((s) => s.studentId)).toEqual(["a", "b", "d", "c"]);
    expect(relaxedRes.failBuckets).toHaveLength(1);
    expect(relaxedRes.failBuckets[0].failCount).toBe(2);
  });
});

describe("generateRemarkSuggestions", () => {
  it("generates Bengali suggestions for weak subject and attendance", () => {
    const subjects = makeSubjects();
    const exams = makeExams();
    const students = makeStudents().slice(0, 1);
    const marks: MarkEntryData[] = [
      { examId: "exam_1", studentId: "st_1", subjectId: "sub_4", scores: { eval: 9, cq: 20 }, isAbsent: false },
    ];
    const exRes = calculateExamResults({
      exam: exams[0],
      subjects,
      students,
      markEntries: marks,
      settings: DEFAULT_CLASSROOM_SETTINGS,
    });

    const suggestions = generateRemarkSuggestions({
      subjects,
      studentExamResult: exRes.studentResultMap["st_1"],
      daysPresent: 40,
      totalWorkingDays: 71,
    });

    expect(suggestions.some((s) => s.includes("ইংরেজী ২য় পত্র"))).toBe(true);
    expect(suggestions.some((s) => s.includes("উপস্থিতি কম"))).toBe(true);
  });
});
