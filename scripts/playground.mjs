import { build } from "esbuild";
import { mkdirSync, readFileSync, copyFileSync } from "node:fs";
import { Lens } from "../dist/lens.js";

const lens = new Lens(process.cwd());
const targetFile = "examples/modules/orders/Page.tsx";
const catalog = {};
for (const name of [
  "ReplaceAmount",
  "AppendAmount",
  "EntityPicker",
  "SoloPicker",
]) {
  const result = lens.run("search_components", {
    targetFile,
    query: name,
    limit: 10,
  });
  const candidate = result.candidates.find(
    (x) => x.name === name && x.importPath === "../../custom-library",
  );
  if (!candidate) throw Error("Missing public export: " + name);
  const api = lens.run("get_component_api", {
    targetFile,
    componentId: candidate.componentId,
  });
  if (!api.resolved || !api.source?.startsWith("examples/custom-library/"))
    throw Error("Unverified component: " + name);
  const lines = readFileSync(api.source, "utf8").split("\n");
  catalog[name] = {
    props: api.props,
    source: api.source,
    line: api.line,
    importPath: api.importPath,
    excerpt: lines.slice(api.line - 1, api.line + 4).join("\n"),
  };
}
mkdirSync("dist/playground", { recursive: true });
copyFileSync("playground/index.html", "dist/playground/index.html");
await build({
  entryPoints: ["playground/app.tsx"],
  bundle: true,
  jsx: "automatic",
  minify: true,
  outfile: "dist/playground/app.js",
  define: {
    __DATA__: JSON.stringify(catalog),
    "process.env.NODE_ENV": '"production"',
  },
  legalComments: "eof",
});
