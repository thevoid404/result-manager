import { NextResponse } from "next/server";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { calculateFinalResults } from "@/lib/result-engine";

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

    const finalResults = calculateFinalResults({
      exams: bundle.exams,
      subjects: bundle.subjects,
      students: bundle.students,
      markEntries: bundle.markEntries,
      settings: bundle.classroom.settings,
    });

    return NextResponse.json({
      ...bundle,
      finalResults,
    });
  } catch (err) {
    console.error("GET results error:", err);
    return NextResponse.json({ error: "ফলাফল হিসাব করা যায়নি।" }, { status: 500 });
  }
}
