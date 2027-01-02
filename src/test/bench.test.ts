import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { SessionFileSchema } from "../lib/session-file.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const out = "reports/test-sessions";
afterAll(() => rm(`${root}${out}`, { recursive: true, force: true }));

describe("a session with a stand-in for Claude", () => {
  it("REQ-EXP-003, REQ-REC-001, REQ-RUN-002: records the steps, reports and verdicts, and is not run twice", async () => {
    const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_BIN: `${root}src/test/fake-claude.mjs` };
    delete env["ANTHROPIC_API_KEY"];
    delete env["CLAUDE_CODE_EFFORT_LEVEL"];
    const bench = () => promisify(execFile)(`${root}node_modules/.bin/tsx`, [`${root}scripts/bench.ts`, "--repeats", "1", "--out", out, "--only", "haiku-5-5-low-1-lakeside-planted-booking"], { env });
    await bench();
    expect(readdirSync(`${root}${out}`)).toEqual(["haiku-5-5-low-1-lakeside-planted-booking.json"]);
    const session = SessionFileSchema.parse(JSON.parse(readFileSync(`${root}${out}/haiku-5-5-low-1-lakeside-planted-booking.json`, "utf8")));
    expect(session).toMatchObject({ app: "lakeside", model: "claude-haiku-5-5", effort: "low", calls: 1, steps: 2, summary: "Tested saving." });
    // The report whose evidence was never on the page was refused.
    expect(session.reports.map((r) => r.title)).toEqual(["Saved items are lost", "Not a bug"]);
    expect(session.reports[0]?.actions).toEqual([{ do: "click", target: { role: "button", name: "Save Cedar Tent", nth: 0 } }, { do: "reload" }]);
    expect(session.verdicts).toEqual([{ kind: "caught", bug: "saved-lost" }, { kind: "false-alarm", why: "same-in-clean-app" }]);
    expect((await bench()).stdout).toBe("");
  });
});

describe("blindness", () => {
  it("REQ-BLIND-004: nothing the browser server imports reads an answer key", () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/readFile\([^)]*answer-key/);
      for (const [, path = ""] of source.matchAll(/from "(\.[^"]+)"/g)) visit(resolve(dirname(file), path));
    };
    visit(`${root}scripts/browser-server.ts`);
    const names = [...seen].map((f) => f.slice(root.length));
    expect(names).toContain("src/explorer/session.ts");
    expect(names.filter((f) => f.includes("answer-key") || f === "scripts/files.ts")).toEqual([]);
  });
});
