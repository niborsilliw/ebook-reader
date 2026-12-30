"use client";

import { useEffect, useRef, useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import type { WaitingPlace } from "@/lib/reader/explore";

type Props = {
  place: WaitingPlace;
  /** Bumped to move focus to the note. */
  focusToken: number;
  onKeep: (note: string) => Promise<boolean>;
  onLetGo: () => void;
};

/** Back from another AI: one note to pin to the passage the reader left from. */
export function BringBack({ place, focusToken, onKeep, onLetGo }: Props) {
  const t = useStrings();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focusToken) ref.current?.focus();
  }, [focusToken]);

  // The browser may ask first, or refuse; the reader can still paste by hand.
  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) setDraft(text.trim());
    } catch {
      // refused, or no clipboard here
    }
    ref.current?.focus();
  }

  async function keep() {
    const note = draft.trim();
    if (!note || saving) return;
    setSaving(true);
    if (!(await onKeep(note))) setSaving(false); // kept: this card is gone
  }

  return (
    <section aria-label={t.bringBack} className="border-b border-[#e7e2d8] px-4 py-4">
      <h3 className="mb-2 text-xs tracking-wide text-[#6b655c] uppercase">{t.bringBack}</h3>
      <p className="line-clamp-3 border-l-[3px] border-[#b9b2a6] pl-2 font-serif text-sm leading-snug text-[#1f1d1a]">{place.text}</p>
      <textarea
        ref={ref}
        rows={3}
        value={draft}
        aria-label={t.bringBack}
        placeholder={t.bringBackPlaceholder}
        onChange={(e) => setDraft(e.target.value)}
        className="mt-3 field-sizing-content block max-h-60 min-h-[4.5rem] w-full resize-none rounded-md border border-[#e7e2d8] bg-white px-2 py-1.5 font-serif text-sm text-[#1f1d1a] placeholder:text-[#8c8478] focus:border-[#8c8478] focus:outline-none"
      />
      <div className="mt-2 flex items-center gap-1 font-serif text-sm">
        <button
          type="button"
          onClick={() => void keep()}
          disabled={!draft.trim() || saving}
          className="rounded-md bg-[#1f1d1a] px-3 py-1.5 text-[#fbf9f4] disabled:opacity-40"
        >
          {saving ? t.saving : t.keepNote}
        </button>
        <button type="button" onClick={() => void paste()} className="rounded-md px-3 py-1.5 text-[#1f1d1a] hover:bg-black/5">
          {t.paste}
        </button>
        <span className="flex-1" />
        <button type="button" onClick={onLetGo} className="rounded-md px-2 py-1.5 text-[#6b655c] italic hover:bg-black/5">
          {t.letItGo}
        </button>
      </div>
    </section>
  );
}
