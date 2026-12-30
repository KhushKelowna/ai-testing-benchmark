/** The apps under test. Nothing here says what is wrong with them. */
import { BUG_IDS as FAIRSHARE } from "./fairshare/bugs.ts";
import { HELP as FAIRSHARE_HELP } from "./fairshare/help.ts";
import { BUG_IDS as LAKESIDE } from "./lakeside/bugs.ts";
import { HELP as LAKESIDE_HELP } from "./lakeside/help.ts";
import { BUG_IDS as SHIFTBOARD } from "./shiftboard/bugs.ts";
import { HELP as SHIFTBOARD_HELP } from "./shiftboard/help.ts";

export const APP_IDS = ["lakeside", "fairshare", "shiftboard"] as const;
export type AppId = (typeof APP_IDS)[number];

export interface Mission {
  id: string;
  title: string;
  brief: string;
}

export interface AppInfo {
  id: AppId;
  name: string;
  /** Completes "The app is …". */
  what: string;
  today: string;
  help: readonly { title: string; rules: readonly string[] }[];
  /** Two missions that cover the app between them (REQ-EXP-001). */
  missions: readonly [Mission, Mission];
  /** The switches of its planted bugs. For the scorer and the leak check, never for the tester. */
  bugs: readonly string[];
}

export const APPS: readonly AppInfo[] = [
  {
    id: "lakeside",
    name: "Lakeside Rentals",
    what: "Lakeside Rentals, a shop that rents out outdoor gear",
    today: "2026-06-10",
    help: LAKESIDE_HELP,
    missions: [
      { id: "renting", title: "Finding gear, renting and the cart", brief: "Explore finding gear (search, categories, sorting, paging, item pages), renting an item, and the cart with every amount it shows." },
      { id: "booking", title: "Booking, cancelling and your things", brief: "Explore checkout and booking, cancelling, saved items, the profile, and what is kept after a reload." },
    ],
    bugs: LAKESIDE,
  },
  {
    id: "fairshare",
    name: "Fair Share",
    what: "Fair Share, which splits the costs of a group of friends",
    today: "2026-08-14",
    help: FAIRSHARE_HELP,
    missions: [
      { id: "expenses", title: "Expenses and splitting", brief: "Explore the list of expenses, adding one, every way of splitting it, editing, deleting and undo." },
      { id: "balances", title: "Balances, people and the summary", brief: "Explore balances, payments, settling up, the people in the group, and the summary." },
    ],
    bugs: FAIRSHARE,
  },
  {
    id: "shiftboard",
    name: "Shiftboard",
    what: "Shiftboard, a café's weekly rota",
    today: "2026-09-16",
    help: SHIFTBOARD_HELP,
    missions: [
      { id: "shifts", title: "Shifts, hours and pay", brief: "Explore the rota, adding, editing and removing shifts, and the hours and pay worked out from them." },
      { id: "planning", title: "Time off, publishing and swaps", brief: "Explore time off, publishing a week, copying last week, each person's own page, and swaps." },
    ],
    bugs: SHIFTBOARD,
  },
];

export function appOf(id: string): AppInfo {
  const app = APPS.find((a) => a.id === id);
  if (!app) throw new Error(`Unknown app "${id}"`);
  return app;
}
