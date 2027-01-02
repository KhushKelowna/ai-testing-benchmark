/** Bundles one of the apps into a single HTML file. */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { AppInfo } from "../apps/index.ts";

const at = (name: string) => fileURLToPath(new URL(`../apps/${name}`, import.meta.url));

export async function buildApp(app: AppInfo): Promise<string> {
  const bundle = await build({ entryPoints: [at(`${app.id}/main.ts`)], bundle: true, write: false, format: "esm", target: "es2022", charset: "utf8" });
  const script = (bundle.outputFiles[0]?.text ?? "").replace(/<\/script/g, "<\\/script");
  const [html, style] = await Promise.all([readFile(at("shared/index.html"), "utf8"), readFile(at("shared/style.css"), "utf8")]);
  return html.replaceAll("/*NAME*/", app.name).replace("/*ID*/", app.id).replace("/*STYLE*/", () => style).replace("/*SCRIPT*/", () => script);
}
