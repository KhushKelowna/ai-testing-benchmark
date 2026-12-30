/** One session as committed under sessions/ (REQ-RUN-002). */
import { z } from "zod";
import { APP_IDS } from "../apps/index.ts";
import { EFFORTS } from "./claude-run.ts";
import { ReportSchema } from "./explorer-tools.ts";
import { ActionSchema } from "./snapshot.ts";

export const BUILDS = ["planted", "clean"] as const;
/** The models compared, cheapest first (REQ-SETUP-001). */
export const MODELS = ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"] as const;
export type Model = (typeof MODELS)[number];

export const VerdictSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("caught"), bug: z.string() }),
  z.strictObject({ kind: z.literal("false-alarm"), why: z.enum(["same-in-clean-app", "not-reproduced"]) }),
  z.strictObject({ kind: z.literal("undecided"), why: z.enum(["several-bugs", "no-single-bug", "paths-split"]), bugs: z.array(z.string()) }),
]);

export const RecordedReportSchema = ReportSchema.extend({
  n: z.number().int().min(1),
  actions: z.array(ActionSchema),
  afterCall: z.number().int().min(0),
});
export const SessionLogSchema = z.strictObject({ calls: z.number(), steps: z.number(), reports: z.array(RecordedReportSchema) });

export const SessionFileSchema = SessionLogSchema.extend({
  app: z.enum(APP_IDS),
  model: z.enum(MODELS),
  effort: z.enum(EFFORTS),
  repeat: z.number().int().min(1),
  build: z.enum(BUILDS),
  mission: z.string(),
  startedAt: z.string(),
  commit: z.string(),
  brief: z.number().int(),
  claudeCode: z.string(),
  summary: z.string(),
  /** Set when the session broke off by its own doing. What it filed before that still counts. */
  error: z.string().optional(),
  turns: z.number(),
  durationMs: z.number(),
  tokens: z.strictObject({ input: z.number(), cached: z.number(), output: z.number() }),
  /** At API list prices. The plan isn't billed per use. */
  listPriceUsd: z.number(),
  /** One for each report, in the same order. */
  verdicts: z.array(VerdictSchema),
});
export type SessionFile = z.infer<typeof SessionFileSchema>;
