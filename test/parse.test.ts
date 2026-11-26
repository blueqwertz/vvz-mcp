import { describe, expect, it } from "vitest";
import { NotFoundError } from "../src/parse/common.js";
import { parseCourse } from "../src/parse/course.js";
import {
  parseInstituteCourses,
  parseInstitutes,
  parseInstructorIndex,
  parsePerson,
  parsePlanPoint,
  parseRoom,
  parseSearch,
  parseSemesters,
} from "../src/parse/lists.js";
import { julianDay } from "../src/dates.js";
import { fixture } from "./helpers.js";

describe("semesters", () => {
  it("lists semesters and marks the current one", () => {
    const s = parseSemesters(fixture("home"));
    expect(s.length).toBeGreaterThan(30);
    expect(s[0]).toEqual({ id: "26W", label: "WiSe 2026/27", current: true });
    expect(s.filter((x) => x.current)).toHaveLength(1);
  });
});

describe("search", () => {
  it("parses rows, criteria and total", () => {
    const r = parseSearch(fixture("search"));
    expect(r.total).toBe(22);
    expect(r.truncated).toBe(false);
    expect(r.criteria).toContain("statistik");
    expect(r.courses).toHaveLength(22);
    expect(r.courses[0]).toEqual({ number: "0120", types: ["VUE"], instructors: "RIGBY L.", title: "Statistik" });
    const multi = r.courses.find((c) => c.number === "0399");
    expect(multi?.instructors).toBe("FREY R. · HORNIK K.");
    expect(multi?.types).toEqual(["FS"]);
  });
  it("handles empty results", () => {
    const r = parseSearch(fixture("search_empty"));
    expect(r.courses).toEqual([]);
    expect(r.total).toBeUndefined();
  });
  it("flags truncated results", () => {
    const r = parseSearch(fixture("search_truncated"));
    expect(r.truncated).toBe(true);
    expect(r.courses.length).toBeGreaterThanOrEqual(250); // the VVZ really sends 251 rows when cutting
  });
});

describe("course detail", () => {
  const c = parseCourse(fixture("course_de"));
  it("parses header and key-value fields", () => {
    expect(c.number).toBe("0120");
    expect(c.types).toEqual(["VUE"]);
    expect(c.title).toBe("Statistik");
    expect(c.registration).toContain("LPIS");
    expect(c.modes).toContain("Präsenz-Modus");
    expect(c.instructors).toEqual([{ id: "72199", name: "Luna Rigby, MSc (WU)" }]);
    expect(c.semesterHours).toBe("2");
    expect(c.language).toBe("Deutsch");
    expect(c.curricula[0]?.points[0]).toEqual({ id: "6024", name: "Statistik" });
  });
  it("parses appointments with rooms and flags", () => {
    expect(c.appointments.length).toBeGreaterThan(5);
    expect(c.appointments[0]).toMatchObject({
      weekday: "Mo",
      date: "2026-10-12",
      start: "08:00",
      end: "10:30",
      room: { id: "5364", name: "TC.0.03 WIENER STÄDTISCHE" },
    });
    expect(c.appointments.find((a) => a.date === "2026-10-28")?.flag).toBe("Präsenzprüfung");
    expect(c.icalUrl).toMatch(/^https:\/\/.*ical/);
  });
  it("parses text sections", () => {
    const h = c.sections.map((s) => s.heading);
    expect(h).toContain("Inhalte der LV");
    expect(h).toContain("Lernergebnisse (Learning Outcomes)");
    const inhalt = c.sections.find((s) => s.heading === "Inhalte der LV")?.text ?? "";
    expect(inhalt).toContain("ANOVA");
    expect(inhalt).not.toMatch(/<p|&auml;/);
    expect(c.lastEdited).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/);
  });
  it("parses English pages and multiple curriculum links", () => {
    const en = parseCourse(fixture("course_en"));
    expect(en.title).toBe("Statistics");
    expect(en.language).toBeTruthy();
    expect(en.sections.map((s) => s.heading)).toContain("Contents");
    const sbwl = parseCourse(fixture("course_sbwl"));
    expect(sbwl.curricula[0]?.points.length).toBe(2);
    expect(sbwl.sections.map((s) => s.heading)).toContain("Kontakt");
  });
  it("throws NotFoundError for unknown courses", () => {
    expect(() => parseCourse(fixture("notfound"))).toThrow(NotFoundError);
  });
});

describe("institutes", () => {
  it("parses hierarchy", () => {
    const i = parseInstitutes(fixture("institutes"));
    expect(i.length).toBeGreaterThan(20);
    expect(i[0]).toMatchObject({ id: "3797", name: "Department für Management", head: "Meyer R.", level: 0 });
    expect(i[1]?.level).toBe(1);
    expect(i.some((x) => x.level === 2)).toBe(true);
  });
  it("parses an institute's courses incl. subtitle", () => {
    const r = parseInstituteCourses(fixture("institute"));
    expect(r.name).toBe("Department für Management");
    expect(r.courses.length).toBeGreaterThan(50);
    expect(r.courses[0]).toMatchObject({ number: "0025", types: ["PI"], instructors: "MÜLLER-CAMEN M." });
    expect(r.courses[0]?.subtitle).toContain("SBWL Kurs I");
  });
});

describe("instructors and persons", () => {
  it("indexes instructors", () => {
    const p = parseInstructorIndex(fixture("instructors"));
    expect(p.length).toBeGreaterThan(500);
    expect(p[0]).toEqual({ id: "72029", lastName: "Aazami", firstName: "Adel" });
    expect(p.find((x) => x.lastName === "Abou Nabout")?.firstName).toBe("Nadia");
  });
  it("parses a person page", () => {
    const p = parsePerson(fixture("person"));
    expect(p.name).toBe("Luna Rigby, MSc (WU)");
    expect(p.courses.map((c) => c.number)).toEqual(["0120", "1272"]);
  });
});

describe("curriculum point and room", () => {
  it("parses ECTS, type, curricula and courses", () => {
    const p = parsePlanPoint(fixture("plan"));
    expect(p.title).toBe("Statistik");
    expect(p.ects).toBe(4);
    expect(p.courseType).toBe("VUE");
    expect(p.curricula.some((c) => c.includes("BaWiSo (033 561)"))).toBe(true);
    expect(p.courses.length).toBeGreaterThan(3);
  });
  it("parses a room and its week", () => {
    const r = parseRoom(fixture("room"));
    expect(r.name).toBe("TC.0.03 WIENER STÄDTISCHE");
    expect(r.description).toContain("Hörsaal, 180 Plätze");
    expect(r.courses.length).toBeGreaterThan(0);
    expect(r.courses.find((c) => c.number === "0217")).toMatchObject({ instructors: "FREY R.", title: "Mathematics" });
  });
});

describe("julianDay", () => {
  it("matches the VVZ week parameter", () => {
    expect(julianDay("2026-10-12")).toBe(2461326);
    expect(julianDay("2026-11-23")).toBe(2461368);
  });
  it("rejects invalid dates", () => {
    expect(() => julianDay("2026-02-30")).toThrow();
    expect(() => julianDay("12.10.2026")).toThrow();
  });
});
