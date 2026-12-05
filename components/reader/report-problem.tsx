"use client";

import { useState } from "react";
import { useStrings } from "@/lib/i18n/client";
import { reportProblem } from "@/lib/data/actions";

/** One quiet line at the foot of the contents drawer; opens into a note to Robin. */
export function ReportProblem({ bookId }: { bookId: string }) {
  const t = useStrings();
  const [state, setState] = useState<"closed" | "open" | "sending" | "sent" | "failed">("closed");
  const [text, setText] = useState("");

  async function send() {
    if (!text.trim()) return;
    setState("sending");
    const { error } = await reportProblem(bookId, text);
    if (error) return setState("failed");
    setText("");
    setState("sent");
  }

  if (state === "closed" || state === "sent")
    return (
      <div className="shrink-0 border-t border-[#e7e2d8] px-5 py-3 text-xs text-[#8c8478]">
        {state === "sent" ? (
          <span>{t.reportSent}</span>
        ) : (
          <button type="button" onClick={() => setState("open")} className="hover:text-[#1f1d1a]">
            {t.reportProblem}
          </button>
        )}
      </div>
    );

  return (
    <div className="shrink-0 border-t border-[#e7e2d8] px-5 py-3 text-xs text-[#6b655c]">
      <label htmlFor="report-problem">{t.reportLead}</label>
      <textarea
        id="report-problem"
        autoFocus
        rows={4}
        maxLength={4000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="mt-2 w-full rounded-md border border-[#e7e2d8] bg-white/60 p-2 font-serif text-sm text-[#1f1d1a] outline-none"
      />
      {state === "failed" && <p className="mt-1 text-destructive">{t.reportFailed}</p>}
      <div className="mt-2 flex justify-end gap-3">
        <button type="button" onClick={() => setState("closed")} className="hover:text-[#1f1d1a]">
          {t.cancel}
        </button>
        <button type="button" onClick={() => void send()} disabled={state === "sending"} className="font-semibold text-[#1f1d1a]">
          {state === "sending" ? t.sending : t.send}
        </button>
      </div>
    </div>
  );
}
