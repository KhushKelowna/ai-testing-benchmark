import { describe, expect, it } from "vitest";
import { APPS } from "../apps/index.ts";
import { missionPrompt, SYSTEM_PROMPT } from "./brief.ts";
import { checkEnvironment, claudeArgs, leaks, planUse, readClaudeStream } from "./claude-run.ts";

const init = (tools = ["mcp__browser__use_app"], status = "connected") => JSON.stringify({ type: "system", subtype: "init", tools, mcp_servers: [{ name: "browser", status }] });
const result = (is_error = false) => JSON.stringify({ type: "result", is_error, result: " Done. ", num_turns: 3, duration_ms: 9, total_cost_usd: 0.5, modelUsage: { "claude-x": {} }, usage: { input_tokens: 1, output_tokens: 2, cache_read_input_tokens: 30, cache_creation_input_tokens: 4 } });

describe("the Claude Code call", () => {
  it("REQ-BLIND-001: gives no built-in tools and only the browser server", () => {
    const args = claudeArgs({ model: "sonnet", effort: "low", systemPrompt: "s", mcpConfigPath: "/m.json" });
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).toContain("--strict-mcp-config");
    expect(args[args.indexOf("--allowedTools") + 1]).toBe("mcp__browser__use_app,mcp__browser__report_bug");
  });

  it("REQ-SETUP-002: sets model and effort, and lets nothing override them", () => {
    const input = { model: "sonnet", systemPrompt: "s", mcpConfigPath: "/m.json" };
    const args = claudeArgs({ ...input, effort: "max" });
    expect(args[args.indexOf("--effort") + 1]).toBe("max");
    expect(args[args.indexOf("--model") + 1]).toBe("sonnet");
    expect(args[args.indexOf("--settings") + 1]).toBe('{"switchModelsOnFlag":false}');
    // Nothing else differs between two levels.
    expect(args.filter((a) => a !== "max")).toEqual(claudeArgs({ ...input, effort: "low" }).filter((a) => a !== "low"));
    expect(() => { checkEnvironment({ CLAUDE_CODE_EFFORT_LEVEL: "low" }); }).toThrow("override");
  });

  it("REQ-EXP-003: refuses to run on an API key", () => {
    expect(() => { checkEnvironment({ ANTHROPIC_API_KEY: "x" }); }).toThrow("CLAUDE_CODE_OAUTH_TOKEN only");
    expect(() => { checkEnvironment({}); }).not.toThrow();
  });

  it("reads the summary and what the session used", () => {
    expect(readClaudeStream([init(), "noise", result()].join("\n"))).toEqual({ models: ["claude-x"], summary: "Done.", turns: 3, durationMs: 9, listPriceUsd: 0.5, tokens: { input: 5, cached: 30, output: 2 } });
  });

  it("REQ-BLIND-001: fails a session that had another tool, no browser, an error or no end", () => {
    expect(() => readClaudeStream([init(["mcp__browser__use_app", "Read"]), result()].join("\n"))).toThrow("must not have: Read");
    expect(() => readClaudeStream([init(undefined, "failed"), result()].join("\n"))).toThrow("failed");
    expect(() => readClaudeStream([init(), result(true)].join("\n"))).toThrow("returned an error");
    expect(() => readClaudeStream(init())).toThrow("no result");
  });

  it("REQ-RUN-008: notices a limit that is near, and paid usage", () => {
    const said = (info: object) => JSON.stringify({ type: "rate_limit_event", rate_limit_info: info });
    expect(planUse([init(), said({ status: "allowed", rateLimitType: "five_hour" }), result()].join("\n"))).toEqual({ paid: false, nearLimit: false, limits: { five_hour: "allowed" } });
    expect(planUse(said({ status: "allowed_warning", rateLimitType: "seven_day", utilization: 0.76 }))).toEqual({ paid: false, nearLimit: true, limits: { seven_day: "allowed_warning at 76%" } });
    expect(planUse(said({ status: "rejected", rateLimitType: "five_hour", isUsingOverage: true })).paid).toBe(true);
    expect(planUse('{"type":"rate_limit_event", cut').paid).toBe(false);
  });

  it("REQ-BLIND-003: finds answer-key text in what the explorer was sent, not in what it wrote", () => {
    const sent = JSON.stringify({ type: "user", message: "saved-lost" });
    const wrote = JSON.stringify({ type: "assistant", message: "Search is broken" });
    expect(leaks([sent, wrote].join("\n"), ["saved-lost"], ["Search is broken"])).toEqual(["saved-lost"]);
  });
});

describe("the brief", () => {
  it("REQ-EXP-001: gives the app's rules and never mentions planted bugs", () => {
    for (const app of APPS) {
      for (const mission of app.missions) {
        const text = `${SYSTEM_PROMPT}\n${missionPrompt(app, mission)}`;
        for (const rule of app.help.flatMap((s) => s.rules)) expect(text).toContain(rule);
        expect(text).toContain("many bugs or none");
        expect(text).not.toMatch(/plant|on purpose|answer key|seeded/i);
        expect(app.bugs.filter((id) => text.includes(id))).toEqual([]);
      }
    }
  });
});
