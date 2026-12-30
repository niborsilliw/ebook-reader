import { PASSAGE_MAX_CHARS } from "@/lib/chat/passage";

// "Explore further": the reader takes a passage to an AI of their own, and may
// bring one note back. Nancy isn't told where they went. The place they left
// from is kept on this device only, never in the database; a note they choose
// to keep is saved like any other.

export type WaitingPlace = {
  cfiRange: string;
  text: string;
  chapter: string | null;
  /** When the passage was taken, in epoch ms. */
  at: number;
};

export const WAITING_PREFIX = "nancy:explore:";
/** An unused mark fades: after this long it is forgotten. */
export const WAITING_MS = 3 * 24 * 60 * 60 * 1000;

/** One place waits per book; taking another passage moves it. */
export function keepWaiting(bookId: string, place: WaitingPlace) {
  try {
    localStorage.setItem(WAITING_PREFIX + bookId, JSON.stringify(place));
  } catch {
    // storage full or blocked: the mark lasts until the page is closed
  }
}

export function loadWaiting(bookId: string, now = Date.now()): WaitingPlace | null {
  try {
    const place = JSON.parse(localStorage.getItem(WAITING_PREFIX + bookId) ?? "null") as WaitingPlace | null;
    if (!place?.cfiRange || !place.text) return null;
    if (now - place.at < WAITING_MS) return place;
    forgetWaiting(bookId);
  } catch {
    // unreadable: as if nothing were waiting
  }
  return null;
}

export function forgetWaiting(bookId: string) {
  try {
    localStorage.removeItem(WAITING_PREFIX + bookId);
  } catch {
    // storage blocked: nothing was kept
  }
}

/** What leaves Nancy: the passage, and where it is from. */
export function exploreText(passage: string, from: { title: string; author: string | null; chapter: string | null }) {
  const p = passage.replace(/\s+/g, " ").trim();
  const quoted = p.length <= PASSAGE_MAX_CHARS ? p : `${p.slice(0, PASSAGE_MAX_CHARS - 1).trimEnd()}…`;
  // Dialogue brings its own quotation marks.
  const marked = /^["“«‘']/.test(quoted) ? quoted : `“${quoted}”`;
  return `${marked}\n\n${[from.title, from.author, from.chapter].filter(Boolean).join(", ")}`;
}

/** Offered on a computer, where there is no share menu listing the reader's apps. */
export const AIS = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Claude", url: "https://claude.ai/new" },
  { name: "Gemini", url: "https://gemini.google.com/app" },
  { name: "Mistral", url: "https://chat.mistral.ai/chat" },
  { name: "DeepSeek", url: "https://chat.deepseek.com/" },
] as const;

/** Whether to hand the passage to the system's share menu: on touch screens that have one. */
export function hasShareMenu() {
  return typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
}
