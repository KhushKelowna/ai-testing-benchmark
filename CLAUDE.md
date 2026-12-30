# ai-testing-benchmark

Compares Claude models and effort levels on finding planted bugs. Read `docs/requirements.md` first; tests carry its ids.

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run validate`, `npm run score -- --check` before a PR.
- CI never calls a model. Live runs start from a label such as `bench-live-1` (repeats up to 1) on a PR and use Claude Code on a Claude plan, never an API key.
- Files in `sessions/` are records. Never edit or delete one, whatever it shows. If the judge or an app changes, every saved
  session is judged again (`npm run score -- --rejudge`) and the differences are explained in the PR.
- Changing the brief, the tools or an app after results exist makes them incomparable: raise `BRIEF` and run again.
- A new planted bug needs a rule it breaks, a difficulty set before any run, and a scripted proof in `answer-key/`.
- Pure logic goes in `src/lib/` with tests. Scripts stay thin. No `any`; outside input goes through zod.
- All data is made up. No real names, companies or keys.
