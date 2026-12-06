// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { memoryStorage } from "./helpers/storage";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { ResumeReading } from "@/components/library/resume-reading";

let root: Root;
function show(bookId: string | null) {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<ResumeReading bookId={bookId} />));
  act(() => root.unmount());
}

describe("ResumeReading", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    replace.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("goes back to the last book on a fresh launch", () => {
    show("b1");
    expect(replace).toHaveBeenCalledWith("/read/b1");
  });

  it("stays in the library when coming back to it in the same session", () => {
    show("b1");
    replace.mockClear();
    show("b1");
    expect(replace).not.toHaveBeenCalled();
  });

  it("stays in the library when nothing has been read yet", () => {
    show(null);
    expect(replace).not.toHaveBeenCalled();
  });
});
