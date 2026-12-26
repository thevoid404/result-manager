import { PrismaClient, type Prisma } from "@prisma/client";
import { createClassroomWithDefaults } from "../src/lib/classroom-seed";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.classroom.findFirst({
    where: {
      academicYear: "2026",
      name: "৬ষ্ঠ",
      section: "খ",
    },
  });

  if (existing) {
    console.log("Demo classroom ৬ষ্ঠ - খ (2026) already exists:", existing.id);
    return;
  }

  const classroom = await createClassroomWithDefaults(prisma, {
    academicYear: "2026",
    name: "৬ষ্ঠ",
    section: "খ",
    groupName: null,
  });

  const exams = classroom.exams;
  const subjects = classroom.subjects;
  const byOrder = (order: number) => subjects.find((s) => s.displayOrder === order)!;

  // Update exam dates & working days similar to the physical result card
  await prisma.exam.update({
    where: { id: exams[0].id },
    data: { totalWorkingDays: 71, resultPublishDate: "১৪/০৫/২৬" },
  });
  await prisma.exam.update({
    where: { id: exams[1].id },
    data: { totalWorkingDays: 64, resultPublishDate: "২২/০৯/২৬" },
  });
  await prisma.exam.update({
    where: { id: exams[2].id },
    data: { totalWorkingDays: null, resultPublishDate: "২৮/১২/২৬" },
  });

  // Create sample students (Roll 1 matches the uploaded card photo: 566 / 635 / 667 -> 622.67)
  const sampleStudents = [
    { roll: 1, name: "তানভীর আহমেদ", fatherName: "মোঃ করিম আহমেদ", motherName: "নাসরিন বেগম", status: "active", leftAfterExamOrder: null },
    { roll: 2, name: "সাদিয়া ইসলাম", fatherName: "মোঃ রফিকুল ইসলাম", motherName: "সালমা খাতুন", status: "active", leftAfterExamOrder: null },
    { roll: 3, name: "রাফি হাসান", fatherName: "মোঃ জহিরুল হাসান", motherName: "রোকসানা আক্তার", status: "active", leftAfterExamOrder: null },
    { roll: 4, name: "নুসরাত জাহান", fatherName: "মোঃ আবুল কালাম", motherName: "ফরিদা ইয়াসমিন", status: "active", leftAfterExamOrder: null },
    { roll: 5, name: "ইমরান হোসেন", fatherName: "মোঃ দেলোয়ার হোসেন", motherName: "মিনা বেগম", status: "left", leftAfterExamOrder: 2 },
  ];

  const createdStudents = [];
  for (const s of sampleStudents) {
    createdStudents.push(
      await prisma.student.create({
        data: {
          classroomId: classroom.id,
          ...s,
        },
      })
    );
  }

  // Exact photo totals for Roll 1:
  // Exam 1: 566, Exam 2: 635, Exam 3: 667 => average 622.67
  // English 2nd (order 4): 29 / 42 / 31 => average 34 (recoveredByAverage!)
  // Subjects 10, 11, 12, 14 remain blank (unused!)
  const roll1Marks: Array<{ order: number; e1: [number, number]; e2: [number, number]; e3: [number, number] }> = [
    { order: 1, e1: [20, 33], e2: [23, 40], e3: [21, 42] }, // 53, 63, 63
    { order: 2, e1: [12, 22], e2: [11, 27], e3: [11, 25] }, // 34, 38, 36
    { order: 3, e1: [15, 41], e2: [23, 44], e3: [22, 48] }, // 56, 67, 70
    { order: 4, e1: [9, 20], e2: [9, 33], e3: [12, 19] },  // 29, 42, 31 (avg 34 -> গড়ে পাস)
    { order: 5, e1: [23, 41], e2: [25, 49], e3: [27, 43] }, // 64, 74, 70
    { order: 6, e1: [25, 43], e2: [10, 49], e3: [22, 53] }, // 68, 59, 75
    { order: 7, e1: [12, 27], e2: [15, 35], e3: [21, 32] }, // 39, 50, 53
    { order: 8, e1: [23, 35], e2: [23, 51], e3: [24, 49] }, // 58, 74, 73
    { order: 9, e1: [18, 38], e2: [18, 46], e3: [24, 52] }, // 56, 64, 76
    { order: 13, e1: [18, 46], e2: [20, 51], e3: [20, 55] }, // 64, 71, 75
    { order: 15, e1: [13, 32], e2: [12, 21], e3: [13, 32] }, // 45, 33, 45
  ];
  // Check sums:
  // e1: 53+34+56+29+64+68+39+58+56+64+45 = 566
  // e2: 63+38+67+42+74+59+50+74+64+71+33 = 635
  // e3: 63+36+70+31+70+75+53+73+76+75+45 = 667
  // (566 + 635 + 667) / 3 = 1868 / 3 = 622.6666... => 622.67

  const markRows: Prisma.MarkEntryCreateManyInput[] = [];
  const activeOrders = roll1Marks.map((m) => m.order);

  for (const row of roll1Marks) {
    const subjectId = byOrder(row.order).id;
    markRows.push(
      { examId: exams[0].id, studentId: createdStudents[0].id, subjectId, scores: { eval: row.e1[0], cq: row.e1[1] }, isAbsent: false },
      { examId: exams[1].id, studentId: createdStudents[0].id, subjectId, scores: { eval: row.e2[0], cq: row.e2[1] }, isAbsent: false },
      { examId: exams[2].id, studentId: createdStudents[0].id, subjectId, scores: { eval: row.e3[0], cq: row.e3[1] }, isAbsent: false }
    );
  }

  // Other sample students
  const offsets: Array<{ studentIdx: number; delta: number; failOrders?: number[]; absentExam3?: boolean }> = [
    { studentIdx: 1, delta: 4 },
    { studentIdx: 2, delta: -6, failOrders: [4] },
    { studentIdx: 3, delta: -12, failOrders: [4, 5] },
    { studentIdx: 4, delta: -4, absentExam3: true },
  ];

  for (const cfg of offsets) {
    const student = createdStudents[cfg.studentIdx];
    for (const order of activeOrders) {
      const base = roll1Marks.find((m) => m.order === order)!;
      const subjectId = byOrder(order).id;
      const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
      const forceFail = cfg.failOrders?.includes(order);

      const makeScore = (pair: [number, number]) => ({
        eval: forceFail ? 8 : clamp(pair[0] + Math.round(cfg.delta * 0.3), 30),
        cq: forceFail ? 15 : clamp(pair[1] + Math.round(cfg.delta * 0.7), 70),
      });

      markRows.push(
        { examId: exams[0].id, studentId: student.id, subjectId, scores: makeScore(base.e1), isAbsent: false },
        { examId: exams[1].id, studentId: student.id, subjectId, scores: makeScore(base.e2), isAbsent: false }
      );
      if (!cfg.absentExam3) {
        markRows.push({
          examId: exams[2].id,
          studentId: student.id,
          subjectId,
          scores: makeScore(base.e3),
          isAbsent: false,
        });
      }
    }
  }

  await prisma.markEntry.createMany({ data: markRows });

  // Sample meta for Roll 1
  await prisma.studentExamMeta.createMany({
    data: [
      { examId: exams[0].id, studentId: createdStudents[0].id, daysPresent: 45, teacherRemark: "ইংরেজীতে দুর্বল, জোর দিতে হবে", cardCopied: true },
      { examId: exams[1].id, studentId: createdStudents[0].id, daysPresent: 59, teacherRemark: "আরও ভালো করতে হবে", cardCopied: false },
      { examId: exams[2].id, studentId: createdStudents[0].id, daysPresent: 53, teacherRemark: null, cardCopied: false },
    ],
  });

  console.log("Seeded demo classroom:", classroom.id);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
