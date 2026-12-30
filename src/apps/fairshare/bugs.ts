/** The planted bugs in Fair Share. What each one does, and its proof, is in answer-key/fairshare.yaml. */
import type { HasBug } from "../shared/bugs.ts";

export const BUG_IDS = [
  "odd-cents",
  "zero-share-cent",
  "exact-under-total",
  "same-day-order",
  "person-filter-payer",
  "list-total-category",
  "edit-resets-shares",
  "undo-loses-category",
  "settle-skips-payments",
  "name-twice-case",
  "payer-removable",
  "usd-rounds-down",
  "month-last-day",
  "percent-of-everything",
  "top-amount-refused",
] as const;

export type BugId = (typeof BUG_IDS)[number];
export type Has = HasBug<BugId>;
