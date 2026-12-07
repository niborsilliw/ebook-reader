// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepPosition, startPosition } from "@/lib/reader/local-position";
import { offlineSafe } from "@/lib/data/offline-safe";

describe("the place kept on this device", () => {
  beforeEach(() => localStorage.clear());

  it("wins when it is newer than the page's (read offline after the page was kept)", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T10:00:00Z") });
    keepPosition("b1", "epubcfi(/6/20)");
    vi.useRealTimers();
    expect(startPosition("b1", "epubcfi(/6/4)", "2026-12-07T09:00:00Z")).toBe("epubcfi(/6/20)");
  });

  it("gives way to a newer place saved on another device", () => {
    vi.useFakeTimers({ now: new Date("2026-12-06T10:00:00Z") });
    keepPosition("b1", "epubcfi(/6/20)");
    vi.useRealTimers();
    expect(startPosition("b1", "epubcfi(/6/30)", "2026-12-07T09:00:00Z")).toBe("epubcfi(/6/30)");
  });

  it("opens a book never saved anywhere at the place kept here, or the page's", () => {
    expect(startPosition("b2", null, null)).toBeNull();
    expect(startPosition("b2", "epubcfi(/6/4)", "2026-12-07T09:00:00Z")).toBe("epubcfi(/6/4)");
    keepPosition("b3", "epubcfi(/6/8)");
    expect(startPosition("b3", null, null)).toBe("epubcfi(/6/8)");
  });
});

describe("offlineSafe", () => {
  it("turns an unreachable server into a readable error, and leaves answers alone", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const db = offlineSafe(
      {
        save: async () => {
          throw new TypeError("Failed to fetch");
        },
        load: async () => ({ data: 1, error: null }),
      },
      "you’re offline",
    );
    expect(await db.save()).toEqual({ data: null, error: { message: "you’re offline" } });
    expect(await db.load()).toEqual({ data: 1, error: null });
  });
});
