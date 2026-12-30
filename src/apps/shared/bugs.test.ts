import { describe, expect, it } from "vitest";
import { bugsFor } from "./bugs.ts";

describe("builds", () => {
  it("REQ-APP-002: turns every bug on, off, or all but one", () => {
    const ids = ["a", "b", "c"] as const;
    expect([...bugsFor(ids, "planted")]).toEqual(["a", "b", "c"]);
    expect(bugsFor(ids, "clean").size).toBe(0);
    expect([...bugsFor(ids, "planted-without:b")]).toEqual(["a", "c"]);
    expect([...bugsFor(ids, "only:b")]).toEqual(["b"]);
    expect(() => bugsFor(ids, "only:nope")).toThrow("Unknown bug");
    expect(() => bugsFor(ids, "nope")).toThrow("Unknown build");
  });
});
