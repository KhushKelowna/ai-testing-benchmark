/** Small helpers for writing pages. */
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;

const options = (all: readonly string[], chosen: string) => all.map((o) => `<option${o === chosen ? " selected" : ""}>${esc(o)}</option>`).join("");

/** A labelled field. `id` is also its name in the form. */
export const field = (id: string, label: string, value: string, type = "text", more = "") =>
  `<div><label for="${esc(id)}">${esc(label)}</label><input id="${esc(id)}" name="${esc(id)}" type="${type}" value="${esc(value)}" autocomplete="off"${more}></div>`;
export const select = (id: string, label: string, all: readonly string[], chosen: string, more = "") =>
  `<div><label for="${id}">${esc(label)}</label><select id="${id}" name="${id}"${more}>${options(all, chosen)}</select></div>`;

export const problems = (list: readonly string[]) => list.map((p) => `<p class="problem">${esc(p)}</p>`).join("");
export const helpPage = (title: string, help: readonly { title: string; rules: readonly string[] }[]) =>
  `<h1>${title}</h1>${help.map((s) => `<h2>${s.title}</h2><ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`).join("")}`;
export const missingPage = () => '<h1>Page not found</h1><p><a href="#/">Back to the start</a></p>';
