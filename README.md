# AI testing benchmark

Which Claude model finds the most bugs for the money, and does more effort help? Three models at four effort
levels tested three small web apps with 50 planted bugs. Every report was checked by replaying its steps.

**[See the results](https://khushkelowna.github.io/ai-testing-benchmark/)**

| One pass over the three apps | Bugs proved, of 50 | List price |
| --- | --- | --- |
| Opus 5.6, max effort | 49 | $16.86 |
| Opus 5.6, low effort | 46.5 | $4.06 |
| Sonnet 5.6, low effort | 42 | $2.11 |
| Haiku 5.5, medium effort | 33 | $0.21 |

Averages of two passes. All twelve setups are on the results page. The sessions ran on a Claude plan, so the
prices are what the tokens would cost through the API, not what was paid.

- Low, medium and high effort came out within two bugs of each other for Opus and Sonnet.
- Haiku's two medium-effort passes found different bugs, and together proved 42.
- On the bug-free copies of the apps, 72 sessions filed one report.

## How it works

1. Claude Code opens an app through a small browser server. It has no other tools, sees pages as text, and gets
   the app's written rules. It isn't told whether the app has bugs.
2. It tests for up to 40 uses of the app and files reports, each quoting lines from the page.
3. The scorer repeats the recorded steps with each planted bug fixed in turn. If fixing one bug, and only that one,
   makes the quoted lines go away, the report proved that bug. No model marks the work.

The apps are Lakeside Rentals (a rental shop, 20 bugs), Fair Share (splitting costs, 15) and Shiftboard (a weekly
rota, 15). Every rule of the experiment is in [docs/requirements.md](docs/requirements.md).

## What it doesn't show

The apps are small and have clear rules. The best setups find nearly every bug, so the test can't separate them on harder
ones. With two passes each, a gap of a bug or two can be chance. Claude planted the bugs, which may favour bugs a Claude
model can see.

## Run it

Needs Node 22 or newer.

```sh
npm ci
npx playwright install chromium-headless-shell
npm test
npm run validate        # proves all 50 planted bugs
npm run score           # adds up the saved sessions
npm run site            # builds the results page into site/
```

Live runs start from a label on a pull request (see [bench.yml](.github/workflows/bench.yml)) and use a Claude plan
through `CLAUDE_CODE_OAUTH_TOKEN`, never an API key. They pause when the plan is close to a limit.

The apps, their data and their bugs are made up. Built with [Claude Code](https://claude.com/claude-code). MIT licence.
