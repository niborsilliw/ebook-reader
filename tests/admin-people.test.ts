import { describe, expect, it } from "vitest";
import { aiCost, duration, inviteMessage, parsePeople } from "@/lib/admin/people";

describe("Robin's page helpers", () => {
  it("reads a pasted list however it's written", () => {
    expect(
      parsePeople(`Ada Lovelace <Ada@Example.org>
Grace Hopper, grace@example.com
bare@example.com
alan@example.com\tAlan Turing
no address here
ADA@example.org`),
    ).toEqual([
      { name: "Ada Lovelace", email: "ada@example.org" },
      { name: "Grace Hopper", email: "grace@example.com" },
      { name: null, email: "bare@example.com" },
      { name: "Alan Turing", email: "alan@example.com" },
    ]);
  });

  it("writes the invitation in their language, with the address to use", () => {
    expect(inviteMessage(null, "Ada Lovelace", "ada@x.org")).toMatch(/^Hello Ada,[^]*ada@x\.org[^]*\n\nRobin$/);
    expect(inviteMessage("es", null, "a@x.org")).toMatch(/^Hola:.*a@x\.org/);
    expect(inviteMessage("ca", "Núria", "n@x.org")).toMatch(/^Hola, Núria:.*la Nancy/);
  });

  it("prices a reader and says how long they read", () => {
    expect(aiCost({ input_tokens: 1_000_000, output_tokens: 100_000, web_searches: 10 })).toBeCloseTo(1.5 + 0.75 + 0.07);
    expect(duration(30)).toBe("1 min");
    expect(duration(3600 + 1200)).toBe("1 h 20 min");
    expect(duration(7200)).toBe("2 h");
  });
});
