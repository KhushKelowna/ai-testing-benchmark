/** Fair Share: splits a group's costs. Pages, actions and what is kept. */
import { switches } from "../shared/bugs.ts";
import { esc, field, helpPage, missingPage, money, plural, problems, select } from "../shared/html.ts";
import { loadKept, startApp } from "../shared/start.ts";
import { BUG_IDS, type Has } from "./bugs.ts";
import { CATEGORIES, EXPENSES, PAYMENTS, PEOPLE, TODAY, type Expense, type Payment } from "./data.ts";
import { HELP } from "./help.ts";
import { balances, canRemove, draftOf, listExpenses, monthOf, nameProblems, paymentProblems, readCents, readExpense, settle, sharesOf, SPLITS, summary, type Draft, type View } from "./rules.ts";

interface Kept {
  people: string[];
  expenses: Expense[];
  payments: Payment[];
  /** Counts up, so an id is never used twice. */
  next: number;
}
interface State extends Kept {
  view: View;
  month: string;
  /** The open form, once something was typed or refused. */
  draft: Draft | null;
  problems: string[];
  note: string;
  asking: string | null;
  deleted: { expense: Expense; at: number } | null;
}

const KEY = "fair-share";
const has: Has = switches(BUG_IDS);
const fresh: Kept = { people: [...PEOPLE], expenses: [...EXPENSES], payments: [...PAYMENTS], next: 6 };
const state: State = { ...loadKept(KEY, fresh), view: { category: "All", person: "Everyone" }, month: "All months", draft: null, problems: [], note: "", asking: null, deleted: null };

const note = (s: State) => (s.note ? `<p class="note" role="status">${esc(s.note)}</p>` : "");

function listPage(s: State): string {
  const { shown, totalCents } = listExpenses(s.expenses, s.view, has);
  const rows = shown.map((e) => {
    const name = esc(e.what);
    const ask = s.asking === e.id
      ? `<div class="ask"><p>Delete ${name}?</p><div class="row"><button type="button" data-action="delete" data-id="${e.id}">Yes, delete ${name}</button><button type="button" class="quiet" data-action="keep">Keep ${name}</button></div></div>`
      : `<div class="row"><a class="button" href="#/expense/${e.id}">Open ${name}</a><button type="button" class="quiet" data-action="ask" data-id="${e.id}">Delete ${name}</button></div>`;
    return `<article class="line"><h2>${name}</h2><p>${money(e.cents)}, ${e.date}, ${e.category}, paid by ${esc(e.payer)}</p>${ask}</article>`;
  });
  const undo = s.deleted ? `<p class="note">${esc(s.deleted.expense.what)} deleted.</p><button type="button" data-action="undo">Undo</button>` : "";
  return `<h1>Cabin week</h1>${note(s)}${undo}
<div class="filters">${select("category", "Category", ["All", ...CATEGORIES], s.view.category, ' data-change="category"')}${select("person", "Person", ["Everyone", ...s.people], s.view.person, ' data-change="person"')}</div>
<p class="count">${plural(shown.length, "expense")}</p><p>Total ${money(totalCents)}</p>${rows.join("")}`;
}

function detailPage(s: State, e: Expense): string {
  const shares = sharesOf(e.cents, e.split, s.people, has).map(([p, cents]) => `<p>${esc(p)}'s share: ${money(cents)}</p>`);
  const us = e.usCents === undefined ? "" : `<p>Paid in US dollars: ${money(e.usCents)}</p>`;
  const how = { equal: "Split equally", shares: "Split by shares", exact: "Split by exact amounts" }[e.split.kind];
  return `<p><a href="#/">All expenses</a></p><h1>${esc(e.what)}</h1>${note(s)}<p>Amount: ${money(e.cents)}</p>${us}<p>Date: ${e.date}</p><p>Category: ${e.category}</p><p>Paid by ${esc(e.payer)}</p><h2>${how}</h2><div class="people">${shares.join("")}</div><p><a class="button" href="#/edit/${e.id}">Edit ${esc(e.what)}</a></p>`;
}

const emptyDraft = (s: State): Draft => ({ what: "", amount: "", currency: "Canadian dollars", date: TODAY, category: "Food", payer: s.people[0] ?? "", split: "Equally", ...Object.fromEntries(s.people.map((p) => [`in-${p}`, "on"])) });

function formPage(s: State, editing?: Expense): string {
  const d = s.draft ?? (editing ? draftOf(editing, s.people, has) : emptyDraft(s));
  const v = (name: string) => d[name] ?? "";
  const each = s.people.map((p) => {
    const name = esc(p);
    if (v("split") === "By shares") return field(`share-${p}`, `Shares for ${p}`, d[`share-${p}`] ?? "1", "number", ' min="0" max="20"');
    if (v("split") === "Exact amounts") return field(`exact-${p}`, `Exact amount for ${p}`, v(`exact-${p}`));
    return `<label class="choice"><input type="checkbox" id="in-${name}" name="in-${name}"${d[`in-${p}`] === undefined ? "" : " checked"}>${name} shares it</label>`;
  });
  return `<h1>${editing ? `Edit ${esc(editing.what)}` : "Add an expense"}</h1><p>Today is ${TODAY}.</p>
<form data-form="expense" data-id="${editing?.id ?? ""}" novalidate>
<div class="filters">${field("what", "Description", v("what"))}${field("amount", "Amount", v("amount"))}${select("currency", "Currency", ["Canadian dollars", "US dollars"], v("currency"))}</div>
<div class="filters">${field("date", "Date", v("date"), "date")}${select("category", "Category", CATEGORIES, v("category"))}${select("payer", "Paid by", s.people, v("payer"))}</div>
<div class="filters">${select("split", "Split", SPLITS, v("split"), ' data-change="split"')}</div>
<div class="filters">${each.join("")}</div>
${problems(s.problems)}<button type="submit">${editing ? "Save changes" : "Add expense"}</button></form>`;
}

function balancesPage(s: State): string {
  const lines = [...balances(s.people, s.expenses, s.payments, has)].map(([p, cents]) => `<p>${esc(p)} ${cents === 0 ? "is even" : `${cents > 0 ? "is owed" : "owes"} ${money(Math.abs(cents))}`}</p>`);
  const paid = s.payments.map((p) => `<article class="line"><p>${esc(p.from)} paid ${esc(p.to)} ${money(p.cents)}</p><button type="button" class="quiet" data-action="delete-payment" data-id="${p.id}">Delete payment from ${esc(p.from)} to ${esc(p.to)}</button></article>`);
  const d = s.draft ?? { from: s.people[0] ?? "", to: s.people[1] ?? "", paid: "" };
  return `<h1>Balances</h1>${note(s)}<div class="people">${lines.join("")}</div>
<h2>Payments</h2>${paid.join("") || "<p>No payments yet.</p>"}
<h2>Record a payment</h2><form data-form="payment" novalidate><div class="filters">${select("from", "From", s.people, d["from"] ?? "")}${select("to", "To", s.people, d["to"] ?? "")}${field("paid", "Amount paid", d["paid"] ?? "")}</div>${problems(s.problems)}<button type="submit">Record payment</button></form>`;
}

function settlePage(s: State): string {
  const plan = settle(s.people, s.expenses, s.payments, has);
  const rows = plan.map((t) => `<article class="line"><p>${esc(t.from)} pays ${esc(t.to)} ${money(t.cents)}</p><button type="button" data-action="settle" data-from="${esc(t.from)}" data-to="${esc(t.to)}" data-cents="${t.cents}">Mark as paid: ${esc(t.from)} to ${esc(t.to)}</button></article>`);
  return `<h1>Settle up</h1>${note(s)}${rows.join("") || "<p>Everyone is even.</p>"}`;
}

function summaryPage(s: State): string {
  const months = [...new Set(s.expenses.map((e) => monthOf(e.date)))].sort();
  // A month disappears when its last expense is deleted or moved.
  if (!months.includes(s.month)) s.month = "All months";
  const found = summary(s.people, s.expenses, s.month, has);
  return `<h1>Summary</h1><div class="filters">${select("month", "Month", ["All months", ...months], s.month, ' data-change="month"')}</div>
<p>The group spent ${money(found.totalCents)}</p><h2>By category</h2><div class="people">${found.categories.map((c) => `<p>${c.category}: ${money(c.cents)}, ${c.percent}%</p>`).join("")}</div>
<h2>Each person's shares</h2><div class="people">${found.people.map(([p, cents]) => `<p>${esc(p)}: ${money(cents)}</p>`).join("")}</div>`;
}

function peoplePage(s: State): string {
  const rows = s.people.map((p) => `<article class="line"><h2>${esc(p)}</h2><button type="button" class="quiet" data-action="remove-person" data-name="${esc(p)}">Remove ${esc(p)}</button></article>`);
  return `<h1>People</h1>${note(s)}${problems(s.problems)}${rows.join("")}<form data-form="person" novalidate>${field("name", "Name", s.draft?.["name"] ?? "")}<button type="submit">Add person</button></form>`;
}

const add = (s: State, payment: Omit<Payment, "id">) => {
  s.payments = [...s.payments, { id: `p${s.next++}`, ...payment }];
  s.note = `${payment.from} paid ${payment.to} ${money(payment.cents)}.`;
};
const clear = (s: State) => {
  s.draft = null;
  s.problems = [];
  s.note = "";
  s.asking = null;
};

startApp<State>({
  state,
  keep: ({ people, expenses, payments, next }) => { localStorage.setItem(KEY, JSON.stringify({ people, expenses, payments, next } satisfies Kept)); },
  nav: () => [["#/", "Expenses"], ["#/add", "Add an expense"], ["#/balances", "Balances"], ["#/settle", "Settle up"], ["#/summary", "Summary"], ["#/people", "People"], ["#/help", "How it works"]],
  page(s, route) {
    const [, page = "", id = ""] = route.split("/");
    const expense = s.expenses.find((e) => e.id === id);
    switch (page) {
      case "": return listPage(s);
      case "add": return formPage(s);
      case "edit": return expense ? formPage(s, expense) : missingPage();
      case "expense": return expense ? detailPage(s, expense) : missingPage();
      case "balances": return balancesPage(s);
      case "settle": return settlePage(s);
      case "summary": return summaryPage(s);
      case "people": return peoplePage(s);
      case "help": return helpPage("How Fair Share works", HELP);
      default: return missingPage();
    }
  },
  leave(s) {
    // The note about a saved expense is shown on the page it leads to.
    const saved = s.note;
    clear(s);
    if (saved.endsWith("saved.")) s.note = saved;
    s.deleted = null;
  },
  actions: {
    ask(s, { id = "" }) { clear(s); s.asking = id; return undefined; },
    keep(s) { s.asking = null; return undefined; },
    delete(s, { id }) {
      const at = s.expenses.findIndex((e) => e.id === id);
      const expense = s.expenses[at];
      clear(s);
      if (!expense) return undefined;
      s.expenses = s.expenses.filter((e) => e !== expense);
      s.deleted = { expense, at };
      return undefined;
    },
    undo(s) {
      if (!s.deleted) return undefined;
      const { expense, at } = s.deleted;
      s.expenses = s.expenses.toSpliced(at, 0, has("undo-loses-category") ? { ...expense, category: "Other" } : expense);
      s.deleted = null;
      return undefined;
    },
    "delete-payment"(s, { id }) { clear(s); s.payments = s.payments.filter((p) => p.id !== id); return undefined; },
    settle(s, { from = "", to = "", cents }) { clear(s); add(s, { from, to, cents: Number(cents) }); return undefined; },
    "remove-person"(s, { name = "" }) {
      clear(s);
      if (!canRemove(name, s.expenses, s.payments, has)) s.problems = [`${name} is in an expense or a payment.`];
      else {
        s.people = s.people.filter((p) => p !== name);
        if (s.view.person === name) s.view.person = "Everyone";
        s.note = `${name} removed.`;
      }
      return undefined;
    },
  },
  changes: {
    category(s, { value = "" }) { s.view.category = value; return undefined; },
    person(s, { value = "" }) { s.view.person = value; return undefined; },
    month(s, { value = "" }) { s.month = value; return undefined; },
    split(s, { value: _value, change: _change, ...typed }) {
      const equal = typed["split"] === "Equally" ? Object.fromEntries(s.people.map((p) => [`in-${p}`, "on"])) : {};
      s.draft = { ...equal, ...typed };
      s.problems = [];
      return undefined;
    },
  },
  forms: {
    expense(s, { id = "", form: _form, ...typed }) {
      const read = readExpense(typed, s.people, has);
      if ("problems" in read) {
        s.draft = typed;
        s.problems = read.problems;
        return undefined;
      }
      const saved: Expense = { id: id || `x${s.next++}`, ...read.expense };
      s.expenses = id ? s.expenses.map((e) => (e.id === id ? saved : e)) : [...s.expenses, saved];
      s.note = `${saved.what} saved.`;
      return `#/expense/${saved.id}`;
    },
    payment(s, typed) {
      const input = { from: typed["from"] ?? "", to: typed["to"] ?? "", cents: readCents(typed["paid"] ?? "") };
      const found = paymentProblems(input, balances(s.people, s.expenses, s.payments, has));
      clear(s);
      if (found.length > 0) {
        s.draft = typed;
        s.problems = found;
      } else add(s, { ...input, cents: input.cents ?? 0 });
      return undefined;
    },
    person(s, typed) {
      const name = typed["name"] ?? "";
      const found = nameProblems(name, s.people, has);
      clear(s);
      if (found.length > 0) {
        s.draft = typed;
        s.problems = found;
      } else {
        s.people = [...s.people, name.trim()];
        s.note = `${name.trim()} added.`;
      }
      return undefined;
    },
  },
});
