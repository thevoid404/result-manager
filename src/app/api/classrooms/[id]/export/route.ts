import { NextResponse } from "next/server";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { calculateFinalResults } from "@/lib/result-engine";

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const format = url.searchParams.get("format") === "csv" ? "csv" : "json";

    const bundle = await loadClassroomBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "শ্রেণি পাওয়া যায়নি।" }, { status: 404 });
    }

    const safeName = `${bundle.classroom.name}-${bundle.classroom.section}-${bundle.classroom.academicYear}`
      .replace(/[^\w\u0980-\u09FF-]+/g, "_");

    if (format === "json") {
      return new NextResponse(JSON.stringify(bundle, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="result-backup-${encodeURIComponent(safeName)}.json"`,
        },
      });
    }

    const finalResults = calculateFinalResults({
      exams: bundle.exams,
      subjects: bundle.subjects,
      students: bundle.students,
      markEntries: bundle.markEntries,
      settings: bundle.classroom.settings,
    });

    const examHeaders = bundle.exams.map((e) => e.name);
    const header = [
      "Roll",
      "Name",
      "Status",
      ...examHeaders,
      "Final Average",
      "Fail Count",
      "Merit Rank",
      "GPA",
      "Grade",
    ];

    const rows = bundle.students.map((st) => {
      const f = finalResults.studentResultMap[st.id];
      const examTotals = bundle.exams.map(
        (e) => finalResults.examCalculations[e.id]?.studentResultMap[st.id]?.grandTotal ?? ""
      );
      return [
        st.roll,
        st.name,
        st.status,
        ...examTotals,
        f ? f.finalAverage : "",
        f ? f.failCount : "",
        f?.meritRank ?? "",
        f?.gpa ?? "",
        f?.grade ?? "",
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csv = "\uFEFF" + [header.map(escapeCsv).join(","), ...rows].join("\r\n");

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="result-export-${encodeURIComponent(safeName)}.csv"`,
      },
    });
  } catch (err) {
    console.error("GET export error:", err);
    return NextResponse.json({ error: "এক্সপোর্ট করা যায়নি।" }, { status: 500 });
  }
}
