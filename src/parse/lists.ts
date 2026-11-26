import { type $, assertFound, clean, content, htmlToText, load, param } from "./common.js";

export interface Semester {
  id: string;
  label: string;
  current: boolean;
}

export interface CourseRow {
  number: string;
  types: string[];
  instructors: string;
  title: string;
  subtitle?: string;
}

export interface CourseList {
  criteria?: string;
  total?: number;
  truncated: boolean;
  courses: CourseRow[];
}

export interface Institute {
  id: string;
  name: string;
  head: string;
  level: number;
}

export interface Person {
  id: string;
  lastName: string;
  firstName: string;
}

export function parseSemesters(html: string): Semester[] {
  const $ = load(html);
  const out: Semester[] = [];
  $('select[name="S"] option').each((_, o) => {
    const id = $(o).attr("value")?.trim();
    if (id) out.push({ id, label: clean($(o).text()), current: $(o).attr("selected") !== undefined });
  });
  return out;
}

/** Course rows as they appear in search results, institute pages, person pages and plan pages. */
export function parseCourseRows($: $): CourseRow[] {
  const rows: CourseRow[] = [];
  content($)
    .find("table.tab tr")
    .each((_, tr) => {
      const tds = $(tr).children("td");
      const link = tds.last().find('a[href*="C=L"]').first();
      if (tds.length < 4 || link.length === 0) return;
      const number = clean(tds.eq(0).text());
      const types = [tds.eq(1).text(), tds.eq(2).text()].map(clean).filter(Boolean);
      const a = link.clone();
      const instructors = clean(a.find("b").first().text()).replace(/:$/, "");
      a.find("b").first().remove();
      const lines = htmlToText($, a)
        .split("\n")
        .map(clean)
        .filter(Boolean);
      const row: CourseRow = { number, types, instructors, title: lines[0] ?? "" };
      if (lines.length > 1) row.subtitle = lines.slice(1).join(" / ");
      rows.push(row);
    });
  return rows;
}

export function parseSearch(html: string): CourseList {
  const $ = load(html);
  const text = clean(content($).text());
  const criteria = /(?:Suchkriterien|Search criteria):\s*(.*?)\s*(?:Suchergebnis|Search result|Keine|No classes)/.exec(text)?.[1];
  const total = /(?:Suchergebnis|Search result):\s*(\d+)/.exec(text)?.[1];
  const truncated = /gek[üu]rzt|truncated|limited to/i.test(text);
  const courses = parseCourseRows($);
  const list: CourseList = { truncated, courses };
  if (criteria) list.criteria = criteria;
  if (total) list.total = Number(total);
  return list;
}

export function parseInstitutes(html: string): Institute[] {
  const $ = load(html);
  const out: Institute[] = [];
  content($)
    .find("table.tab tr")
    .each((_, tr) => {
      const tds = $(tr).children("td");
      const a = tds.eq(0).find('a[href*="C=N"]').first();
      const id = param(a.attr("href"), "N");
      if (!id) return;
      const pad = /padding-left:\s*(\d+)em/.exec(tds.eq(0).attr("style") ?? "")?.[1];
      out.push({ id, name: clean(a.text()), head: clean(tds.eq(1).text()), level: pad ? Number(pad) / 2 : 0 });
    });
  return out;
}

export function parseInstituteCourses(html: string): { name: string; courses: CourseRow[] } {
  const $ = load(html);
  assertFound($, "Institute");
  const name = clean(content($).find("span b").first().text());
  if (!name) throw new Error("institute page has unexpected structure");
  return { name, courses: parseCourseRows($) };
}

export function parseInstructorIndex(html: string): Person[] {
  const $ = load(html);
  const out: Person[] = [];
  content($)
    .find('a[href*="C=P"]')
    .each((_, a) => {
      const id = param($(a).attr("href"), "N");
      const lastName = clean($(a).find("b").first().text());
      if (!id || !lastName) return;
      const firstName = clean($(a).clone().find("b").remove().end().text());
      out.push({ id, lastName, firstName });
    });
  return out;
}

export function parsePerson(html: string): { name: string; courses: CourseRow[] } {
  const $ = load(html);
  const name = clean(content($).find("span b").first().parent().text());
  if (!name) throw new Error("person page has unexpected structure");
  return { name, courses: parseCourseRows($) };
}

export interface CurriculumPoint {
  title: string;
  ects?: number;
  courseType?: string;
  curricula: string[];
  courses: CourseRow[];
}

export function parsePlanPoint(html: string): CurriculumPoint {
  const $ = load(html);
  const span = content($).find('span[style*="Arial"]').first();
  const title = clean(span.find("b").first().text());
  if (!title) throw new Error("curriculum page has unexpected structure");
  const text = htmlToText($, span);
  const ects = /(\d+(?:[.,]\d+)?)\s*ECTS/.exec(text)?.[1];
  const courseType = /(?:LV-Typ|Type|Class type):\s*(\S+)/.exec(text)?.[1];
  const curricula: string[] = [];
  span.find("div").each((_, d) => {
    curricula.push(htmlToText($, $(d)).replace(/\n/g, " ").replace(/\s+/g, " ").trim());
  });
  const out: CurriculumPoint = { title, curricula, courses: parseCourseRows($) };
  if (ects) out.ects = Number(ects.replace(",", "."));
  if (courseType) out.courseType = courseType;
  return out;
}

export interface Room {
  name: string;
  description: string;
  courses: { number: string; instructors: string; title: string }[];
}

export function parseRoom(html: string): Room {
  const $ = load(html);
  const span = content($).find('span[style*="Arial"]').first();
  const name = clean(span.find("b").first().text());
  if (!name) throw new Error("room page has unexpected structure");
  const description = htmlToText($, span)
    .replace(name, "")
    .replace(/\(\s*Lageplan\s*\)|\(\s*Map\s*\)/g, "")
    .replace(/\s*\n\s*/g, " ")
    .trim();
  const seen = new Set<string>();
  const courses: Room["courses"] = [];
  content($)
    .find('a[href*="C=L"][title]')
    .each((_, a) => {
      const number = clean($(a).text());
      if (!number || seen.has(number)) return;
      seen.add(number);
      const title = clean($(a).attr("title"));
      const i = title.indexOf(": ");
      courses.push(
        i >= 0
          ? { number, instructors: title.slice(0, i), title: title.slice(i + 2) }
          : { number, instructors: "", title },
      );
    });
  return { name, description, courses };
}
