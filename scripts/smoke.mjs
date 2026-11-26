// End-to-end smoke test: spawn the built server over stdio and call tools against the live VVZ.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({ command: "node", args: ["dist/index.js"] });
const client = new Client({ name: "smoke", version: "0" });
await client.connect(transport);

const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
  return JSON.parse(r.content[0].text);
};

const { tools } = await client.listTools();
console.log(`tools: ${tools.length}`);
const search = await call("vvz_search_courses", { title: "statistik", limit: 3 });
console.log(`search: ${search.total} hits in ${search.semester}`);
const course = await call("vvz_get_course", { number: search.items[0].number });
console.log(`course ${course.number}: ${course.title} (${course.appointments.length} appointments)`);
const inst = await call("vvz_list_institutes", { query: "management" });
console.log(`institutes matching "management": ${inst.map((i) => i.name).join(", ")}`);
await client.close();
console.log("SMOKE OK");
