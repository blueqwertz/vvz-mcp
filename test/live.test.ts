// Opt-in checks against the real vvz.wu.ac.at (npm run test:live). They detect markup drift.
import { describe, expect, it } from "vitest";
import { VvzClient } from "../src/client.js";

describe.skipIf(!process.env.VVZ_LIVE)("live VVZ", () => {
  const c = new VvzClient();
  it("lists semesters and finds statistics courses", async () => {
    const sems = await c.semesters();
    expect(sems.some((s) => s.current)).toBe(true);
    const r = await c.search({ title: "statistik" });
    expect(r.courses.length).toBeGreaterThan(0);
  });
  it("loads details for the first hit", async () => {
    const r = await c.search({ title: "statistik" });
    const d = await c.course(r.courses[0]!.number);
    expect(d.title).toBeTruthy();
    expect(d.appointments.length + d.sections.length).toBeGreaterThan(0);
  });
  it("loads institutes, instructors and a curriculum point", async () => {
    const inst = await c.institutes();
    expect(inst.length).toBeGreaterThan(10);
    expect((await c.instructors()).length).toBeGreaterThan(100);
    expect((await c.instituteCourses(inst[0]!.id)).courses.length).toBeGreaterThan(0);
  });
});
