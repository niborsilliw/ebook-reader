// Every source the companion has cited for one book, gathered from all of
// that book's conversations, and the whole lot as one .bib file.

import { webCitations } from "@/lib/chat/links";
import { pageFor } from "@/components/assistant/citation-chips";
import { bookBibtex, webBibtex, type BibEntry, type BookMeta, type WebPage } from "./bibtex";
import type { Citation } from "@/lib/rag/types";
import type { Highlight } from "@/lib/notes/types";

/** An assistant answer as stored (see listBookSources). */
export type StoredAnswer = { content: string; citations: unknown; web_sources: unknown };

/** A chapter the companion cited, with how many times. */
export type CitedChapter = { href: string; chapter: string | null; times: number };
/** A web page the companion cited, with what the search returned about it. */
export type CitedPage = { href: string; host: string; page: WebPage };

export type BookSources = { chapters: CitedChapter[]; web: CitedPage[] };

/**
 * The chapters and web pages cited across the answers, each once, in the
 * order first cited. Only pages an answer actually cites count, not every
 * page its searches turned up.
 */
export function collectSources(answers: StoredAnswer[]): BookSources {
  const chapters = new Map<string, CitedChapter>();
  const web = new Map<string, CitedPage>();
  for (const a of answers) {
    const cited = Array.isArray(a.citations) ? (a.citations as Citation[]) : [];
    // One answer citing a chapter three times is one citation of it.
    const seen = new Set<string>();
    for (const c of cited) {
      if (!c?.spine_href || seen.has(c.spine_href)) continue;
      seen.add(c.spine_href);
      const g = chapters.get(c.spine_href) ?? { href: c.spine_href, chapter: c.chapter_title ?? null, times: 0 };
      g.times += 1;
      chapters.set(c.spine_href, g);
    }
    const pages = Array.isArray(a.web_sources) ? (a.web_sources as WebPage[]) : [];
    for (const s of webCitations(a.content ?? "").sources) {
      const key = sameAddress(s.href);
      if (!web.has(key)) web.set(key, { href: s.href, host: s.host, page: pageFor(s.href, pages) });
    }
  }
  return { chapters: [...chapters.values()], web: [...web.values()] };
}

/**
 * One .bib file: the book, then each highlighted passage (@inbook, with the
 * quote and note), then each cited web page. Keys repeat when a book is
 * cited at several passages, so later ones get a, b, c… as BibTeX expects.
 */
export function sourcesBib(book: BookMeta, highlights: Highlight[], web: CitedPage[], accessed: Date): BibEntry {
  const entries = [
    bookBibtex(book),
    ...highlights.map((h) => bookBibtex(book, { chapter: h.chapter_title, text: h.text, note: h.note })),
    ...web.map((w) => webBibtex(w.page, accessed)),
  ];
  const used = new Map<string, number>();
  const bibtex = entries
    .map(({ key, bibtex }) => {
      const n = used.get(key) ?? 0;
      used.set(key, n + 1);
      return n === 0 ? bibtex : bibtex.replace(`{${key},`, `{${key}${suffix(n)},`);
    })
    .join("\n");
  return { key: `${entries[0].key}-sources`, bibtex };
}

// The same page written a little differently (www., a trailing slash, a
// #fragment) counts once, as in pageFor.
function sameAddress(u: string) {
  return u.toLowerCase().replace(/#.*$/, "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
}

// 1 → a, 26 → z, 27 → aa.
function suffix(n: number) {
  let s = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(97 + ((i - 1) % 26)) + s;
  return s;
}
