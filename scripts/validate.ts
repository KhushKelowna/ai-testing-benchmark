/** Checks the answer keys and proves every planted bug by replay (REQ-KEY-003). */
import { APPS } from "../src/apps/index.ts";
import { Driver } from "../src/browser/driver.ts";
import { judgeReport } from "../src/browser/judge-report.ts";
import { readAnswerKeys } from "./files.ts";

const keys = await readAnswerKeys();
let wrong = 0;
let count = 0;
for (const app of APPS) {
  const shared = await Driver.launch(app);
  try {
    const results = await Promise.all(keys[app.id].map(async (bug) => ({ bug, verdict: await judgeReport(app, shared, "planted", { actions: bug.proof.steps, evidence: bug.proof.evidence }) })));
    for (const { bug, verdict } of results) {
      const ok = verdict.kind === "caught" && verdict.bug === bug.id;
      if (!ok) wrong += 1;
      count += 1;
      console.log(`${ok ? "ok   " : "WRONG"} ${app.id}/${bug.id}${ok ? "" : ` -> ${JSON.stringify(verdict)}`}`);
    }
  } finally {
    await shared.browser.close();
  }
}
console.log(wrong === 0 ? `All ${count} planted bugs are proved.` : `${wrong} of ${count} proofs are wrong.`);
process.exitCode = wrong === 0 ? 0 : 1;
