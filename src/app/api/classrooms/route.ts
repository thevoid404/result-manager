import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createClassroomWithDefaults } from "@/lib/classroom-seed";
import { normalizeSettings } from "@/lib/format";

const createClassroomSchema = z.object({
  academicYear: z.string().min(4).max(12),
  name: z.string().min(1).max(60),
  section: z.string().min(1).max(30),
  groupName: z.string().max(60).optional().nullable(),
});

export async function GET() {
  try {
    const classrooms = await prisma.classroom.findMany({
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

    const data = classrooms.map((c) => {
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
        settings: normalizeSettings(c.settings),
        createdAt: c.createdAt.toISOString(),
        activeStudentCount,
        examCount: c._count.exams,
        activeSubjectsCount,
        completionPct,
      };
    });

    return NextResponse.json({ classrooms: data });
  } catch (err) {
    console.error("GET /api/classrooms error:", err);
    return NextResponse.json(
      { error: "শ্রেণির তালিকা লোড করা যায়নি। ডাটাবেস সংযোগ পরীক্ষা করুন।" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createClassroomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "তথ্য সঠিক নয়। শ্রেণি, শাখা ও শিক্ষাবর্ষ দিন।" },
        { status: 400 }
      );
    }

    const classroom = await createClassroomWithDefaults(prisma, parsed.data);

    return NextResponse.json(
      {
        classroom: {
          id: classroom.id,
          academicYear: classroom.academicYear,
          name: classroom.name,
          section: classroom.section,
          groupName: classroom.groupName,
          settings: normalizeSettings(classroom.settings),
          createdAt: classroom.createdAt.toISOString(),
          activeStudentCount: classroom._count.students,
          examCount: classroom._count.exams,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/classrooms error:", err);
    return NextResponse.json(
      { error: "নতুন শ্রেণি তৈরি করা যায়নি।" },
      { status: 500 }
    );
  }
}
