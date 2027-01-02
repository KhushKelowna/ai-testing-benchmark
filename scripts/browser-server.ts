/**
 * The explorer's only connection to anything: an MCP server over stdio that drives one build of the
 * an app (REQ-BLIND-001). BROWSER_APP and BROWSER_BUILD pick the app and its build, and SESSION_DIR is where the recording goes.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { appOf } from "../src/apps/index.ts";
import { Driver } from "../src/browser/driver.ts";
import { Session } from "../src/explorer/session.ts";
import { TOOLS } from "../src/lib/explorer-tools.ts";
import { handleLine } from "../src/lib/mcp.ts";

const app = process.env["BROWSER_APP"];
const build = process.env["BROWSER_BUILD"];
const dir = process.env["SESSION_DIR"];
if (!app || !build || !dir) throw new Error("BROWSER_APP, BROWSER_BUILD and SESSION_DIR are needed");

const shared = await Driver.launch(appOf(app));
const driver = await Driver.open(shared, build);
const session = new Session(driver, async (log, shot) => {
  if (shot) await writeFile(join(dir, `${shot.n}.jpg`), shot.image);
  await writeFile(join(dir, "session.json"), JSON.stringify(log));
});

// One call at a time, in order, because they share one browser page.
for await (const line of createInterface({ input: process.stdin })) {
  if (line.trim() === "") continue;
  const answer = await handleLine(line, TOOLS, (name, input) => session.call(name, input));
  if (answer !== null) process.stdout.write(`${answer}\n`);
}
await shared.browser.close();
