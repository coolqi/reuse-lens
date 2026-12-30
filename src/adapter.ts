import { dirname, resolve, basename, isAbsolute } from "node:path";
import { realpathSync } from "node:fs";
import ts from "typescript";

export interface Api {
  resolved: boolean;
  version?: string;
  source?: string;
  line?: number;
  props: Array<{ name: string; type: string; required: boolean }>;
  partial: boolean;
  reason?: string;
}

const missing = (reason: string): Api => ({
  resolved: false,
  props: [],
  partial: true,
  reason,
});

// A single inspector belongs to one consumer and one project snapshot.
export function createInspector(
  target: string,
  allowed: (path: string) => boolean,
) {
  const cwd = dirname(target);
  const libDir = realpathSync(dirname(ts.getDefaultLibFilePath({})));
  const within = (path: string) => {
    try {
      const real = realpathSync(resolve(cwd, path));
      if (
        real === libDir ||
        (dirname(real) === libDir && /^lib[.\w-]*\.d\.ts$/.test(basename(real)))
      )
        return real;
      if (allowed(real)) return real;
    } catch {
      /* Missing resolution candidates are normal. */
    }
  };
  const readFile = (file: string) => {
    const real = within(file);
    return real ? ts.sys.readFile(real) : undefined;
  };
  const fileExists = (file: string) => {
    const real = within(file);
    return !!real && ts.sys.fileExists(real);
  };
  const config = ts.findConfigFile(cwd, fileExists);
  const fallback: ts.CompilerOptions = {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const configHost: ts.ParseConfigHost = {
    fileExists,
    readFile,
    readDirectory: () => [],
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
  };
  let parsed = config
    ? ts.parseJsonConfigFileContent(
        ts.readConfigFile(config, readFile).config ?? {},
        configHost,
        dirname(config),
        {},
        config,
      )
    : undefined;
  // Solution configs often forward all application options to a referenced project.
  if (parsed?.projectReferences) {
    for (const ref of parsed.projectReferences) {
      const file = ts.resolveProjectReferencePath(ref);
      if (!fileExists(file)) continue;
      const project = ts.parseJsonConfigFileContent(
        ts.readConfigFile(file, readFile).config ?? {},
        {
          ...configHost,
          readDirectory: (dir, extensions, excludes, includes, depth) =>
            within(dir)
              ? ts.sys
                  .readDirectory(dir, extensions, excludes, includes, depth)
                  .filter((f) => resolve(f) === target)
              : [],
        },
        dirname(file),
        {},
        file,
      );
      if (project.fileNames.includes(target)) {
        parsed = project;
        break;
      }
    }
  }
  const options: ts.CompilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    allowJs: true,
    ...(parsed?.options ?? fallback),
    types: [],
    noEmit: true,
    skipLibCheck: true,
  };
  const host: ts.CompilerHost = {
    ...ts.createCompilerHost(options),
    getCurrentDirectory: () => cwd,
    getSourceFile(file, language) {
      const text = readFile(file);
      return text === undefined
        ? undefined
        : ts.createSourceFile(file, text, language, true);
    },
    fileExists,
    readFile,
    realpath: (p) => within(p) ?? p,
    directoryExists: (p) => !!within(p) && ts.sys.directoryExists(p),
    getDirectories: () => [],
    readDirectory: () => [],
    writeFile: () => {
      throw new Error("Read-only inspector");
    },
  };
  function load(specifier: string) {
    if (isAbsolute(specifier)) return;
    const mode =
      options.moduleResolution === ts.ModuleResolutionKind.NodeNext ||
      options.moduleResolution === ts.ModuleResolutionKind.Node16
        ? ts.getImpliedNodeFormatForFile(
            ts.sys.resolvePath(target) as ts.Path,
            undefined,
            host,
            options,
          )
        : undefined;
    const entry = ts.resolveModuleName(
      specifier,
      target,
      options,
      host,
      undefined,
      undefined,
      mode,
    ).resolvedModule;
    if (!entry || !within(entry.resolvedFileName)) return;
    const program = ts.createProgram([entry.resolvedFileName], options, host);
    const file = program.getSourceFile(entry.resolvedFileName);
    const checker = program.getTypeChecker();
    const module = file && checker.getSymbolAtLocation(file);
    if (!module) return;
    const symbols = new Map<string, ts.Symbol>();
    for (const exported of checker.getExportsOfModule(module)) {
      const alias = !!(exported.flags & ts.SymbolFlags.Alias);
      if (exported.declarations?.some((d) => ts.isTypeOnlyExportDeclaration(d)))
        continue;
      const symbol = alias ? checker.getAliasedSymbol(exported) : exported;
      if (symbol.flags & ts.SymbolFlags.Value && symbol.valueDeclaration)
        symbols.set(exported.name, symbol);
    }
    let version = entry.packageId?.version;
    if (!version && entry.isExternalLibraryImport) {
      const manifest = ts.findConfigFile(
        dirname(entry.resolvedFileName),
        fileExists,
        "package.json",
      );
      if (manifest)
        version = ts.readConfigFile(manifest, readFile).config?.version;
    }
    return { checker, symbols, version };
  }
  const modules = new Map<string, ReturnType<typeof load>>();
  function lookup(specifier: string) {
    if (!modules.has(specifier)) {
      // Each checker retains a complete program, including imported types.
      if (modules.size >= 8) modules.delete(modules.keys().next().value!);
      modules.set(specifier, load(specifier));
    }
    return modules.get(specifier);
  }
  return {
    list(specifier: string) {
      return [...(lookup(specifier)?.symbols.keys() ?? [])].filter((n) =>
        /^[A-Z]/.test(n),
      );
    },
    inspect(specifier: string, exportName: string): Api {
      const info = lookup(specifier);
      if (!info) return missing("entry_unresolved");
      const symbol = info.symbols.get(exportName);
      const node = symbol?.valueDeclaration;
      if (!node || !symbol) return missing("not_public_value");
      const { checker, version } = info;
      const file = node.getSourceFile();
      const base = {
        version,
        source: file.fileName,
        line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      };
      const type = checker.getTypeOfSymbolAtLocation(symbol, node);
      const calls = type.getCallSignatures();
      const signatures = calls.length ? calls : type.getConstructSignatures();
      const signature = signatures[0];
      if (!signature) return { ...missing("no_component_signature"), ...base };
      const param = signature.getParameters()[0];
      if (!param)
        return {
          ...base,
          resolved: true,
          props: [],
          partial: signatures.length > 1,
        };
      const shape = checker.getTypeOfSymbolAtLocation(param, node);
      const partial =
        signatures.length > 1 ||
        shape.isUnion() ||
        Boolean(
          shape.flags &
          (ts.TypeFlags.Any |
            ts.TypeFlags.Unknown |
            ts.TypeFlags.TypeParameter),
        ) ||
        !!shape.getStringIndexType();
      const props = checker.getPropertiesOfType(shape).map((prop) => ({
        name: prop.name,
        type: checker.typeToString(
          checker.getTypeOfSymbolAtLocation(prop, node),
          node,
        ),
        required: !(prop.flags & ts.SymbolFlags.Optional),
      }));
      return { ...base, resolved: true, props, partial };
    },
  };
}
