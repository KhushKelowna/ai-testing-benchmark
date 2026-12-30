/** The planted bugs in Shiftboard. What each one does, and its proof, is in answer-key/shiftboard.yaml. */
import type { HasBug } from "../shared/bugs.ts";

export const BUG_IDS = [
  "start-as-text",
  "count-all-roles",
  "edit-loses-role",
  "overnight-overlap",
  "overnight-length",
  "break-at-five",
  "overtime-before-breaks",
  "night-until-midnight",
  "timeoff-last-day",
  "timeoff-weekend-days",
  "timeoff-cancel-keeps",
  "remove-not-changed",
  "copy-over-timeoff",
  "person-sees-draft",
  "swap-when-busy",
] as const;

export type BugId = (typeof BUG_IDS)[number];
export type Has = HasBug<BugId>;
