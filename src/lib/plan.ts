/** Which sessions the benchmark is made of, and in what order (REQ-RUN). Pure. */
import { APPS, type AppId } from "../apps/index.ts";
import type { Effort } from "./claude-run.ts";
import { MODELS, type BUILDS, type Model, type SessionFile } from "./session-file.ts";

/** xhigh is left out to save usage: an earlier comparison couldn't tell it from high or max (REQ-SETUP-001). */
export const LEVELS = ["low", "medium", "high", "max"] as const satisfies readonly Effort[];
export type Level = (typeof LEVELS)[number];

export interface Setup {
  model: Model;
  effort: Effort;
}
/** Cheapest model first, least effort first. */
export const SETUPS: readonly Setup[] = MODELS.flatMap((model) => LEVELS.map((effort) => ({ model, effort })));
export const setupName = (s: Setup) => `${s.model.replace(/^claude-/, "")}-${s.effort}`;

export interface Job extends Setup {
  repeat: number;
  app: AppId;
  build: (typeof BUILDS)[number];
  mission: string;
}
export const jobName = (j: Job) => `${setupName(j)}-${j.repeat}-${j.app}-${j.build}-${j.mission}`;

/**
 * Every session of the planned repeats. In a repeat each setup tests each app three times: both missions with
 * the planted bugs, and one mission, in turn, on the bug-free copy (REQ-RUN-001). The setups take turns, so a
 * change during the day touches all of them alike. The bug-free copies go first, so a defect in one shows up early.
 */
export function planJobs(repeats: number): Job[] {
  return Array.from({ length: repeats }, (_, i) => i + 1).flatMap((repeat) => {
    const clean = APPS.map((app) => ({ app: app.id, build: "clean" as const, mission: app.missions[repeat % 2 === 1 ? 0 : 1].id }));
    const planted = APPS.flatMap((app) => app.missions.map((mission) => ({ app: app.id, build: "planted" as const, mission: mission.id })));
    return [...clean, ...planted].flatMap((part) => SETUPS.map((setup) => ({ ...setup, ...part, repeat })));
  });
}

/** Whether a session was cut off by something other than its own model and effort (REQ-RUN-004). */
export function wasInterrupted(error: string | undefined): boolean {
  if (error === undefined || /output token maximum|prompt is too long/i.test(error)) return false;
  return /^Claude returned an error/.test(error) || /^The browser server is/.test(error);
}

/** The repeats in which every setup finished every session. Only these are compared (REQ-RUN-005). */
export function completeRepeats(sessions: readonly SessionFile[]): number[] {
  const have = new Set(sessions.map(jobName));
  const last = Math.max(0, ...sessions.map((s) => s.repeat));
  const missing = new Set(planJobs(last).filter((job) => !have.has(jobName(job))).map((job) => job.repeat));
  return Array.from({ length: last }, (_, i) => i + 1).filter((repeat) => !missing.has(repeat));
}
