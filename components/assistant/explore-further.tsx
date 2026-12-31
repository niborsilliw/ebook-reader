"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useStrings } from "@/lib/i18n/client";
import { AIS, filledLink, hasExplored, hasShareMenu, pasteKeys, rememberExplored } from "@/lib/reader/explore";

const ITEM = "block w-full px-4 py-1.5 text-left font-serif text-base hover:bg-white/10";
const HEADING = "px-4 pb-1 text-[13px] text-[#fbf9f4]/85";
const PASTE_BUTTON = "block w-full rounded-full bg-[#fbf9f4] px-4 py-2 text-center font-serif text-base text-[#1f1d1a] hover:bg-white";

/**
 * Takes an answer, with the question and passage behind it, to an AI of the
 * reader's own: the phone's share menu, which lists the reader's apps, or on
 * a computer a short list of AIs, with the text copied as well. One line
 * introduces it under the latest answer, and goes for good once it is used.
 */
type Props = {
  text: string;
  onTaken: () => void;
  /** Under the latest answer: always in view, and introduced until used. */
  latest?: boolean;
  className?: string;
};

export function ExploreFurther({ text, onTaken, latest, className = "" }: Props) {
  const t = useStrings();
  const [open, setOpen] = useState(false);
  const [known, setKnown] = useState(hasExplored);
  // Chosen somewhere that needs a paste; no `ai` means somewhere of their own.
  const [pasting, setPasting] = useState<{ ai?: { name: string; url: string } } | null>(null);
  const menu = useRef<HTMLDivElement>(null);

  // It opens at the foot of the chat, often below the fold.
  useEffect(() => {
    if (open) menu.current?.scrollIntoView({ block: "nearest" });
  }, [open, pasting]);

  const close = () => {
    setOpen(false);
    setPasting(null);
  };

  const taken = () => {
    rememberExplored();
    setKnown(true);
    onTaken();
  };

  // Straight from the click: the share menu and the clipboard both need the
  // reader's gesture.
  async function explore() {
    if (open) return close();
    if (hasShareMenu()) {
      try {
        await navigator.share({ text });
        return taken();
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return; // changed their mind
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return void toast.error(t.passageCopyFailed);
    }
    taken();
    setOpen(true);
  }

  const ais = AIS.map((ai) => ({ ...ai, filled: filledLink(ai, text) }));
  const filled = ais.filter((ai) => ai.filled);
  const keys = open ? pasteKeys() : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void explore()}
        title={t.exploreTitle}
        aria-expanded={open}
        className={`rounded px-1.5 font-serif text-sm text-[#6b655c] italic hover:bg-black/5 hover:text-[#1f1d1a] ${className}`}
      >
        {t.explore}
      </button>
      {latest && !known && <p className="order-last basis-full px-1.5 text-xs text-[#6b655c]">{t.exploreIntro}</p>}
      {open && (
        <div
          ref={menu}
          role="group"
          aria-label={t.exploreTitle}
          className="order-last mt-1 w-full basis-full overflow-hidden rounded-xl bg-[#1f1d1a] py-3 text-sm text-[#fbf9f4]"
        >
          {pasting ? (
            // Said on its own, before they leave: the message box over there will be empty.
            <div role="status" className="px-4 py-1">
              <p className="font-serif text-lg">{t.passageCopied}</p>
              <p className="mt-1 mb-4 text-base">{pasting.ai ? t.pasteWhenOpen(pasting.ai.name, keys) : t.pasteAnywhere(keys)}</p>
              {pasting.ai ? (
                <a href={pasting.ai.url} target="_blank" rel="noopener noreferrer" onClick={close} className={PASTE_BUTTON}>
                  {t.openAi(pasting.ai.name)}
                </a>
              ) : (
                <button type="button" onClick={close} className={PASTE_BUTTON}>
                  {t.gotIt}
                </button>
              )}
            </div>
          ) : (
            <>
              {filled.length > 0 && (
                <div role="group" aria-label={t.opensWithPassage} className="mb-2 border-b border-white/15 pb-2">
                  <p className={HEADING}>{t.opensWithPassage}</p>
                  {filled.map((ai) => (
                    <a key={ai.name} href={ai.filled!} target="_blank" rel="noopener noreferrer" onClick={close} className={ITEM}>
                      {ai.name}
                    </a>
                  ))}
                </div>
              )}
              <p className={HEADING}>{t.pasteYourself}</p>
              {ais
                .filter((ai) => !ai.filled)
                .map((ai) => (
                  <button key={ai.name} type="button" onClick={() => setPasting({ ai })} className={ITEM}>
                    {ai.name}
                  </button>
                ))}
              <button type="button" onClick={() => setPasting({})} className={ITEM}>
                {t.somewhereElse}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
