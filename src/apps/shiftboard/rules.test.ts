import { describe, expect, it } from "vitest";
import type { Has } from "./bugs.ts";
import { CREW, SHIFTS, STATUS, TIME_OFF, TODAY, type Shift } from "./data.ts";
import { clash, clock, copyWeek, dayName, dayShifts, daysLeft, daysOf, mondayOf, nightMinutes, payFor, personShifts, readClock, shiftProblems, swapProblems, timeOffProblems } from "./rules.ts";

const clean: Has = () => false;
const shift = (person: string, date: string, from: string, to: string): Shift => ({ id: `${person}${date}${from}`, person, date, start: readClock(from) ?? 0, end: readClock(to) ?? 0, role: "Bar" });
const add = (person: string, date: string, from: string, to: string, others: readonly Shift[] = SHIFTS) => shiftProblems({ person, date, start: readClock(from), end: readClock(to) }, others, TIME_OFF, clean);
const [mia] = CREW;
const pay = (...shifts: Shift[]) => {
  if (!mia) throw new Error("No crew");
  return payFor(mia, shifts, clean);
};

describe("the bug-free Shiftboard follows its rules (REQ-APP-005)", () => {
  it("knows its calendar", () => {
    expect(dayName(TODAY)).toBe("Wednesday");
    expect(mondayOf("2026-09-20")).toBe("2026-09-14");
    expect(mondayOf("2026-09-21")).toBe("2026-09-21");
    expect([clock(545), readClock("24:00"), readClock("9:05")]).toEqual(["9:05", null, 545]);
  });

  it("starts from data that breaks no rule", () => {
    for (const s of SHIFTS) expect(shiftProblems(s, SHIFTS.filter((x) => x !== s), TIME_OFF, clean), s.id).toEqual([]);
  });

  it("allows 2 to 12 hours, overnight too", () => {
    expect(add("Mia", "2026-09-20", "9:00", "10:59")).toHaveLength(1);
    expect(add("Mia", "2026-09-20", "9:00", "11:00")).toEqual([]);
    expect(add("Mia", "2026-09-20", "9:00", "21:00")).toEqual([]);
    expect(add("Mia", "2026-09-20", "9:00", "21:01")).toHaveLength(1);
    expect(add("Mia", "2026-09-20", "20:00", "8:00")).toEqual([]);
    expect(add("Mia", "2026-09-20", "20:00", "8:01")).toHaveLength(1);
    expect(add("Mia", "2026-09-20", "9:00", "9:00")).toHaveLength(1);
  });

  it("keeps a person in one shift at a time, past midnight too", () => {
    expect(add("Noor", "2026-09-18", "5:00", "9:00")).toHaveLength(1);
    expect(add("Noor", "2026-09-18", "6:00", "9:00")).toEqual([]);
    expect(add("Mia", "2026-09-14", "17:00", "20:00")).toEqual([]);
    expect(add("Mia", "2026-09-14", "16:59", "20:00")).toHaveLength(1);
    expect(clash(shift("Noor", "2026-09-16", "23:00", "9:00"), [shift("Noor", "2026-09-17", "8:00", "12:00")], clean)).toBeDefined();
  });

  it("keeps days off free, first and last included", () => {
    for (const day of ["2026-09-24", "2026-09-25"]) expect(add("Pia", day, "9:00", "17:00")).toEqual([`Pia has ${day} off.`]);
    for (const day of ["2026-09-23", "2026-09-26"]) expect(add("Pia", day, "9:00", "17:00")).toEqual([]);
  });

  it("orders a day by start and counts what it shows", () => {
    expect(dayShifts(SHIFTS, "2026-09-14", "All roles", clean)).toMatchObject({ count: 2, shown: [{ person: "Mia" }, { person: "Noor" }] });
    expect(dayShifts(SHIFTS, "2026-09-14", "Kitchen", clean)).toEqual({ count: 0, shown: [] });
  });

  it("takes breaks, overtime and nights into account", () => {
    expect(pay(shift("Mia", "2026-09-14", "9:00", "14:00")).paidMinutes).toBe(300);
    expect(pay(shift("Mia", "2026-09-14", "9:00", "14:01")).paidMinutes).toBe(271);
    const week = ["14", "15", "16"].map((d) => shift("Mia", `2026-09-${d}`, "8:00", "20:00"));
    // Three times 11.5 paid hours, then 5.5 more makes 40 exactly.
    expect(pay(...week, shift("Mia", "2026-09-17", "9:00", "15:00"))).toMatchObject({ paidMinutes: 2400, overtimeMinutes: 0, totalCents: 80000 });
    expect(pay(...week, shift("Mia", "2026-09-17", "9:00", "17:00"))).toMatchObject({ overtimeMinutes: 120, overtimeCents: 6000, totalCents: 86000 });
    expect(nightMinutes(shift("Mia", "2026-09-14", "22:00", "6:00"), clean)).toBe(480);
    expect(nightMinutes(shift("Mia", "2026-09-14", "4:00", "10:00"), clean)).toBe(120);
    expect(nightMinutes(shift("Mia", "2026-09-14", "20:00", "7:00"), clean)).toBe(480);
    expect(nightMinutes(shift("Mia", "2026-09-14", "9:00", "17:00"), clean)).toBe(0);
  });

  it("counts Monday to Friday as days off and never goes over 10", () => {
    expect(daysOf({ from: "2026-10-02", to: "2026-10-05" }, clean)).toBe(2);
    expect(daysLeft("Pia", TIME_OFF, 0, clean)).toBe(8);
    const book = (from: string, to: string) => timeOffProblems({ person: "Pia", from, to }, SHIFTS, TIME_OFF, 8, clean);
    expect(book("2026-10-05", "2026-10-14")).toEqual([]);
    expect(book("2026-10-05", "2026-10-15")[0]).toContain("takes 9 days");
    expect(book("2026-09-25", "2026-09-28")[0]).toContain("already has time off");
    expect(book("2026-09-17", "2026-09-17")[0]).toContain("has a shift");
    expect(book("2026-10-05", "2026-10-04")[0]).toContain("before the first");
  });

  it("copies a week without days off or double shifts", () => {
    const copied = copyWeek("2026-09-21", [...SHIFTS, shift("Mia", "2026-09-21", "16:00", "20:00")], TIME_OFF, clean);
    expect(copied.map((s) => `${s.person} ${s.date}`)).toEqual(["Noor 2026-09-21", "Omar 2026-09-22", "Mia 2026-09-23", "Noor 2026-09-24", "Mia 2026-09-25", "Omar 2026-09-25", "Noor 2026-09-26"]);
  });

  it("shows a person published weeks from today on", () => {
    expect(personShifts("Omar", SHIFTS, STATUS, clean).map((s) => s.date)).toEqual(["2026-09-18"]);
    expect(personShifts("Omar", SHIFTS, { ...STATUS, "2026-09-21": "changed" }, clean).map((s) => s.date)).toEqual(["2026-09-18", "2026-09-22"]);
  });

  it("swaps only when the other person is free", () => {
    const swap = (s: Shift, to: string) => swapProblems(s, to, [...SHIFTS, s], TIME_OFF, clean);
    expect(swap(shift("Noor", "2026-09-14", "10:00", "18:00"), "Mia")).toHaveLength(1);
    expect(swap(shift("Noor", "2026-09-14", "10:00", "18:00"), "Omar")).toEqual([]);
    expect(swap(shift("Noor", "2026-09-24", "10:00", "18:00"), "Pia")).toHaveLength(1);
  });
});
