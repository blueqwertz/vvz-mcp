import { julianDay } from "./dates.js";
import { Http, type HttpOptions } from "./http.js";
import { parseCourse } from "./parse/course.js";
import {
  parseInstituteCourses,
  parseInstitutes,
  parseInstructorIndex,
  parsePerson,
  parsePlanPoint,
  parseRoom,
  parseSearch,
  parseSemesters,
} from "./parse/lists.js";

export type Lang = "de" | "en";

export interface SearchInput {
  title?: string;
  instructor?: string;
  number?: string;
  join?: "AND" | "OR";
}

export interface ClientOptions extends HttpOptions {
  defaultSemester?: string;
}

const SEMESTER_RE = /^\d{2}[WS]$/;

export class VvzClient {
  private readonly http: Http;
  private defaultSemester: string | undefined;

  constructor(o: ClientOptions = {}) {
    this.http = new Http(o);
    this.defaultSemester = o.defaultSemester;
  }

  private async page(
    c: string,
    semester: string | undefined,
    lang: Lang,
    extra: Record<string, string | number | undefined> = {},
  ): Promise<string> {
    const S = await this.semester(semester);
    return this.http.get({ C: c, S, LANG: lang.toUpperCase(), ...extra });
  }

  /** Resolve a semester id; defaults to the catalogue's current semester. */
  async semester(s?: string): Promise<string> {
    if (s) {
      if (!SEMESTER_RE.test(s)) throw new Error(`Invalid semester "${s}", expected e.g. 26W or 26S`);
      return s.toUpperCase();
    }
    if (!this.defaultSemester) {
      const list = parseSemesters(await this.http.get({ LANG: "DE" }));
      const cur = list.find((x) => x.current) ?? list[0];
      if (!cur) throw new Error("Could not determine the current semester from the VVZ");
      this.defaultSemester = cur.id;
    }
    return this.defaultSemester;
  }

  async semesters() {
    return parseSemesters(await this.http.get({ LANG: "DE" }));
  }

  async search(q: SearchInput, semester?: string, lang: Lang = "de") {
    if (!q.title && !q.instructor && !q.number) throw new Error("Provide at least one of title, instructor, number");
    const html = await this.page("S", semester, lang, {
      T: q.title,
      L: q.instructor,
      I: q.number,
      JOIN: q.join ?? "AND",
    });
    return { semester: await this.semester(semester), ...parseSearch(html) };
  }

  async course(number: string, semester?: string, lang: Lang = "de") {
    if (!/^[\w.-]{1,12}$/.test(number)) throw new Error(`Invalid course number "${number}"`);
    const html = await this.page("L", semester, lang, { I: number });
    return { semester: await this.semester(semester), ...parseCourse(html) };
  }

  async institutes(semester?: string, lang: Lang = "de") {
    return parseInstitutes(await this.page("V", semester, lang, { L4: "A" }));
  }

  async instituteCourses(id: string, semester?: string, lang: Lang = "de") {
    if (!/^\d+$/.test(id)) throw new Error(`Invalid institute id "${id}"`);
    return parseInstituteCourses(await this.page("N", semester, lang, { N: id }));
  }

  async instructors(semester?: string) {
    return parseInstructorIndex(await this.page("I", semester, "de"));
  }

  async instructor(id: string, semester?: string, lang: Lang = "de") {
    if (!/^\d+$/.test(id)) throw new Error(`Invalid person id "${id}"`);
    return parsePerson(await this.page("P", semester, lang, { N: id }));
  }

  async room(id: string, semester?: string, date?: string, lang: Lang = "de") {
    if (!/^\d+$/.test(id)) throw new Error(`Invalid room id "${id}"`);
    return parseRoom(await this.page("R", semester, lang, { N: id, W: date ? julianDay(date) : undefined }));
  }

  async curriculumPoint(id: string, semester?: string, lang: Lang = "de") {
    if (!/^\d+$/.test(id)) throw new Error(`Invalid curriculum point id "${id}"`);
    return parsePlanPoint(await this.page("U", semester, lang, { P: id }));
  }
}
