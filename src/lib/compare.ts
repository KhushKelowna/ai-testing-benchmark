/** Adds the saved sessions up into one result per setup (REQ-RESULT). Pure. */
import { z } from "zod";
import { APP_IDS, type AppId } from "../apps/index.ts";
import type { PlantedBug } from "./answer-key.ts";
import { completeRepeats, SETUPS, setupName, type Setup } from "./plan.ts";
import type { SessionFile } from "./session-file.ts";

export type Keys = Record<AppId, PlantedBug[]>;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export interface KeyedBug extends PlantedBug {
  app: AppId;
}
/** Bug ids are only unique within an app. */
export const bugKey = (app: AppId, id: string) => `${app}/${id}`;
export const allBugs = (keys: Keys): KeyedBug[] => APP_IDS.flatMap((app) => keys[app].map((bug) => ({ ...bug, app })));

/** Which bug a title names, for reports that replay couldn't credit (REQ-RESULT-006). */
export const TitlesSchema = z.array(z.strictObject({ app: z.enum(APP_IDS), bug: z.string(), pattern: z.string().min(3) }));
export type Titles = z.infer<typeof TitlesSchema>;

export function namedBug(app: AppId, title: string, verdict: SessionFile["verdicts"][number], titles: Titles): string | null {
  if (verdict.kind === "caught") return verdict.bug;
  const named = titles.filter((t) => t.app === app && new RegExp(t.pattern, "i").test(title)).map((t) => t.bug);
  if (verdict.kind === "false-alarm" || verdict.bugs.length === 0) return named[0] ?? null;
  return named.find((bug) => verdict.bugs.includes(bug)) ?? null;
}

export interface RepeatResult {
  repeat: number;
  /** Planted bugs proved, as `app/id`, in the order of the answer keys. */
  caught: string[];
  /** How many planted bugs were proved, or named by a report that replay couldn't credit. */
  described: number;
  /** Reports on the apps with bugs that name no planted bug. */
  unexplained: number;
  /** Reports on the apps with bugs, and what replay made of them. */
  reports: number;
  proved: number;
  falseAlarms: number;
  undecided: number;
  /** Reports on the bug-free copies. Each one is a mistake. */
  cleanReports: number;
  listPriceUsd: number;
  outputTokens: number;
  /** Sum of the sessions, as if run one after another. */
  minutes: number;
  calls: number;
  brokeOff: number;
}

export interface SetupResult extends Setup {
  name: string;
  repeats: RepeatResult[];
  mean: Record<"caught" | "described" | "reports" | "falseAlarms" | "undecided" | "cleanReports" | "listPriceUsd" | "outputTokens" | "minutes" | "calls", number>;
  byApp: Record<AppId, number>;
  byDifficulty: Record<Difficulty, number>;
  /** In how many repeats each planted bug was caught. */
  caughtIn: Record<string, number>;
  /** Planted bugs proved in at least one repeat. */
  everCaught: number;
  /** Cost of one more pass over all three apps, for each bug it proves. */
  usdPerBug: number | null;
  /** No other setup proves at least as many bugs for the same money or less. */
  bestForItsCost: boolean;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: readonly number[]) => (values.length === 0 ? 0 : sum(values) / values.length);

function addUp(repeat: number, mine: readonly SessionFile[], bugs: readonly KeyedBug[], titles: Titles): RepeatResult {
  const planted = mine.filter((s) => s.build === "planted");
  const verdicts = planted.flatMap((s) => s.verdicts);
  const caught = new Set(planted.flatMap((s) => s.verdicts.flatMap((v) => (v.kind === "caught" ? [bugKey(s.app, v.bug)] : []))));
  const named = planted.flatMap((s) => s.reports.map((r, i) => {
    const verdict = s.verdicts[i];
    const bug = verdict ? namedBug(s.app, r.title, verdict, titles) : null;
    return bug === null ? null : bugKey(s.app, bug);
  }));
  const count = (kind: string) => verdicts.filter((v) => v.kind === kind).length;
  return {
    repeat,
    caught: bugs.map((b) => bugKey(b.app, b.id)).filter((id) => caught.has(id)),
    described: new Set(named.filter((id) => id !== null)).size,
    unexplained: named.filter((id) => id === null).length,
    reports: verdicts.length,
    proved: count("caught"),
    falseAlarms: count("false-alarm"),
    undecided: count("undecided"),
    cleanReports: sum(mine.filter((s) => s.build === "clean").map((s) => s.reports.length)),
    listPriceUsd: sum(mine.map((s) => s.listPriceUsd)),
    outputTokens: sum(mine.map((s) => s.tokens.output)),
    minutes: sum(mine.map((s) => s.durationMs)) / 60_000,
    calls: sum(mine.map((s) => s.calls)),
    brokeOff: mine.filter((s) => s.error !== undefined).length,
  };
}

/** One result per setup, over the repeats every setup finished (REQ-RUN-005). Empty when there is none. */
export function compareSetups(sessions: readonly SessionFile[], keys: Keys, titles: Titles): SetupResult[] {
  const complete = completeRepeats(sessions);
  if (complete.length === 0) return [];
  const bugs = allBugs(keys);
  const results = SETUPS.map((setup) => {
    const mine = sessions.filter((s) => s.model === setup.model && s.effort === setup.effort);
    const repeats = complete.map((repeat) => addUp(repeat, mine.filter((s) => s.repeat === repeat), bugs, titles));
    const over = (pick: (r: RepeatResult) => number) => mean(repeats.map(pick));
    const caughtOf = (some: readonly KeyedBug[]) => {
      const ids = new Set(some.map((b) => bugKey(b.app, b.id)));
      return over((r) => r.caught.filter((id) => ids.has(id)).length);
    };
    const caught = over((r) => r.caught.length);
    const listPriceUsd = over((r) => r.listPriceUsd);
    return {
      ...setup,
      name: setupName(setup),
      repeats,
      mean: {
        caught,
        listPriceUsd,
        described: over((r) => r.described),
        reports: over((r) => r.reports),
        falseAlarms: over((r) => r.falseAlarms),
        undecided: over((r) => r.undecided),
        cleanReports: over((r) => r.cleanReports),
        outputTokens: over((r) => r.outputTokens),
        minutes: over((r) => r.minutes),
        calls: over((r) => r.calls),
      },
      byApp: Object.fromEntries(APP_IDS.map((app) => [app, caughtOf(bugs.filter((b) => b.app === app))])) as Record<AppId, number>,
      byDifficulty: Object.fromEntries(DIFFICULTIES.map((d) => [d, caughtOf(bugs.filter((b) => b.difficulty === d))])) as Record<Difficulty, number>,
      caughtIn: Object.fromEntries(bugs.map((b) => [bugKey(b.app, b.id), repeats.filter((r) => r.caught.includes(bugKey(b.app, b.id))).length])),
      everCaught: new Set(repeats.flatMap((r) => r.caught)).size,
      usdPerBug: caught === 0 ? null : listPriceUsd / caught,
    };
  });
  return results.map((r) => ({
    ...r,
    bestForItsCost: !results.some((o) => o !== r && o.mean.caught >= r.mean.caught && o.mean.listPriceUsd <= r.mean.listPriceUsd && (o.mean.caught > r.mean.caught || o.mean.listPriceUsd < r.mean.listPriceUsd)),
  }));
}

/** The results as a Markdown table, for the logs and reports/. */
export function resultsText(results: readonly SetupResult[], total: number): string {
  if (results.length === 0) return "No repeat is complete for every setup yet.\n";
  return [
    `# ${results[0]?.repeats.length} complete repeat(s), ${total} planted bugs`,
    "",
    "| Setup | Bugs proved (each repeat) | Average | In any repeat | Proved or described | Easy, medium, hard | List price | Per bug | Minutes | False alarms | Undecided | Reports on bug-free copies | Broke off |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...results.map((r) =>
      `| ${r.name}${r.bestForItsCost ? " *" : ""} | ${r.repeats.map((x) => x.caught.length).join(", ")} | ${r.mean.caught.toFixed(1)} | ${r.everCaught} | ${r.mean.described.toFixed(1)} | ${DIFFICULTIES.map((d) => r.byDifficulty[d].toFixed(1)).join(", ")} | $${r.mean.listPriceUsd.toFixed(2)} | ${r.usdPerBug === null ? "none" : `$${r.usdPerBug.toFixed(3)}`} | ${r.mean.minutes.toFixed(0)} | ${r.mean.falseAlarms.toFixed(1)} | ${r.mean.undecided.toFixed(1)} | ${r.mean.cleanReports.toFixed(1)} | ${sum(r.repeats.map((x) => x.brokeOff))} |`),
    "",
    "\\* No other setup proves as many bugs for the same money or less.",
    "",
  ].join("\n");
}
