import { notFound } from "next/navigation";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { ResultsListClient } from "@/components/results/ResultsListClient";

export const dynamic = "force-dynamic";

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bundle = await loadClassroomBundle(id);
  if (!bundle) notFound();

  return <ResultsListClient initialBundle={bundle} />;
}
