import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";
import { VvzClient } from "../src/client.js";
import { createServer } from "../src/server.js";
import { fixtureFetch } from "./helpers.js";

let client: Client;
const calls: string[] = [];

async function call(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  const text = r.content[0]!.text;
  return { isError: !!r.isError, text, json: r.isError ? undefined : JSON.parse(text) };
}

beforeAll(async () => {
  const server = createServer(new VvzClient({ fetch: fixtureFetch(calls), minIntervalMs: 0 }));
  const [a, b] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
});

describe("MCP server", () => {
  it("exposes all tools as read-only", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "vvz_get_course",
      "vvz_get_curriculum_point",
      "vvz_get_instructor",
      "vvz_get_room",
      "vvz_list_institute_courses",
      "vvz_list_institutes",
      "vvz_list_instructors",
      "vvz_list_semesters",
      "vvz_search_courses",
    ]);
    for (const t of tools) expect(t.annotations?.readOnlyHint).toBe(true);
  });
  it("searches with pagination and resolves the default semester", async () => {
    const r = await call("vvz_search_courses", { title: "statistik", limit: 5 });
    expect(r.json.semester).toBe("26W");
    expect(r.json.total).toBe(5 + 17);
    expect(r.json.returned).toBe(5);
    expect(r.json.items).toHaveLength(5);
    const second = await call("vvz_search_courses", { title: "statistik", limit: 5, offset: 20 });
    expect(second.json.items).toHaveLength(2);
  });
  it("requires a search criterion", async () => {
    const r = await call("vvz_search_courses", {});
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/at least one/);
  });
  it("returns course details", async () => {
    const r = await call("vvz_get_course", { number: "0120", semester: "26W" });
    expect(r.json.title).toBe("Statistik");
    expect(r.json.appointments.length).toBeGreaterThan(0);
  });
  it("reports unknown courses as errors with a hint", async () => {
    const r = await call("vvz_get_course", { number: "9999999" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/not found/i);
  });
  it("rejects malformed input before hitting the network", async () => {
    const before = calls.length;
    const r = await call("vvz_get_course", { number: "../etc", semester: "26W" });
    expect(r.isError).toBe(true);
    expect(calls.length).toBe(before);
    const bad = await client.callTool({ name: "vvz_list_instructors", arguments: { semester: "nope" } });
    expect(bad.isError).toBe(true);
  });
  it("filters institutes and instructors diacritics-insensitively", async () => {
    const i = await call("vvz_list_institutes", { query: "personalmanagement" });
    expect(i.json.map((x: { name: string }) => x.name)).toContain("Institut für Personalmanagement");
    const p = await call("vvz_list_instructors", { query: "ABOU nabout" });
    expect(p.json.items).toHaveLength(1);
    const q = await call("vvz_list_instructors", { query: "Nadia Abou" });
    expect(q.json.items).toHaveLength(1);
  });
  it("serves institute, instructor, curriculum point, room and semesters", async () => {
    expect((await call("vvz_list_institute_courses", { institute_id: "3797", limit: 3 })).json.items).toHaveLength(3);
    expect((await call("vvz_get_instructor", { person_id: "72199" })).json.courses).toHaveLength(2);
    expect((await call("vvz_get_curriculum_point", { curriculum_id: "6024" })).json.ects).toBe(4);
    const room = await call("vvz_get_room", { room_id: "5364", date: "2026-11-23" });
    expect(room.json.name).toContain("TC.0.03");
    expect(calls.at(-1)).toContain("W=2461368");
    expect((await call("vvz_list_semesters")).json[0].id).toBe("26W");
  });
});
