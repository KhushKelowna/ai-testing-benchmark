/** Shiftboard's rules, shown on its "How it works" page and given to the tester word for word (REQ-APP-004). */
export const HELP: readonly { title: string; rules: readonly string[] }[] = [
  {
    title: "Shifts",
    rules: [
      "A shift has a person, a day, a start, an end and a role. An end earlier than the start is on the next day.",
      "A shift lasts 2 to 12 hours, overnight ones too.",
      "Nobody can be in two shifts at once. An overnight shift counts on the next day as well. A shift can start the minute another ends.",
      "Weeks run from Monday to Sunday, and a shift belongs to the day it starts. The shifts of a day are in order of their start.",
      "Choosing a role shows only the shifts with that role. The number beside a day is how many shifts are shown.",
      "Editing starts from the shift as it is, and changes only what you change.",
    ],
  },
  {
    title: "Hours and pay",
    rules: [
      "A shift longer than 5 hours has an unpaid break of 30 minutes. A shift of 5 hours or less has none.",
      "Paid hours are the hours worked without breaks. In one week, paid hours after the first 40 are overtime and are paid at one and a half times the rate.",
      "Every hour worked from 22:00 to 6:00 earns $3.00 extra. Breaks aren't taken off these hours, and overtime doesn't change the extra.",
      "The Hours page counts all shifts of the week, in drafts too.",
    ],
  },
  {
    title: "Time off",
    rules: [
      "Time off runs from its first day to its last, both included. Nobody can have a shift that starts on a day off.",
      "Time off can't be booked over a day on which one of the person's shifts starts, or over their other time off.",
      "Everyone has 10 days. Only Monday to Friday count. Nobody can book more than they have left.",
      "Cancelling time off gives its days back.",
    ],
  },
  {
    title: "Publishing and copying",
    rules: [
      "A week is a draft until it is published. After that, adding, editing, removing, copying or swapping a shift in it marks the week as changed, until it is published again.",
      "Copy last week adds the shifts of the week before on the same days. It leaves out a shift when the person has that day off or would be in two shifts at once.",
      "A person's own page shows their shifts from today on, soonest first, in weeks that have been published. Drafts aren't shown there.",
    ],
  },
  {
    title: "Swaps",
    rules: [
      "A shift can be offered to one other person at a time. It stays with its owner until the other person accepts.",
      "Accepting works only if the other person doesn't have the day off and wouldn't be in two shifts at once.",
      "Editing or removing a shift takes back its offer.",
      "Everything you save is kept when you reload the page.",
    ],
  },
];
