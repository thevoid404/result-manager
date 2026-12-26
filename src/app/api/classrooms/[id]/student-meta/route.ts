import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const metaSchema = z.object({
  examId: z.string().min(1),
  studentId: z.string().min(1),
  daysPresent: z.number().int().min(0).max(366).optional().nullable(),
  teacherRemark: z.string().max(300).optional().nullable(),
  cardCopied: z.boolean().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = metaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "অবৈধ তথ্য।" }, { status: 400 });
    }

    const { examId, studentId, daysPresent, teacherRemark, cardCopied } = parsed.data;

    const [exam, student] = await Promise.all([
      prisma.exam.findFirst({ where: { id: examId, classroomId: id } }),
      prisma.student.findFirst({ where: { id: studentId, classroomId: id } }),
    ]);

    if (!exam || !student) {
      return NextResponse.json({ error: "পরীক্ষা বা শিক্ষার্থী পাওয়া যায়নি।" }, { status: 404 });
    }

    const existing = await prisma.studentExamMeta.findUnique({
      where: { examId_studentId: { examId, studentId } },
    });

    const meta = await prisma.studentExamMeta.upsert({
      where: { examId_studentId: { examId, studentId } },
      update: {
        ...(daysPresent !== undefined ? { daysPresent } : {}),
        ...(teacherRemark !== undefined
          ? { teacherRemark: teacherRemark?.trim() || null }
          : {}),
        ...(cardCopied !== undefined ? { cardCopied } : {}),
      },
      create: {
        examId,
        studentId,
        daysPresent: daysPresent ?? existing?.daysPresent ?? null,
        teacherRemark: teacherRemark?.trim() || null,
        cardCopied: cardCopied ?? false,
      },
    });

    return NextResponse.json({ meta });
  } catch (err) {
    console.error("PUT student-meta error:", err);
    return NextResponse.json({ error: "তথ্য সেভ করা যায়নি।" }, { status: 500 });
  }
}
