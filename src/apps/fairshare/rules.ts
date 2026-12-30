/** Fair Share's rules as pure functions. Planted bugs that are about logic live here, behind their switches. */
import type { Has } from "./bugs.ts";
import { TODAY, type Expense, type Payment, type Split } from "./data.ts";

export const MAX_CENTS = 1_000_000;

export const toCad = (usCents: number, has: Has) => (has("usd-rounds-down") ? Math.floor((usCents * 135) / 100) : Math.round((usCents * 135) / 100));

/** "12.5" is 1250. Null when it isn't a plain amount of money. */
export const readCents = (typed: string): number | null => (/^\d{1,9}(\.\d{1,2})?$/.test(typed.trim()) ? Math.round(Number(typed.trim()) * 100) : null);

/** What each person owes for an expense, in the order of `people`. Only those who share it. */
export function sharesOf(cents: number, split: Split, people: readonly string[], has: Has): [name: string, cents: number][] {
  if (split.kind === "exact") return people.flatMap((p) => (split.cents[p] ? [[p, split.cents[p]] as [string, number]] : []));
  const weights = people.flatMap((p): [string, number][] => {
    if (split.kind === "equal") return split.people.includes(p) ? [[p, 1]] : [];
    return split.shares[p] === undefined ? [] : [[p, split.shares[p]]];
  });
  const total = weights.reduce((n, [, w]) => n + w, 0);
  const parts = weights.map(([p, w]) => ({ p, w, cents: Math.floor((cents * w) / total) }));
  let left = cents - parts.reduce((n, x) => n + x.cents, 0);
  if (split.kind === "equal" && left > 1 && has("odd-cents")) left = 1;
  const first = split.kind === "shares" && has("zero-share-cent") ? parts : parts.filter((x) => x.w > 0);
  for (const part of first.slice(0, left)) part.cents += 1;
  return parts.filter((x) => x.w > 0 || x.cents > 0).map((x) => [x.p, x.cents]);
}

export const isIn = (e: Expense, person: string): boolean => {
  if (e.split.kind === "equal") return e.split.people.includes(person);
  return ((e.split.kind === "shares" ? e.split.shares : e.split.cents)[person] ?? 0) > 0;
};

export interface View {
  category: string;
  person: string;
}

export function listExpenses(expenses: readonly Expense[], view: View, has: Has): { shown: Expense[]; totalCents: number } {
  const byPerson = expenses.filter((e) => view.person === "Everyone" || isIn(e, view.person) || (e.payer === view.person && !has("person-filter-payer")));
  const shown = byPerson.filter((e) => view.category === "All" || e.category === view.category);
  const added = (e: Expense) => (has("same-day-order") ? -1 : 1) * expenses.indexOf(e);
  shown.sort((a, b) => b.date.localeCompare(a.date) || added(b) - added(a));
  return { shown, totalCents: (has("list-total-category") ? byPerson : shown).reduce((n, e) => n + e.cents, 0) };
}

export function balances(people: readonly string[], expenses: readonly Expense[], payments: readonly Payment[], has: Has): Map<string, number> {
  const all = new Map(people.map((p) => [p, 0]));
  const add = (p: string, cents: number) => all.set(p, (all.get(p) ?? 0) + cents);
  for (const e of expenses) {
    add(e.payer, e.cents);
    for (const [p, cents] of sharesOf(e.cents, e.split, people, has)) add(p, -cents);
  }
  for (const { from, to, cents } of payments) {
    add(from, cents);
    add(to, -cents);
  }
  return all;
}

export type Transfer = Omit<Payment, "id">;

export function settle(people: readonly string[], expenses: readonly Expense[], payments: readonly Payment[], has: Has): Transfer[] {
  const open = balances(people, expenses, has("settle-skips-payments") ? [] : payments, has);
  const plan: Transfer[] = [];
  for (;;) {
    // Ties go to whoever comes first on the People page.
    const [from, owes] = [...open].reduce((a, b) => (b[1] < a[1] ? b : a));
    const [to, owed] = [...open].reduce((a, b) => (b[1] > a[1] ? b : a));
    const cents = Math.min(-owes, owed);
    if (cents <= 0) return plan;
    plan.push({ from, to, cents });
    open.set(from, owes + cents);
    open.set(to, owed - cents);
  }
}

export function paymentProblems(input: { from: string; to: string; cents: number | null }, owed: ReadonlyMap<string, number>): string[] {
  if (input.from === input.to) return ["Choose two different people."];
  if (input.cents === null || input.cents < 1) return ["Enter an amount such as 12.50."];
  const owes = Math.max(0, -(owed.get(input.from) ?? 0));
  return input.cents > owes ? [`${input.from} owes $${(owes / 100).toFixed(2)}, so a payment can't be more than that.`] : [];
}

export function nameProblems(typed: string, people: readonly string[], has: Has): string[] {
  const name = typed.trim();
  if (name.length < 1 || name.length > 20) return ["A name has 1 to 20 characters."];
  const same = (p: string) => (has("name-twice-case") ? p === name : p.toLowerCase() === name.toLowerCase());
  return people.some(same) ? [`${name} is already in the group.`] : [];
}

export function canRemove(person: string, expenses: readonly Expense[], payments: readonly Payment[], has: Has): boolean {
  const inExpense = expenses.some((e) => isIn(e, person) || (e.payer === person && !has("payer-removable")));
  return !inExpense && !payments.some((p) => p.from === person || p.to === person);
}

/** "2026-08" from any date in it. */
export const monthOf = (date: string) => date.slice(0, 7);
const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);

export interface Summary {
  totalCents: number;
  categories: { category: string; cents: number; percent: number }[];
  people: [name: string, cents: number][];
}

export function summary(people: readonly string[], expenses: readonly Expense[], month: string, has: Has): Summary {
  const shown = expenses.filter((e) => month === "All months" || (monthOf(e.date) === month && !(has("month-last-day") && e.date === lastDay(month))));
  const sum = (list: readonly Expense[]) => list.reduce((n, e) => n + e.cents, 0);
  const totalCents = sum(shown);
  const whole = has("percent-of-everything") ? sum(expenses) : totalCents;
  const categories = [...new Set(shown.map((e) => e.category))].sort().map((category) => {
    const cents = sum(shown.filter((e) => e.category === category));
    return { category, cents, percent: Math.round((cents / whole) * 100) };
  });
  const each = shown.flatMap((e) => sharesOf(e.cents, e.split, people, has));
  return { totalCents, categories, people: people.map((p) => [p, each.filter(([name]) => name === p).reduce((n, [, cents]) => n + cents, 0)]) };
}

/** What is typed into the expense form, by field name. */
export type Draft = Readonly<Record<string, string>>;
export const SPLITS = ["Equally", "By shares", "Exact amounts"] as const;

/** Reads the form. Fields named "in-Ana", "share-Ana" and "exact-Ana" belong to one person. */
export function readExpense(draft: Draft, people: readonly string[], has: Has): { problems: string[] } | { expense: Omit<Expense, "id"> } {
  const problems: string[] = [];
  const what = (draft["what"] ?? "").trim();
  if (what === "") problems.push("Enter a description.");
  const typed = readCents(draft["amount"] ?? "");
  if (typed === null || typed < 1) problems.push("Enter an amount such as 12.50.");
  else if (has("top-amount-refused") ? typed >= MAX_CENTS : typed > MAX_CENTS) problems.push("An amount can be at most 10000.00.");
  const us = draft["currency"] === "US dollars";
  const cents = us ? toCad(typed ?? 0, has) : (typed ?? 0);
  const date = draft["date"] ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problems.push("Choose a date.");
  else if (date > TODAY) problems.push("The date can't be after today.");

  let split: Split;
  if (draft["split"] === "By shares") {
    const typedShares = people.map((p): [string, string] => [p, (draft[`share-${p}`] ?? "0").trim() || "0"]);
    split = { kind: "shares", shares: Object.fromEntries(typedShares.map(([p, n]) => [p, Number(n)])) };
    if (typedShares.some(([, n]) => !/^\d+$/.test(n) || Number(n) > 20)) problems.push("Shares are whole numbers from 0 to 20.");
    else if (typedShares.every(([, n]) => Number(n) === 0)) problems.push("Give at least one person a share above 0.");
  } else if (draft["split"] === "Exact amounts") {
    const typedCents = people.map((p): [string, number | null] => [p, readCents((draft[`exact-${p}`] ?? "").trim() || "0")]);
    split = { kind: "exact", cents: Object.fromEntries(typedCents.flatMap(([p, c]) => (c ? [[p, c]] : []))) };
    const sum = typedCents.reduce((n, [, c]) => n + (c ?? 0), 0);
    if (typedCents.some(([, c]) => c === null)) problems.push("Enter exact amounts such as 12.50.");
    else if (sum > cents || (sum < cents && !has("exact-under-total")) || sum === 0) problems.push(`The exact amounts add up to $${(sum / 100).toFixed(2)}, not $${(cents / 100).toFixed(2)}.`);
  } else {
    split = { kind: "equal", people: people.filter((p) => draft[`in-${p}`] !== undefined) };
    if (split.people.length === 0) problems.push("Choose at least one person to share it.");
  }
  if (problems.length > 0) return { problems };
  return { expense: { what, cents, ...(us && typed !== null ? { usCents: typed } : {}), date, category: draft["category"] ?? "Other", payer: draft["payer"] ?? "", split } };
}

const amount = (cents: number) => (cents / 100).toFixed(2);

/** Fills the form for editing. */
export function draftOf(e: Expense, people: readonly string[], has: Has): Draft {
  const { split } = e;
  const kind = { equal: "Equally", shares: "By shares", exact: "Exact amounts" }[split.kind];
  const each = people.flatMap((p): [string, string][] => {
    if (split.kind === "equal") return split.people.includes(p) ? [[`in-${p}`, "on"]] : [];
    if (split.kind === "shares") return [[`share-${p}`, has("edit-resets-shares") ? "1" : String(split.shares[p] ?? 0)]];
    return [[`exact-${p}`, split.cents[p] ? amount(split.cents[p]) : ""]];
  });
  return { what: e.what, amount: amount(e.usCents ?? e.cents), currency: e.usCents === undefined ? "Canadian dollars" : "US dollars", date: e.date, category: e.category, payer: e.payer, split: kind, ...Object.fromEntries(each) };
}
