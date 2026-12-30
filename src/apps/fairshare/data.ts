/** Fair Share's synthetic group and fixed "today" (REQ-APP-003). */
export const TODAY = "2026-08-14";
export const CATEGORIES = ["Food", "Travel", "Lodging", "Fun", "Other"] as const;

export type Split =
  | { kind: "equal"; people: string[] }
  | { kind: "shares"; shares: Record<string, number> }
  | { kind: "exact"; cents: Record<string, number> };

export interface Expense {
  id: string;
  what: string;
  /** In Canadian cents. */
  cents: number;
  /** Set when it was paid in US dollars. */
  usCents?: number;
  date: string;
  category: string;
  payer: string;
  split: Split;
}

export interface Payment {
  id: string;
  from: string;
  to: string;
  cents: number;
}

export const PEOPLE: readonly string[] = ["Ana", "Ben", "Cleo", "Dev"];

/** In the order they were added. */
export const EXPENSES: readonly Expense[] = [
  { id: "x1", what: "Cabin deposit", cents: 24000, date: "2026-07-28", category: "Lodging", payer: "Ana", split: { kind: "equal", people: ["Ana", "Ben", "Cleo", "Dev"] } },
  { id: "x2", what: "Groceries", cents: 8645, date: "2026-08-03", category: "Food", payer: "Ben", split: { kind: "equal", people: ["Ana", "Ben", "Cleo", "Dev"] } },
  { id: "x3", what: "Gas", cents: 6120, date: "2026-08-08", category: "Travel", payer: "Cleo", split: { kind: "shares", shares: { Ana: 1, Ben: 1, Cleo: 2, Dev: 0 } } },
  { id: "x4", what: "Canoe rental", cents: 7500, date: "2026-08-09", category: "Fun", payer: "Dev", split: { kind: "exact", cents: { Ana: 2500, Ben: 5000 } } },
  { id: "x5", what: "Firewood", cents: 1800, date: "2026-08-12", category: "Other", payer: "Ana", split: { kind: "equal", people: ["Ben", "Cleo", "Dev"] } },
];

export const PAYMENTS: readonly Payment[] = [{ id: "p1", from: "Dev", to: "Ana", cents: 1000 }];
