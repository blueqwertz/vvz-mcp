import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { VvzClient } from "./client.js";
import { NotFoundError } from "./parse/common.js";

const semester = z
  .string()
  .regex(/^\d{2}[WwSs]$/)
  .optional()
  .describe('Semester id such as "26W" (WiSe 2026/27) or "26S" (SoSe 2026). Defaults to the current semester.');
const lang = z.enum(["de", "en"]).default("de").describe("Language of labels and (where available) content.");
const limit = (n: number) => z.number().int().min(1).max(500).default(n).describe("Maximum number of items to return.");
const offset = z.number().int().min(0).default(0).describe("Number of items to skip (pagination).");

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  const hint = e instanceof NotFoundError ? " Check the id/number and semester." : "";
  return { isError: true, content: [{ type: "text" as const, text: `${msg}${hint}` }] };
}

function page<T>(items: T[], off: number, lim: number) {
  return { total: items.length, offset: off, returned: Math.min(lim, Math.max(0, items.length - off)), items: items.slice(off, off + lim) };
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function createServer(client: VvzClient = new VvzClient()): McpServer {
  const server = new McpServer({ name: "vvz-mcp", version: "0.1.0" });
  const ro = { readOnlyHint: true, idempotentHint: true, openWorldHint: true } as const;

  const tool = <S extends z.ZodRawShape>(
    name: string,
    title: string,
    description: string,
    shape: S,
    run: (a: z.infer<z.ZodObject<S>>) => Promise<unknown>,
  ) =>
    server.registerTool(name, { title, description, inputSchema: shape, annotations: { title, ...ro } }, (async (a: z.infer<z.ZodObject<S>>) => {
      try {
        return ok(await run(a));
      } catch (e) {
        return fail(e);
      }
    }) as never);

  tool("vvz_list_semesters", "List semesters", "List all semesters available in the WU course catalogue (VVZ) and mark the current one.", {}, () => client.semesters());

  tool(
    "vvz_search_courses",
    "Search courses",
    'Search courses (Lehrveranstaltungen) by title, instructor surname and/or course number. Supports * and ? wildcards and and/or/not inside a field, e.g. "(spanisch or espanol) and seminar and not proseminar". The VVZ returns at most 250 results (truncated=true if cut).',
    {
      title: z.string().optional().describe("Part of the course title."),
      instructor: z.string().optional().describe('Instructor surname, optionally with first name, e.g. "Hornik" or "Maier Gunther".'),
      number: z.string().optional().describe("Course number (LV-Nummer), e.g. 0120."),
      join: z.enum(["AND", "OR"]).default("AND").describe("How to combine the filled fields."),
      semester,
      lang,
      limit: limit(50),
      offset,
    },
    async (a) => {
      const r = await client.search({ title: a.title, instructor: a.instructor, number: a.number, join: a.join }, a.semester, a.lang);
      const { courses, ...meta } = r;
      return { ...meta, ...page(courses, a.offset, a.limit) };
    },
  );

  tool(
    "vvz_get_course",
    "Get course details",
    "Get the full details of one course: type, instructors, curriculum points, semester hours, language, all dated appointments with rooms, registration info, contents, learning outcomes, assessment, prerequisites, contact. Use vvz_search_courses first to find the course number.",
    { number: z.string().describe("Course number (LV-Nummer), e.g. 0120."), semester, lang },
    (a) => client.course(a.number, a.semester, a.lang),
  );

  tool(
    "vvz_list_institutes",
    "List institutes",
    "List all departments, institutes and units that offer courses, with their id, head and nesting level. Use the id with vvz_list_institute_courses.",
    {
      query: z.string().optional().describe("Case/diacritics-insensitive substring filter on the name."),
      semester,
      lang,
    },
    async (a) => {
      const all = await client.institutes(a.semester, a.lang);
      const q = a.query ? norm(a.query) : "";
      return all.filter((i) => !q || norm(i.name).includes(q));
    },
  );

  tool(
    "vvz_list_institute_courses",
    "List courses of an institute",
    "List all courses offered by one institute/department in a semester.",
    { institute_id: z.string().describe("Institute id from vvz_list_institutes."), semester, lang, limit: limit(100), offset },
    async (a) => {
      const r = await client.instituteCourses(a.institute_id, a.semester, a.lang);
      return { institute: r.name, ...page(r.courses, a.offset, a.limit) };
    },
  );

  tool(
    "vvz_list_instructors",
    "List instructors",
    "List instructors (Vortragende) of a semester with their person id. Filter by name to keep the result small; use the id with vvz_get_instructor.",
    {
      query: z.string().optional().describe("Case/diacritics-insensitive substring of first or last name."),
      semester,
      limit: limit(50),
      offset,
    },
    async (a) => {
      const all = await client.instructors(a.semester);
      const q = a.query ? norm(a.query) : "";
      const hit = all.filter((p) => !q || norm(`${p.lastName} ${p.firstName}`).includes(q) || norm(`${p.firstName} ${p.lastName}`).includes(q));
      return page(hit, a.offset, a.limit);
    },
  );

  tool(
    "vvz_get_instructor",
    "Get instructor and their courses",
    "Get an instructor's name and all courses they teach in a semester.",
    { person_id: z.string().describe("Person id from vvz_list_instructors or a course's instructors."), semester, lang },
    (a) => client.instructor(a.person_id, a.semester, a.lang),
  );

  tool(
    "vvz_get_curriculum_point",
    "Get curriculum point",
    "Get a curriculum point (Planpunkt): ECTS, course type, which study programmes it belongs to, and all courses in the semester that fulfil it. Ids appear in vvz_get_course under curricula.",
    { curriculum_id: z.string().describe("Planpunkt id."), semester, lang, limit: limit(100), offset },
    async (a) => {
      const { courses, ...rest } = await client.curriculumPoint(a.curriculum_id, a.semester, a.lang);
      return { ...rest, courses: page(courses, a.offset, a.limit) };
    },
  );

  tool(
    "vvz_get_room",
    "Get room and weekly occupancy",
    "Get a room's description (type, capacity, building) and the courses scheduled there in one week. Room ids appear in vvz_get_course appointments.",
    {
      room_id: z.string().describe("Room id."),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Any date (YYYY-MM-DD) inside the desired week; defaults to the current week."),
      semester,
      lang,
    },
    (a) => client.room(a.room_id, a.semester, a.date, a.lang),
  );

  return server;
}
