// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIS, exploreText, filledLink, forgetWaiting, keepWaiting, loadWaiting, WAITING_MS } from "@/lib/reader/explore";
import { memoryStorage } from "./helpers/storage";

beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

describe("what leaves Nancy", () => {
  it("is the passage and where it is from, nothing else", () => {
    expect(exploreText("Maman died\n  today.", { title: "The Stranger", author: "Albert Camus", chapter: "Part One" })).toBe(
      "“Maman died today.”\n\nThe Stranger, Albert Camus, Part One",
    );
  });

  it("doesn't put quotation marks round dialogue that has its own", () => {
    expect(exploreText("“But it is,” returned she.", { title: "P", author: null, chapter: null })).toBe("“But it is,” returned she.\n\nP");
  });

  it("leaves out what isn't known, and clips a very long passage", () => {
    const text = exploreText("a".repeat(5000), { title: "Untitled", author: null, chapter: null });
    expect(text.endsWith("…”\n\nUntitled")).toBe(true);
    expect(text.length).toBeLessThan(1520);
  });
});

describe("a link with the passage in it", () => {
  const from = { title: "Pride and Prejudice", author: "Jane Austen", chapter: "Chapter 1" };
  const names = (text: string) => AIS.filter((ai) => filledLink(ai, text)).map((ai) => ai.name);

  it("fills in the AIs that allow it, leaving room for a question, even for the longest English passage", () => {
    const text = exploreText("It is a truth universally acknowledged. ".repeat(60), from);
    expect(names(text)).toEqual(["ChatGPT", "Claude", "Mistral"]);
    expect(new URL(filledLink(AIS[0], text)!).searchParams.get("prompt")).toBe(`${text}\n\n`);
  });

  it("is never cut to fit: a passage too long for an address is pasted instead", () => {
    expect(names(exploreText("Все счастливые семьи похожи друг на друга. ".repeat(20), from))).toEqual([]);
  });
});

describe("the waiting place", () => {
  const place = { cfiRange: "epubcfi(/6/4!/4,/1:0,/1:5)", text: "hello", chapter: null, at: 1000 };

  it("is kept for its book until it is used or fades", () => {
    keepWaiting("b1", place);
    expect(loadWaiting("b1", 2000)).toEqual(place);
    expect(loadWaiting("b2", 2000)).toBeNull();
    expect(loadWaiting("b1", 1000 + WAITING_MS)).toBeNull();
    expect(localStorage.length).toBe(0); // and is gone from the device

    keepWaiting("b1", place);
    forgetWaiting("b1");
    expect(loadWaiting("b1", 2000)).toBeNull();
  });

  it("survives nonsense in storage", () => {
    localStorage.setItem("nancy:explore:b1", "{oops");
    expect(loadWaiting("b1")).toBeNull();
  });
});
