"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import type { BookSelection } from "./epub-viewer";
import { HIGHLIGHT_COLORS, type HighlightColor } from "@/lib/notes/colors";
import { AIS, filledLink, pasteKeys } from "@/lib/reader/explore";
import { DialogueIcon } from "./icons";

const GAP = 8; // between the bar and the selection
const EDGE = 8; // minimum distance from the screen edges
const PASTE_BUTTON = "block w-full rounded-full bg-[#fbf9f4] px-4 py-2 text-center font-serif text-base text-[#1f1d1a] hover:bg-white";

type Props = {
  selection: BookSelection;
  busy: boolean;
  onHighlight: (color: HighlightColor) => void;
  /** Opens the assistant to ask about the selection. */
  onAsk: () => void;
  /** Takes the passage to an AI of the reader's own. */
  onExplore: () => void;
  /** What was copied, once it has been: offer places to take it. */
  copied: string | null;
  /** The reader has chosen where to go. */
  onLeave: () => void;
};

/**
 * Floating actions for a text selection. Kept inside the viewport: centred on
 * the selection, clamped to the screen edges, and placed below the selection on
 * touch screens, where the system's own copy/share menu appears above it.
 */
export function SelectionBar({ selection, busy, onHighlight, onAsk, onExplore, copied, onLeave }: Props) {
  const t = useStrings();
  const ref = useRef<HTMLDivElement>(null);
  // Chosen somewhere that needs a paste; no `ai` means somewhere of their own.
  const [pasting, setPasting] = useState<{ ai?: { name: string; url: string } } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const { width, height } = bar.getBoundingClientRect();
    const { rect } = selection;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const above = rect.top - GAP - height;
    const below = rect.bottom + GAP;
    const preferBelow = window.matchMedia("(pointer: coarse)").matches;
    const fitsAbove = above >= EDGE;
    const fitsBelow = below + height <= vh - EDGE;
    let top = preferBelow ? (fitsBelow ? below : above) : fitsAbove ? above : below;
    top = Math.min(Math.max(top, EDGE), vh - height - EDGE);
    const centre = (rect.left + rect.right) / 2;
    const left = Math.min(Math.max(centre - width / 2, EDGE), vw - width - EDGE);
    setPos({ left, top });
  }, [selection, copied, pasting]);

  const style: React.CSSProperties = pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" };

  if (copied !== null) {
    const item = "block w-full px-4 py-1.5 text-left font-serif text-base hover:bg-white/10";
    const heading = "px-4 pb-1 text-[13px] text-[#fbf9f4]/85";
    const ais = AIS.map((ai) => ({ ...ai, filled: filledLink(ai, copied) }));
    const filled = ais.filter((ai) => ai.filled);
    const keys = pasteKeys();
    return (
      <div
        ref={ref}
        role="group"
        aria-label={t.exploreTitle}
        style={style}
        className="fixed z-40 w-72 max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-[#e7e2d8] bg-[#1f1d1a] py-3 text-sm text-[#fbf9f4] shadow-lg"
        onMouseDown={(e) => e.preventDefault()}
      >
        {pasting ? (
          // Said on its own, before they leave: the message box over there will be empty.
          <div role="status" className="px-4 py-1">
            <p className="font-serif text-lg">{t.passageCopied}</p>
            <p className="mt-1 mb-4 text-base">{pasting.ai ? t.pasteWhenOpen(pasting.ai.name, keys) : t.pasteAnywhere(keys)}</p>
            {pasting.ai ? (
              <a href={pasting.ai.url} target="_blank" rel="noopener noreferrer" onClick={onLeave} className={PASTE_BUTTON}>
                {t.openAi(pasting.ai.name)}
              </a>
            ) : (
              <button type="button" onClick={onLeave} className={PASTE_BUTTON}>
                {t.gotIt}
              </button>
            )}
          </div>
        ) : (
          <>
            {filled.length > 0 && (
              <div role="group" aria-label={t.opensWithPassage} className="mb-2 border-b border-white/15 pb-2">
                <p className={heading}>{t.opensWithPassage}</p>
                {filled.map((ai) => (
                  <a key={ai.name} href={ai.filled!} target="_blank" rel="noopener noreferrer" onClick={onLeave} className={item}>
                    {ai.name}
                  </a>
                ))}
              </div>
            )}
            <p className={heading}>{t.pasteYourself}</p>
            {ais
              .filter((ai) => !ai.filled)
              .map((ai) => (
                <button key={ai.name} type="button" onClick={() => setPasting({ ai })} className={item}>
                  {ai.name}
                </button>
              ))}
            <button type="button" onClick={() => setPasting({})} className={item}>
              {t.somewhereElse}
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t.selectionActions}
      style={style}
      className="fixed z-40 flex overflow-hidden rounded-full border border-[#e7e2d8] bg-[#1f1d1a] text-sm text-[#fbf9f4] shadow-lg"
      // Keep the selection: a mousedown here would otherwise clear it first.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div role="group" aria-label={t.highlight} className="flex items-center gap-1 px-1.5">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={busy}
            onClick={() => onHighlight(c.id)}
            aria-label={t.highlightIn[c.id]}
            title={t.highlightIn[c.id]}
            className="grid size-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-50"
          >
            <span aria-hidden className="size-4 rounded-full ring-1 ring-white/30" style={{ background: c.fill }} />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onAsk}
        title={t.askAboutThis}
        className="flex items-center gap-1.5 border-l border-white/15 pr-3.5 pl-3 font-serif hover:bg-white/10"
      >
        <DialogueIcon className="hidden size-[14px] opacity-80 min-[400px]:block" />
        {t.ask}
      </button>
      <button
        type="button"
        onClick={onExplore}
        title={t.exploreTitle}
        className="border-l border-white/15 pr-3.5 pl-3 font-serif whitespace-nowrap hover:bg-white/10"
      >
        {t.explore}
      </button>
    </div>
  );
}
