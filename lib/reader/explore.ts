import { plainReply } from "@/lib/chat/plain";
import type { Strings } from "@/lib/i18n/strings";

// "Explore further": the reader takes the companion's answer, with the question
// and passage behind it, to an AI of their own, and may bring one note back. Nancy isn't told where they went. The place they left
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

const USED = "nancy:explored";

/** Whether this reader has used "Explore further" on this device, and no longer needs it introduced. */
export function hasExplored() {
  try {
    return localStorage.getItem(USED) !== null;
  } catch {
    return false;
  }
}

export function rememberExplored() {
  try {
    localStorage.setItem(USED, "1");
  } catch {
    // storage blocked: it is introduced again next time
  }
}

/** One question to the companion and its answer, with the passage they were about (if any). */
export type Turn = { passage: string | null; question: string; answer: string };

/** What the reader shell gives the chat, so an answer can be taken further. */
export type Explore = {
  /** The text that goes out for this turn. */
  text: (turn: Turn) => string;
  /** The reader took it: hold the passage's place in the book. */
  taken: (turn: Turn) => void;
};

/** What leaves Nancy: the passage and where it is from, the reader's question, and the companion's answer. */
export function exploreText(
  { passage, question, answer }: Turn,
  from: { title: string; author: string | null; chapter: string | null },
  t: Pick<Strings, "outAsked" | "outAnswered">,
) {
  // Dialogue brings its own quotation marks.
  const quoted = passage && (/^["“«‘']/.test(passage) ? passage : `“${passage}”`);
  const source = [from.title, from.author, from.chapter].filter(Boolean).join(", ");
  return [quoted, source, `${t.outAsked} ${question}`, `${t.outAnswered}\n${plainReply(answer)}`].filter(Boolean).join("\n\n");
}

/**
 * Offered on a computer, where there is no share menu listing the reader's
 * apps. `fill` is the address that opens the AI with a message already in its
 * box, unsent; where there is none, the reader pastes. These are undocumented,
 * so check them by hand when changing one. ChatGPT's is `prompt`, not `q`:
 * `q` sends the message at once when the reader is signed out.
 */
export const AIS: readonly { name: string; url: string; fill?: string }[] = [
  { name: "ChatGPT", url: "https://chatgpt.com/", fill: "https://chatgpt.com/?prompt=" },
  { name: "Claude", url: "https://claude.ai/new", fill: "https://claude.ai/new?q=" },
  { name: "Mistral", url: "https://chat.mistral.ai/chat", fill: "https://chat.mistral.ai/chat?q=" },
  { name: "Gemini", url: "https://gemini.google.com/app" },
  { name: "DeepSeek", url: "https://chat.deepseek.com/" },
];

/**
 * Longest address used. ChatGPT and Mistral took 7,900 characters whole (Dec
 * 2026). Most answers in English fit; other alphabets take more room per letter.
 */
export const FILL_MAX_CHARS = 7900;

/**
 * The address that opens an AI with the text in its message box, and room
 * below for the reader's question. Null when it has to be pasted: the AI can't
 * be filled in, or the text is too long (it is never cut to fit). This puts
 * the passage in a web address, so never use it for copy-protected (LCP) books.
 */
export function filledLink(ai: { fill?: string }, text: string) {
  if (!ai.fill) return null;
  const link = ai.fill + encodeURIComponent(`${text}\n\n`);
  return link.length <= FILL_MAX_CHARS ? link : null;
}

/** The keys that paste on this computer; null on a touch screen, which has none. */
export function pasteKeys() {
  if (window.matchMedia("(pointer: coarse)").matches) return null;
  return /Mac/.test(navigator.userAgent) ? "⌘V" : "Ctrl+V";
}

/** Whether to hand the passage to the system's share menu: on touch screens that have one. */
export function hasShareMenu() {
  return typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
}
