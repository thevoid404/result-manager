import { notFound } from "next/navigation";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { MarkEntryClient } from "@/components/marks/MarkEntryClient";

export const dynamic = "force-dynamic";

export default async function MarksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bundle = await loadClassroomBundle(id);
  if (!bundle) notFound();

  return <MarkEntryClient initialBundle={bundle} />;
}
