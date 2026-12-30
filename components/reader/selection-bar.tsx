"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import type { BookSelection } from "./epub-viewer";
import { HIGHLIGHT_COLORS, type HighlightColor } from "@/lib/notes/colors";
import { AIS } from "@/lib/reader/explore";
import { DialogueIcon } from "./icons";

const GAP = 8; // between the bar and the selection
const EDGE = 8; // minimum distance from the screen edges

type Props = {
  selection: BookSelection;
  busy: boolean;
  onHighlight: (color: HighlightColor) => void;
  /** Opens the assistant to ask about the selection. */
  onAsk: () => void;
  /** Takes the passage to an AI of the reader's own. */
  onExplore: () => void;
  /** The passage is copied: offer places to paste it. */
  copied: boolean;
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
  }, [selection, copied]);

  const style: React.CSSProperties = pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" };

  if (copied) {
    const item = "block w-full px-4 py-1.5 text-left font-serif hover:bg-white/10";
    return (
      <div
        ref={ref}
        role="group"
        aria-label={t.exploreTitle}
        style={style}
        className="fixed z-40 overflow-hidden rounded-xl border border-[#e7e2d8] bg-[#1f1d1a] py-2 text-sm text-[#fbf9f4] shadow-lg"
        onMouseDown={(e) => e.preventDefault()}
      >
        <p role="status" className="px-4 pb-1 text-xs text-[#fbf9f4]/70 italic">
          {t.copiedPasteInto}
        </p>
        {AIS.map((ai) => (
          <a key={ai.name} href={ai.url} target="_blank" rel="noopener noreferrer" onClick={onLeave} className={item}>
            {ai.name}
          </a>
        ))}
        <button type="button" onClick={onLeave} className={`${item} text-[#fbf9f4]/70`}>
          {t.somewhereElse}
        </button>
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
