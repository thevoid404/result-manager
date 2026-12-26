import type { ScoreMap } from "./types";

export interface DraftMarkItem {
  studentId: string;
  scores: ScoreMap;
  isAbsent: boolean;
}

export interface OfflineDraftPayload {
  classroomId: string;
  examId: string;
  subjectId: string;
  entries: DraftMarkItem[];
  savedAt: string;
}

function getDraftKey(classroomId: string, examId: string, subjectId: string): string {
  return `rt_draft_${classroomId}_${examId}_${subjectId}`;
}

export function saveOfflineDraft(payload: OfflineDraftPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getDraftKey(payload.classroomId, payload.examId, payload.subjectId),
      JSON.stringify(payload)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function readOfflineDraft(
  classroomId: string,
  examId: string,
  subjectId: string
): OfflineDraftPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getDraftKey(classroomId, examId, subjectId));
    if (!raw) return null;
    return JSON.parse(raw) as OfflineDraftPayload;
  } catch {
    return null;
  }
}

export function clearOfflineDraft(
  classroomId: string,
  examId: string,
  subjectId: string
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getDraftKey(classroomId, examId, subjectId));
  } catch {
    // ignore
  }
}
