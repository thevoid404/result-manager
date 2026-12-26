import type { ClassroomSettings, SubjectComponent } from "./types";

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const BANGLA_TO_ENGLISH_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BANGLA_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => BANGLA_TO_ENGLISH_MAP[d] ?? d);
}

export function formatNumber(
  value: number | string | null | undefined,
  useBanglaDigits = true,
  options?: { decimals?: number; trimTrailingZeros?: boolean }
): string {
  if (value === null || value === undefined || value === "") return "";
  let str: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    if (options?.decimals !== undefined) {
      str = value.toFixed(options.decimals);
      if (options.trimTrailingZeros) {
        str = str.replace(/\.?0+$/, "");
      }
    } else {
      str = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
    }
  } else {
    str = value;
  }
  return useBanglaDigits ? toBanglaDigits(str) : str;
}

export function formatPercent(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
  useBanglaDigits = true
): string {
  if (
    numerator === null ||
    numerator === undefined ||
    denominator === null ||
    denominator === undefined ||
    denominator <= 0
  ) {
    return "";
  }
  const pct = (numerator / denominator) * 100;
  const formatted = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, "");
  return `${useBanglaDigits ? toBanglaDigits(formatted) : formatted}%`;
}

export function parseNumericInput(raw: string): number | null {
  const normalized = toEnglishDigits(raw).trim();
  if (normalized === "") return null;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

export function normalizeSettings(raw: unknown): ClassroomSettings {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const roundingMode =
    obj.roundingMode === "decimal_2" ||
    obj.roundingMode === "decimal_1" ||
    obj.roundingMode === "round" ||
    obj.roundingMode === "ceil" ||
    obj.roundingMode === "floor"
      ? obj.roundingMode
      : "decimal_2";

  const finalAvgMethod =
    obj.finalAvgMethod === "grand_total_avg" || obj.finalAvgMethod === "sum_of_subject_avgs"
      ? obj.finalAvgMethod
      : "grand_total_avg";

  const tieBreaker =
    obj.tieBreaker === "roll_asc" || obj.tieBreaker === "math_english_desc"
      ? obj.tieBreaker
      : "roll_asc";

  return {
    roundingMode,
    finalAvgMethod,
    useSubjectAverageForFinalPass:
      typeof obj.useSubjectAverageForFinalPass === "boolean"
        ? obj.useSubjectAverageForFinalPass
        : true,
    maxFailExcludedFromRank:
      typeof obj.maxFailExcludedFromRank === "number" && Number.isFinite(obj.maxFailExcludedFromRank)
        ? Math.max(0, Math.floor(obj.maxFailExcludedFromRank))
        : 1,
    tieBreaker,
    showGradeGpa: typeof obj.showGradeGpa === "boolean" ? obj.showGradeGpa : false,
    useBanglaDigits: typeof obj.useBanglaDigits === "boolean" ? obj.useBanglaDigits : true,
  };
}

export function normalizeComponents(raw: unknown): SubjectComponent[] {
  if (!Array.isArray(raw)) {
    return [
      { key: "eval", label: "মূল্যায়ন", max: 30, passMark: 0, enabled: true },
      { key: "cq", label: "সৃজন", max: 70, passMark: 0, enabled: true },
    ];
  }
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      key: String(item.key ?? "eval"),
      label: String(item.label ?? ""),
      max: typeof item.max === "number" && Number.isFinite(item.max) ? item.max : 0,
      passMark:
        typeof item.passMark === "number" && Number.isFinite(item.passMark) ? item.passMark : 0,
      enabled: typeof item.enabled === "boolean" ? item.enabled : true,
    }));
}

export function getActiveComponents(components: SubjectComponent[]): SubjectComponent[] {
  return components.filter((c) => c.enabled !== false);
}

export function getShortExamLabel(name: string, fallbackIndex: number): string {
  const lower = name.trim();
  if (lower.includes("প্রস্তুতিমূলক")) return "প্রস্তুতিমূলক";
  if (lower.includes("অর্ধ বার্ষিক") || lower.includes("অর্ধবার্ষিক")) return "অর্ধ বার্ষিক";
  if (lower.includes("প্রাক নির্বাচনি")) return "প্রাক নির্বাচনি";
  if (lower.includes("বার্ষিক")) return "বার্ষিক";
  if (lower.includes("নির্বাচনি")) return "নির্বাচনি";
  if (lower.length > 14) return `${lower.slice(0, 12)}…`;
  return lower || `পরীক্ষা ${fallbackIndex + 1}`;
}

export function getFailBucketLabel(failCount: number, useBanglaDigits = true): string {
  const num = useBanglaDigits ? toBanglaDigits(failCount) : String(failCount);
  return `${num} বিষয়ে ফেল`;
}
