/** Runs one tester session with Claude Code and reads back what it recorded (REQ-EXP, REQ-BLIND). */
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppInfo } from "../src/apps/index.ts";
import { missionPrompt, SYSTEM_PROMPT } from "../src/lib/brief.ts";
import { claudeArgs, leaks, planUse, readClaudeStream, type ClaudeOutcome, type PlanUse } from "../src/lib/claude-run.ts";
import { SERVER_NAME } from "../src/lib/mcp.ts";
import type { Job } from "../src/lib/plan.ts";
import { SessionLogSchema, type SessionFile } from "../src/lib/session-file.ts";
import { at } from "./files.ts";

export type Recorded = Omit<ClaudeOutcome, "models"> & Pick<SessionFile, "calls" | "steps" | "reports" | "error">;
export interface Ran {
  session: Recorded;
  use: PlanUse;
}

export function claude(args: string[], prompt: string, cwd: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK: "1" };
    const child = spawn(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      // Stops at once, so nothing is billed beyond the plan (REQ-RUN-008).
      if (planUse(stdout).paid) child.kill("SIGTERM");
    });
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(timer);
      if (stderr.trim()) console.error(stderr.trim().slice(0, 500));
      resolve(stdout);
    });
    child.stdin.end(prompt);
  });
}

export async function runSession(app: AppInfo, job: Job, titles: readonly string[], timeoutMs: number): Promise<Ran> {
  const mission = app.missions.find((m) => m.id === job.mission);
  if (!mission) throw new Error(`No mission "${job.mission}" for ${app.name}`);
  // An empty folder, so there is nothing around the tester to read (REQ-BLIND-001).
  const cwd = await mkdtemp(join(tmpdir(), "tester-"));
  const recording = await mkdtemp(join(tmpdir(), "recording-"));
  try {
    const mcpConfigPath = join(recording, "mcp.json");
    const server = { type: "stdio", command: at("node_modules/.bin/tsx"), args: [at("scripts/browser-server.ts")], env: { BROWSER_APP: app.id, BROWSER_BUILD: job.build, SESSION_DIR: recording } };
    await writeFile(mcpConfigPath, JSON.stringify({ mcpServers: { [SERVER_NAME]: server } }));
    const args = claudeArgs({ model: job.model, effort: job.effort, systemPrompt: SYSTEM_PROMPT, mcpConfigPath });
    const stdout = await claude(args, missionPrompt(app, mission), cwd, timeoutMs);
    const leaked = leaks(stdout, app.bugs, titles);
    if (leaked.length > 0) throw new Error(`The tester was shown part of the answer key: ${leaked.join(", ")}`);

    let outcome: Omit<ClaudeOutcome, "models"> = { summary: "", turns: 0, durationMs: 0, tokens: { input: 0, cached: 0, output: 0 }, listPriceUsd: 0 };
    const use = planUse(stdout);
    let models: string[] = [job.model];
    let error: string | undefined;
    try {
      ({ models, ...outcome } = readClaudeStream(stdout));
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
    if (use.paid) error = "Claude returned an error: stopped, because paid extra usage had started";
    if (models.some((m) => m !== job.model)) throw new Error(`${job.model} was asked for, but ${models.join(" and ")} took part`);
    const saved = await readFile(join(recording, "session.json"), "utf8").catch(() => null);
    const log = saved === null ? { calls: 0, steps: 0, reports: [] } : SessionLogSchema.parse(JSON.parse(saved));
    return { session: { ...log, ...outcome, ...(error ? { error } : {}) }, use };
  } finally {
    await Promise.all([cwd, recording].map((dir) => rm(dir, { recursive: true, force: true })));
  }
}
