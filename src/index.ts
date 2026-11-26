#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { VvzClient } from "./client.js";
import { createServer } from "./server.js";

const client = new VvzClient({
  baseUrl: process.env.VVZ_BASE_URL,
  defaultSemester: process.env.VVZ_DEFAULT_SEMESTER,
});
const server = createServer(client);
await server.connect(new StdioServerTransport());
console.error("vvz-mcp ready (stdio)");
