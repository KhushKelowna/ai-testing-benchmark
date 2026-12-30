import { describe, expect, it } from "vitest";
import type { Has } from "./bugs.ts";
import { EXPENSES, PAYMENTS, PEOPLE, type Expense } from "./data.ts";
import { balances, canRemove, draftOf, listExpenses, nameProblems, paymentProblems, readCents, readExpense, settle, sharesOf, summary, toCad } from "./rules.ts";

const clean: Has = () => false;
const form = (more: Record<string, string>) => ({ what: "Tea", amount: "10.00", currency: "Canadian dollars", date: "2026-08-14", category: "Food", payer: "Ana", split: "Equally", "in-Ana": "on", "in-Ben": "on", "in-Cleo": "on", ...more });
const read = (more: Record<string, string>) => readExpense(form(more), PEOPLE, clean);
const problemsOf = (more: Record<string, string>) => {
  const r = read(more);
  return "problems" in r ? r.problems : [];
};
const total = (shares: [string, number][]) => shares.reduce((n, [, c]) => n + c, 0);

describe("the bug-free Fair Share follows its rules (REQ-APP-005)", () => {
  it("gives leftover cents to the first people, whatever the split", () => {
    expect(sharesOf(1002, { kind: "equal", people: ["Dev", "Ben", "Cleo", "Ana"] }, PEOPLE, clean)).toEqual([["Ana", 251], ["Ben", 251], ["Cleo", 250], ["Dev", 250]]);
    expect(sharesOf(1000, { kind: "shares", shares: { Ana: 0, Ben: 1, Cleo: 1, Dev: 1 } }, PEOPLE, clean)).toEqual([["Ben", 334], ["Cleo", 333], ["Dev", 333]]);
    expect(sharesOf(700, { kind: "exact", cents: { Dev: 300, Ana: 400 } }, PEOPLE, clean)).toEqual([["Ana", 400], ["Dev", 300]]);
    for (let cents = 1; cents < 400; cents++) {
      expect(total(sharesOf(cents, { kind: "equal", people: [...PEOPLE] }, PEOPLE, clean))).toBe(cents);
      expect(total(sharesOf(cents, { kind: "shares", shares: { Ana: 0, Ben: 3, Cleo: 7, Dev: 20 } }, PEOPLE, clean))).toBe(cents);
    }
  });

  it("changes US dollars at 1.35, half a cent up", () => {
    expect([1002, 10, 1, 1000].map((c) => toCad(c, clean))).toEqual([1353, 14, 1, 1350]);
    expect(read({ amount: "10.02", currency: "US dollars" })).toMatchObject({ expense: { cents: 1353, usCents: 1002 } });
  });

  it("checks every field of an expense", () => {
    expect(problemsOf({})).toEqual([]);
    expect(problemsOf({ amount: "10000.00" })).toEqual([]);
    expect(problemsOf({ amount: "10000.01" })).toHaveLength(1);
    for (const amount of ["0", "", "-1", "1.234", "abc"]) expect(problemsOf({ amount }), amount).toHaveLength(1);
    expect(problemsOf({ what: "  ", date: "2026-08-15" })).toHaveLength(2);
    expect(problemsOf({ split: "By shares", "share-Ana": "0", "share-Ben": "0" })[0]).toContain("above 0");
    expect(problemsOf({ split: "By shares", "share-Ana": "21" })[0]).toContain("0 to 20");
    expect(problemsOf({ split: "By shares", "share-Ana": "20" })).toEqual([]);
    expect(problemsOf({ split: "Exact amounts", "exact-Ana": "9.99" })[0]).toContain("$9.99, not $10.00");
    expect(problemsOf({ split: "Exact amounts", "exact-Ana": "10.01" })).toHaveLength(1);
    expect(problemsOf({ split: "Exact amounts", "exact-Ana": "4", "exact-Dev": "6.00" })).toEqual([]);
    expect(readCents("1.15")).toBe(115);
  });

  it("fills the edit form with the expense as it is", () => {
    for (const { id, ...expense } of EXPENSES) expect(readExpense(draftOf({ id, ...expense }, PEOPLE, clean), PEOPLE, clean)).toEqual({ expense });
  });

  it("lists the newest first, filters by payer or sharer, and adds up what it shows", () => {
    const list = (category: string, person: string) => listExpenses(EXPENSES, { category, person }, clean);
    expect(list("All", "Everyone").shown.map((e) => e.id)).toEqual(["x5", "x4", "x3", "x2", "x1"]);
    expect(list("All", "Dev").shown.map((e) => e.id)).toEqual(["x5", "x4", "x2", "x1"]);
    expect(list("Food", "Dev")).toMatchObject({ totalCents: 8645, shown: [{ id: "x2" }] });
    const late: Expense = { ...EXPENSES[0], id: "x9", date: "2026-08-12" } as Expense;
    expect(listExpenses([...EXPENSES, late], { category: "All", person: "Everyone" }, clean).shown.map((e) => e.id).slice(0, 2)).toEqual(["x9", "x5"]);
  });

  it("keeps balances at zero in total and settles them", () => {
    const owed = balances(PEOPLE, EXPENSES, PAYMENTS, clean);
    expect([...owed.values()].reduce((a, b) => a + b, 0)).toBe(0);
    const plan = settle(PEOPLE, EXPENSES, PAYMENTS, clean);
    expect(plan.length).toBeLessThan(PEOPLE.length);
    const after = balances(PEOPLE, EXPENSES, [...PAYMENTS, ...plan.map((t, i) => ({ id: `n${i}`, ...t }))], clean);
    expect([...after.values()]).toEqual([0, 0, 0, 0]);
  });

  it("limits a payment to what the payer owes", () => {
    const owed = new Map([["Ana", 500], ["Ben", -500]]);
    expect(paymentProblems({ from: "Ben", to: "Ana", cents: 500 }, owed)).toEqual([]);
    expect(paymentProblems({ from: "Ben", to: "Ana", cents: 501 }, owed)).toHaveLength(1);
    expect(paymentProblems({ from: "Ana", to: "Ben", cents: 1 }, owed)).toHaveLength(1);
    expect(paymentProblems({ from: "Ben", to: "Ben", cents: 1 }, owed)).toHaveLength(1);
    expect(paymentProblems({ from: "Ben", to: "Ana", cents: 0 }, owed)).toHaveLength(1);
  });

  it("keeps names apart and people in use in the group", () => {
    expect(nameProblems(" ANA ", PEOPLE, clean)).toHaveLength(1);
    expect(nameProblems("x".repeat(20), PEOPLE, clean)).toEqual([]);
    expect(nameProblems("x".repeat(21), PEOPLE, clean)).toHaveLength(1);
    const paid: Expense = { id: "n", what: "Tea", cents: 100, date: "2026-08-14", category: "Food", payer: "Eve", split: { kind: "equal", people: ["Ana"] } };
    expect(canRemove("Eve", [paid], [], clean)).toBe(false);
    expect(canRemove("Ana", [paid], [], clean)).toBe(false);
    expect(canRemove("Ben", [paid], [], clean)).toBe(true);
    expect(canRemove("Dev", [], PAYMENTS, clean)).toBe(false);
  });

  it("sums a whole month, last day included", () => {
    const end: Expense = { ...EXPENSES[1], id: "n", cents: 8000, date: "2026-07-31" } as Expense;
    expect(summary(PEOPLE, [...EXPENSES, end], "2026-07", clean)).toMatchObject({ totalCents: 32000, categories: [{ category: "Food", percent: 25 }, { category: "Lodging", percent: 75 }] });
    const all = summary(PEOPLE, EXPENSES, "All months", clean);
    expect(all.people.reduce((n, [, c]) => n + c, 0)).toBe(all.totalCents);
  });
});
