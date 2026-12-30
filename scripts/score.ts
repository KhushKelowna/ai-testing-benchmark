/**
 * Adds up the saved sessions into reports/results.md (REQ-RESULT). With --check it also replays every report and
 * fails if a saved verdict no longer holds. With --rejudge it saves the new verdicts instead, for when the scorer
 * itself has changed. --model checks one model's sessions, so CI can share the work out.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { APPS } from "../src/apps/index.ts";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { allBugs, compareSetups, resultsText } from "../src/lib/compare.ts";
import { jobName } from "../src/lib/plan.ts";
import { at, readAnswerKeys, readSessions, readTitles } from "./files.ts";

const { values } = parseArgs({ options: { check: { type: "boolean", default: false }, rejudge: { type: "boolean", default: false }, model: { type: "string", default: "" } } });
const keys = await readAnswerKeys();
const sessions = await readSessions();
if (values.check || values.rejudge) {
  await Promise.all(APPS.map(async (app) => {
    const shared = await Driver.launch(app);
    try {
      for (const s of sessions.filter((x) => x.app === app.id && x.model.includes(values.model))) {
        const again = await Promise.all(s.reports.map((r) => judgeReport(app, shared, s.build, r)));
        if (JSON.stringify(again) === JSON.stringify(s.verdicts)) continue;
        if (values.rejudge) {
          const changed = again.flatMap((v, i) => (JSON.stringify(v) === JSON.stringify(s.verdicts[i]) ? [] : [`${i + 1}: ${JSON.stringify(s.verdicts[i])} to ${JSON.stringify(v)}`]));
          console.log(`${jobName(s)}: ${changed.join("; ")}`);
          s.verdicts = again;
          await writeFile(at(`sessions/${jobName(s)}.json`), `${JSON.stringify(s, null, 1)}\n`);
          continue;
        }
        console.error(`${jobName(s)}: the saved verdicts don't match what the replays show`);
        process.exitCode = 1;
      }
    } finally {
      await shared.browser.close();
    }
  }));
}
const text = resultsText(compareSetups(sessions, keys, await readTitles()), allBugs(keys).length);
await mkdir(at("reports"), { recursive: true });
await writeFile(at("reports/results.md"), text);
console.log(text);
