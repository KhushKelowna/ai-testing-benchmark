/**
 * The switches for planted bugs, shared by every app. An app asks `has("…")` wherever a bug can live, so any
 * mix of bugs can be turned on and the bug-free build is the same code with every switch off (REQ-APP-002).
 */
declare global {
  // Set by the harness before the page loads. The public page reads ?build= instead.
  var APP_BUILD: string | undefined;
  /** The switches this page load has looked at. A bug that was never asked about can't have mattered. */
  var APP_ASKED: Set<string>;
}

export type HasBug<Id extends string> = (bug: Id) => boolean;

/** Reads a build name: "planted", "clean", "planted-without:<bug>" or "only:<bug>". */
export function bugsFor<Id extends string>(ids: readonly Id[], build: string): ReadonlySet<Id> {
  const known = (name: string): Id => {
    const found = ids.find((id) => id === name);
    if (!found) throw new Error(`Unknown bug "${name}"`);
    return found;
  };
  if (build === "planted") return new Set(ids);
  if (build === "clean") return new Set();
  if (build.startsWith("planted-without:")) {
    const fixed = known(build.slice("planted-without:".length));
    return new Set(ids.filter((id) => id !== fixed));
  }
  if (build.startsWith("only:")) return new Set([known(build.slice("only:".length))]);
  throw new Error(`Unknown build "${build}"`);
}

/** The switches of the build this page was opened as. */
export function switches<Id extends string>(ids: readonly Id[]): HasBug<Id> {
  const fromAddress = new URLSearchParams(location.search).get("build") === "clean" ? "clean" : "planted";
  const on = bugsFor(ids, globalThis.APP_BUILD ?? fromAddress);
  globalThis.APP_ASKED = new Set();
  return (bug) => {
    globalThis.APP_ASKED.add(bug);
    return on.has(bug);
  };
}
