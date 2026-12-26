import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { normalizeSettings } from "@/lib/format";

const settingsPatchSchema = z.object({
  roundingMode: z.enum(["decimal_2", "decimal_1", "round", "ceil", "floor"]).optional(),
  finalAvgMethod: z.enum(["grand_total_avg", "sum_of_subject_avgs"]).optional(),
  useSubjectAverageForFinalPass: z.boolean().optional(),
  maxFailExcludedFromRank: z.number().int().min(0).max(15).optional(),
  tieBreaker: z.enum(["roll_asc", "math_english_desc"]).optional(),
  showGradeGpa: z.boolean().optional(),
  useBanglaDigits: z.boolean().optional(),
});

const patchClassroomSchema = z.object({
  academicYear: z.string().min(4).max(12).optional(),
  name: z.string().min(1).max(60).optional(),
  section: z.string().min(1).max(30).optional(),
  groupName: z.string().max(60).optional().nullable(),
  settings: settingsPatchSchema.optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bundle = await loadClassroomBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "শ্রেণি পাওয়া যায়নি।" }, { status: 404 });
    }
    return NextResponse.json(bundle);
  } catch (err) {
    console.error("GET /api/classrooms/[id] error:", err);
    return NextResponse.json({ error: "ডাটা লোড করা যায়নি।" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchClassroomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "অবৈধ তথ্য।" }, { status: 400 });
    }

    const existing = await prisma.classroom.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "শ্রেণি পাওয়া যায়নি।" }, { status: 404 });
    }

    const mergedSettings = parsed.data.settings
      ? {
          ...normalizeSettings(existing.settings),
          ...parsed.data.settings,
        }
      : undefined;

    const updated = await prisma.classroom.update({
      where: { id },
      data: {
        ...(parsed.data.academicYear !== undefined
          ? { academicYear: parsed.data.academicYear.trim() }
          : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
        ...(parsed.data.section !== undefined ? { section: parsed.data.section.trim() } : {}),
        ...(parsed.data.groupName !== undefined
          ? { groupName: parsed.data.groupName?.trim() || null }
          : {}),
        ...(mergedSettings
          ? { settings: mergedSettings as unknown as Prisma.InputJsonValue }
          : {}),
      },
    });

    return NextResponse.json({
      classroom: {
        id: updated.id,
        academicYear: updated.academicYear,
        name: updated.name,
        section: updated.section,
        groupName: updated.groupName,
        settings: normalizeSettings(updated.settings),
      },
    });
  } catch (err) {
    console.error("PATCH /api/classrooms/[id] error:", err);
    return NextResponse.json({ error: "আপডেট করা যায়নি।" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.classroom.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/classrooms/[id] error:", err);
    return NextResponse.json({ error: "শ্রেণি মুছে ফেলা যায়নি।" }, { status: 500 });
  }
}
