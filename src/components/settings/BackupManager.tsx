"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Trash2 } from "lucide-react";

export function BackupManager({
  classroomId,
  classroomLabel,
}: {
  classroomId: string;
  classroomLabel: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const handleDeleteClass = async () => {
    if (
      !window.confirm(
        `আপনি কি নিশ্চিতভাবে "${classroomLabel}" শ্রেণি এবং এর সকল শিক্ষার্থী ও নম্বর স্থায়ীভাবে মুছে ফেলতে চান?`
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/classrooms/${classroomId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#111827]">ডেটা ব্যাকআপ ও এক্সপোর্ট</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          এই শ্রেণির সকল শিক্ষার্থী, নম্বর এবং ফলাফল যেকোনো সময় নিরাপদ ব্যাকআপ হিসেবে ডাউনলোড করে রাখুন।
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={`/api/classrooms/${classroomId}/export?format=json`}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0F6B4A] text-white text-sm font-semibold hover:bg-[#0B5339] shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>JSON ব্যাকআপ ডাউনলোড</span>
          </a>

          <a
            href={`/api/classrooms/${classroomId}/export?format=csv`}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-[#BCE3D0] bg-[#EAF6F0] text-[#0B4F36] text-sm font-semibold hover:bg-[#d8efe3]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>CSV (Excel) ডাউনলোড</span>
          </a>
        </div>
      </section>

      <section className="bg-white border border-red-200 rounded-xl p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-red-700">শ্রেণি মুছে ফেলুন</h3>
        <p className="text-xs text-slate-600">
          শ্রেণি মুছে ফেললে সকল শিক্ষার্থী, পরীক্ষা এবং নম্বর স্থায়ীভাবে মুছে যাবে। আগে JSON ব্যাকআপ নিয়ে নিন।
        </p>
        <button
          type="button"
          disabled={deleting}
          onClick={handleDeleteClass}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 text-sm font-medium hover:bg-red-100 cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-4 h-4" />
          <span>{deleting ? "মুছে ফেলা হচ্ছে..." : "এই শ্রেণি মুছে ফেলুন"}</span>
        </button>
      </section>
    </div>
  );
}
