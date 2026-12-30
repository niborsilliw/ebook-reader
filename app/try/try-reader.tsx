"use client";

import { useEffect, useState } from "react";
import { ReaderShell } from "@/components/reader/reader-shell";
import type * as actions from "@/lib/data/actions";
import type { Bookmark, Highlight } from "@/lib/notes/types";

const BOOK_ID = "try-pride";
const TOC = Array.from({ length: 8 }, (_, i) => ({ title: `Chapter ${i + 1}`, href: `c${i + 1}.xhtml`, level: 0 }));

// Stands in for the database: everything stays in this browser.
const KEY = "nancy:try";
type Saved = { highlights: Highlight[]; bookmarks: Bookmark[]; position: { cfi: string; updated_at: string } | null };
const load = (): Saved => {
  const empty = { highlights: [], bookmarks: [], position: null };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return empty;
  }
};
const save = (change: Partial<Saved>) => localStorage.setItem(KEY, JSON.stringify({ ...load(), ...change }));
const ok = <T,>(data: T) => ({ data, error: null });
const stamp = () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString() });

const store = {
  addHighlight: async (row: object) => {
    const h = { note: null, verified: false, ...stamp(), ...row } as Highlight;
    save({ highlights: [...load().highlights, h] });
    return ok(h);
  },
  updateHighlight: async (id: string, patch: object) => {
    save({ highlights: load().highlights.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
    return ok(null);
  },
  deleteHighlight: async (id: string) => {
    save({ highlights: load().highlights.filter((h) => h.id !== id) });
    return ok(null);
  },
  addBookmark: async (row: object) => {
    const b = { ...stamp(), ...row } as Bookmark;
    save({ bookmarks: [...load().bookmarks, b] });
    return ok(b);
  },
  deleteBookmark: async (id: string) => {
    save({ bookmarks: load().bookmarks.filter((b) => b.id !== id) });
    return ok(null);
  },
  savePosition: async (_: string, { cfi }: { cfi: string }) => {
    const position = { cfi, updated_at: new Date().toISOString() };
    save({ position });
    return ok(position);
  },
  getPosition: async () => ok(load().position),
  loadLocations: async () => null,
  saveLocations: async () => {},
} as unknown as typeof actions;

// Stands in for the companion, which needs a signed-in reader: written by hand,
// not by the model.
const SAMPLES = {
  opening:
    "Read it twice and it turns over. The sentence claims a law about rich single men, but the chapter shows only the neighbourhood's wish: it is the families, not the bachelor, who are certain he wants a wife. Austen lets their gossip speak in the voice of philosophy and leaves you to hear the joke. The very next sentence gives it away, calling him \"the rightful property of some one or other of their daughters.\"",
  other:
    "Listen for who is really speaking. Austen often lets her characters, or the whole neighbourhood, state an opinion as if it were plain fact, and trusts you to notice the gap between what is said and what is so. Try asking what the speaker here wants, and whether they would admit it. Mr. and Mrs. Bennet are a good test: she says exactly what she wants, and he almost never does.",
};

function sampleAnswers(url: RequestInfo | URL, init?: RequestInit) {
  if (url !== "/api/chat") return null;
  const { message } = JSON.parse(String(init?.body)) as { message: string };
  const text = /universally acknowledged/i.test(message) ? SAMPLES.opening : SAMPLES.other;
  const chunks = [{ type: "text-start" }, ...text.split(/(?<= )/).map((delta) => ({ type: "text-delta", delta }))];
  return new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n`).join("") + "data: [DONE]\n");
}

export function TryReader() {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    setSaved(load());
    const real = window.fetch;
    window.fetch = async (url, init) => sampleAnswers(url, init) ?? real(url, init);
    return () => void (window.fetch = real);
  }, []);
  if (!saved) return null;
  return (
    <>
    <p className="pointer-events-none fixed top-[6.25rem] right-3 z-[60] sm:top-2 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 rounded-full border border-[#c9bfae] bg-[#fff6d6] px-3 py-1 text-xs text-[#4a453e]">
      Trial copy: the companion’s answers are samples, not live
    </p>
    <ReaderShell
      bookId={BOOK_ID}
      title="Pride and Prejudice"
      author="Jane Austen"
      publication={{ publisher: null, published: null, isbn: null }}
      fileUrl="/try/pride.epub"
      initialCfi={saved.position?.cfi ?? null}
      initialPositionAt={saved.position?.updated_at ?? null}
      toc={TOC}
      ready
      initialHighlights={saved.highlights}
      initialBookmarks={saved.bookmarks}
      store={store}
    />
    </>
  );
}
