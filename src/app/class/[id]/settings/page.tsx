import { notFound } from "next/navigation";
import { loadClassroomBundle } from "@/lib/classroom-loader";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bundle = await loadClassroomBundle(id);
  if (!bundle) notFound();

  return <SettingsClient initialBundle={bundle} />;
}
