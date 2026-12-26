import type { Prisma, PrismaClient } from "@prisma/client";
import {
  DEFAULT_CLASSROOM_SETTINGS,
  DEFAULT_EXAMS,
  DEFAULT_SUBJECT_COMPONENTS,
  MASTER_SUBJECTS,
} from "./constants";
import type { ClassroomSettings } from "./types";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface CreateClassroomInput {
  academicYear: string;
  name: string;
  section: string;
  groupName?: string | null;
  settings?: Partial<ClassroomSettings>;
}

export async function createClassroomWithDefaults(
  db: DbClient,
  input: CreateClassroomInput
) {
  const settings: ClassroomSettings = {
    ...DEFAULT_CLASSROOM_SETTINGS,
    ...(input.settings ?? {}),
  };

  return db.classroom.create({
    data: {
      academicYear: input.academicYear.trim(),
      name: input.name.trim(),
      section: input.section.trim(),
      groupName: input.groupName?.trim() || null,
      settings: settings as unknown as Prisma.InputJsonValue,
      exams: {
        createMany: {
          data: DEFAULT_EXAMS.map((exam) => ({
            name: exam.name,
            order: exam.order,
            evalLabel: exam.evalLabel,
            includeInFinalAvg: exam.includeInFinalAvg,
          })),
        },
      },
      subjects: {
        createMany: {
          data: MASTER_SUBJECTS.map((subjectName, idx) => ({
            name: subjectName,
            displayOrder: idx + 1,
            isEnabled: true,
            fullMarks: 100,
            passMark: 33,
            passRule: "combined",
            components: DEFAULT_SUBJECT_COMPONENTS as unknown as Prisma.InputJsonValue,
          })),
        },
      },
    },
    include: {
      exams: { orderBy: { order: "asc" } },
      subjects: { orderBy: { displayOrder: "asc" } },
      _count: { select: { students: true, exams: true } },
    },
  });
}
