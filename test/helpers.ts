import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Fetcher } from "../src/http.js";

export const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}.html`, import.meta.url)), "utf8");

const BY_C: Record<string, string> = {
  S: "search",
  L: "course_de",
  V: "institutes",
  N: "institute",
  I: "instructors",
  P: "person",
  U: "plan",
  R: "room",
};

/** Fake fetch serving fixtures by catalogue command (C param). Records requested URLs. */
export function fixtureFetch(calls: string[] = []): Fetcher {
  return async (url) => {
    calls.push(url);
    const p = new URL(url).searchParams;
    const c = p.get("C");
    let name = c ? BY_C[c] : "home";
    if (c === "L" && p.get("LANG") === "EN") name = "course_en";
    if (c === "L" && p.get("I") === "0025") name = "course_sbwl";
    if (c === "L" && p.get("I") === "9999999") name = "notfound";
    if (c === "S" && p.get("T") === "zzzzqq") name = "search_empty";
    if (c === "S" && p.get("T") === "a*") name = "search_truncated";
    if (!name) return new Response("unknown", { status: 404 });
    return new Response(fixture(name), { status: 200 });
  };
}
