import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";
import { createInspector } from "./adapter.js";

type Request = {
  targetFile: string;
  componentId?: string;
  query?: string;
  terms?: string[];
  limit?: number;
  requirement?: string;
  fields?: string[];
  library?: string;
  offset?: number;
};
type Candidate = {
  exportName: string;
  id: string;
  name: string;
  specifier: string;
  origin: string;
  uses: { file: string; line: number }[];
  hints: string;
};
type FileInfo = {
  path: string;
  text: string;
  stamp: string;
  ast?: ts.SourceFile;
};
const blocked =
  /(^|[/\\])(\.git|\.env[^/]*|\.ssh|credentials?|secrets?|\.npmrc)([/\\.]|$)/i;
const code = /\.[jt]sx?$/;
const docs = /\.(mdx?|[jt]sx?)$/;
const evidenceFile =
  /(?:\.(?:test|spec|stories)\.|\/(__tests__|test|tests|stories)\/|\.mdx?$)/;
const hash = (v: string) =>
  createHash("sha256").update(v).digest("hex").slice(0, 20);
const tokens = (v: string) =>
  v
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((x) => x.length > 1);
const relativeImport = (from: string, file: string) => {
  const rel = path
    .relative(path.dirname(from), file)
    .split(path.sep)
    .join("/")
    .replace(/\.[jt]sx?$/, "")
    .replace(/\/index$/, "");
  return rel.startsWith(".") ? rel : "./" + rel;
};
export class Lens {
  root: string;
  private cache = new Map<string, FileInfo>();
  private current?: {
    key: string;
    inspector: ReturnType<typeof createInspector>;
  };
  private extra: string[];
  constructor(root: string, additional: string[] = []) {
    this.root = fs.realpathSync(root);
    this.extra = additional
      .map((dir) => fs.realpathSync(dir))
      .filter(
        (dir) => !dir.startsWith(this.root + path.sep) && dir !== this.root,
      );
    for (const dir of [this.root, ...this.extra])
      if (
        dir === path.parse(dir).root ||
        blocked.test(dir) ||
        !fs.statSync(dir).isDirectory()
      )
        throw Error("scope_required");
  }
  allowed = (file: string) => {
    try {
      const real = fs.realpathSync(file);
      return [this.root, ...this.extra].some((dir) => {
        const rel = path.relative(dir, real);
        return (
          !rel.startsWith("..") && !path.isAbsolute(rel) && !blocked.test(rel)
        );
      });
    } catch {
      return false;
    }
  };
  private scan() {
    const files: FileInfo[] = [];
    let partial = false;
    let size = 0;
    const walk = (dir: string) => {
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        if (files.length >= 6000 || size > 32_000_000) {
          partial = true;
          return;
        }
        if (
          d.name.startsWith(".") ||
          d.isSymbolicLink() ||
          [
            "node_modules",
            "dist",
            "build",
            "coverage",
            "vendor",
            "storybook-static",
          ].includes(d.name)
        )
          continue;
        const file = path.join(dir, d.name);
        if (blocked.test(d.name)) continue;
        if (d.isDirectory()) {
          walk(file);
          continue;
        }
        if (
          !d.isFile() ||
          (!docs.test(file) &&
            !/(package\.json|tsconfig.*\.json|lock\.yaml|lock\.json)$/.test(
              file,
            ))
        )
          continue;
        const st = fs.statSync(file);
        if (st.size > 750000) {
          partial = true;
          continue;
        }
        size += st.size;
        const stamp = st.mtimeMs + ":" + st.size + ":" + st.ctimeMs;
        let item = this.cache.get(file);
        if (item?.stamp !== stamp) {
          item = { path: file, stamp, text: fs.readFileSync(file, "utf8") };
          this.cache.set(file, item);
        }
        files.push(item);
      }
    };
    walk(this.root);
    for (const dir of this.extra) walk(dir);
    const live = new Set(files.map((f) => f.path));
    for (const file of this.cache.keys())
      if (!live.has(file)) this.cache.delete(file);
    return { files, partial };
  }
  run(tool: string, q: Request): Record<string, unknown> {
    const target = path.resolve(this.root, q.targetFile);
    if (
      path.isAbsolute(q.targetFile) ||
      !target.startsWith(this.root + path.sep) ||
      !code.test(target) ||
      !this.allowed(target) ||
      !fs.statSync(target).isFile()
    )
      throw Error("access_denied");
    const rel = (p: string) =>
      path.relative(this.root, p).split(path.sep).join("/");
    const { files, partial } = this.scan();
    if (!files.some((f) => f.path === target))
      throw Error("target_not_indexed");
    const fingerprint = hash(
      target + files.map((x) => x.path + x.stamp).join("|"),
    );
    if (this.current?.key !== fingerprint)
      this.current = {
        key: fingerprint,
        inspector: createInspector(target, this.allowed),
      };
    const inspector = this.current.inspector;
    const candidates = new Map<string, Candidate>();
    const deps = new Set<string>();
    const rules: string[] = [];
    const moduleDir = path.dirname(target);
    const add = (
      name: string,
      specifier: string,
      origin: string,
      hints = "",
      use?: { file: string; line: number },
      isDefault = false,
    ) => {
      if (!/^[A-Z]/.test(name)) return;
      const id = hash([fingerprint, specifier, name, isDefault].join("|"));
      const entry: Candidate = candidates.get(id) ?? {
        id,
        name,
        specifier,
        origin,
        hints,
        uses: [],
        exportName: isDefault ? "default" : name,
      };
      if (use) entry.uses.push(use);
      if (hints) entry.hints = hints;
      candidates.set(id, entry);
    };
    for (const f of files) {
      const dir = path.dirname(f.path);
      if (target.startsWith(dir + path.sep)) {
        if (path.basename(f.path) === "AGENTS.md") rules.push(rel(f.path));
        if (path.basename(f.path) === "package.json") {
          const pkg = ts.parseConfigFileTextToJson(f.path, f.text).config;
          for (const name of Object.keys({
            ...pkg?.dependencies,
            ...pkg?.devDependencies,
            ...pkg?.peerDependencies,
          }))
            deps.add(name);
        }
      }
      if (
        !code.test(f.path) ||
        evidenceFile.test("/" + rel(f.path)) ||
        f.path.endsWith(".d.ts")
      )
        continue;
      const ast = (f.ast ??= ts.createSourceFile(
        f.path,
        f.text,
        ts.ScriptTarget.Latest,
        true,
      ));
      const rendered = new Map<string, number[]>();
      const visit = (node: ts.Node) => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const name = node.tagName.getText(ast).split(".")[0];
          const lines = rendered.get(name) ?? [];
          lines.push(
            ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1,
          );
          rendered.set(name, lines);
        }
        ts.forEachChild(node, visit);
      };
      visit(ast);
      for (const node of ast.statements) {
        if (
          ts.isImportDeclaration(node) &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          const spec = node.moduleSpecifier.text,
            clause = node.importClause;
          if (!clause || clause.isTypeOnly || path.isAbsolute(spec)) continue;
          const source = spec.startsWith(".")
            ? relativeImport(target, path.resolve(dir, spec))
            : spec;
          const use = (local: string, name: string, def = false) => {
            for (const line of rendered.get(local) ?? [])
              add(
                name,
                source,
                rel(f.path),
                local,
                { file: rel(f.path), line },
                def,
              );
          };
          if (clause.name) use(clause.name.text, clause.name.text, true);
          if (clause.namedBindings && ts.isNamedImports(clause.namedBindings))
            for (const x of clause.namedBindings.elements)
              if (!x.isTypeOnly)
                use(x.name.text, (x.propertyName ?? x.name).text);
          continue;
        }
        if (f.path === target) continue;
        const spec = relativeImport(target, f.path);
        if (
          ts.isExportDeclaration(node) &&
          node.exportClause &&
          ts.isNamedExports(node.exportClause) &&
          !node.isTypeOnly
        ) {
          for (const x of node.exportClause.elements)
            if (!x.isTypeOnly) add(x.name.text, spec, rel(f.path));
        }
        if (
          !ts.canHaveModifiers(node) ||
          !ts
            .getModifiers(node)
            ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
        )
          continue;
        const def = ts
          .getModifiers(node)
          ?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        const names = ts.isVariableStatement(node)
          ? node.declarationList.declarations.map((x) => x.name.getText(ast))
          : ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)
            ? [node.name?.text ?? ""]
            : [];
        for (const name of names)
          add(
            name,
            spec,
            rel(f.path),
            node.getFullText(ast).slice(0, 500),
            undefined,
            def,
          );
      }
    }
    const libraries = [...deps].filter(
      (n) =>
        !n.startsWith("@types/") &&
        (/antd|(?:^|[-/])(ui|design|components|material|chakra|mantine|radix)(?:$|[-/])/.test(
          n,
        ) ||
          [...candidates.values()].some((x) => x.specifier === n)),
    );
    if (tool === "discover_libraries")
      return {
        targetFile: rel(target),
        rules,
        libraries: libraries.map((name) => {
          let dir = moduleDir;
          while (this.allowed(dir)) {
            if (!/^(@[\w.-]+\/)?[\w-][\w.-]*$/.test(name)) break;
            const file = path.join(dir, "node_modules", name, "package.json");
            if (this.allowed(file))
              return {
                name,
                version: ts.readConfigFile(file, ts.sys.readFile).config
                  ?.version,
              };
            if (dir === this.root) break;
            dir = path.dirname(dir);
          }
          return { name, version: null };
        }),
        localEntries: [
          ...new Set(
            [...candidates.values()]
              .filter((x) => x.specifier.startsWith("."))
              .map((x) => x.specifier),
          ),
        ].slice(0, 25),
        partial,
      };
    if (q.library && !deps.has(q.library)) throw Error("unknown_dependency");
    for (const lib of q.library ? [q.library] : libraries.slice(0, 6)) {
      for (const name of inspector.list(lib)) add(name, lib, lib);
    }
    const nearby = (c: Candidate) =>
      c.uses.filter((x) => path.dirname(x.file) === path.dirname(rel(target)))
        .length;
    if (tool === "search_components") {
      const words = [
        ...new Set(tokens([q.query, ...(q.terms ?? [])].join(" "))),
      ];
      const results = [...candidates.values()]
        .map((c) => {
          const name = c.name.toLowerCase();
          const hits = words.filter(
            (w) => name.includes(w) || c.hints.toLowerCase().includes(w),
          );
          const score =
            (name === q.query?.trim().toLowerCase() ? 100 : 0) +
            hits.reduce(
              (n, w) => n + (name === w ? 20 : name.includes(w) ? 5 : 1),
              0,
            ) +
            Math.min(nearby(c), 3);
          return {
            componentId: c.id,
            name: c.name,
            importPath: c.specifier,
            origin: c.origin,
            localUses: nearby(c),
            hits,
            score,
          };
        })
        .filter((x) => x.hits.length)
        .sort(
          (a, b) =>
            b.score - a.score || a.importPath.length - b.importPath.length,
        );
      // Show different candidates before alternate paths to the same name.
      const seen = new Set<string>();
      const ranked: typeof results = [],
        alternates: typeof results = [];
      for (const item of results) {
        if (seen.has(item.name)) alternates.push(item);
        else {
          ranked.push(item);
          seen.add(item.name);
        }
      }
      const offset = q.offset ?? 0;
      return {
        candidates: ranked
          .concat(alternates)
          .slice(offset, offset + (q.limit ?? 3)),
        total: results.length,
        partial: partial || (!q.library && libraries.length > 6),
        rules,
      };
    }
    const c = candidates.get(q.componentId ?? "");
    if (!c) throw Error("unknown_or_stale_candidate");
    const base = {
      name: c.name,
      importPath: c.specifier,
      exportName: c.exportName,
      componentId: c.id,
    };
    if (tool === "get_usage_examples")
      return {
        ...base,
        examples: c.uses
          .sort(
            (a, b) =>
              Number(path.dirname(b.file) === path.dirname(rel(target))) -
              Number(path.dirname(a.file) === path.dirname(rel(target))),
          )
          .slice(0, q.limit ?? 3)
          .map((x) => ({
            ...x,
            snippet: files
              .find((f) => rel(f.path) === x.file)
              ?.text.split("\n")
              .slice(x.line - 1, x.line + 3)
              .join("\n")
              .slice(0, 500),
          })),
        partial,
      };
    const api = inspector.inspect(c.specifier, c.exportName);
    const src = api.source && this.allowed(api.source) ? api.source : undefined;
    if (tool === "get_component_api") {
      const props = api.props.filter(
        (p) => !q.fields?.length || q.fields.includes(p.name),
      );
      const offset = q.offset ?? 0;
      return {
        ...base,
        ...api,
        source: src ? rel(src) : undefined,
        props: props.slice(offset, offset + 40),
        total: props.length,
        partial: api.partial || props.length > offset + 40,
      };
    }
    const terms = tokens(q.requirement ?? "");
    const matches = [];
    for (const f of files) {
      const behavior = tool === "find_behavior_evidence";
      if (
        behavior
          ? !evidenceFile.test("/" + rel(f.path))
          : f.path !== src && rel(f.path) !== c.origin
      )
        continue;
      if (!f.text.includes(c.name) && f.path !== src) continue;
      const lines = f.text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const hits = terms.filter((w) => lines[i].toLowerCase().includes(w));
        if (!hits.length) continue;
        const snippet = lines
          .slice(Math.max(i - 5, 0), i + 6)
          .map((line) => line.slice(0, 180))
          .join("\n");
        const score =
          hits.length +
          (snippet.includes(c.name) ? 2 : 0) +
          (/\b(it|test|expect)\s*\(/.test(snippet) ? 1 : 0);
        matches.push({
          file: rel(f.path),
          line: i + 1,
          kind: behavior ? "reference" : "implementation",
          hits,
          snippet,
          score,
        });
      }
    }
    return {
      ...base,
      evidence: matches
        .sort((a, b) => b.score - a.score)
        .slice(0, q.limit ?? 3),
      partial: partial || !src,
      notice:
        "Search leads only. Verify identity, version and conditions. No match means unknown.",
    };
  }
}
