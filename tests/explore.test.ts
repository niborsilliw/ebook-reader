// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIS, exploreText, filledLink, forgetWaiting, keepWaiting, loadWaiting, WAITING_MS } from "@/lib/reader/explore";
import { strings } from "@/lib/i18n/strings";
import { memoryStorage } from "./helpers/storage";

beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

const t = strings("en");
const BOOK = { title: "The Stranger", author: "Albert Camus", chapter: "Part One" };
const TURN = { passage: "Maman died today.", question: "Why so flat?", answer: "He *won't* perform grief [1]." };

describe("what leaves Nancy", () => {
  it("is the passage and where it is from, the question, and the answer without its marks", () => {
    expect(exploreText(TURN, BOOK, t)).toBe(
      "“Maman died today.”\n\nThe Stranger, Albert Camus, Part One\n\nI asked: Why so flat?\n\nNancy, my reading companion, answered:\nHe won't perform grief.",
    );
  });

  it("doesn't put quotation marks round dialogue that has its own", () => {
    expect(exploreText({ ...TURN, passage: "“But it is,” returned she." }, BOOK, t)).toMatch(/^“But it is,” returned she\.\n/);
  });

  it("leaves out what isn't known", () => {
    expect(exploreText({ ...TURN, passage: null }, { title: "Untitled", author: null, chapter: null }, t)).toMatch(/^Untitled\n\nI asked:/);
  });
});

describe("a link with the text in it", () => {
  const names = (text: string) => AIS.filter((ai) => filledLink(ai, text)).map((ai) => ai.name);

  it("fills in the AIs that allow it, leaving room for a question", () => {
    const text = exploreText({ ...TURN, passage: "It is a truth. ".repeat(100), answer: "He is in want of a wife. ".repeat(100) }, BOOK, t);
    expect(names(text)).toEqual(["ChatGPT", "Claude", "Mistral"]);
    expect(new URL(filledLink(AIS[0], text)!).searchParams.get("prompt")).toBe(`${text}\n\n`);
  });

  it("is never cut to fit: text too long for an address is pasted instead", () => {
    expect(names(exploreText({ ...TURN, answer: "Все счастливые семьи похожи друг на друга. ".repeat(40) }, BOOK, t))).toEqual([]);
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
