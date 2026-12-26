import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const patchStudentSchema = z.object({
  roll: z.number().int().min(1).max(9999).optional(),
  name: z.string().min(1).max(120).optional(),
  fatherName: z.string().max(120).optional().nullable(),
  motherName: z.string().max(120).optional().nullable(),
  status: z.enum(["active", "left"]).optional(),
  leftAfterExamOrder: z.number().int().min(0).max(50).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  try {
    const { id, studentId } = await context.params;
    const body = await req.json();
    const parsed = patchStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "অবৈধ তথ্য।" }, { status: 400 });
    }

    const existing = await prisma.student.findFirst({
      where: { id: studentId, classroomId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "শিক্ষার্থী পাওয়া যায়নি।" }, { status: 404 });
    }

    const updated = await prisma.student.update({
      where: { id: studentId },
      data: {
        ...(parsed.data.roll !== undefined ? { roll: parsed.data.roll } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
        ...(parsed.data.fatherName !== undefined
          ? { fatherName: parsed.data.fatherName?.trim() || null }
          : {}),
        ...(parsed.data.motherName !== undefined
          ? { motherName: parsed.data.motherName?.trim() || null }
          : {}),
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.leftAfterExamOrder !== undefined
          ? { leftAfterExamOrder: parsed.data.leftAfterExamOrder }
          : {}),
      },
    });

    return NextResponse.json({ student: updated });
  } catch (err) {
    console.error("PATCH student error:", err);
    return NextResponse.json({ error: "আপডেট করা যায়নি।" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; studentId: string }> }
) {
  try {
    const { id, studentId } = await context.params;
    const existing = await prisma.student.findFirst({
      where: { id: studentId, classroomId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "শিক্ষার্থী পাওয়া যায়নি।" }, { status: 404 });
    }
    await prisma.student.delete({ where: { id: studentId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE student error:", err);
    return NextResponse.json({ error: "মুছে ফেলা যায়নি।" }, { status: 500 });
  }
}
