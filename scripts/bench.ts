/**
 * Runs the benchmark's sessions and saves each one with its verdicts (REQ-RUN). Does only what is missing, so it
 * can be stopped and started again.
 *
 *   npm run bench -- [--repeats 3] [--at-most 20] [--only <text in the session's name>]
 *
 * Exit codes: 0 all done, 10 more to do, 75 cut off (usage limit or outage: start it again later),
 * 76 paused because the plan is close to a limit.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { parseArgs, promisify } from "node:util";
import { z } from "zod";
import { appOf, APPS } from "../src/apps/index.ts";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { BRIEF } from "../src/lib/brief.ts";
import { checkEnvironment } from "../src/lib/claude-run.ts";
import { jobName, planJobs, wasInterrupted } from "../src/lib/plan.ts";
import { SessionFileSchema } from "../src/lib/session-file.ts";
import { at, readAnswerKeys } from "./files.ts";
import { runSession } from "./run-session.ts";

/** Long enough that a session is stopped by its 40 uses of the app, not by the clock. */
const SESSION_TIMEOUT_MS = 60 * 60_000;
const AT_ONCE = 4;

const { values } = parseArgs({
  options: { repeats: { type: "string", default: "3" }, "at-most": { type: "string", default: "1000" }, only: { type: "string", default: "" }, out: { type: "string", default: "sessions" } },
});
const count = z.coerce.number().int().min(1);
checkEnvironment(process.env);
const keys = await readAnswerKeys();
const run = promisify(execFile);
const { stdout: commit } = await run("git", ["rev-parse", "HEAD"], { cwd: at(".") });
const { stdout: version } = await run(process.env["CLAUDE_BIN"] ?? "claude", ["--version"]);

const missing = planJobs(count.parse(values.repeats)).filter((job) => jobName(job).includes(values.only) && !existsSync(at(`${values.out}/${jobName(job)}.json`)));
const jobs = missing.slice(0, count.parse(values["at-most"]));
await mkdir(at(values.out), { recursive: true });

let next = 0;
let cutOff = false;
let paused = false;
const browsers = new Map(await Promise.all(APPS.map(async (app) => [app.id, await Driver.launch(app)] as const)));

async function work(): Promise<void> {
  for (let job = jobs[next++]; job && !cutOff && !paused; job = jobs[next++]) {
    const app = appOf(job.app);
    const shared = browsers.get(app.id);
    if (!shared) throw new Error(`No browser for ${app.id}`);
    const startedAt = new Date().toISOString();
    const { session, use } = await runSession(app, job, keys[app.id].map((b) => b.title), SESSION_TIMEOUT_MS);
    // Leaves the rest of the plan to its owner (REQ-RUN-008).
    if (use.nearLimit) paused = true;
    if (wasInterrupted(session.error)) {
      cutOff = true;
      await appendFile(at(`${values.out}/interrupted.jsonl`), `${JSON.stringify({ session: jobName(job), startedAt, calls: session.calls, reports: session.reports.length, error: session.error })}\n`);
      console.log(`${jobName(job)}: cut off: ${session.error}`);
      return;
    }
    const verdicts = await Promise.all(session.reports.map((r) => judgeReport(app, shared, job.build, r)));
    const saved = SessionFileSchema.parse({ ...job, startedAt, commit: commit.trim(), brief: BRIEF, claudeCode: version.trim(), ...session, verdicts });
    await writeFile(at(`${values.out}/${jobName(job)}.json`), `${JSON.stringify(saved, null, 1)}\n`);
    const caught = new Set(verdicts.flatMap((v) => (v.kind === "caught" ? [v.bug] : [])));
    console.log(`${jobName(job)}: ${session.calls} uses, ${session.reports.length} reports, ${caught.size} bugs, $${session.listPriceUsd.toFixed(3)} at list price, ${Math.round(session.durationMs / 1000)} s${session.error ? `, broke off: ${session.error}` : ""}; ${Object.entries(use.limits).map(([limit, said]) => `${limit} ${said}`).join(", ") || "no word on limits"}`);
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, work));
} finally {
  await Promise.all([...browsers.values()].map(({ browser }) => browser.close()));
}
if (cutOff) process.exitCode = 75;
else if (paused && next < missing.length) process.exitCode = 76;
else if (jobs.length < missing.length) process.exitCode = 10;
