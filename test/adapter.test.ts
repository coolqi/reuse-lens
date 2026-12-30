import { afterAll, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInspector } from "../src/adapter.js";

const root = realpathSync(mkdtempSync(join(tmpdir(), "lens-inspect-")));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const project = join(root, "app");
const allowed = (p: string) => p === project || p.startsWith(project + "/");
function save(name: string, contents: string) {
  const path = join(project, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
  return path;
}

it("resolves paths, renamed exports, memo and generic signatures without exposing private components", () => {
  const target = save("src/index.tsx", "");
  save(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        module: "ESNext",
        moduleResolution: "Bundler",
        paths: { "@/*": ["./src/*"] },
      },
    }),
  );
  save(
    "src/ui/index.ts",
    'export { default as Picker, Wrapped } from "./picker"',
  );
  const src = save(
    "src/ui/picker.tsx",
    `
  declare function memo<P>(component:(props:P)=>null):(props:P)=>null
  const Hidden = () => null
  export const Wrapped = memo((props:{color?:'red'|'green'})=>null)
  export default function Field<T>(props:{ items:T[]; multiple?:boolean }){ return null }
  `,
  );
  const inspector = createInspector(target, allowed);
  expect(inspector.list("@/ui").sort()).toEqual(["Picker", "Wrapped"]);
  expect(inspector.inspect("@/ui", "Picker")).toMatchObject({
    resolved: true,
    source: src,
    props: expect.arrayContaining([
      { name: "items", type: "T[]", required: true },
    ]),
  });
  expect(inspector.inspect("./ui", "Wrapped").props[0]).toMatchObject({
    name: "color",
    required: false,
  });
  expect(inspector.inspect("@/ui", "Hidden").resolved).toBe(false);
});

it("checks package exports without a tsconfig, reads version, rejects type-only and private imports", () => {
  const target = save("../plain/app.tsx", "");
  const pkg = "../plain/node_modules/@sample/ui/";
  save(
    pkg + "package.json",
    JSON.stringify({
      name: "@sample/ui",
      version: "1.2.3",
      exports: { ".": { types: "./index.d.ts", import: "./index.js" } },
    }),
  );
  save(
    pkg + "index.d.ts",
    "export declare function Box(p:{value:string}):null; export interface NonUI {}; export type { Box as TypeOnly }",
  );
  save(pkg + "private.d.ts", "export declare function Hidden(p:{}):null");
  const inspector = createInspector(target, (p) => p.startsWith(root));
  expect(inspector.list("@sample/ui")).toEqual(["Box"]);
  expect(inspector.inspect("@sample/ui", "Box")).toMatchObject({
    version: "1.2.3",
    resolved: true,
  });
  expect(inspector.inspect("@sample/ui", "TypeOnly").resolved).toBe(false);
  expect(inspector.inspect("@sample/ui/private", "Hidden").resolved).toBe(
    false,
  );
});

it("does not follow symlinks outside project", () => {
  const file = save("../secret.ts", "export const Secret = ()=>null");
  symlinkSync(file, join(project, "escape.ts"));
  const inspector = createInspector(save("start.tsx", ""), allowed);
  expect(inspector.list("./escape")).toEqual([]);
});
