import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const saveMarksSchema = z.object({
  examId: z.string().min(1),
  subjectId: z.string().min(1),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        scores: z.record(z.string(), z.number().finite().min(0).max(500).nullable().optional()),
        isAbsent: z.boolean(),
      })
    )
    .max(500),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const examId = url.searchParams.get("examId");
    const subjectId = url.searchParams.get("subjectId");

    if (!examId) {
      return NextResponse.json({ error: "examId প্রয়োজন।" }, { status: 400 });
    }

    const exam = await prisma.exam.findFirst({ where: { id: examId, classroomId: id } });
    if (!exam) {
      return NextResponse.json({ error: "পরীক্ষা পাওয়া যায়নি।" }, { status: 404 });
    }

    const entries = await prisma.markEntry.findMany({
      where: {
        examId,
        ...(subjectId ? { subjectId } : {}),
      },
    });

    return NextResponse.json({ entries });
  } catch (err) {
    console.error("GET marks error:", err);
    return NextResponse.json({ error: "নম্বর লোড করা যায়নি।" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = saveMarksSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "নম্বরের তথ্য সঠিক নয়।" }, { status: 400 });
    }

    const { examId, subjectId, entries } = parsed.data;

    const [exam, subject] = await Promise.all([
      prisma.exam.findFirst({ where: { id: examId, classroomId: id } }),
      prisma.subject.findFirst({ where: { id: subjectId, classroomId: id } }),
    ]);
    if (!exam || !subject) {
      return NextResponse.json({ error: "পরীক্ষা বা বিষয় পাওয়া যায়নি।" }, { status: 404 });
    }

    if (entries.length > 0) {
      const studentIds = entries.map((e) => e.studentId);
      const existingMarks = await prisma.markEntry.findMany({
        where: {
          examId,
          subjectId,
          studentId: { in: studentIds },
        },
        select: { id: true, studentId: true },
      });
      const existingByStudentId = new Map(
        existingMarks.map((m) => [m.studentId, m.id])
      );

      const toDeleteStudentIds: string[] = [];
      const toCreate: Prisma.MarkEntryCreateManyInput[] = [];
      const toUpdate: Array<{
        id: string;
        scores: Prisma.InputJsonValue;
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
        const existingId = existingByStudentId.get(entry.studentId);

        if (!entry.isAbsent && !hasAnyValue) {
          // Delete row so missing stays strictly null/not_entered
          if (existingId) {
            toDeleteStudentIds.push(entry.studentId);
          }
        } else if (existingId) {
          toUpdate.push({
            id: existingId,
            scores: cleanedScores as unknown as Prisma.InputJsonValue,
            isAbsent: entry.isAbsent,
          });
        } else {
          toCreate.push({
            examId,
            studentId: entry.studentId,
            subjectId,
            scores: cleanedScores as unknown as Prisma.InputJsonValue,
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

      if (toCreate.length > 0) {
        ops.push(
          prisma.markEntry.createMany({
            data: toCreate,
            skipDuplicates: true,
          })
        );
      }

      for (const item of toUpdate) {
        ops.push(
          prisma.markEntry.update({
            where: { id: item.id },
            data: {
              scores: item.scores,
              isAbsent: item.isAbsent,
            },
          })
        );
      }

      if (ops.length > 0) {
        await prisma.$transaction(ops);
      }
    }

    return NextResponse.json({ ok: true, savedCount: entries.length });
  } catch (err) {
    console.error("PUT marks error:", err);
    return NextResponse.json({ error: "নম্বর সেভ করা যায়নি।" }, { status: 500 });
  }
}
