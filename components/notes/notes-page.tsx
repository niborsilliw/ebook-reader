"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import type { Result } from "@/lib/data/actions";
import { dropUnsaved, keepUnsaved, loadUnsaved, mergeNotes, type NotesPage as Page } from "@/lib/notes/page";

// A pause in the writing this long saves it.
const SAVE_AFTER_MS = 1000;

type Props = {
  bookId: string;
  /** Null if it couldn't be read: nothing can be written until it has been. */
  initial: Page | null;
  /** On screen. Each time it comes up, writing from another device is fetched. */
  showing: boolean;
  db: {
    getNotes: (bookId: string) => Promise<Result<Page>>;
    saveNotes: (bookId: string, body: string, base: string | null) => Promise<Result<Page & { saved: boolean }>>;
  };
};

/** One blank page per book, for thoughts that aren't tied to a passage. It saves itself. */
export function NotesPage({ bookId, initial, showing, db }: Props) {
  const t = useStrings();
  const [text, setText] = useState(initial?.body ?? "");
  const [ready, setReady] = useState(initial !== null);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(text);
  const stored = useRef(initial); // what the database holds, as last seen
  const saving = useRef(false);

  const show = useCallback((body: string) => {
    latest.current = body;
    setText(body);
  }, []);

  const save = useCallback(async () => {
    if (saving.current) return; // the loop below picks up anything newer
    saving.current = true;
    while (stored.current && latest.current !== stored.current.body) {
      const base = stored.current;
      const sent = latest.current;
      const { data, error } = await db.saveNotes(bookId, sent, base.at);
      if (error) {
        console.error("save notes failed", error.message);
        setProblem(keepUnsaved(bookId, { text: latest.current, base }) ? t.notesKeptHere : t.couldntSave);
        break;
      }
      stored.current = { body: data.body, at: data.at };
      // Written on another device meanwhile: keep both, and save that.
      if (!data.saved) show(mergeNotes(base.body, latest.current, data.body));
    }
    saving.current = false;
    if (stored.current && latest.current === stored.current.body) {
      dropUnsaved(bookId);
      setProblem(null);
    }
  }, [bookId, db, show, t]);

  const refresh = useCallback(async () => {
    const { data } = await db.getNotes(bookId);
    const untouched = !saving.current && latest.current === (stored.current?.body ?? "");
    if (!data || !untouched) return;
    stored.current = data;
    show(data.body);
    setReady(true);
  }, [bookId, db, show]);

  // Writing that never reached the database last time.
  useEffect(() => {
    const unsaved = loadUnsaved(bookId);
    if (!unsaved) return;
    stored.current = unsaved.base;
    show(unsaved.text);
    setReady(true);
    void save();
  }, [bookId, save, show]);

  useEffect(() => {
    if (showing) void refresh();
  }, [showing, refresh]);

  useEffect(() => {
    if (!stored.current || text === stored.current.body) return;
    const timer = setTimeout(() => void save(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [text, save]);

  // Leaving the page, and coming back online, don't wait for the pause.
  useEffect(() => {
    const flush = () => void save();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [save]);

  return (
    <div className="flex h-full flex-col bg-[#fbf9f4]">
      <textarea
        aria-label={t.notes}
        value={text}
        readOnly={!ready}
        placeholder={ready ? t.notesPlaceholder : t.notesUnavailable}
        onChange={(e) => {
          show(e.target.value);
          if (stored.current) keepUnsaved(bookId, { text: e.target.value, base: stored.current });
        }}
        onBlur={() => void save()}
        className="min-h-0 w-full flex-1 resize-none bg-transparent px-6 py-6 font-serif text-base leading-relaxed text-[#1f1d1a] placeholder:text-[#8c8478] placeholder:italic focus:outline-none"
      />
      <p aria-live="polite" className="px-6 pb-3 font-serif text-xs text-[#6b655c] italic empty:hidden">
        {problem}
      </p>
    </div>
  );
}
