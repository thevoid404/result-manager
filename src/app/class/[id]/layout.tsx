import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { normalizeSettings } from "@/lib/format";
import { ClassShell } from "@/components/ClassShell";

export const dynamic = "force-dynamic";

export default async function ClassLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const classroom = await prisma.classroom.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      section: true,
      groupName: true,
      academicYear: true,
      settings: true,
    },
  });

  if (!classroom) {
    notFound();
  }

  const settings = normalizeSettings(classroom.settings);

  return (
    <ClassShell
      classroomId={classroom.id}
      name={classroom.name}
      section={classroom.section}
      groupName={classroom.groupName}
      academicYear={classroom.academicYear}
      initialUseBanglaDigits={settings.useBanglaDigits}
    >
      {children}
    </ClassShell>
  );
}
