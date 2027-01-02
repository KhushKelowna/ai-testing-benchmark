/** Shiftboard's rules as pure functions. Planted bugs that are about logic live here, behind their switches. */
import type { Has } from "./bugs.ts";
import { DAYS_EACH, TODAY, type Person, type Shift, type Status, type TimeOff } from "./data.ts";

const DAY = 24 * 60;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const addDays = (date: string, days: number) => new Date((at(date) + days) * 86_400_000).toISOString().slice(0, 10);
/** 0 is Monday. */
const weekday = (date: string) => (new Date(at(date) * 86_400_000).getUTCDay() + 6) % 7;
export const mondayOf = (date: string) => addDays(date, -weekday(date));
export const dayName = (date: string) => ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][weekday(date)] ?? "";
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

export const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
/** "9:00" or "09:00" is 540. */
export function readClock(typed: string): number | null {
  const [, h, m] = /^(\d{1,2}):(\d{2})$/.exec(typed.trim()) ?? [];
  return h === undefined || m === undefined || Number(h) > 23 || Number(m) > 59 ? null : Number(h) * 60 + Number(m);
}

type Times = Pick<Shift, "start" | "end">;
export const isOvernight = (s: Times) => s.end <= s.start;
/** From start to end in minutes, breaks included. */
export const lengthOf = (s: Times) => (isOvernight(s) ? s.end + DAY : s.end) - s.start;

/** The shifts of one day in order, for one role or "All roles". */
export function dayShifts(shifts: readonly Shift[], date: string, role: string, has: Has): { shown: Shift[]; count: number } {
  const all = shifts.filter((s) => s.date === date);
  const shown = all.filter((s) => role === "All roles" || s.role === role);
  shown.sort((a, b) => (has("start-as-text") ? clock(a.start).localeCompare(clock(b.start)) : a.start - b.start) || a.person.localeCompare(b.person));
  return { shown, count: has("count-all-roles") ? all.length : shown.length };
}

type Slot = Omit<Shift, "id" | "role" | "offer">;
const span = (s: Slot, has: Has): [number, number] => {
  const from = at(s.date) * DAY + s.start;
  // With the bug on, a shift that runs past midnight is only looked at on the day it starts.
  return [from, isOvernight(s) && has("overnight-overlap") ? (at(s.date) + 1) * DAY : from + lengthOf(s)];
};

/** Another shift of the same person at the same time. */
export function clash(slot: Slot, others: readonly Shift[], has: Has): Shift | undefined {
  const [from, to] = span(slot, has);
  return others.find((o) => {
    const [oFrom, oTo] = span(o, has);
    return o.person === slot.person && from < oTo && oFrom < to;
  });
}

export const isOff = (person: string, date: string, off: readonly TimeOff[]) => off.some((t) => t.person === person && t.from <= date && date <= t.to);

export function shiftProblems(slot: { person: string; date: string; start: number | null; end: number | null }, others: readonly Shift[], off: readonly TimeOff[], has: Has): string[] {
  const { start, end, date, person } = slot;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ["Choose a day."];
  if (start === null || end === null) return ["Enter a start and an end such as 09:00."];
  const times = { start, end };
  const minutes = lengthOf(times);
  const tooLong = minutes > 12 * 60 && !(isOvernight(times) && has("overnight-length"));
  const found: string[] = [];
  if (start === end || minutes < 120 || tooLong) found.push("A shift lasts 2 to 12 hours.");
  const dayOff = off.some((t) => t.person === person && t.from <= date && (has("timeoff-last-day") ? date < t.to || date === t.from : date <= t.to));
  if (dayOff) found.push(`${person} has ${date} off.`);
  const other = clash({ person, date, ...times }, others, has);
  if (other) found.push(`${person} is already in a shift on ${other.date} from ${clock(other.start)} to ${clock(other.end)}.`);
  return found;
}

export interface Pay {
  paidMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  basicCents: number;
  overtimeCents: number;
  nightCents: number;
  totalCents: number;
}

/** Minutes between 22:00 and 6:00, on either side of midnight. */
export function nightMinutes(s: Times, has: Has): number {
  const end = s.start + lengthOf(s);
  const within = (from: number, to: number) => Math.max(0, Math.min(end, to) - Math.max(s.start, from));
  const evening = within(22 * 60, DAY);
  return has("night-until-midnight") ? evening : evening + within(0, 6 * 60) + within(DAY, DAY + 6 * 60);
}

export function payFor(person: Person, shifts: readonly Shift[], has: Has): Pay {
  const mine = shifts.filter((s) => s.person === person.name);
  const sum = (of: (s: Shift) => number) => mine.reduce((n, s) => n + of(s), 0);
  const worked = sum(lengthOf);
  const paidMinutes = worked - sum((s) => (lengthOf(s) > 300 || (lengthOf(s) === 300 && has("break-at-five")) ? 30 : 0));
  const overtimeMinutes = Math.max(0, (has("overtime-before-breaks") ? worked : paidMinutes) - 40 * 60);
  const night = sum((s) => nightMinutes(s, has));
  const basicCents = Math.round(((paidMinutes - overtimeMinutes) * person.rateCents) / 60);
  const overtimeCents = Math.round((overtimeMinutes * person.rateCents * 1.5) / 60);
  const nightCents = Math.round((night * 300) / 60);
  return { paidMinutes, overtimeMinutes, nightMinutes: night, basicCents, overtimeCents, nightCents, totalCents: basicCents + overtimeCents + nightCents };
}

export function daysOf(t: Pick<TimeOff, "from" | "to">, has: Has): number {
  const days = Array.from({ length: at(t.to) - at(t.from) + 1 }, (_, i) => addDays(t.from, i));
  return days.filter((d) => has("timeoff-weekend-days") || weekday(d) < 5).length;
}

/** `lost` holds days that a cancelled time off didn't give back. It stays at 0 unless that bug is on. */
export const daysLeft = (person: string, off: readonly TimeOff[], lost: number, has: Has) =>
  DAYS_EACH - lost - off.filter((t) => t.person === person).reduce((n, t) => n + daysOf(t, has), 0);

export function timeOffProblems(t: Omit<TimeOff, "id">, shifts: readonly Shift[], off: readonly TimeOff[], left: number, has: Has): string[] {
  if (!t.from || !t.to) return ["Choose a first and a last day."];
  if (t.to < t.from) return ["The last day can't be before the first."];
  if (at(t.to) - at(t.from) > 60) return ["Time off can be at most 60 days long."];
  if (off.some((o) => o.person === t.person && o.from <= t.to && t.from <= o.to)) return [`${t.person} already has time off then.`];
  const shift = shifts.find((s) => s.person === t.person && t.from <= s.date && s.date <= t.to);
  if (shift) return [`${t.person} has a shift on ${shift.date}.`];
  const needed = daysOf(t, has);
  return needed > left ? [`That takes ${needed} days, and ${t.person} has ${left} left.`] : [];
}

/** Last week's shifts moved to this week, without those that can't be there. */
export function copyWeek(monday: string, shifts: readonly Shift[], off: readonly TimeOff[], has: Has): Omit<Shift, "id">[] {
  const from = addDays(monday, -7);
  const placed = [...shifts];
  const copied: Omit<Shift, "id">[] = [];
  for (const { offer: _offer, ...old } of shifts.filter((s) => mondayOf(s.date) === from)) {
    const moved: Shift = { ...old, date: addDays(old.date, 7) };
    if ((isOff(moved.person, moved.date, off) && !has("copy-over-timeoff")) || clash(moved, placed, has)) continue;
    placed.push(moved);
    const { id: _id, ...rest } = moved;
    copied.push(rest);
  }
  return copied;
}

export function personShifts(person: string, shifts: readonly Shift[], status: Readonly<Record<string, Status>>, has: Has): Shift[] {
  return shifts
    .filter((s) => s.person === person && s.date >= TODAY && (has("person-sees-draft") || status[mondayOf(s.date)] !== undefined))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
}

export function swapProblems(shift: Shift, to: string, shifts: readonly Shift[], off: readonly TimeOff[], has: Has): string[] {
  if (isOff(to, shift.date, off)) return [`${to} has ${shift.date} off.`];
  const other = has("swap-when-busy") ? undefined : clash({ ...shift, person: to }, shifts, has);
  return other ? [`${to} is already in a shift on ${other.date} from ${clock(other.start)} to ${clock(other.end)}.`] : [];
}
