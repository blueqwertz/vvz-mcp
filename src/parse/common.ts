import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import type { Element } from "domhandler";

export type $ = CheerioAPI;

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export function load(html: string): $ {
  return cheerio.load(html);
}

/** Collapse whitespace (incl. nbsp) into single spaces. */
export function clean(s: string | undefined | null): string {
  return (s ?? "").replace(/[ \s]+/g, " ").trim();
}

/** Read a query parameter from a VVZ href (separators are `;` or `&`). */
export function param(href: string | undefined, name: string): string | undefined {
  if (!href) return undefined;
  const m = new RegExp(`[?;&]${name}=([^;&#]*)`).exec(href);
  return m?.[1] !== undefined ? decodeURIComponent(m[1]) : undefined;
}

/** Convert an HTML fragment to readable plain text (paragraphs, line breaks, bullets). */
export function htmlToText($: $, el: cheerio.Cheerio<Element>): string {
  const c = el.clone();
  c.find("br").replaceWith("\n");
  c.find("p, div, li, tr, h1, h2, h3, h4").each((_, n) => {
    $(n).append("\n");
  });
  c.find("li").each((_, n) => {
    $(n).prepend("- ");
  });
  return c
    .text()
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** `dd.mm.yyyy` -> `yyyy-mm-dd` (undefined if not a date). */
export function isoDate(s: string): string | undefined {
  const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

/** The main content area of a VVZ page. */
export function content($: $): cheerio.Cheerio<Element> {
  return $("#content");
}

/** Throws NotFoundError if the page reports an empty result. */
export function assertFound($: $, what: string): void {
  const text = clean(content($).text());
  if (/Keine Lehrveranstaltungen gefunden|No classes found|nothing found|Keine Daten/i.test(text)) {
    throw new NotFoundError(`${what} not found`);
  }
}
