import { prisma } from "./prisma";
import { normalizeComponents, normalizeSettings } from "./format";
import type {
  ClassroomBundle,
  ExamData,
  MarkEntryData,
  PassRule,
  ScoreMap,
  StudentData,
  StudentExamMetaData,
  SubjectData,
} from "./types";

export async function loadClassroomBundle(classroomId: string): Promise<ClassroomBundle | null> {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: {
      subjects: { orderBy: { displayOrder: "asc" } },
      students: { orderBy: { roll: "asc" } },
      exams: { orderBy: { order: "asc" } },
    },
  });

  if (!classroom) return null;

  const examIds = classroom.exams.map((e) => e.id);

  const [markRows, metaRows] = await Promise.all([
    examIds.length > 0
      ? prisma.markEntry.findMany({
          where: { examId: { in: examIds } },
        })
      : Promise.resolve([]),
    examIds.length > 0
      ? prisma.studentExamMeta.findMany({
          where: { examId: { in: examIds } },
        })
      : Promise.resolve([]),
  ]);

  const subjects: SubjectData[] = classroom.subjects.map((s) => ({
    id: s.id,
    classroomId: s.classroomId,
    name: s.name,
    displayOrder: s.displayOrder,
    isEnabled: s.isEnabled,
    fullMarks: s.fullMarks,
    passMark: s.passMark,
    passRule: (s.passRule === "individual" ? "individual" : "combined") as PassRule,
    components: normalizeComponents(s.components),
  }));

  const students: StudentData[] = classroom.students.map((st) => ({
    id: st.id,
    classroomId: st.classroomId,
    roll: st.roll,
    name: st.name,
    fatherName: st.fatherName,
    motherName: st.motherName,
    status: st.status === "left" ? "left" : "active",
    leftAfterExamOrder: st.leftAfterExamOrder,
  }));

  const exams: ExamData[] = classroom.exams.map((e) => ({
    id: e.id,
    classroomId: e.classroomId,
    name: e.name,
    order: e.order,
    evalLabel: e.evalLabel,
    includeInFinalAvg: e.includeInFinalAvg,
    totalWorkingDays: e.totalWorkingDays,
    resultPublishDate: e.resultPublishDate,
  }));

  const markEntries: MarkEntryData[] = markRows.map((m) => ({
    id: m.id,
    examId: m.examId,
    studentId: m.studentId,
    subjectId: m.subjectId,
    scores:
      typeof m.scores === "object" && m.scores !== null
        ? (m.scores as ScoreMap)
        : {},
    isAbsent: m.isAbsent,
  }));

  const studentMetas: StudentExamMetaData[] = metaRows.map((meta) => ({
    id: meta.id,
    examId: meta.examId,
    studentId: meta.studentId,
    daysPresent: meta.daysPresent,
    teacherRemark: meta.teacherRemark,
    cardCopied: meta.cardCopied,
  }));

  return {
    classroom: {
      id: classroom.id,
      academicYear: classroom.academicYear,
      name: classroom.name,
      section: classroom.section,
      groupName: classroom.groupName,
      settings: normalizeSettings(classroom.settings),
      createdAt: classroom.createdAt.toISOString(),
    },
    subjects,
    students,
    exams,
    markEntries,
    studentMetas,
  };
}
