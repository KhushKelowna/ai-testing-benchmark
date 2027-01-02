import { describe, expect, it } from "vitest";
import { APP_IDS } from "../apps/index.ts";
import { compareSetups, type Keys } from "./compare.ts";
import { priceTicks, resultsPage } from "./page.ts";
import { planJobs } from "./plan.ts";

const keys = Object.fromEntries(APP_IDS.map((app) => [app, [{ id: "a", title: "Total <b>wrong</b>", area: "a", difficulty: "easy", rule: "r", proof: { steps: [{ do: "reload" }], evidence: ["xxx"] } }]])) as Keys;
const sessions = planJobs(1).map((j) => ({
  ...j, startedAt: "", commit: "", brief: 1, claudeCode: "", summary: "", turns: 1, calls: 1, steps: 1, durationMs: 1, reports: [],
  tokens: { input: 1, cached: 1, output: 1 }, listPriceUsd: j.model.includes("opus") ? 1 : 0.1, verdicts: j.build === "planted" ? [{ kind: "caught" as const, bug: "a" }] : [],
}));

describe("the results page", () => {
  const page = resultsPage(compareSetups(sessions, keys, []), keys, { title: "A & B", text: ["One <i>"] }, "");

  it("REQ-SITE-001: shows every setup in the chart and in the tables", () => {
    expect(page.match(/class="dot /g)).toHaveLength(12);
    expect(page.match(/Opus 5\.6, max/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("REQ-SITE-002: escapes everything that isn't its own markup", () => {
    expect(page).toContain("Total &lt;b&gt;wrong");
    expect(page).toContain("A &amp; B");
    expect(page).not.toContain("<i>\n");
    expect(page).not.toContain("One <i>");
  });

  it("REQ-SITE-003: states the limits and links both builds of each app", () => {
    expect(page).toContain("What it doesn't show");
    for (const app of APP_IDS) expect(page).toContain(`apps/${app}/?build=clean`);
  });

  it("REQ-SITE-004: refuses to publish without a complete repeat", () => {
    expect(() => resultsPage([], keys, { title: "t", text: ["x"] }, "")).toThrow("No repeat is complete");
  });

  it("REQ-SITE-001: puts round amounts of money under the chart, around every cost", () => {
    expect(priceTicks(0.07, 3.1)).toEqual([0.05, 0.1, 0.2, 0.5, 1, 2, 5]);
  });
});
