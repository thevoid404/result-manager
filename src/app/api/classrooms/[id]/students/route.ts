import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createStudentSchema = z.object({
  roll: z.number().int().min(1).max(9999),
  name: z.string().min(1).max(120),
  fatherName: z.string().max(120).optional().nullable(),
  motherName: z.string().max(120).optional().nullable(),
  status: z.enum(["active", "left"]).optional(),
  leftAfterExamOrder: z.number().int().min(0).max(50).optional().nullable(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const students = await prisma.student.findMany({
      where: { classroomId: id },
      orderBy: { roll: "asc" },
    });
    return NextResponse.json({ students });
  } catch (err) {
    console.error("GET /api/classrooms/[id]/students error:", err);
    return NextResponse.json({ error: "শিক্ষার্থী তালিকা লোড করা যায়নি।" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "রোল ও শিক্ষার্থীর নাম দিন।" }, { status: 400 });
    }

    const student = await prisma.student.create({
      data: {
        classroomId: id,
        roll: parsed.data.roll,
        name: parsed.data.name.trim(),
        fatherName: parsed.data.fatherName?.trim() || null,
        motherName: parsed.data.motherName?.trim() || null,
        status: parsed.data.status ?? "active",
        leftAfterExamOrder: parsed.data.leftAfterExamOrder ?? null,
      },
    });

    return NextResponse.json({ student }, { status: 201 });
  } catch (err) {
    console.error("POST /api/classrooms/[id]/students error:", err);
    return NextResponse.json({ error: "শিক্ষার্থী যোগ করা যায়নি।" }, { status: 500 });
  }
}
