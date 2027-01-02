/** Shiftboard: a café's weekly rota. Pages, actions and what is kept. */
import { switches } from "../shared/bugs.ts";
import { esc, field, helpPage, missingPage, money, plural, problems, select } from "../shared/html.ts";
import { loadKept, startApp } from "../shared/start.ts";
import { BUG_IDS, type Has } from "./bugs.ts";
import { CREW, ROLES, SHIFTS, STATUS, TIME_OFF, TODAY, type Shift, type Status, type TimeOff } from "./data.ts";
import { HELP } from "./help.ts";
import { addDays, clock, copyWeek, dayName, dayShifts, daysLeft, daysOf, isOvernight, mondayOf, payFor, personShifts, readClock, shiftProblems, swapProblems, timeOffProblems, weekDays } from "./rules.ts";

interface Kept {
  shifts: Shift[];
  off: TimeOff[];
  status: Record<string, Status>;
  lost: Record<string, number>;
  next: number;
}
interface State extends Kept {
  /** Monday of the week that is open. */
  week: string;
  role: string;
  draft: Readonly<Record<string, string>> | null;
  problems: string[];
  note: string;
}

const KEY = "shiftboard";
const NAMES = CREW.map((p) => p.name);
const has: Has = switches(BUG_IDS);
const fresh: Kept = { shifts: [...SHIFTS], off: [...TIME_OFF], status: { ...STATUS }, lost: {}, next: 20 };
const state: State = { ...loadKept(KEY, fresh), week: mondayOf(TODAY), role: "All roles", draft: null, problems: [], note: "" };

const note = (s: State) => (s.note ? `<p class="note" role="status">${esc(s.note)}</p>` : "");
const times = (s: Shift) => `${clock(s.start)} to ${clock(s.end)}${isOvernight(s) ? " the next day" : ""}`;
const nameOf = (s: Shift) => `${s.person}, ${s.date} at ${clock(s.start)}`;
const hours = (minutes: number) => `${Number((minutes / 60).toFixed(2))} hours`;
const left = (s: State, person: string) => daysLeft(person, s.off, s.lost[person] ?? 0, has);

const weekBar = (s: State) => {
  const status = { published: "Published", changed: "Changed since it was published", draft: "Draft" }[s.status[s.week] ?? "draft"];
  return `<p>Week of ${s.week} to ${addDays(s.week, 6)}</p><p>Status: ${status}</p><div class="row"><button type="button" class="quiet" data-action="week" data-by="-7">Previous week</button><button type="button" class="quiet" data-action="this-week">This week</button><button type="button" class="quiet" data-action="week" data-by="7">Next week</button></div>`;
};

function rotaPage(s: State): string {
  const days = weekDays(s.week).map((date) => {
    const { shown, count } = dayShifts(s.shifts, date, s.role, has);
    const rows = shown.map((x) => `<article class="line"><p>${x.date}, ${times(x)}, ${x.person}, ${x.role}</p>${x.offer ? `<p>Offered to ${x.offer}</p>` : ""}<div class="row"><a class="button" href="#/edit/${x.id}">Edit ${nameOf(x)}</a><button type="button" class="quiet" data-action="remove" data-id="${x.id}">Remove ${nameOf(x)}</button><a href="#/offer/${x.id}">Offer ${nameOf(x)}</a></div></article>`);
    const away = s.off.filter((t) => t.from <= date && date <= t.to).map((t) => t.person);
    return `<h2>${dayName(date)} ${date} (${plural(count, "shift")})</h2>${away.length > 0 ? `<p>Off: ${away.join(", ")}</p>` : ""}${rows.join("")}`;
  });
  return `<h1>Rota</h1>${note(s)}${weekBar(s)}<div class="row"><button type="button" data-action="publish">Publish week</button><button type="button" class="quiet" data-action="copy">Copy last week</button></div>
<div class="filters">${select("role", "Show role", ["All roles", ...ROLES], s.role, ' data-change="role"')}</div>${days.join("")}`;
}

const pad = (minutes: number) => clock(minutes).padStart(5, "0");
function shiftPage(s: State, editing?: Shift): string {
  const before = editing ? { person: editing.person, date: editing.date, start: pad(editing.start), end: pad(editing.end), role: has("edit-loses-role") ? ROLES[0] : editing.role } : { person: "Mia", date: TODAY, start: "09:00", end: "17:00", role: ROLES[0] };
  const d: Readonly<Record<string, string>> = s.draft ?? before;
  return `<h1>${editing ? `Edit shift: ${nameOf(editing)}` : "Add a shift"}</h1><p>Today is Wednesday ${TODAY}.</p>
<form data-form="shift" data-id="${editing?.id ?? ""}" novalidate><div class="filters">${select("person", "Person", NAMES, d["person"] ?? "")}${field("date", "Day", d["date"] ?? "", "date")}${field("start", "Start", d["start"] ?? "", "time")}${field("end", "End", d["end"] ?? "", "time")}${select("role", "Role", ROLES, d["role"] ?? "")}</div>
${problems(s.problems)}<button type="submit">${editing ? "Save shift" : "Add shift"}</button></form>`;
}

function hoursPage(s: State): string {
  const shifts = s.shifts.filter((x) => mondayOf(x.date) === s.week);
  const rows = CREW.map((p) => {
    const pay = payFor(p, shifts, has);
    return `<article class="line"><h2>${p.name}</h2><p>${money(p.rateCents)} an hour, ${plural(shifts.filter((x) => x.person === p.name).length, "shift")}</p><p>${p.name}'s paid hours: ${hours(pay.paidMinutes)}</p><p>${p.name}'s overtime: ${hours(pay.overtimeMinutes)}</p><p>${p.name}'s night hours: ${hours(pay.nightMinutes)}</p><p>${p.name}'s pay: ${money(pay.basicCents)} basic + ${money(pay.overtimeCents)} overtime + ${money(pay.nightCents)} night = ${money(pay.totalCents)}</p></article>`;
  });
  return `<h1>Hours and pay</h1>${weekBar(s)}${rows.join("")}`;
}

function offPage(s: State): string {
  const d = s.draft ?? { person: "Mia", from: "", to: "" };
  const rows = [...s.off].sort((a, b) => a.from.localeCompare(b.from)).map((t) => `<article class="line"><p>${t.person}: ${t.from} to ${t.to}, takes ${plural(daysOf(t, has), "day")}</p><button type="button" class="quiet" data-action="cancel-off" data-id="${t.id}">Cancel time off for ${t.person} from ${t.from}</button></article>`);
  return `<h1>Time off</h1>${note(s)}<div class="people">${NAMES.map((p) => `<p>${p} has ${plural(left(s, p), "day")} left</p>`).join("")}</div><h2>Booked</h2>${rows.join("") || "<p>Nobody has time off.</p>"}
<h2>Book time off</h2><form data-form="off" novalidate><div class="filters">${select("person", "Person", NAMES, d["person"] ?? "")}${field("from", "First day", d["from"] ?? "", "date")}${field("to", "Last day", d["to"] ?? "", "date")}</div>${problems(s.problems)}<button type="submit">Book time off</button></form>`;
}

function offerPage(s: State, shift: Shift): string {
  return `<h1>Offer a shift</h1><p>${times(shift)} on ${shift.date}, ${shift.person}, ${shift.role}</p>${shift.offer ? `<p>Now offered to ${shift.offer}</p>` : ""}<form data-form="offer" data-id="${shift.id}" novalidate><div class="filters">${select("to", "Offer to", NAMES.filter((p) => p !== shift.person), shift.offer ?? "")}</div>${problems(s.problems)}<button type="submit">Offer shift</button></form>`;
}

function swapsPage(s: State): string {
  const rows = s.shifts.flatMap((x) => (x.offer ? [`<article class="line"><p>${x.person} offers ${x.offer} the ${x.role} shift on ${x.date}, ${times(x)}</p><div class="row"><button type="button" data-action="accept" data-id="${x.id}">Accept for ${x.offer}: ${nameOf(x)}</button><button type="button" class="quiet" data-action="decline" data-id="${x.id}">Decline for ${x.offer}: ${nameOf(x)}</button></div></article>`] : []));
  return `<h1>Swaps</h1>${note(s)}${problems(s.problems)}${rows.join("") || "<p>No shifts are on offer. Offer one from the rota.</p>"}`;
}

function personPage(s: State, person: string): string {
  const rows = personShifts(person, s.shifts, s.status, has).map((x) => `<p>${dayName(x.date)} ${x.date}, ${times(x)}, ${x.role}</p>`);
  return `<p><a href="#/crew">All people</a></p><h1>${person}'s shifts</h1><div class="people">${rows.join("") || "<p>No published shifts from today on.</p>"}</div>`;
}

const crewPage = () => `<h1>People</h1>${CREW.map((p) => `<article class="line"><h2>${p.name}</h2><p>${money(p.rateCents)} an hour</p><a href="#/person/${p.name.toLowerCase()}">Open ${p.name}'s shifts</a></article>`).join("")}`;

/** Marks the weeks of these dates as changed, if they were published. */
const touch = (s: State, ...dates: string[]) => {
  for (const week of dates.map(mondayOf)) if (s.status[week]) s.status = { ...s.status, [week]: "changed" };
};
const clear = (s: State) => {
  s.draft = null;
  s.problems = [];
  s.note = "";
};
const withoutOffer = ({ offer: _offer, ...shift }: Shift): Shift => shift;

startApp<State>({
  state,
  keep: ({ shifts, off, status, lost, next }) => { localStorage.setItem(KEY, JSON.stringify({ shifts, off, status, lost, next } satisfies Kept)); },
  nav: (s) => [["#/", "Rota"], ["#/add", "Add a shift"], ["#/hours", "Hours and pay"], ["#/timeoff", "Time off"], ["#/swaps", `Swaps (${s.shifts.filter((x) => x.offer).length})`], ["#/crew", "People"], ["#/help", "How it works"]],
  page(s, route) {
    const [, page = "", id = ""] = route.split("/");
    const shift = s.shifts.find((x) => x.id === id);
    const person = NAMES.find((p) => p.toLowerCase() === id);
    switch (page) {
      case "": return rotaPage(s);
      case "add": return shiftPage(s);
      case "edit": return shift ? shiftPage(s, shift) : missingPage();
      case "offer": return shift ? offerPage(s, shift) : missingPage();
      case "hours": return hoursPage(s);
      case "timeoff": return offPage(s);
      case "swaps": return swapsPage(s);
      case "crew": return crewPage();
      case "person": return person ? personPage(s, person) : missingPage();
      case "help": return helpPage("How Shiftboard works", HELP);
      default: return missingPage();
    }
  },
  leave(s) {
    // A note about something just saved is shown on the page it leads to.
    const saved = s.note;
    clear(s);
    if (saved.startsWith("Saved") || saved.startsWith("Offered")) s.note = saved;
  },
  actions: {
    week(s, { by }) { clear(s); s.week = addDays(s.week, Number(by)); return undefined; },
    "this-week"(s) { clear(s); s.week = mondayOf(TODAY); return undefined; },
    publish(s) { clear(s); s.status = { ...s.status, [s.week]: "published" }; s.note = "Week published."; return undefined; },
    copy(s) {
      clear(s);
      const copied = copyWeek(s.week, s.shifts, s.off, has).map((x) => ({ ...x, id: `s${s.next++}` }));
      s.shifts = [...s.shifts, ...copied];
      if (copied.length > 0) touch(s, s.week);
      s.note = `${plural(copied.length, "shift")} copied.`;
      return undefined;
    },
    remove(s, { id }) {
      const shift = s.shifts.find((x) => x.id === id);
      clear(s);
      if (!shift) return undefined;
      s.shifts = s.shifts.filter((x) => x !== shift);
      if (!has("remove-not-changed")) touch(s, shift.date);
      s.note = `Removed ${nameOf(shift)}.`;
      return undefined;
    },
    "cancel-off"(s, { id }) {
      const gone = s.off.find((t) => t.id === id);
      clear(s);
      if (!gone) return undefined;
      s.off = s.off.filter((t) => t !== gone);
      if (has("timeoff-cancel-keeps")) s.lost = { ...s.lost, [gone.person]: (s.lost[gone.person] ?? 0) + daysOf(gone, has) };
      s.note = `Time off for ${gone.person} cancelled.`;
      return undefined;
    },
    accept(s, { id }) {
      const shift = s.shifts.find((x) => x.id === id);
      clear(s);
      if (!shift?.offer) return undefined;
      const to = shift.offer;
      s.problems = swapProblems(shift, to, s.shifts, s.off, has);
      if (s.problems.length > 0) return undefined;
      s.shifts = s.shifts.map((x) => (x === shift ? { ...withoutOffer(x), person: to } : x));
      touch(s, shift.date);
      s.note = `${to} took the shift on ${shift.date}, ${times(shift)}.`;
      return undefined;
    },
    decline(s, { id }) { clear(s); s.shifts = s.shifts.map((x) => (x.id === id ? withoutOffer(x) : x)); return undefined; },
  },
  changes: {
    role(s, { value = "" }) { s.role = value; return undefined; },
  },
  forms: {
    shift(s, { id = "", form: _form, ...typed }) {
      const input = { person: typed["person"] ?? "", date: typed["date"] ?? "", start: readClock(typed["start"] ?? ""), end: readClock(typed["end"] ?? "") };
      const old = s.shifts.find((x) => x.id === id);
      const found = shiftProblems(input, s.shifts.filter((x) => x !== old), s.off, has);
      clear(s);
      if (found.length > 0 || input.start === null || input.end === null) {
        s.draft = typed;
        s.problems = found;
        return undefined;
      }
      const saved: Shift = { id: old?.id ?? `s${s.next++}`, person: input.person, date: input.date, start: input.start, end: input.end, role: typed["role"] ?? "" };
      s.shifts = old ? s.shifts.map((x) => (x === old ? saved : x)) : [...s.shifts, saved];
      touch(s, saved.date, ...(old ? [old.date] : []));
      s.week = mondayOf(saved.date);
      s.note = `Saved ${nameOf(saved)}.`;
      return "#/";
    },
    off(s, typed) {
      const t = { person: typed["person"] ?? "", from: typed["from"] ?? "", to: typed["to"] ?? "" };
      const found = timeOffProblems(t, s.shifts, s.off, left(s, t.person), has);
      clear(s);
      if (found.length > 0) {
        s.draft = typed;
        s.problems = found;
      } else {
        s.off = [...s.off, { id: `t${s.next++}`, ...t }];
        s.note = `Time off booked for ${t.person}.`;
      }
      return undefined;
    },
    offer(s, { id, to = "" }) {
      s.shifts = s.shifts.map((x) => (x.id === id ? { ...x, offer: to } : x));
      s.note = `Offered to ${to}.`;
      return "#/swaps";
    },
  },
});
