import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizeComponents } from "@/lib/format";

const componentSchema = z.object({
  key: z.string().min(1).max(30),
  label: z.string().min(1).max(40),
  max: z.number().min(0).max(500),
  passMark: z.number().min(0).max(500),
  enabled: z.boolean().optional(),
});

const patchSubjectSchema = z.union([
  z.object({
    applyToAll: z.literal(true),
    fullMarks: z.number().int().min(1).max(500),
    passMark: z.number().int().min(0).max(500),
    passRule: z.enum(["combined", "individual"]),
    components: z.array(componentSchema).min(1).max(6),
  }),
  z.object({
    applyToAll: z.literal(false).optional(),
    subjectId: z.string().min(1),
    name: z.string().min(1).max(150).optional(),
    isEnabled: z.boolean().optional(),
    fullMarks: z.number().int().min(1).max(500).optional(),
    passMark: z.number().int().min(0).max(500).optional(),
    passRule: z.enum(["combined", "individual"]).optional(),
    components: z.array(componentSchema).min(1).max(6).optional(),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSubjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "বিষয়ের তথ্য সঠিক নয়।" }, { status: 400 });
    }

    if (parsed.data.applyToAll) {
      await prisma.subject.updateMany({
        where: { classroomId: id },
        data: {
          fullMarks: parsed.data.fullMarks,
          passMark: parsed.data.passMark,
          passRule: parsed.data.passRule,
          components: parsed.data.components as unknown as Prisma.InputJsonValue,
        },
      });
    } else {
      const existing = await prisma.subject.findFirst({
        where: { id: parsed.data.subjectId, classroomId: id },
      });
      if (!existing) {
        return NextResponse.json({ error: "বিষয় পাওয়া যায়নি।" }, { status: 404 });
      }

      await prisma.subject.update({
        where: { id: parsed.data.subjectId },
        data: {
          ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
          ...(parsed.data.isEnabled !== undefined ? { isEnabled: parsed.data.isEnabled } : {}),
          ...(parsed.data.fullMarks !== undefined ? { fullMarks: parsed.data.fullMarks } : {}),
          ...(parsed.data.passMark !== undefined ? { passMark: parsed.data.passMark } : {}),
          ...(parsed.data.passRule !== undefined ? { passRule: parsed.data.passRule } : {}),
          ...(parsed.data.components !== undefined
            ? { components: parsed.data.components as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
    }

    const subjects = await prisma.subject.findMany({
      where: { classroomId: id },
      orderBy: { displayOrder: "asc" },
    });

    return NextResponse.json({
      subjects: subjects.map((s) => ({
        ...s,
        passRule: s.passRule === "individual" ? "individual" : "combined",
        components: normalizeComponents(s.components),
      })),
    });
  } catch (err) {
    console.error("PATCH subjects error:", err);
    return NextResponse.json({ error: "বিষয় আপডেট করা যায়নি।" }, { status: 500 });
  }
}
