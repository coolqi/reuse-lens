import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { test, expect } from "vitest";
import { resolve } from "node:path";

test("stdio: installed public API, rule discovery, local examples and behavior leads", async () => {
  const client = new Client({ name: "reuse-lens-acceptance", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          process.env.LENS_BIN ?? resolve("dist/server.js"),
          process.cwd(),
        ],
      }),
    );
    expect((await client.listTools()).tools).toHaveLength(6);
    const targetFile = "examples/modules/migration/Page.tsx";
    async function run(name: string, params: Record<string, unknown> = {}) {
      const reply = await client.callTool({
        name,
        arguments: { targetFile, ...params },
      });
      expect(reply.isError, JSON.stringify(reply.content)).not.toBeTruthy();
      return reply.structuredContent!.result as Record<string, any>;
    }
    const libs = await run("discover_libraries");
    expect(libs.rules).toContain("examples/modules/migration/AGENTS.md");
    expect(libs.libraries).toContainEqual({
      name: "antd",
      version: expect.stringMatching(/^5\./),
    });
    const select = (
      await run("search_components", { query: "Select" })
    ).candidates.find(
      (x: any) => x.name === "Select" && x.importPath === "antd",
    );
    expect(select.localUses).toBe(1);
    const api = await run("get_component_api", {
      componentId: select.componentId,
      fields: ["mode", "showSearch"],
    });
    expect(api.resolved).toBe(true);
    expect(api.props.map((x: any) => x.name)).toEqual(
      expect.arrayContaining(["mode", "showSearch"]),
    );
    expect(
      (await run("get_usage_examples", { componentId: select.componentId }))
        .examples[0].file,
    ).toBe(targetFile);
    const amount = (await run("search_components", { query: "ReplaceAmount" }))
      .candidates[0];
    expect(
      (
        await run("find_behavior_evidence", {
          componentId: amount.componentId,
          requirement: "first digit",
        })
      ).evidence.some((e: any) => e.file === "test/examples.test.ts"),
    ).toBe(true);
    expect(
      (
        await run("inspect_implementation", {
          componentId: amount.componentId,
          requirement: "replace",
        })
      ).evidence.some((e: any) => e.file.endsWith("AmountInput.tsx")),
    ).toBe(true);
    expect(
      (
        await client.callTool({
          name: "discover_libraries",
          arguments: { targetFile: "../outside.tsx" },
        })
      ).isError,
    ).toBe(true);
  } finally {
    await client.close();
  }
}, 30000);
