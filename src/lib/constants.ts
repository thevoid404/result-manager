import type { ClassroomSettings, SubjectComponent } from "./types";

export const DEFAULT_CLASSROOM_SETTINGS: ClassroomSettings = {
  roundingMode: "decimal_2",
  finalAvgMethod: "grand_total_avg",
  useSubjectAverageForFinalPass: true,
  maxFailExcludedFromRank: 1,
  tieBreaker: "roll_asc",
  showGradeGpa: false,
  useBanglaDigits: true,
};

export const DEFAULT_SUBJECT_COMPONENTS: SubjectComponent[] = [
  { key: "eval", label: "মূল্যায়ন", max: 30, passMark: 0, enabled: true },
  { key: "cq", label: "সৃজন", max: 70, passMark: 0, enabled: true },
];

export const ALL_COMPONENT_PRESETS: SubjectComponent[] = [
  { key: "eval", label: "মূল্যায়ন", max: 30, passMark: 0, enabled: true },
  { key: "cq", label: "সৃজন", max: 70, passMark: 0, enabled: true },
  { key: "mcq", label: "বহুঃ", max: 30, passMark: 0, enabled: false },
  { key: "prac", label: "ব্যবঃ", max: 25, passMark: 0, enabled: false },
];

export const DEFAULT_EXAMS = [
  {
    name: "প্রস্তুতিমূলক পরীক্ষা",
    order: 1,
    evalLabel: "১ম মূল্যায়ন",
    includeInFinalAvg: true,
  },
  {
    name: "অর্ধ বার্ষিক / প্রাক নির্বাচনি পরীক্ষা",
    order: 2,
    evalLabel: "২য় মূল্যায়ন",
    includeInFinalAvg: true,
  },
  {
    name: "বার্ষিক / নির্বাচনি পরীক্ষা",
    order: 3,
    evalLabel: "৩য় মূল্যায়ন",
    includeInFinalAvg: true,
  },
];

export const MASTER_SUBJECTS: string[] = [
  "বাংলা / বাংলা ১ম পত্র",
  "বাংলা ২য় পত্র",
  "ইংরেজী ১ম পত্র",
  "ইংরেজী ২য় পত্র",
  "গণিত",
  "ইসলাম ও নৈতিক শিক্ষা",
  "তথ্য ও যোগাযোগ প্রযুক্তি",
  "সাধারণ বিজ্ঞান",
  "বাংলাদেশ ও বিশ্বপরিচয়",
  "পদার্থ / ভূগোল ও পরিবেশ / হিসাব বিজ্ঞান",
  "রসায়ন / বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা / ফিন্যান্স ও ব্যাংকিং",
  "জীববিজ্ঞান / অর্থনীতি / ব্যবসায় উদ্যোগ",
  "উচ্চতর গণিত / গার্হস্থ্যবিজ্ঞান / কৃষি শিক্ষা",
  "শারীরিক শিক্ষা, স্বাস্থ্যবিজ্ঞান ও খেলাধুলা",
  "ডায়েরী ও সহশিক্ষা কার্যক্রম মূল্যায়ন",
];

export const QUICK_CLASS_NAMES = ["৬ষ্ঠ", "৭ম", "৮ম", "৯ম", "১০ম"];
export const QUICK_SECTIONS = ["ক", "খ", "গ", "ঘ"];
export const QUICK_GROUPS = ["", "বিজ্ঞান", "মানবিক", "ব্যবসায় শিক্ষা"];

export const ROUNDING_MODE_LABELS: Record<ClassroomSettings["roundingMode"], string> = {
  decimal_2: "দশমিক ২ ঘর (যেমন ৬২২.৬৭)",
  decimal_1: "দশমিক ১ ঘর (যেমন ৬২২.৭)",
  round: "পূর্ণসংখ্যা (Round)",
  ceil: "উপরের পূর্ণসংখ্যা (Ceil)",
  floor: "নিচের পূর্ণসংখ্যা (Floor)",
};

export const SHORT_EXAM_TAB_FALLBACK = ["প্রস্তুতিমূলক", "অর্ধ বার্ষিক", "বার্ষিক"];
