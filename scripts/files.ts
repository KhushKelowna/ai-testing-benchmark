/** Paths and small file helpers shared by the scripts. */
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { APPS, type AppId } from "../src/apps/index.ts";
import { parseAnswerKey, type PlantedBug } from "../src/lib/answer-key.ts";
import { TitlesSchema, type Titles } from "../src/lib/compare.ts";
import { SessionFileSchema, type SessionFile } from "../src/lib/session-file.ts";

export const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export async function readAnswerKeys(): Promise<Record<AppId, PlantedBug[]>> {
  const keys = await Promise.all(APPS.map(async (app) => [app.id, parseAnswerKey(app, parse(await readFile(at(`answer-key/${app.id}.yaml`), "utf8")))]));
  return Object.fromEntries(keys) as Record<AppId, PlantedBug[]>;
}

export async function readSessions(): Promise<SessionFile[]> {
  const names = (await readdir(at("sessions")).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
  return Promise.all(names.map(async (n) => SessionFileSchema.parse(JSON.parse(await readFile(at(`sessions/${n}`), "utf8")))));
}

export async function readTitles(): Promise<Titles> {
  return TitlesSchema.parse(parse(await readFile(at("answer-key/titles.yaml"), "utf8")));
}
