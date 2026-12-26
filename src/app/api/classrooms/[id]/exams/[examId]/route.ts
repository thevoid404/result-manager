import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const patchExamSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  evalLabel: z.string().min(1).max(60).optional(),
  order: z.number().int().min(1).max(50).optional(),
  includeInFinalAvg: z.boolean().optional(),
  totalWorkingDays: z.number().int().min(0).max(366).optional().nullable(),
  resultPublishDate: z.string().max(40).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; examId: string }> }
) {
  try {
    const { id, examId } = await context.params;
    const body = await req.json();
    const parsed = patchExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "অবৈধ তথ্য।" }, { status: 400 });
    }

    const existing = await prisma.exam.findFirst({
      where: { id: examId, classroomId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "পরীক্ষা পাওয়া যায়নি।" }, { status: 404 });
    }

    const updated = await prisma.exam.update({
      where: { id: examId },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
        ...(parsed.data.evalLabel !== undefined ? { evalLabel: parsed.data.evalLabel.trim() } : {}),
        ...(parsed.data.order !== undefined ? { order: parsed.data.order } : {}),
        ...(parsed.data.includeInFinalAvg !== undefined
          ? { includeInFinalAvg: parsed.data.includeInFinalAvg }
          : {}),
        ...(parsed.data.totalWorkingDays !== undefined
          ? { totalWorkingDays: parsed.data.totalWorkingDays }
          : {}),
        ...(parsed.data.resultPublishDate !== undefined
          ? { resultPublishDate: parsed.data.resultPublishDate?.trim() || null }
          : {}),
      },
    });

    return NextResponse.json({ exam: updated });
  } catch (err) {
    console.error("PATCH exam error:", err);
    return NextResponse.json({ error: "পরীক্ষা আপডেট করা যায়নি।" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; examId: string }> }
) {
  try {
    const { id, examId } = await context.params;
    const existing = await prisma.exam.findFirst({
      where: { id: examId, classroomId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "পরীক্ষা পাওয়া যায়নি।" }, { status: 404 });
    }
    await prisma.exam.delete({ where: { id: examId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE exam error:", err);
    return NextResponse.json({ error: "পরীক্ষা মুছে ফেলা যায়নি।" }, { status: 500 });
  }
}
