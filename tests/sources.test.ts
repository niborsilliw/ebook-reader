import { describe, expect, it } from "vitest";
import { collectSources, sourcesBib } from "@/lib/cite/sources";
import type { Highlight } from "@/lib/notes/types";

const book = { title: "The Stranger", author: "Albert Camus", publisher: "Vintage International", published: "1989", isbn: null };
const arendt = { url: "https://plato.stanford.edu/entries/arendt/", title: "Hannah Arendt", author: "Maurizio Passerin d'Entreves", published_date: "2019-05-01" };
const cite = (n: number, href: string, chapter: string) => ({ n, chunk_id: `c${n}`, chapter_title: chapter, spine_href: href });

describe("collectSources", () => {
  it("gathers chapters and cited pages across answers, each once, in first-cited order", () => {
    const { chapters, web } = collectSources([
      { content: "Grief [1][2] (https://plato.stanford.edu/entries/arendt).", citations: [cite(1, "ch1", "Part One, 1"), cite(2, "ch1", "Part One, 1")], web_sources: [arendt, { url: "https://uncited.example/" }] },
      { content: "The trial [1].", citations: [cite(1, "ch7", "Part Two, 1")], web_sources: null },
      { content: "Again [1] (https://plato.stanford.edu/entries/arendt/).", citations: [cite(1, "ch1", "Part One, 1")], web_sources: [arendt] },
    ]);
    expect(chapters).toEqual([
      { href: "ch1", chapter: "Part One, 1", times: 2 },
      { href: "ch7", chapter: "Part Two, 1", times: 1 },
    ]);
    // Only cited pages, not everything the search returned; the search's details fill it in.
    expect(web.map((w) => w.page.title)).toEqual(["Hannah Arendt"]);
  });

  it("copes with answers that have no citations stored", () => {
    expect(collectSources([{ content: "", citations: null, web_sources: null }])).toEqual({ chapters: [], web: [] });
  });
});

describe("sourcesBib", () => {
  const h = (id: string, text: string): Highlight => ({ id, cfi_range: "x", text, note: null, color: "yellow", chapter_title: "Part One, 1", verified: false, created_at: "2026-10-28T00:00:00Z" });

  it("puts the book, each passage and each page in one file, with unique keys", () => {
    const web = collectSources([{ content: "(https://plato.stanford.edu/entries/arendt/)", citations: null, web_sources: [arendt] }]).web;
    const { key, bibtex } = sourcesBib(book, [h("a", "Maman died today."), h("b", "It was the sun.")], web, new Date("2026-12-06T00:00:00Z"));
    expect(key).toBe("camus1989stranger-sources");
    const keys = [...bibtex.matchAll(/^@\w+\{([^,]+),/gm)].map((m) => m[1]);
    expect(keys).toEqual(["camus1989stranger", "camus1989strangera", "camus1989strangerb", "dentreves2019hannah"]);
    expect(bibtex).toContain("annote = {“It was the sun.”}");
    expect(bibtex).toContain("urldate = {2026-12-06}");
  });
});
