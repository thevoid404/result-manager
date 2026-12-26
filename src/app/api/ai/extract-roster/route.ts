import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_FILES = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per image

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY সেট করা নেই। .env ফাইলে Gemini API Key যোগ করে সার্ভার রিস্টার্ট করুন।",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const files = formData
      .getAll("files")
      .filter((item): item is File => item instanceof File && item.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "অন্তত একটি ছবি আপলোড করুন।" },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `একবারে সর্বোচ্চ ${MAX_FILES}টি ছবি আপলোড করা যাবে।` },
        { status: 400 }
      );
    }

    const imageParts = [];
    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
        return NextResponse.json(
          { error: "শুধুমাত্র JPG, PNG অথবা WEBP ছবি আপলোড করুন।" },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: "প্রতিটি ছবির সাইজ ১০ মেগাবাইটের কম হতে হবে।" },
          { status: 400 }
        );
      }
      const bytes = await file.arrayBuffer();
      const base64 = Buffer.from(bytes).toString("base64");
      imageParts.push({
        inlineData: {
          mimeType: file.type === "image/jpg" ? "image/jpeg" : file.type,
          data: base64,
        },
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

    const prompt =
      "You are extracting a Bangladeshi school student roster from uploaded photos of attendance registers or admit cards. " +
      "Carefully read every handwritten or printed student row across all images. " +
      "Convert any Bengali digits (০-৯) in roll numbers into standard integers. " +
      "Preserve each student's name (and father's / mother's name if clearly visible) in its original Bengali or English script. " +
      "Do not invent missing students or duplicate identical rows that overlap across photos. " +
      "Sort the output by roll number ascending.";

    const response = await ai.models.generateContent({
      model,
      contents: [{ text: prompt }, ...imageParts],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            students: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  roll: { type: Type.INTEGER },
                  name: { type: Type.STRING },
                  fatherName: { type: Type.STRING },
                  motherName: { type: Type.STRING },
                },
                required: ["roll", "name"],
              },
            },
          },
          required: ["students"],
        },
      },
    });

    const text = response.text;
    if (!text) {
      return NextResponse.json(
        { error: "ছবি থেকে কোনো তালিকা পাওয়া যায়নি।" },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(text) as {
      students?: Array<{
        roll?: number;
        name?: string;
        fatherName?: string;
        motherName?: string;
      }>;
    };

    const students = (parsed.students ?? [])
      .filter((s) => typeof s.name === "string" && s.name.trim().length > 0)
      .map((s) => ({
        roll: typeof s.roll === "number" && Number.isFinite(s.roll) ? Math.round(s.roll) : 0,
        name: s.name!.trim(),
        fatherName: s.fatherName?.trim() || "",
        motherName: s.motherName?.trim() || "",
      }))
      .sort((a, b) => a.roll - b.roll);

    return NextResponse.json({ students });
  } catch (err) {
    console.error("POST /api/ai/extract-roster error:", err);
    return NextResponse.json(
      { error: "ছবি বিশ্লেষণ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।" },
      { status: 500 }
    );
  }
}

