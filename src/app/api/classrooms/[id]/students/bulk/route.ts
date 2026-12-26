import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const bulkStudentSchema = z.object({
  mode: z.enum(["append", "upsert_by_roll"]).default("upsert_by_roll"),
  students: z
    .array(
      z.object({
        roll: z.number().int().min(1).max(9999),
        name: z.string().min(1).max(120),
        fatherName: z.string().max(120).optional().nullable(),
        motherName: z.string().max(120).optional().nullable(),
      })
    )
    .min(1)
    .max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = bulkStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "তালিকার তথ্য সঠিক নয়।" }, { status: 400 });
    }

    const classroom = await prisma.classroom.findUnique({ where: { id } });
    if (!classroom) {
      return NextResponse.json({ error: "শ্রেণি পাওয়া যায়নি।" }, { status: 404 });
    }

    if (parsed.data.mode === "append") {
      await prisma.student.createMany({
        data: parsed.data.students.map((s) => ({
          classroomId: id,
          roll: s.roll,
          name: s.name.trim(),
          fatherName: s.fatherName?.trim() || null,
          motherName: s.motherName?.trim() || null,
          status: "active",
        })),
      });
    } else {
      // ১. আগে থেকেই কোন কোন রোল আছে তা এক কুয়েরিতে নিয়ে আসুন
      const existingStudents = await prisma.student.findMany({
        where: { classroomId: id },
        select: { id: true, roll: true },
      });

      const existingByRoll = new Map(existingStudents.map((s) => [s.roll, s.id]));

      const toCreate: {
        classroomId: string;
        roll: number;
        name: string;
        fatherName: string | null;
        motherName: string | null;
        status: string;
      }[] = [];

      const toUpdate: {
        id: string;
        name: string;
        fatherName?: string | null;
        motherName?: string | null;
      }[] = [];

      // ২. মেমোরিতেই নতুন আর পুরোনো আলাদা করুন
      for (const s of parsed.data.students) {
        const existingId = existingByRoll.get(s.roll);
        if (existingId) {
          toUpdate.push({
            id: existingId,
            name: s.name.trim(),
            ...(s.fatherName !== undefined ? { fatherName: s.fatherName?.trim() || null } : {}),
            ...(s.motherName !== undefined ? { motherName: s.motherName?.trim() || null } : {}),
          });
        } else {
          toCreate.push({
            classroomId: id,
            roll: s.roll,
            name: s.name.trim(),
            fatherName: s.fatherName?.trim() || null,
            motherName: s.motherName?.trim() || null,
            status: "active",
          });
        }
      }

      // ৩. ব্যাচ ট্রানজ্যাকশনে একসাথে চালান
      const ops: Prisma.PrismaPromise<unknown>[] = [];

      if (toCreate.length > 0) {
        ops.push(
          prisma.student.createMany({
            data: toCreate,
            skipDuplicates: true,
          })
        );
      }

      for (const s of toUpdate) {
        ops.push(
          prisma.student.update({
            where: { id: s.id },
            data: {
              name: s.name,
              ...(s.fatherName !== undefined ? { fatherName: s.fatherName } : {}),
              ...(s.motherName !== undefined ? { motherName: s.motherName } : {}),
            },
          })
        );
      }

      if (ops.length > 0) {
        await prisma.$transaction(ops);
      }
    }

    const results = await prisma.student.findMany({
      where: { classroomId: id },
      orderBy: { roll: "asc" },
    });

    return NextResponse.json({ students: results, savedCount: parsed.data.students.length });
  } catch (err) {
    console.error("POST bulk students error:", err);
    return NextResponse.json({ error: "শিক্ষার্থী তালিকা সেভ করা যায়নি।" }, { status: 500 });
  }
}
