export type RoundingMode = "decimal_2" | "decimal_1" | "round" | "ceil" | "floor";

export type FinalAvgMethod = "grand_total_avg" | "sum_of_subject_avgs";

export type TieBreaker = "roll_asc" | "math_english_desc";

export type PassRule = "combined" | "individual";

export type ComponentKey = "eval" | "cq" | "mcq" | "prac" | string;

export interface ClassroomSettings {
  roundingMode: RoundingMode;
  finalAvgMethod: FinalAvgMethod;
  useSubjectAverageForFinalPass: boolean;
  maxFailExcludedFromRank: number;
  tieBreaker: TieBreaker;
  showGradeGpa: boolean;
  useBanglaDigits: boolean;
}

export interface SubjectComponent {
  key: ComponentKey;
  label: string;
  max: number;
  passMark: number;
  enabled?: boolean;
}

export interface SubjectData {
  id: string;
  classroomId: string;
  name: string;
  displayOrder: number;
  isEnabled: boolean;
  fullMarks: number;
  passMark: number;
  passRule: PassRule;
  components: SubjectComponent[];
}

export interface StudentData {
  id: string;
  classroomId: string;
  roll: number;
  name: string;
  fatherName: string | null;
  motherName: string | null;
  status: "active" | "left";
  leftAfterExamOrder: number | null;
}

export interface ExamData {
  id: string;
  classroomId: string;
  name: string;
  order: number;
  evalLabel: string;
  includeInFinalAvg: boolean;
  totalWorkingDays: number | null;
  resultPublishDate: string | null;
}

export type ScoreMap = Record<string, number | null | undefined>;

export interface MarkEntryData {
  id?: string;
  examId: string;
  studentId: string;
  subjectId: string;
  scores: ScoreMap;
  isAbsent: boolean;
}

export interface StudentExamMetaData {
  id?: string;
  examId: string;
  studentId: string;
  daysPresent: number | null;
  teacherRemark: string | null;
  cardCopied: boolean;
}

export interface ClassroomData {
  id: string;
  academicYear: string;
  name: string;
  section: string;
  groupName: string | null;
  settings: ClassroomSettings;
  createdAt?: string;
}

export type SubjectMarkStatus = "graded" | "absent" | "not_entered";

export interface SubjectExamResult {
  subjectId: string;
  status: SubjectMarkStatus;
  scores: ScoreMap;
  total: number | null;
  isPassed: boolean | null;
  failedComponents: string[];
  grade: string | null;
  gpa: number | null;
}

export interface StudentExamResult {
  studentId: string;
  roll: number;
  name: string;
  status: "active" | "left";
  subjectResults: Record<string, SubjectExamResult>;
  enteredSubjectCount: number;
  missingSubjectIds: string[];
  grandTotal: number;
  fullMarksTotal: number;
  failCount: number;
  failedSubjectIds: string[];
  gpa: number | null;
  grade: string | null;
  meritRank: number | null;
  isExcludedFromRank: boolean;
}

export interface FailBucket<T> {
  failCount: number;
  label: string;
  students: T[];
}

export interface ExamCalculationOutput {
  examId: string;
  activeStudentCount: number;
  activeSubjectIds: string[];
  subjectHighest: Record<string, number | null>;
  studentResults: StudentExamResult[];
  studentResultMap: Record<string, StudentExamResult>;
  rankedStudents: StudentExamResult[];
  failBuckets: FailBucket<StudentExamResult>[];
  passCount: number;
  failCount: number;
}

export interface FinalSubjectResult {
  subjectId: string;
  examTotals: Record<string, number | null>;
  examStatuses: Record<string, SubjectMarkStatus>;
  examPassed: Record<string, boolean | null>;
  examCountConsidered: number;
  rawAverage: number | null;
  subjectAverage: number | null;
  isPassed: boolean | null;
  recoveredByAverage: boolean;
  grade: string | null;
  gpa: number | null;
}

export interface StudentFinalResult {
  studentId: string;
  roll: number;
  name: string;
  examGrandTotals: Record<string, number | null>;
  sumOfExamTotals: number;
  rawFinalAverage: number;
  finalAverage: number;
  subjectResults: Record<string, FinalSubjectResult>;
  failCount: number;
  failedSubjectIds: string[];
  recoveredSubjectIds: string[];
  gpa: number | null;
  grade: string | null;
  meritRank: number | null;
  isExcludedFromRank: boolean;
}

export interface FinalCalculationOutput {
  includedExamIds: string[];
  finalActiveSubjectIds: string[];
  activeStudentCount: number;
  finalSubjectHighest: Record<string, number | null>;
  examCalculations: Record<string, ExamCalculationOutput>;
  studentResults: StudentFinalResult[];
  studentResultMap: Record<string, StudentFinalResult>;
  rankedStudents: StudentFinalResult[];
  failBuckets: FailBucket<StudentFinalResult>[];
  passCount: number;
  failCount: number;
}

export interface ClassroomBundle {
  classroom: ClassroomData;
  subjects: SubjectData[];
  students: StudentData[];
  exams: ExamData[];
  markEntries: MarkEntryData[];
  studentMetas: StudentExamMetaData[];
}
