// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NotesPage } from "@/components/notes/notes-page";
import { loadUnsaved, mergeNotes, type NotesPage as Page } from "@/lib/notes/page";
import { memoryStorage } from "./helpers/storage";

describe("merging two versions of a page", () => {
  it("keeps what both devices added, and the shared part once", () => {
    expect(mergeNotes("one", "one\n\nmine", "one\n\ntheirs")).toBe("one\n\ntheirs\n\nmine");
    expect(mergeNotes("", "mine", "theirs")).toBe("theirs\n\nmine");
  });
  it("doesn't repeat writing that had landed after all", () => {
    expect(mergeNotes("one", "one two three", "one two")).toBe("one two three");
  });
  it("keeps both whole when the shared part was rewritten", () => {
    expect(mergeNotes("one", "uno", "one more")).toBe("one more\n\nuno");
  });
});

describe("the Notes page", () => {
  let root: Root;
  let container: HTMLDivElement;
  let server: Page;
  let offline: boolean;
  let version: number;
  const unreachable = { data: null, error: { message: "offline" } };
  const db = {
    getNotes: async () => (offline ? unreachable : { data: { ...server }, error: null }),
    saveNotes: async (_: string, body: string, base: string | null) => {
      if (offline) return unreachable;
      const saved = base === server.at;
      if (saved) server = { body, at: `v${++version}` };
      return { data: { ...server, saved }, error: null };
    },
  };
  const box = () => container.querySelector("textarea")!;
  const render = (initial: Page | null, showing = true) =>
    act(async () => root.render(<NotesPage bookId="b" initial={initial} showing={showing} db={db} />));
  const write = (text: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text);
      box().dispatchEvent(new Event("input", { bubbles: true }));
    });
  const pause = () => act(async () => void (await vi.advanceTimersByTimeAsync(1100)));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", memoryStorage());
    vi.spyOn(console, "error").mockImplementation(() => {});
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    server = { body: "", at: null };
    offline = false;
    version = 0;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("saves itself after a pause, and keeps nothing behind on the device", async () => {
    await render(server);
    await write("A thought");
    expect(server.body).toBe("");
    await pause();
    expect(server.body).toBe("A thought");
    expect(loadUnsaved("b")).toBeNull();
  });

  it("offline, keeps the writing on the device through a reload, and saves it later", async () => {
    await render(server);
    offline = true;
    await write("On a plane");
    await pause();
    expect(container.textContent).toContain("kept on this device");
    act(() => root.unmount());

    root = createRoot(container);
    await render({ body: "", at: null });
    expect(box().value).toBe("On a plane");
    offline = false;
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(server.body).toBe("On a plane");
    expect(container.querySelector("p")!.textContent).toBe("");
  });

  it("never overwrites writing from another device", async () => {
    await render(server);
    server = { body: "From the laptop", at: "v9" };
    await write("From the phone");
    await pause();
    expect(server.body).toBe("From the laptop\n\nFrom the phone");
    expect(box().value).toBe(server.body);
  });

  it("fetches the other device's writing when it is opened", async () => {
    await render(server, false);
    server = { body: "From the laptop", at: "v9" };
    await render({ body: "", at: null }, true);
    expect(box().value).toBe("From the laptop");
  });

  it("can't be written on until it has been read", async () => {
    offline = true;
    await render(null);
    expect(box().readOnly).toBe(true);
    offline = false;
    await render(null, false);
    await render(null, true);
    expect(box().readOnly).toBe(false);
  });
});
