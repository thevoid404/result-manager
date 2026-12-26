import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const bulkMarksSchema = z.object({
  examId: z.string().min(1),
  subjectId: z.string().min(1),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        scores: z.record(
          z.string(),
          z.number().finite().min(0).max(500).nullable().optional()
        ),
        isAbsent: z.boolean(),
      })
    )
    .max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = bulkMarksSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "নম্বরের তথ্য সঠিক নয়।" },
        { status: 400 }
      );
    }

    const { examId, subjectId, entries } = parsed.data;
    if (entries.length === 0) {
      return NextResponse.json({ ok: true, savedCount: 0 });
    }

    const [exam, subject] = await Promise.all([
      prisma.exam.findFirst({
        where: { id: examId, classroomId: id },
        select: { id: true },
      }),
      prisma.subject.findFirst({
        where: { id: subjectId, classroomId: id },
        select: { id: true },
      }),
    ]);

    if (!exam || !subject) {
      return NextResponse.json(
        { error: "পরীক্ষা বা বিষয় পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const toDeleteStudentIds: string[] = [];
    const toUpsert: Array<{
      id: string;
      studentId: string;
      scoresJson: string;
      isAbsent: boolean;
    }> = [];

    for (const entry of entries) {
      const cleanedScores: Record<string, number> = {};
      if (!entry.isAbsent && entry.scores) {
        for (const [k, v] of Object.entries(entry.scores)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            cleanedScores[k] = v;
          }
        }
      }

      const hasAnyValue = Object.keys(cleanedScores).length > 0;
      if (!entry.isAbsent && !hasAnyValue) {
        toDeleteStudentIds.push(entry.studentId);
      } else {
        toUpsert.push({
          id: randomUUID(),
          studentId: entry.studentId,
          scoresJson: JSON.stringify(cleanedScores),
          isAbsent: entry.isAbsent,
        });
      }
    }

    const ops: Prisma.PrismaPromise<unknown>[] = [];

    if (toDeleteStudentIds.length > 0) {
      ops.push(
        prisma.markEntry.deleteMany({
          where: {
            examId,
            subjectId,
            studentId: { in: toDeleteStudentIds },
          },
        })
      );
    }

    if (toUpsert.length > 0) {
      const valuesSql = Prisma.join(
        toUpsert.map(
          (item) =>
            Prisma.sql`(${item.id}, ${examId}, ${item.studentId}, ${subjectId}, ${item.scoresJson}::jsonb, ${item.isAbsent}, NOW())`
        )
      );

      ops.push(
        prisma.$executeRaw`
          INSERT INTO "MarkEntry" ("id", "examId", "studentId", "subjectId", "scores", "isAbsent", "updatedAt")
          VALUES ${valuesSql}
          ON CONFLICT ("examId", "studentId", "subjectId")
          DO UPDATE SET
            "scores" = EXCLUDED."scores",
            "isAbsent" = EXCLUDED."isAbsent",
            "updatedAt" = NOW()
        `
      );
    }

    if (ops.length > 0) {
      await prisma.$transaction(ops);
    }

    return NextResponse.json({ ok: true, savedCount: entries.length });
  } catch (err) {
    console.error("POST /api/classrooms/[id]/marks/bulk error:", err);
    return NextResponse.json(
      { error: "নম্বর সেভ করা যায়নি।" },
      { status: 500 }
    );
  }
}
