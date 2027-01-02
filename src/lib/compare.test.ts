import { describe, expect, it } from "vitest";
import { compareSetups, namedBug, resultsText, type Keys } from "./compare.ts";
import { completeRepeats, jobName, planJobs, SETUPS, setupName, wasInterrupted, type Job, type Setup } from "./plan.ts";
import type { SessionFile } from "./session-file.ts";

const bug = (id: string, difficulty: "easy" | "medium" | "hard") => ({ id, title: id, area: "a", difficulty, rule: "r", proof: { steps: [{ do: "reload" as const }], evidence: ["xxx"] } });
const keys: Keys = { lakeside: [bug("a", "easy"), bug("b", "hard")], fairshare: [bug("a", "medium")], shiftboard: [bug("c", "easy")] };

const session = (job: Job, verdicts: SessionFile["verdicts"] = [], listPriceUsd = 1): SessionFile => ({
  ...job, startedAt: "2026-12-30T00:00:00Z", commit: "c", brief: 1, claudeCode: "2", summary: "", turns: 1, calls: 10, steps: 1, durationMs: 60_000,
  tokens: { input: 1, cached: 1, output: 100 }, listPriceUsd, verdicts,
  reports: verdicts.map((_, i) => ({ n: i + 1, title: "The second one", expected: "expected", actual: "actual", evidence: ["xxx"], severity: "low" as const, actions: [], afterCall: 1 })),
});
function find<T>(list: readonly T[], test: (item: T) => boolean): T {
  const item = list.find(test);
  if (item === undefined) throw new Error("not found");
  return item;
}
const setup = (name: string) => find(SETUPS, (s) => setupName(s) === name);
const titles = [{ app: "lakeside" as const, bug: "b", pattern: "second" }];
const caught = (id: string) => ({ kind: "caught" as const, bug: id });

describe("the plan", () => {
  it("REQ-RUN-001: a repeat is 108 sessions, 9 for each setup, with each build and mission covered", () => {
    const jobs = planJobs(2);
    expect(jobs).toHaveLength(216);
    expect(new Set(jobs.map(jobName)).size).toBe(216);
    for (const s of SETUPS) expect(jobs.filter((j) => j.repeat === 1 && setupName(j) === setupName(s))).toHaveLength(9);
    const clean = (repeat: number) => jobs.find((j) => j.build === "clean" && j.repeat === repeat && j.app === "fairshare")?.mission;
    expect(clean(1)).not.toBe(clean(2));
  });

  it("REQ-RUN-001: the setups take turns", () => {
    expect(planJobs(1).slice(0, 12).map(setupName)).toEqual(SETUPS.map(setupName));
  });

  it("REQ-RUN-004: tells an outside cut-off from a session that broke off by itself", () => {
    expect(wasInterrupted(undefined)).toBe(false);
    expect(wasInterrupted("Claude returned an error: usage limit reached")).toBe(true);
    expect(wasInterrupted("Claude returned an error: output token maximum")).toBe(false);
    expect(wasInterrupted("Claude took too long")).toBe(false);
  });

  it("REQ-RUN-005: a repeat with a missing session isn't complete", () => {
    const all = planJobs(2).map((j) => session(j));
    expect(completeRepeats(all)).toEqual([1, 2]);
    expect(completeRepeats(all.slice(1))).toEqual([2]);
    expect(completeRepeats([])).toEqual([]);
  });
});

describe("the comparison", () => {
  const [cheap, dear] = [setup("haiku-5-5-low"), setup("opus-5-6-max")];
  const is = (j: Job, s: Setup) => j.model === s.model && j.effort === s.effort;
  const sessions = planJobs(2).map((j) => {
    if (is(j, cheap)) {
      if (j.build === "clean" && j.app === "lakeside" && j.repeat === 1) return session(j, [{ kind: "false-alarm", why: "same-in-clean-app" }], 0.1);
      return session(j, j.build === "planted" && j.app === "lakeside" ? [caught("a"), caught("a"), { kind: "undecided", why: "several-bugs", bugs: [] }] : [], 0.1);
    }
    if (is(j, dear) && j.build === "planted") return session(j, j.app === "lakeside" ? [caught("a"), ...(j.repeat === 1 ? [caught("b")] : [])] : j.app === "fairshare" ? [caught("a")] : []);
    return session(j);
  });
  const results = compareSetups(sessions, keys, titles);
  const named = (name: string) => find(results, (r) => r.name === name);
  const [first, last] = [named("haiku-5-5-low"), named("opus-5-6-max")];

  it("REQ-RESULT-001: counts a bug once a repeat, and averages over the repeats", () => {
    expect(first.repeats.map((r) => r.caught)).toEqual([["lakeside/a"], ["lakeside/a"]]);
    expect(last.repeats.map((r) => r.caught.length)).toEqual([3, 2]);
    expect(last.mean.caught).toBe(2.5);
    expect([first.everCaught, last.everCaught]).toEqual([1, 3]);
  });

  it("REQ-RESULT-001: keeps apart bugs with the same id in two apps", () => {
    expect(first.caughtIn).toEqual({ "lakeside/a": 2, "lakeside/b": 0, "fairshare/a": 0, "shiftboard/c": 0 });
    expect(last.byApp).toEqual({ lakeside: 1.5, fairshare: 1, shiftboard: 0 });
    expect(last.byDifficulty).toEqual({ easy: 1, medium: 1, hard: 0.5 });
  });

  it("REQ-RESULT-002: cost covers every session, on both builds", () => {
    expect(first.mean.listPriceUsd).toBeCloseTo(0.9);
    expect(first.usdPerBug).toBeCloseTo(0.9);
    expect(named("sonnet-5-6-low").usdPerBug).toBeNull();
  });

  it("REQ-RESULT-003: reports on the bug-free copies are counted apart from the rest", () => {
    expect(first.repeats.map((r) => r.cleanReports)).toEqual([1, 0]);
    expect(first.repeats[0]).toMatchObject({ reports: 6, proved: 4, undecided: 2, falseAlarms: 0 });
  });

  it("REQ-RESULT-006: a title counts only as described, and only for a bug the replays left open", () => {
    const open = (bugs: string[]) => ({ kind: "undecided" as const, why: "several-bugs" as const, bugs });
    expect(namedBug("lakeside", "The second one", open(["a", "b"]), titles)).toBe("b");
    expect(namedBug("lakeside", "The second one", open(["a"]), titles)).toBeNull();
    expect(namedBug("fairshare", "The second one", open([]), titles)).toBeNull();
    expect(namedBug("lakeside", "Anything", caught("a"), titles)).toBe("a");
    expect(first.mean).toMatchObject({ caught: 1, described: 2 });
    expect(first.repeats[0]?.unexplained).toBe(0);
  });

  it("REQ-RESULT-004: marks the setups that nothing beats on both bugs and cost", () => {
    expect(results.filter((r) => r.bestForItsCost).map((r) => r.name)).toEqual([first.name, last.name]);
  });

  it("REQ-RUN-005: has no result until a repeat is complete", () => {
    expect(compareSetups(sessions.slice(1, 100), keys, titles)).toEqual([]);
    expect(resultsText([], 4)).toContain("No repeat is complete");
    expect(resultsText(results, 4)).toContain("| 3, 2 | 2.5 | 3 |");
  });
});
