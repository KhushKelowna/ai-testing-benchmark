/** Builds the public site into site/: the results page and the apps, with and without their bugs (REQ-SITE). */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parse } from "yaml";
import { z } from "zod";
import { APPS } from "../src/apps/index.ts";
import { buildApp } from "../src/browser/build-app.ts";
import { compareSetups } from "../src/lib/compare.ts";
import { resultsPage } from "../src/lib/page.ts";
import { completeRepeats } from "../src/lib/plan.ts";
import { at, readAnswerKeys, readSessions, readTitles } from "./files.ts";

const FindingSchema = z.strictObject({ title: z.string().min(1), text: z.array(z.string().min(1)).min(1) });

const keys = await readAnswerKeys();
const sessions = await readSessions();
const complete = new Set(completeRepeats(sessions));
const results = compareSetups(sessions, keys, await readTitles());
const finding = FindingSchema.parse(parse(await readFile(at("docs/finding.yaml"), "utf8")));
await mkdir(at("site"), { recursive: true });
await writeFile(at("site/index.html"), resultsPage(results, keys, finding, await readFile(at("web/style.css"), "utf8"), sessions.filter((s) => !complete.has(s.repeat)).length));
for (const app of APPS) {
  await mkdir(at(`site/apps/${app.id}`), { recursive: true });
  await writeFile(at(`site/apps/${app.id}/index.html`), await buildApp(app));
}
console.log(`Built site/ from ${results[0]?.repeats.length ?? 0} complete repeat(s)`);
