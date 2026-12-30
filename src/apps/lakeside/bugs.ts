/** The planted bugs in Lakeside Rentals. What each one does, and its proof, is in answer-key/lakeside.yaml. */
import type { HasBug } from "../shared/bugs.ts";

export const BUG_IDS = [
  "search-case",
  "count-ignores-filter",
  "price-sort-text",
  "filter-keeps-page",
  "item-page-crash",
  "past-date",
  "weekly-boundary",
  "badge-counts-lines",
  "cart-over-stock",
  "remove-wrong-line",
  "promo-stacks",
  "promo-unlabelled",
  "free-delivery-before-discount",
  "delivery-untaxed",
  "email-no-domain",
  "address-optional",
  "cart-not-cleared",
  "late-refund-full",
  "keep-cancels",
  "saved-lost",
] as const;

export type BugId = (typeof BUG_IDS)[number];
export type Has = HasBug<BugId>;
