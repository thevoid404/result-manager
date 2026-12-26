import { notFound } from "next/navigation";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { ResultCardClient } from "@/components/results/ResultCardClient";

export const dynamic = "force-dynamic";

export default async function ResultCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; studentId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id, studentId } = await params;
  const { tab } = await searchParams;
  const bundle = await loadClassroomBundle(id);
  if (!bundle) notFound();

  return (
    <ResultCardClient
      initialBundle={bundle}
      studentId={studentId}
      initialTab={tab}
    />
  );
}
