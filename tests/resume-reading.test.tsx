// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "./helpers/storage";
import { resumeScript } from "@/components/library/resume-reading";

const replace = vi.fn();
function launch(bookId: string | null) {
  new Function("sessionStorage", "location", "document", resumeScript(bookId))(sessionStorage, { replace }, document);
}

describe("resumeScript", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", memoryStorage());
    replace.mockClear();
    document.documentElement.style.visibility = "";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("goes back to the last book on a fresh launch, hiding the library first", () => {
    launch("b1");
    expect(replace).toHaveBeenCalledWith("/read/b1");
    expect(document.documentElement.style.visibility).toBe("hidden");
  });

  it("stays in the library on a later full load in the same session", () => {
    launch("b1");
    replace.mockClear();
    launch("b1");
    expect(replace).not.toHaveBeenCalled();
  });

  it("stays in the library when nothing has been read yet, but marks the launch", () => {
    launch(null);
    expect(replace).not.toHaveBeenCalled();
    launch("b1");
    expect(replace).not.toHaveBeenCalled();
  });
});
