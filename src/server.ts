#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Lens } from "./lens.js";
import { fileURLToPath } from "node:url";
import path from "node:path";
const server = new McpServer({ name: "reuse-lens", version: "0.1.0" });
const roots = process.argv.slice(2).map((x) => path.resolve(x));
let lens: Lens | undefined;
const base = {
  targetFile: z
    .string()
    .min(1)
    .max(512)
    .describe("Existing file path relative to the configured workspace"),
};
const limit = z.number().int().min(1).max(10).optional();
const offset = z.number().int().nonnegative().optional();
const term = z.string().min(1).max(200);
const library = z
  .string()
  .max(160)
  .optional()
  .describe(
    "Optional exact declared dependency. Repeat on every call when set.",
  );
const candidate = { ...base, componentId: term, library };
const tools = [
  [
    "discover_libraries",
    "Find dependency versions, local entries and applicable rule files.",
    base,
  ],
  [
    "search_components",
    "Find candidates. Supply short English synonyms for domain terms. Hits are not proof of availability.",
    {
      ...base,
      query: term,
      terms: z.array(term).max(10).optional(),
      limit,
      offset,
      library,
    },
  ],
  [
    "get_component_api",
    "Check selected import from this file. Pass fields to narrow large prop sets.",
    { ...candidate, fields: z.array(term).max(40).optional(), offset },
  ],
  [
    "get_usage_examples",
    "Show JSX call sites, prioritizing the target module.",
    { ...candidate, limit },
  ],
  [
    "find_behavior_evidence",
    "Find relevant tests, stories and docs; verify context before relying on excerpts.",
    { ...candidate, requirement: term, limit },
  ],
  [
    "inspect_implementation",
    "Locate relevant source lines for unresolved behavior. Use handler or state keywords.",
    { ...candidate, requirement: term, limit },
  ],
] as const;
for (const [name, description, inputSchema] of tools) {
  server.registerTool(
    name,
    {
      description,
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
      outputSchema: { result: z.record(z.unknown()) },
    },
    async (args: Parameters<Lens["run"]>[1]) => {
      try {
        if (!roots.length) {
          if (!server.server.getClientCapabilities()?.roots)
            throw Error("scope_required");
          const { roots: clientRoots } = await server.server.listRoots();
          if (clientRoots.length !== 1) throw Error("scope_required");
          const dir = fileURLToPath(clientRoots[0].uri);
          if (lens?.root !== dir) lens = new Lens(dir);
        } else if (!lens) lens = new Lens(roots[0], roots.slice(1));
        const result = lens!.run(name, args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
          structuredContent: { result },
        };
      } catch (e) {
        const message =
          e instanceof Error && /^[a-z_]+$/.test(e.message)
            ? e.message
            : "query_failed";
        return {
          isError: true,
          content: [{ type: "text" as const, text: message }],
        };
      }
    },
  );
}
await server.connect(new StdioServerTransport());
