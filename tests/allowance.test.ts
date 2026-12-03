import { describe, expect, it } from "vitest";
import { startOfLondonDay } from "@/lib/chat/allowance";

describe("startOfLondonDay", () => {
  it("is midnight GMT in winter", () => {
    expect(startOfLondonDay(new Date("2026-12-03T08:17:30.250Z")).toISOString()).toBe("2026-12-03T00:00:00.000Z");
  });
  it("is 23:00 UTC the day before in summer (BST)", () => {
    expect(startOfLondonDay(new Date("2026-07-10T09:00:00Z")).toISOString()).toBe("2026-07-09T23:00:00.000Z");
  });
  it("just after London midnight in summer", () => {
    expect(startOfLondonDay(new Date("2026-07-09T23:05:00Z")).toISOString()).toBe("2026-07-09T23:00:00.000Z");
  });
});
