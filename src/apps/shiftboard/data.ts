/** Shiftboard's synthetic café crew and fixed "today" (REQ-APP-003). */
/** A Wednesday. */
export const TODAY = "2026-09-16";
export const ROLES = ["Bar", "Kitchen", "Floor"] as const;
export const DAYS_EACH = 10;

export interface Person {
  name: string;
  rateCents: number;
}
export const CREW: readonly Person[] = [
  { name: "Mia", rateCents: 2000 },
  { name: "Noor", rateCents: 2250 },
  { name: "Omar", rateCents: 1800 },
  { name: "Pia", rateCents: 2500 },
];

export interface Shift {
  id: string;
  person: string;
  date: string;
  /** Minutes after midnight. An end at or before the start is on the next day. */
  start: number;
  end: number;
  role: string;
  /** Who it is offered to. */
  offer?: string;
}
export interface TimeOff {
  id: string;
  person: string;
  from: string;
  to: string;
}
export type Status = "published" | "changed";

const shift = (id: number, person: string, date: string, start: number, end: number, role: string): Shift => ({ id: `s${id}`, person, date, start: start * 60, end: end * 60, role });

export const SHIFTS: readonly Shift[] = [
  shift(1, "Mia", "2026-09-07", 9, 17, "Floor"),
  shift(2, "Pia", "2026-09-10", 8, 14, "Kitchen"),
  shift(3, "Noor", "2026-09-12", 12, 20, "Bar"),
  shift(4, "Mia", "2026-09-14", 9, 17, "Floor"),
  shift(5, "Noor", "2026-09-14", 10, 18, "Bar"),
  shift(6, "Omar", "2026-09-15", 17, 23, "Bar"),
  shift(7, "Mia", "2026-09-16", 9, 17, "Floor"),
  shift(8, "Pia", "2026-09-17", 8, 14, "Kitchen"),
  shift(9, "Noor", "2026-09-17", 22, 6, "Bar"),
  shift(10, "Mia", "2026-09-18", 9, 17, "Floor"),
  shift(11, "Omar", "2026-09-18", 16, 22, "Bar"),
  shift(12, "Noor", "2026-09-19", 12, 20, "Bar"),
  shift(13, "Omar", "2026-09-22", 11, 15, "Kitchen"),
];
export const TIME_OFF: readonly TimeOff[] = [{ id: "t1", person: "Pia", from: "2026-09-24", to: "2026-09-25" }];
/** By the Monday of the week. A week that isn't here is a draft. */
export const STATUS: Readonly<Record<string, Status>> = { "2026-09-07": "published", "2026-09-14": "published" };
