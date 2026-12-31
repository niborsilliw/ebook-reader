// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Highlight } from "@/lib/notes/types";
import { memoryStorage } from "./helpers/storage";

// The book itself (epub.js) can't run here: a stand-in viewer hands its
// callbacks to the test, which plays the reader's taps through them.
type ViewerProps = {
  onSelection: (sel: object | null) => void;
  highlights: Highlight[];
  waitingCfi: string | null;
  onWaitingClick: () => void;
  onHighlightClick: (id: string) => void;
  onLocation: (loc: object) => void;
  textScale?: number;
  onFrameKeyDown?: (e: KeyboardEvent) => void;
};
const viewer: { props?: ViewerProps } = {};
vi.mock("next/dynamic", () => ({
  default: () => (props: ViewerProps) => {
    viewer.props = props;
    return null;
  },
}));
vi.mock("next/link", () => ({ default: (props: object) => <a {...props} /> }));
// Every database call comes back empty, except a saved highlight, which comes
// back as saved (or fails, when a test says so).
const saves = { rows: [] as Record<string, unknown>[], fail: false };
vi.mock("@/lib/data/actions", () => {
  const addHighlight = async (row: Record<string, unknown>) => {
    if (saves.fail) return { data: null, error: { message: "no" } };
    saves.rows.push(row);
    return { data: { id: "new", verified: false, created_at: "2026-01-02T00:00:00Z", ...row }, error: null };
  };
  const empty = async () => ({ data: [], error: null });
  return new Proxy({}, { get: (_, key) => (key === "then" ? undefined : key === "addHighlight" ? addHighlight : empty), has: (_, key) => key !== "then" });
});

const { ReaderShell } = await import("@/components/reader/reader-shell");

const OLD: Highlight = {
  id: "h1",
  cfi_range: "epubcfi(/6/4!/4/2,/1:0,/1:20)",
  text: "Maman died today. Or yesterday maybe, I don't know.",
  note: null,
  color: "yellow",
  chapter_title: "Part One",
  verified: false,
  created_at: "2026-01-01T00:00:00Z",
};

let root: Root;
let container: HTMLDivElement;
let requests: { message: string }[];

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  localStorage.setItem("reader:text-size", "large");
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => {};
  requests = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return new Response("", { status: 500 });
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <ReaderShell
        bookId="22222222-2222-4222-8222-222222222222"
        title="The Stranger"
        author="Albert Camus"
        publication={{ publisher: null, published: null, isbn: null }}
        fileUrl="/book.epub"
        initialCfi={null}
        initialPositionAt={null}
        toc={[]}
        ready
        initialHighlights={[OLD]}
        initialBookmarks={[]}
      />,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const tab = (name: string) => container.querySelector<HTMLButtonElement>(`#tab-${name}`)!;
const attached = () => container.querySelector("#tabpanel-assistant form p")?.textContent?.replace("Asking about: ", "") ?? null;

async function ask(question: string) {
  const input = container.querySelector<HTMLTextAreaElement>("#chat-input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, question);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    container.querySelector<HTMLFormElement>("#tabpanel-assistant form")!.requestSubmit();
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe("asking the assistant about an existing highlight", () => {
  it("taps the highlight, opens the assistant, finds it attached, and sends it with the question", async () => {
    act(() => viewer.props!.onHighlightClick("h1"));
    expect(tab("notes").getAttribute("aria-selected")).toBe("true"); // the note opens, as before

    act(() => tab("assistant").click());
    expect(attached()).toBe(OLD.text);
    expect(container.querySelector("#chat-input")!.getAttribute("placeholder")).toBe("Ask about this passage…");

    await ask("Tell me more about this");
    expect(requests).toHaveLength(1);
    expect(requests[0].message).toBe(`> ${OLD.text}\n\nTell me more about this`);
    expect(attached()).toBeNull(); // used up by the question
  });

  it("does the same for a highlight opened from the notes list", () => {
    act(() => viewer.props!.onHighlightClick("h1"));
    act(() => container.querySelector<HTMLButtonElement>('#tabpanel-assistant form button[aria-label^="Don’t ask"]')!.click());
    expect(attached()).toBeNull();

    const item = [...container.querySelectorAll<HTMLElement>("#tabpanel-notes button")].find((b) =>
      b.textContent?.includes("Maman died today"),
    )!;
    act(() => item.click());
    act(() => tab("assistant").click());
    expect(attached()).toBe(OLD.text);
  });
});

describe("the Aa button", () => {
  const aa = () => container.querySelector<HTMLButtonElement>('button[aria-label^="Text size"]')!;

  it("opens at the size saved in this browser, and cycles through the three sizes, saving each", () => {
    expect(viewer.props!.textScale).toBe(1.1);
    expect(aa().title).toBe("Text size: Large");

    act(() => aa().click());
    expect(viewer.props!.textScale).toBe(0.9);
    expect(aa().title).toBe("Text size: Small");
    expect(localStorage.getItem("reader:text-size")).toBe("small");

    act(() => aa().click());
    expect(viewer.props!.textScale).toBe(1);
    act(() => aa().click());
    expect(viewer.props!.textScale).toBe(1.1);
    expect(localStorage.getItem("reader:text-size")).toBe("large");
  });

  it("sits in the drawer's header beside the Notes and Assistant tabs", () => {
    expect(aa().closest('[role="tablist"]')).not.toBeNull();
  });
});

describe("summoning the drawers", () => {
  const open = (id: string) => !container.ownerDocument.getElementById(id)!.hasAttribute("inert");
  const press = (init: KeyboardEventInit, target: EventTarget = window) => {
    const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    act(() => void target.dispatchEvent(e));
    return e;
  };

  it("⌘/ toggles the assistant, switching to its tab if the notes are showing", () => {
    expect(press({ key: "/", code: "Slash", metaKey: true }).defaultPrevented).toBe(true);
    expect(open("notes-drawer")).toBe(true);
    expect(tab("assistant").getAttribute("aria-selected")).toBe("true");
    press({ key: "/", code: "Slash", metaKey: true });
    expect(open("notes-drawer")).toBe(false);

    act(() => tab("notes").click());
    press({ key: "/", code: "Slash", ctrlKey: true });
    expect(open("notes-drawer")).toBe(true);
    expect(tab("assistant").getAttribute("aria-selected")).toBe("true");
  });

  it("⌘⇧H toggles the notes, also when pressed inside the book's iframe", () => {
    press({ key: "H", code: "KeyH", metaKey: true, shiftKey: true });
    expect(open("notes-drawer")).toBe(true);
    expect(tab("notes").getAttribute("aria-selected")).toBe("true");
    const e = new KeyboardEvent("keydown", { key: "H", code: "KeyH", metaKey: true, shiftKey: true, cancelable: true });
    act(() => viewer.props!.onFrameKeyDown!(e));
    expect(e.defaultPrevented).toBe(true);
    expect(open("notes-drawer")).toBe(false);
  });

  it("leaves other key presses alone", () => {
    expect(press({ key: "/" }).defaultPrevented).toBe(false);
    expect(press({ key: "h", code: "KeyH", metaKey: true }).defaultPrevented).toBe(false);
    expect(open("contents-drawer") || open("notes-drawer")).toBe(false);
  });

  it("opens each drawer from its corner button", () => {
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Contents and library"]')!.click());
    expect(open("contents-drawer")).toBe(true);
    // The buttons go while a drawer is open, and come back when it closes.
    expect(container.querySelector('button[aria-label="Notes and companion"]')).toBeNull();
    press({ key: "Escape" });
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Notes and companion"]')!.click());
    expect(open("notes-drawer")).toBe(true);
  });
});

describe("exploring further with another AI", () => {
  const SEL = {
    cfiRange: "epubcfi(/6/4!/4/6,/1:0,/1:9)",
    text: "The sky was already filled with light.",
    chapter: "Part One",
    rect: { left: 10, right: 50, top: 100, bottom: 120 },
    clear: () => {},
  };
  const OUT =
    "“The sky was already filled with light.”\n\nThe Stranger, Albert Camus, Part One\n\nI asked: What is he feeling?\n\nNancy, my reading companion, answered:\nHe is at peace.";
  const button = (name: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === name)!;
  const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
  const kept = () => localStorage.getItem("nancy:explore:22222222-2222-4222-8222-222222222222");
  let copy: ReturnType<typeof vi.fn>;
  const INTRO = "Carry on this conversation in ChatGPT, Claude or another AI.";
  let introduced: boolean; // when the last answer came

  const device = (touch: boolean, nav: object) => {
    vi.stubGlobal("matchMedia", () => ({ matches: touch }));
    window.matchMedia = globalThis.matchMedia;
    vi.stubGlobal("navigator", { onLine: true, clipboard: { writeText: copy }, ...nav });
  };
  const explore = async () => {
    act(() => viewer.props!.onSelection(SEL));
    expect(container.querySelector('[role="toolbar"]')!.textContent).toBe("Ask"); // one path: ask first
    act(() => button("Ask").click());
    await ask("What is he feeling?");
    introduced = container.textContent!.includes(INTRO);
    await act(async () => button("Explore further").click());
  };

  beforeEach(() => {
    saves.rows = [];
    saves.fail = false;
    copy = vi.fn(async () => {});
    vi.stubGlobal("fetch", async () =>
      new Response('data: {"type":"text-start"}\ndata: {"type":"text-delta","delta":"He is *at peace* [1]."}\ndata: [DONE]\n'),
    );
  });

  it("on a computer, copies the exchange, offers places to take it, and holds the place on this device", async () => {
    device(false, { share: vi.fn() });
    await explore();
    expect(copy).toHaveBeenCalledWith(OUT);
    const links = [...container.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')];
    expect(links.map((a) => a.textContent)).toEqual(["ChatGPT", "Claude", "Mistral"]);
    expect(links.every((a) => a.href.endsWith(encodeURIComponent(`${OUT}\n\n`)) && a.rel.includes("noreferrer"))).toBe(true);
    expect(viewer.props!.waitingCfi).toBe(SEL.cfiRange);
    expect(kept()).toContain(SEL.cfiRange);
    expect(saves.rows).toHaveLength(0); // nothing reaches the database

    act(() => button("Somewhere else").click());
    expect(container.textContent).toContain("Press Ctrl+V to paste it wherever you like.");
    act(() => button("OK").click());
    expect(button("OK")).toBeUndefined();
  });

  it("is introduced in one line until it is used, then never again", async () => {
    copy.mockRejectedValueOnce(new Error("refused"));
    device(false, {});
    await explore();
    expect(introduced).toBe(true);
    expect(container.textContent).toContain(INTRO); // it didn't work, so it isn't known yet

    await act(async () => button("Explore further").click());
    expect(container.textContent).not.toContain(INTRO);
    await ask("And after that?");
    expect(container.textContent).not.toContain(INTRO);
  });

  it("takes a follow-up out with the passage it is still about", async () => {
    device(false, {});
    await explore();
    await ask("And after that?");
    const buttons = [...container.querySelectorAll("button")].filter((b) => b.textContent === "Explore further");
    expect(buttons).toHaveLength(2);
    await act(async () => buttons[1].click());
    expect(copy).toHaveBeenLastCalledWith(OUT.replace("What is he feeling?", "And after that?"));
  });

  it("takes out a question that had no passage, with nowhere in the book to hold", async () => {
    device(false, {});
    await ask("Who is Marie?");
    await act(async () => button("Explore further").click());
    expect(copy).toHaveBeenCalledWith(expect.stringMatching(/^The Stranger, Albert Camus\n\nI asked: Who is Marie\?/));
    expect(viewer.props!.waitingCfi).toBeNull();
  });

  it("says to paste, before leaving, where the message can't be filled in", async () => {
    device(false, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" });
    await explore();
    act(() => button("Gemini").click());
    expect(container.querySelector('[role="status"]')!.textContent).toContain("This is copiedWhen Gemini opens, press ⌘V to paste it in.");
    const links = [...container.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')];
    expect(links.map((a) => [a.textContent, a.href])).toEqual([["Open Gemini", "https://gemini.google.com/app"]]);
  });

  it("on a phone, uses the share menu, and leaves no mark if it is dismissed", async () => {
    const share = vi.fn().mockRejectedValueOnce(Object.assign(new Error(), { name: "AbortError" })).mockResolvedValueOnce(undefined);
    device(true, { share });
    await explore();
    expect(viewer.props!.waitingCfi).toBeNull();
    await explore();
    expect(share).toHaveBeenLastCalledWith({ text: OUT });
    expect(copy).not.toHaveBeenCalled();
    expect(viewer.props!.waitingCfi).toBe(SEL.cfiRange);
  });

  it("holds no place when the passage couldn't be copied", async () => {
    copy = vi.fn(async () => Promise.reject(new Error("refused")));
    device(false, {});
    await explore();
    expect(viewer.props!.waitingCfi).toBeNull();
  });

  const write = (text: string) =>
    act(() => {
      const note = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Bring one note back"]')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(note, text);
      note.dispatchEvent(new Event("input", { bubbles: true }));
    });

  it("brings one note back to the passage, and clears the waiting mark", async () => {
    device(false, {});
    await explore();
    act(() => viewer.props!.onWaitingClick());
    write("  Light stands in for grief.  ");
    act(() => button("Keep note").click());
    await settle();
    expect(saves.rows).toEqual([
      expect.objectContaining({ cfi_range: SEL.cfiRange, text: SEL.text, color: "pencil", note: "Light stands in for grief." }),
    ]);
    expect(viewer.props!.highlights.map((h) => h.id)).toEqual(["h1", "new"]);
    expect(viewer.props!.waitingCfi).toBeNull();
    expect(kept()).toBeNull();
  });

  it("keeps the note and the place when saving fails, and can let both go", async () => {
    device(false, {});
    await explore();
    act(() => viewer.props!.onWaitingClick());
    write("worth keeping");
    saves.fail = true;
    act(() => button("Keep note").click());
    await settle();
    expect(container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Bring one note back"]')!.value).toBe("worth keeping");
    expect(viewer.props!.waitingCfi).toBe(SEL.cfiRange);

    act(() => button("Let it go").click());
    expect(viewer.props!.waitingCfi).toBeNull();
    expect(kept()).toBeNull();
  });
});
