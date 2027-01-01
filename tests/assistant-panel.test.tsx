// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const saved = { conversations: [] as { id: string; title: string; updated_at: string }[] };
vi.mock("@/lib/data/actions", () => ({
  listConversations: async () => ({ data: saved.conversations, error: null }),
  listMessages: async () => ({ data: [{ id: "m1", role: "user", content: "Why Picasso?", citations: null, web_sources: null }], error: null }),
}));

const { AssistantPanel } = await import("@/components/assistant/assistant-panel");

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => {};
  saved.conversations = [];
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (passage: string | null = null) =>
  act(async () =>
    root.render(<AssistantPanel bookId="b1" bookTitle="Monsters" ready getCurrentHref={() => null} onCite={() => {}} passage={passage} />),
  );
const picker = () => container.querySelector<HTMLSelectElement>("#thread-picker");
const hint = () => container.querySelector("#chat-input")!.getAttribute("placeholder");
const newButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="New conversation"]');

describe("the companion panel before a question", () => {
  it("offers no conversation controls when there are no conversations", async () => {
    await show();
    expect(picker()).toBeNull();
    expect(newButton()).toBeNull();
    expect(container.textContent).toContain("Talk over Monsters with the companion.");
  });

  it("leaves the introduction out when a passage is attached", async () => {
    await show("Masculinity, glamour, cruelty");
    expect(container.textContent).not.toContain("Talk over");
    expect(container.querySelector("#chat-input")!.getAttribute("placeholder")).toBeNull();
  });

  it("offers a new conversation only from inside an earlier one", async () => {
    saved.conversations = [{ id: "c1", title: "Why Picasso?", updated_at: "2026-12-31T00:00:00Z" }];
    await show();
    expect(picker()!.selectedOptions[0].textContent).toBe("Earlier conversations");
    expect(newButton()).toBeNull();
    expect(hint()).toBe("Ask a question about this book…");

    await act(async () => {
      picker()!.value = "c1";
      picker()!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(picker()!.selectedOptions[0].textContent).toBe("Why Picasso?");
    expect(hint()).toBeNull(); // the hint is for the first question only
    expect([...picker()!.options].map((o) => o.textContent)).toEqual(["Why Picasso?"]);

    act(() => newButton()!.click());
    expect(picker()!.selectedOptions[0].textContent).toBe("Earlier conversations");
    expect(newButton()).toBeNull();
  });
});
