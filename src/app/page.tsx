import { prisma } from "@/lib/prisma";
import {
  ClassSelectorClient,
  type ClassroomSummary,
} from "@/components/ClassSelectorClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let classrooms: ClassroomSummary[] = [];
  let dbError: string | null = null;

  try {
    const rows = await prisma.classroom.findMany({
      orderBy: [{ academicYear: "desc" }, { createdAt: "desc" }],
      include: {
        _count: {
          select: {
            students: { where: { status: "active" } },
            exams: true,
          },
        },
        exams: {
          select: {
            id: true,
            _count: { select: { markEntries: true } },
          },
        },
        subjects: {
          where: { markEntries: { some: {} } },
          select: { id: true },
        },
      },
    });

    classrooms = rows.map((c) => {
      const activeStudentCount = c._count.students;
      const totalMarksCount = c.exams.reduce((sum, e) => sum + e._count.markEntries, 0);
      const activeSubjectsCount = c.subjects.length;
      const examsWithMarks = c.exams.filter((e) => e._count.markEntries > 0).length;
      const expected = activeStudentCount * activeSubjectsCount * examsWithMarks;
      const completionPct =
        expected > 0 ? Math.min(100, Math.round((totalMarksCount / expected) * 100)) : 0;

      return {
        id: c.id,
        academicYear: c.academicYear,
        name: c.name,
        section: c.section,
        groupName: c.groupName,
        activeStudentCount,
        examCount: c._count.exams,
        activeSubjectsCount,
        completionPct,
      };
    });
  } catch (err) {
    console.error("HomePage DB load failed:", err);
    dbError =
      "PostgreSQL ডাটাবেসের সাথে সংযোগ করা যায়নি। সার্ভিস চালু করে পেজটি রিফ্রেশ করুন।";
  }

  return <ClassSelectorClient initialClassrooms={classrooms} dbError={dbError} />;
}
