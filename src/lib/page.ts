/** Renders the results page (REQ-SITE). Pure: numbers in, HTML out. */
import { APPS } from "../apps/index.ts";
import type { AppId } from "../apps/index.ts";
import { allBugs, bugKey, DIFFICULTIES, type Keys, type SetupResult } from "./compare.ts";
import { MODELS, type Model } from "./session-file.ts";

export const REPO = "https://github.com/KhushKelowna/ai-testing-benchmark";
export interface Finding {
  title: string;
  /** Paragraphs under the title. */
  text: readonly string[];
}

const NAMES: Record<Model, { name: string; css: string }> = {
  "claude-haiku-5-5": { name: "Claude Haiku 5.5", css: "haiku" },
  "claude-sonnet-5-6": { name: "Claude Sonnet 5.6", css: "sonnet" },
  "claude-opus-5-6": { name: "Claude Opus 5.6", css: "opus" },
};
export const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const one = (n: number) => n.toFixed(1);
const usd = (n: number) => `$${n.toFixed(2)}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const times = (passes: number) => (passes === 1 ? "one pass" : `${passes} passes`);
const range = (values: readonly number[]) => (Math.min(...values) === Math.max(...values) ? `${values[0]}` : `${Math.min(...values)} to ${Math.max(...values)}`);
const pct = (share: number) => `${(share * 100).toFixed(2)}%`;

/** Round amounts (1, 2 or 5 times a power of ten) from just below the least to just above the most. */
export function priceTicks(least: number, most: number): number[] {
  const all = [-3, -2, -1, 0, 1, 2, 3].flatMap((power) => [1, 2, 5].map((n) => Number((n * 10 ** power).toPrecision(1))));
  const from = all.filter((t) => t <= least).at(-1) ?? 0.001;
  const to = all.find((t) => t >= most) ?? 5000;
  return all.filter((t) => t >= from && t <= to);
}

/** Cost across on a log scale, bugs proved up, and a line through each model's effort levels. */
function chart(results: readonly SetupResult[], total: number): string {
  const costs = results.map((r) => r.mean.listPriceUsd);
  const ticks = priceTicks(Math.min(...costs), Math.max(...costs));
  const [from, to] = [Math.log(ticks[0] ?? 1), Math.log(ticks.at(-1) ?? 1)];
  const x = (cost: number) => (Math.log(cost) - from) / (to - from);
  const top = Math.ceil(total / 10) * 10;
  const bottom = Math.max(0, Math.floor((Math.min(...results.map((r) => r.mean.caught)) - 5) / 10) * 10);
  const y = (bugs: number) => (bugs - bottom) / (top - bottom);
  const heights = Array.from({ length: (top - bottom) / 10 + 1 }, (_, i) => bottom + i * 10);
  const lines = MODELS.map((model) => `<polyline class="path ${NAMES[model].css}" points="${results.filter((r) => r.model === model).map((r) => `${(x(r.mean.listPriceUsd) * 100).toFixed(2)},${(100 - y(r.mean.caught) * 100).toFixed(2)}`).join(" ")}"/>`);
  const dots = results.map((r) => {
    const across = x(r.mean.listPriceUsd);
    const tip = `${one(r.mean.caught)} of ${total} bugs proved\n${NAMES[r.model].name}, ${r.effort} effort\n${usd(r.mean.listPriceUsd)} a pass at list price\nEach pass: ${r.repeats.map((p) => p.caught.length).join(", ")}`;
    return `<span class="dot ${NAMES[r.model].css}${across > 0.8 ? " right" : across < 0.2 ? " left" : ""}" style="left:${pct(across)};bottom:${pct(y(r.mean.caught))}" tabindex="0" role="img" aria-label="${esc(tip.replaceAll("\n", ". "))}" data-tip="${esc(tip)}"><i></i></span>`;
  });
  // Levels that cost nearly the same share one label. Sonnet's go below its dots, clear of its neighbours'.
  const labels = MODELS.flatMap((model) => {
    const groups: SetupResult[][] = [];
    for (const r of results.filter((o) => o.model === model)) {
      const group = groups.at(-1);
      const last = group?.at(-1);
      if (group && last && Math.abs(x(r.mean.listPriceUsd) - x(last.mean.listPriceUsd)) < 0.08) group.push(r);
      else groups.push([r]);
    }
    const under = model === "claude-sonnet-5-6";
    return groups.map((group) => {
      const across = group.reduce((n, r) => n + x(r.mean.listPriceUsd), 0) / group.length;
      const caught = group.map((r) => r.mean.caught);
      return `<em class="${under ? "under" : "over"}" style="left:${pct(across)};bottom:${pct(y(under ? Math.min(...caught) : Math.max(...caught)))}" aria-hidden="true">${group.length > 1 ? `${group[0]?.effort} to ${group.at(-1)?.effort}` : group[0]?.effort}</em>`;
    });
  });
  return `<ul class="legend">${MODELS.map((m) => `<li class="${NAMES[m].css}"><i></i>${NAMES[m].name}</li>`).join("")}</ul>
<figure><div class="frame"><div class="ys" aria-hidden="true">${heights.map((h) => `<span style="bottom:${pct(y(h))}">${h}</span>`).join("")}</div>
<div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${heights.slice(1).map((h) => `<line class="grid" x1="0" x2="100" y1="${100 - y(h) * 100}" y2="${100 - y(h) * 100}"/>`).join("")}${lines.join("")}</svg>${labels.join("")}${dots.join("\n")}</div>
<div class="xs" aria-hidden="true">${ticks.map((t) => `<span style="left:${pct(x(t))}">$${t}</span>`).join("")}</div></div>
<figcaption>Up: planted bugs proved, of ${total}, averaged over the passes${bottom > 0 ? `. The scale starts at ${bottom}` : ""}. Across: list price of one pass over the three apps, where each step is about double the last.</figcaption></figure>`;
}

const opens = (results: readonly SetupResult[], i: number) => (i > 0 && results[i - 1]?.model !== results[i]?.model ? ' class="first"' : "");
const setupCell = (r: SetupResult) => `<th scope="row"><span class="key ${NAMES[r.model].css}">${NAMES[r.model].name.replace("Claude ", "")}, ${r.effort}</span></th>`;

function averages(results: readonly SetupResult[]): string {
  const rows = results.map((r, i) => `<tr${opens(results, i)}>${setupCell(r)}<td class="n${r.bestForItsCost ? " best" : ""}">${one(r.mean.caught)}</td><td class="n whole">${range(r.repeats.map((p) => p.caught.length))}</td><td class="n">${r.everCaught}</td><td class="n">${one(r.mean.described)}</td><td class="n">${usd(r.mean.listPriceUsd)}</td><td class="n">${r.usdPerBug === null ? "none" : `${(r.usdPerBug * 100).toFixed(1)}¢`}</td><td class="n">${Math.round(r.mean.minutes)}</td><td class="n">${one(r.mean.reports)}</td><td class="n">${one(r.mean.falseAlarms)}</td><td class="n">${one(r.mean.undecided)}</td><td class="n">${one(r.mean.cleanReports)}</td></tr>`);
  return `<div class="scroll" tabindex="0" role="region" aria-label="Averages for one pass"><table><thead><tr><th>Setup</th><th class="n">Bugs proved</th><th class="n">Lowest to highest</th><th class="n">All passes together</th><th class="n">Proved or described</th><th class="n">List price</th><th class="n">Per bug</th><th class="n">Minutes</th><th class="n">Reports</th><th class="n">False alarms</th><th class="n">Undecided</th><th class="n">Reports on bug-free apps</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function split(results: readonly SetupResult[], keys: Keys): string {
  const bugs = allBugs(keys);
  const count = (d: string) => bugs.filter((b) => b.difficulty === d).length;
  const rows = results.map((r, i) => `<tr${opens(results, i)}>${setupCell(r)}${DIFFICULTIES.map((d) => `<td class="n">${one(r.byDifficulty[d])}</td>`).join("")}${APPS.map((a) => `<td class="n">${one(r.byApp[a.id])}</td>`).join("")}</tr>`);
  return `<div class="scroll" tabindex="0" role="region" aria-label="Bugs proved by difficulty and app"><table><thead><tr><th>Setup</th>${DIFFICULTIES.map((d) => `<th class="n">${d[0]?.toUpperCase()}${d.slice(1)}, of ${count(d)}</th>`).join("")}${APPS.map((a) => `<th class="n">${a.name}, of ${keys[a.id].length}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function everyBug(results: readonly SetupResult[], keys: Keys): string {
  const passes = results[0]?.repeats.length ?? 1;
  const found = (app: AppId, id: string) => results.reduce((n, r) => n + (r.caughtIn[bugKey(app, id)] ?? 0), 0);
  const body = APPS.map((app) => {
    const rows = [...keys[app.id]].sort((a, b) => found(app.id, a.id) - found(app.id, b.id)).map((bug) =>
      `<tr><th scope="row">${esc(bug.title)} <span class="level">(${bug.difficulty})</span></th>${results.map((r) => { const n = r.caughtIn[bugKey(app.id, bug.id)] ?? 0; return `<td class="heat" style="--share:${pct(n / passes)}">${n}</td>`; }).join("")}</tr>`);
    return `<tr class="app"><th colspan="${results.length + 1}" scope="rowgroup">${app.name}</th></tr>${rows.join("")}`;
  });
  return `<div class="scroll" tabindex="0" role="region" aria-label="Every planted bug"><table class="bugs"><thead><tr><th></th>${MODELS.map((m) => `<th class="c" colspan="${results.filter((r) => r.model === m).length}"><span class="key ${NAMES[m].css}">${NAMES[m].name.replace("Claude ", "")}</span></th>`).join("")}</tr><tr><th>Planted bug</th>${results.map((r) => `<th class="c">${r.effort}</th>`).join("")}</tr></thead><tbody>${body.join("")}</tbody></table></div>`;
}

export function resultsPage(results: readonly SetupResult[], keys: Keys, finding: Finding, style: string, unfinished = 0): string {
  const passes = results[0]?.repeats.length ?? 0;
  if (passes === 0) throw new Error("No repeat is complete for every setup");
  const total = allBugs(keys).length;
  const brokeOff = results.flatMap((r) => r.repeats).reduce((n, r) => n + r.brokeOff, 0);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Which Claude model finds the most bugs for the money?</title>
<meta name="description" content="${esc(finding.title)}. Three Claude models at four effort levels, ${total} planted bugs in three apps.">
<style>${style}</style>
</head>
<body>
<header>
  <h1>${esc(finding.title)}</h1>
  ${finding.text.map((t) => `<p>${esc(t)}</p>`).join("\n  ")}
  <p class="links"><a href="#apps">Try the apps</a><a href="${REPO}">Source and every session on GitHub</a></p>
</header>
<main>
<section><h2>Bugs found against what they cost</h2>
${chart(results, total)}
</section>
<section><h2>One pass over the three apps</h2>
<p class="intro">Averages over ${times(passes)}. A pass is nine sessions: two missions on each app with bugs, and one on its bug-free copy. Figures in <b>bold</b> are setups that no other setup beats: none proves as many bugs for the same money or less. The price is what the tokens would cost through the API. These sessions ran on a Claude plan and weren't billed that way.</p>
<p class="intro">A bug is <b>described</b> when a report's title names it but its evidence can't settle it, for example because two bugs show on the same page. That column was read from the titles by patterns Claude wrote, not by replay.</p>
${averages(results)}</section>
<section><h2>Where the difference is</h2>
<p class="intro">Bugs proved in one pass, on average. Difficulty was set before any session ran.</p>
${split(results, keys)}</section>
<section><h2>Every planted bug</h2>
<p class="intro">In how many of the ${passes} passes each setup proved it. The bugs that were proved least come first.</p>
${everyBug(results, keys)}</section>
<section id="apps"><h2>Try the apps</h2>
<p class="intro">Each one comes with its bugs and without them. The rules are on its "How it works" page. Looking at the table above first will spoil it.</p>
<div class="apps">${APPS.map((a) => `<div><h3>${a.name}</h3><p>${esc(a.what.replace(/^[^,]*,\s*(which )?/, "").replace(/^./, (c) => c.toUpperCase()))}, with ${keys[a.id].length} bugs.</p><p><a href="apps/${a.id}/">With bugs</a> or <a href="apps/${a.id}/?build=clean">without</a></p></div>`).join("")}</div></section>
<section class="how"><h2>How it was kept fair</h2>
<ul><li>Every setup got the same instructions, tools, apps and limit of 40 uses of the app in a session. Only the model and the effort setting changed.</li>
<li>No model marks the work. The steps of each report are replayed with each planted bug fixed in turn. A bug counts as proved when fixing that one bug, and no other, makes the evidence disappear.</li>
<li>A report is a false alarm when the bug-free app shows the same thing or the steps can't be repeated. It is undecided when replays can't pin it on one bug.</li>
<li>The setups took turns, so a slow or busy hour touched all of them.</li>
<li>Claude was told the app may have many bugs or none, and never which copy it had.</li>
<li>Nothing was left out: all sessions are in the repository, with their steps, reports and verdicts.${brokeOff > 0 ? ` ${plural(brokeOff, "session")} broke off early and still ${brokeOff === 1 ? "counts" : "count"}.` : ""}${unfinished > 0 ? ` A pass counts only once every setup has finished it. Another one was started and stopped at ${plural(unfinished, "session")} to save usage, whatever the results, so it isn't in the numbers.` : ""}</li></ul>
<h2>What it doesn't show</h2>
<ul><li>These are small apps with clear written rules, and one kind of testing. Bigger products and vaguer rules could change the order.</li>
<li>With ${times(passes)} for each setup, a gap of a bug or two between setups can be chance. The lowest and highest counts show how much a setup varies.</li>
<li>The best setups come close to finding all ${total}, so this test can't show how far apart they are on harder bugs.</li>
<li>The bugs were planted by Claude, which may favour bugs a Claude model can see.</li>
<li>Prices are API list prices from December 2026, and they change.</li></ul></section>
</main>
<footer><p>The apps, their data and their bugs are made up. Built with <a href="${REPO}">Claude Code</a>.</p></footer>
</body>
</html>
`;
}
