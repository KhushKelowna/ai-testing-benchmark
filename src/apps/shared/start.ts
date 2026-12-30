/**
 * Runs a small app in the browser: one state, pages as strings, and named actions and forms. Every change
 * redraws the page. An action or form may return a route to go to.
 */
type Data = Readonly<Record<string, string>>;
type Handler<S> = (state: S, data: Data) => string | undefined;

export interface AppParts<S> {
  state: S;
  /** What survives a reload, written after every change. */
  keep: (state: S) => void;
  nav: (state: S, route: string) => [href: string, label: string][];
  page: (state: S, route: string) => string;
  /** Clears what belongs to one page only. Runs when another page is opened. */
  leave: (state: S) => void;
  /** Buttons with data-action. */
  actions: Record<string, Handler<S>>;
  /** Fields with data-change, as soon as they change. The new value is `value`; a form's fields come along. */
  changes: Record<string, Handler<S>>;
  /** Forms with data-form, given their fields by name. */
  forms: Record<string, Handler<S>>;
}

const dataOf = (el: HTMLElement): Record<string, string> => Object.fromEntries(Object.entries(el.dataset).map(([k, v]) => [k, v ?? ""]));
const fieldsOf = (form: HTMLFormElement | null): Record<string, string> =>
  form ? Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === "string" ? v : ""])) : {};

export function startApp<S>(app: AppParts<S>): void {
  const { state } = app;
  const route = () => location.hash || "#/";
  const part = (name: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(name);
    if (!found) throw new Error(`Missing ${name}`);
    return found;
  };

  const draw = () => {
    app.keep(state);
    const focused = document.activeElement?.id;
    part("nav").innerHTML = app.nav(state, route()).map(([href, label]) => `<a href="${href}"${href === route() ? ' aria-current="page"' : ""}>${label}</a>`).join("");
    const main = part("main");
    main.innerHTML = "";
    main.innerHTML = app.page(state, route());
    if (focused) document.getElementById(focused)?.focus();
  };
  const run = (handler: Handler<S> | undefined, data: Data) => {
    const goTo = handler?.(state, data);
    app.keep(state);
    if (goTo === undefined || goTo === route()) draw();
    else location.hash = goTo;
  };

  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-action]");
    if (button) run(app.actions[button.dataset["action"] ?? ""], dataOf(button));
  });
  document.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    const name = input.dataset["change"];
    if (name) run(app.changes[name], { ...fieldsOf(input.form), ...dataOf(input), value: input.value });
  });
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    run(app.forms[form.dataset["form"] ?? ""], { ...dataOf(form), ...fieldsOf(form) });
  });
  window.addEventListener("hashchange", () => {
    app.leave(state);
    window.scrollTo(0, 0);
    draw();
  });
  draw();
}

/** Reads what an app kept, or starts afresh when there is nothing or it can't be read. */
export function loadKept<K extends object>(key: string, fresh: K): K {
  try {
    // Only this app writes the key.
    return { ...fresh, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<K>) };
  } catch {
    return fresh;
  }
}
