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

export function TryReader() {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => setSaved(load()), []);
  if (!saved) return null;
  return (
    <ReaderShell
      bookId={BOOK_ID}
      title="Pride and Prejudice"
      author="Jane Austen"
      publication={{ publisher: null, published: null, isbn: null }}
      fileUrl="/try/pride.epub"
      initialCfi={saved.position?.cfi ?? null}
      initialPositionAt={saved.position?.updated_at ?? null}
      toc={TOC}
      ready={false}
      initialHighlights={saved.highlights}
      initialBookmarks={saved.bookmarks}
      store={store}
    />
  );
}
