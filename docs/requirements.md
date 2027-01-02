# Requirements

How the apps, the answer keys, the runs and the scoring must behave. Test names carry these IDs.

## Setups compared (REQ-SETUP)

- **REQ-SETUP-001** Three models (Claude Haiku 5.5, Sonnet 5.6, Opus 5.6) at four effort levels (low, medium,
  high, max) make twelve setups. `xhigh` is left out to save usage: an earlier comparison in
  ai-exploratory-tester couldn't tell it from high or max. Fable is left out because Claude Code can bill it
  as paid credits on some plans.
- **REQ-SETUP-002** Setups differ only in `--model` and `--effort`. The run refuses to start if an environment
  variable would override the effort. A session in which another model took part fails the run.

## Apps (REQ-APP)

- **REQ-APP-001** Three small web apps, each one HTML file with no server: Lakeside Rentals (a rental shop, from
  ai-exploratory-tester), Fair Share (splitting costs) and Shiftboard (a weekly rota).
- **REQ-APP-002** Every planted bug has a switch. The planted build has all of them on, the clean build none, and
  any one can be fixed alone. Both builds are the same code.
- **REQ-APP-003** All data is made up, and "today" never changes, so every run sees the same app.
- **REQ-APP-004** An app's rules are on its "How it works" page, and the tester gets the same text. Every planted
  bug breaks one of those rules or something a control plainly promises.
- **REQ-APP-005** The clean build follows every rule. A real defect found in it is fixed, not hidden.

## Answer keys (REQ-KEY)

- **REQ-KEY-001** `answer-key/<app>.yaml` lists every planted bug once, with the rule it breaks and its difficulty.
- **REQ-KEY-002** Difficulty is set before any live run and is not changed to suit a result.
- **REQ-KEY-003** Every entry has a scripted proof. CI replays all of them, and the scorer must pin each one on
  exactly the bug it belongs to.

## Page view, recording and replay (REQ-SNAP, REQ-REC)

- **REQ-SNAP-001** The tester reads a page as lines of text: headings, text, and controls with their role, label,
  value and state. A field with no label is shown with an empty name.
- **REQ-SNAP-002** Script errors since the last action are shown.
- **REQ-REC-001** The steps of a report are the actions the harness recorded since the tester last started over.
  They are never written by the model.
- **REQ-REC-002** A step names its target by role, label and place among equals, so it can be repeated elsewhere.
- **REQ-REC-003** A field recorded with no label is found by its role and place if it has one in another build.

## Tester (REQ-EXP)

- **REQ-EXP-001** Each app has two missions that cover it between them. The brief is word for word the same for
  every setup and build. It gives the app's rules and says the app may have many bugs or none.
- **REQ-EXP-002** The tester has two tools: `use_app` does up to 10 steps and returns the page as text, and
  `report_bug` files a report. A session has 40 uses of the app.
- **REQ-EXP-003** Every session is recorded, with its steps and reports.
- **REQ-EXP-004** A report is filed only if its evidence is on the current page.
- **REQ-EXP-005** The brief and tools have a version, recorded with each session.
- **REQ-EXP-006** A report has at most 15 recorded steps. A longer one is sent back.

## Blindness (REQ-BLIND)

- **REQ-BLIND-001** The tester runs in an empty folder with no built-in tools. Its only tools are the browser
  server's, and the session fails if it had any other.
- **REQ-BLIND-002** The browser opens only the app's own pages. Page source and other sites are out of reach.
- **REQ-BLIND-003** Everything the tester was sent is searched for bug names and titles from the answer key. One
  hit fails the run.
- **REQ-BLIND-004** Nothing the browser server imports reads an answer key.

## Scoring (REQ-SCORE)

- **REQ-SCORE-001** A report quotes lines from the page. Evidence is present when every quoted line is on the page,
  in order.
- **REQ-SCORE-002** A report is judged by replaying its steps from a fresh start on the build it was made on, on
  the clean build, and on the planted build with each bug fixed in turn. No model judges.
- **REQ-SCORE-003** **Caught**: fixing exactly one planted bug makes the evidence go away.
- **REQ-SCORE-004** **False alarm**: the clean build shows the same evidence, or it can't be reproduced.
- **REQ-SCORE-005** **Undecided**: replays can't pin it on one bug. It counts as neither.
- **REQ-SCORE-006** The scorer never guesses.
- **REQ-SCORE-007** A list of options quoted in full counts as the same evidence only where the list is the same, not
  where it goes on.

## Runs (REQ-RUN)

- **REQ-RUN-001** In a repeat, each setup tests each app three times: both missions on the app with bugs, and one
  mission, in turn, on the bug-free copy. That is 108 sessions. The setups take turns, and
  the bug-free copies go first.
- **REQ-RUN-002** Each session is saved with its verdicts as soon as it ends, and a later run does only what is
  missing. A saved session is never edited or thrown away because of its result.
- **REQ-RUN-003** Claude runs through the Claude Code CLI on `CLAUDE_CODE_OAUTH_TOKEN`. The run refuses to start if
  `ANTHROPIC_API_KEY` is set.
- **REQ-RUN-004** A session cut off from outside (the plan's usage limit, an outage) says nothing about its setup.
  It is noted in `sessions/interrupted.jsonl` and run again. One that ran out of time or output counts.
- **REQ-RUN-005** Only repeats that every setup finished are compared. All of those are reported.
- **REQ-RUN-006** A pilot under `pilot/` checks the harness and the cost. Its sessions aren't part of the result.
- **REQ-RUN-009** Three repeats are planned. How many get done depends on how much of the plan is left, never on what
  the results show. Two were finished. The third was stopped on January 2, 2027, after 26 sessions, when the week's usage had passed 75%.
- **REQ-RUN-008** A run never uses paid extra usage: a session is stopped as soon as Claude Code reports it. When the
  plan is close to a limit, the run finishes the sessions it has open and pauses, to leave the rest to its owner.
- **REQ-RUN-007** CI replays every saved report and fails if a verdict no longer holds. When the scorer changes, every
  saved report is judged again by `npm run score -- --rejudge`, and nothing else in the files changes.

## Results (REQ-RESULT)

- **REQ-RESULT-001** A setup's result is the number of planted bugs it proved in a repeat, averaged over the
  repeats. A bug counts once a repeat, however many reports or sessions proved it.
- **REQ-RESULT-002** Cost is what the repeat's nine sessions would cost at API list prices, bug-free copies
  included. The plan isn't billed that way, and the page says so.
- **REQ-RESULT-003** False alarms and undecided reports are shown next to the bugs. Reports on the bug-free
  copies are counted apart.
- **REQ-RESULT-004** A setup is marked when no other proves at least as many bugs for the same money or less.
- **REQ-RESULT-006** Next to the proved bugs, the results show how many were proved or described: a report that replay
  couldn't credit counts here when its title names a planted bug the replays left open. The titles are matched by
  the patterns in `answer-key/titles.yaml`. The official count never uses them.
- **REQ-RESULT-005** The results come from the committed sessions by script. The words above them, in
  `docs/finding.yaml`, claim only what the numbers show and don't call a gap within the spread a difference.

## Results page (REQ-SITE)

- **REQ-SITE-001** Shows every setup: cost against bugs, the averages with their spread, difficulty, app, and every
  planted bug.
- **REQ-SITE-002** Text that isn't the page's own is escaped.
- **REQ-SITE-003** States the limits, and links every app with and without its bugs.
- **REQ-SITE-004** Isn't published until a repeat is complete for every setup.
