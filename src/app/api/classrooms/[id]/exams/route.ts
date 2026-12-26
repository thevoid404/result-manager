import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createExamSchema = z.object({
  name: z.string().min(1).max(120),
  evalLabel: z.string().min(1).max(60).optional(),
  includeInFinalAvg: z.boolean().optional(),
  totalWorkingDays: z.number().int().min(0).max(366).optional().nullable(),
  resultPublishDate: z.string().max(40).optional().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = createExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "পরীক্ষার নাম দিন।" }, { status: 400 });
    }

    const last = await prisma.exam.findFirst({
      where: { classroomId: id },
      orderBy: { order: "desc" },
    });
    const nextOrder = (last?.order ?? 0) + 1;

    const exam = await prisma.exam.create({
      data: {
        classroomId: id,
        name: parsed.data.name.trim(),
        order: nextOrder,
        evalLabel: parsed.data.evalLabel?.trim() || `${nextOrder}ম মূল্যায়ন`,
        includeInFinalAvg: parsed.data.includeInFinalAvg ?? true,
        totalWorkingDays: parsed.data.totalWorkingDays ?? null,
        resultPublishDate: parsed.data.resultPublishDate?.trim() || null,
      },
    });

    return NextResponse.json({ exam }, { status: 201 });
  } catch (err) {
    console.error("POST exam error:", err);
    return NextResponse.json({ error: "পরীক্ষা যোগ করা যায়নি।" }, { status: 500 });
  }
}
