export interface SavedLecture {
  id: string;
  title: string;
  source: "youtube" | "video" | "text" | "mic";
  url?: string;
  createdAt: number;
  original: string;
  hindi: string;
}

const KEY = "vidyavani.lectures";
export const API_KEY_STORAGE = "vidyavani.supadataKey";
export const LANG_STORAGE = "vidyavani.lang";

export function loadLectures(): SavedLecture[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as SavedLecture[]) : [];
  } catch {
    return [];
  }
}

/** Adds or updates a lecture (newest first). Returns the new list, or null when the device is out of space. */
export function upsertLecture(lecture: SavedLecture): SavedLecture[] | null {
  const list = [lecture, ...loadLectures().filter((l) => l.id !== lecture.id)];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    return list;
  } catch {
    return null;
  }
}

export function removeLecture(id: string): SavedLecture[] {
  const list = loadLectures().filter((l) => l.id !== id);
  window.localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function notesText(l: SavedLecture): string {
  const lines = [
    `VidyaVani — हिंदी नोट्स`,
    l.title,
    l.url ?? "",
    new Date(l.createdAt).toLocaleString("en-IN"),
    "",
    l.hindi,
    "",
  ];
  return lines.filter((line, i) => line !== "" || i >= 4).join("\n");
}

export function downloadNotes(l: SavedLecture) {
  const blob = new Blob([notesText(l)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const safe = l.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50);
  a.download = `${safe || "lecture"}-hindi-notes.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
