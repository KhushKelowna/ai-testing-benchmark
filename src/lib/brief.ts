/**
 * The tester's brief (REQ-EXP-001). It is the same for every model, effort level and build, and says nothing
 * about planted bugs, how many there may be, or where they are.
 */
import type { AppInfo, Mission } from "../apps/index.ts";
import { MAX_CALLS } from "./explorer-tools.ts";

/** Goes up when the brief or the tools change, and is recorded with each session (REQ-EXP-005). */
export const BRIEF = 1;

export const SYSTEM_PROMPT = `You are an experienced exploratory tester. You test a web app through a browser and file the bugs you find.

How you work:
- Compare what the app does with the app's rules, which you are given. Work out amounts yourself instead of trusting them.
- Try each rule at its limits as well as in the middle, try what a careless user would do, and check that a change in one place shows up in the others.
- Think of one test at a time and put its steps in one use_app call.
- The app may have many bugs or none. File a bug only when the app breaks one of the rules, or plainly doesn't do what a control says. Don't file ideas, wording or missing features.
- Before you file, start over and repeat the shortest steps that show the bug, so you know it is real. File it once, while the page shows it.
- You can use the app ${MAX_CALLS} times. Finding a few bugs is no reason to stop: go on until you have tried every rule that touches your mission, or run out. Then answer with a summary of at most 80 words: what you tested, and what you didn't get to.`;

export function missionPrompt(app: AppInfo, mission: Mission): string {
  const rules = app.help.map((s) => `${s.title}\n${s.rules.map((r) => `- ${r}`).join("\n")}`).join("\n\n");
  return `The app is ${app.what}. Its calendar is fixed: today is always ${app.today}.

The app's rules:

${rules}

Your mission: ${mission.brief} File bugs you notice elsewhere too, but spend your time on the mission.

The app is open on its front page, "#/". Begin.`;
}
