import { test, expect } from "vitest";
import { Lens } from "../src/lens.js";
const lens = new Lens(process.cwd());
const targetFile = "examples/modules/orders/Page.tsx";
test("rejects traversal", () =>
  expect(() =>
    lens.run("discover_libraries", { targetFile: "../outside.tsx" }),
  ).toThrow());
test("discovers candidate without a manual catalog", () => {
  const result = lens.run("search_components", {
    targetFile,
    query: "EntityPicker",
  });
  expect(JSON.stringify(result)).toContain("EntityPicker");
});

test("distinct amount options and full test cases are available in the first response", () => {
  const hits = lens.run("search_components", {
    targetFile,
    query: "amount",
  }) as any;
  expect(hits.candidates.map((x: any) => x.name)).toEqual(
    expect.arrayContaining(["ReplaceAmount", "AppendAmount"]),
  );
  const chosen = hits.candidates.find((x: any) => x.name === "ReplaceAmount");
  const result = lens.run("find_behavior_evidence", {
    targetFile,
    componentId: chosen.componentId,
    requirement: "first digit",
  }) as any;
  expect(result.evidence[0].snippet).toContain('[ReplaceAmount, "5", "55"]');
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
test("workspace boundary, optional source directory and stale candidates", () => {
  const sandbox = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "reuse-")),
  );
  try {
    const app = path.join(sandbox, "app"),
      external = path.join(sandbox, "ui");
    fs.mkdirSync(app);
    fs.mkdirSync(external);
    fs.writeFileSync(path.join(app, "Page.tsx"), "export const Page=()=>null");
    fs.symlinkSync(external, path.join(app, "linked"));
    const filename = path.join(external, "Control.tsx");
    fs.writeFileSync(
      filename,
      "export function Control(props:{oldKey:string}){return null}",
    );
    const args = { targetFile: "Page.tsx", query: "Control" };
    expect(new Lens(app).run("search_components", args).total).toBe(0);
    const session = new Lens(app, [external]);
    const id = (session.run("search_components", args) as any).candidates[0]
      .componentId;
    const api = () =>
      session.run("get_component_api", { ...args, componentId: id });
    expect(api().resolved).toBe(true);
    fs.writeFileSync(
      filename,
      "export function Control(props:{newField:boolean}){return null}",
    );
    expect(api).toThrow("unknown_or_stale_candidate");
    expect(() =>
      session.run("discover_libraries", { targetFile: "../ui/Control.tsx" }),
    ).toThrow("access_denied");
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});

test("an app project reference resolves subpath exports and counts repeated JSX uses", () => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "lens-project-")),
  );
  try {
    const write = (file: string, content: string) => {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), content);
    };
    write(
      "tsconfig.json",
      JSON.stringify({
        files: [],
        references: [{ path: "./tsconfig.app.json" }],
      }),
    );
    write(
      "tsconfig.app.json",
      JSON.stringify({
        compilerOptions: {
          module: "ESNext",
          moduleResolution: "Bundler",
          jsx: "preserve",
        },
        include: ["src"],
      }),
    );
    write(
      "node_modules/sample-ui/package.json",
      JSON.stringify({
        name: "sample-ui",
        version: "2.0.0",
        exports: { "./controls": { types: "./types.d.ts" } },
      }),
    );
    write(
      "node_modules/sample-ui/types.d.ts",
      "export declare function SearchInputModal(props: {query: string}): null",
    );
    write(
      "src/Page.tsx",
      'import {SearchInputModal, Input, Modal} from "sample-ui/controls";\nexport const Page=()=> <> <Input/><Modal/>\n<SearchInputModal query="first"/>\n<SearchInputModal query="second"/></>',
    );
    const session = new Lens(root);
    const targetFile = "src/Page.tsx";
    const first = (
      session.run("search_components", {
        targetFile,
        query: "SearchInputModal",
      }) as any
    ).candidates[0];
    expect(first).toMatchObject({ name: "SearchInputModal", localUses: 2 });
    const args = { targetFile, componentId: first.componentId };
    expect(session.run("get_component_api", args)).toMatchObject({
      resolved: true,
      version: "2.0.0",
      props: [{ name: "query" }],
    });
    expect(session.run("get_usage_examples", args).examples).toMatchObject([
      { line: 3 },
      { line: 4 },
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
