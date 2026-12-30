/** Fair Share's rules, shown on its "How it works" page and given to the tester word for word (REQ-APP-004). */
export const HELP: readonly { title: string; rules: readonly string[] }[] = [
  {
    title: "Expenses",
    rules: [
      "An expense has a description, an amount, a date that is today or earlier, a category, who paid, and at least one person sharing it. Whoever paid doesn't have to share it.",
      "An amount is from 0.01 to 10000.00 in the currency it was paid in.",
      "Everything is kept in Canadian dollars. US dollars are changed at 1.35 and rounded to the nearest cent, half a cent up.",
      "The list shows the newest date first. On the same date, the one added last comes first.",
      "Category and person work together. Choosing a person shows every expense they paid or share. The number and the total above the list are for the expenses shown.",
    ],
  },
  {
    title: "Splitting",
    rules: [
      "The shares of an expense always add up to its amount.",
      "Equally: cents left over go one each to the first people sharing it, in the order of the People page.",
      "By shares: everyone pays in proportion to a whole number from 0 to 20, and at least one is above 0. Cents left over go one each to the first people with a share above 0.",
      "Exact amounts: they are in Canadian dollars and must add up to the amount exactly.",
    ],
  },
  {
    title: "Changing and deleting",
    rules: [
      "Editing starts from the expense as it is, and changes only what you change.",
      "We ask before deleting. Undo puts back the last expense you deleted exactly as it was, until you open another page.",
    ],
  },
  {
    title: "Balances and settling up",
    rules: [
      "A balance is what someone paid for expenses and to others, less their shares and what others paid them. All balances add up to zero.",
      "Settle up starts from the balances. Whoever owes most pays whoever is owed most, as much as settles one of the two, and so on until everyone is even.",
      "A payment is at least 0.01, between two different people, and at most what the payer owes. A payment can be deleted.",
    ],
  },
  {
    title: "People and summary",
    rules: [
      "Names have 1 to 20 characters. No two people have the same name, whatever the capitals or spaces at either end.",
      "Someone can be removed only when no expense and no payment has them in it, paying or sharing.",
      "The summary shows what the group spent by category and each person's shares, for all months or one whole month. Payments between people aren't spending.",
      "Percentages are of the spending shown, rounded to a whole percent.",
      "Everything you save is kept when you reload the page.",
    ],
  },
];
