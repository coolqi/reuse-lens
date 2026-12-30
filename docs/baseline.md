# M0: source discovery versus safe reuse

This is a tool-level probe, not a model benchmark. It ran locally in an isolated temporary directory with Node 22.14.0, pnpm 8.10.0 and TypeScript 5.9.3. No private package, app code, model call, or credentials were needed. One synthetic fixture cannot establish general accuracy or a win for Reuse Lens.

## Reproduce the fixture

Use a scratch directory outside this repository. Create `sample/package.json` with `{"name":"sample","dependencies":{"react":"^18.3.1"}}` and `sample/tsconfig.json` with `{"compilerOptions":{"jsx":"preserve","moduleResolution":"bundler","module":"ESNext"},"include":["src"]}`. These probes analyze source without rendering React. Split the following at the file markers, relative to `sample/`:

```tsx
// src/components/ui/Entry.tsx
export function Entry({value, onChange}:{value:string; onChange:(v:string)=>void}) { return <button onClick={() => onChange(value + "5")}>{value}</button> }

// src/components/ui/ReplaceEntry.tsx
export function ReplaceEntry({value, onChange}:{value:string; onChange:(v:string)=>void}) { return <button onClick={() => onChange("5")}>{value}</button> }

// src/components/ui/index.ts
export { Entry } from "./Entry"

// src/App.tsx
import { Entry, ReplaceEntry } from "./components/ui";
export const App = () => <><Entry value="100" onChange={() => {}} precision={2}/><ReplaceEntry value="100" onChange={() => {}}/></>
```

The requirement is to replace an initial value of 100 with 5 on the first press. The barrel does **not** export ReplaceEntry. Its file does export it; a separate direct import might work if project rules allow it. Entry appends instead, and the app also supplies an invalid precision prop.

## Observations

From the scratch directory:

```sh
pnpm add --ignore-scripts onsystem@0.12.1 typescript@5.9.3
pnpm exec onsystem inspect --root sample --format json
pnpm exec onsystem check --root sample sample/src/App.tsx --format json
pnpm exec tsc -p sample --noEmit
```

- [onsystem](https://github.com/dgesteves/onsystem) 0.12.1 (MIT package metadata) found both components and both props. The check identified exactly one error, `no-unknown-prop` on precision. It did not report the invalid named import in this run. There were no color tokens, so color checks did not run.
- TypeScript diagnosed both TS2305 (missing barrel export) and TS2322 (invalid prop). Nonzero exits on this deliberately invalid input are expected. Use consumer-side type checking alongside component discovery.

[component-library-mcp](https://github.com/vasyl-bilous/component-library-mcp/tree/529227ff58694062dff19c6cd905c19b36b30227) 0.1.0 was built from that GitHub snapshot. Its package is marked private; the snapshot LICENSE and package metadata specify MIT despite the README mentioning ISC. Recheck licensing before redistributing. No third-party source was vendored.

In the extracted checkout run `pnpm install --ignore-scripts --no-frozen-lockfile` and `pnpm exec tsc`. The checkout requests pnpm 9; pnpm 8 resolved a new dependency tree for this run (MCP SDK 1.32.3, TS 5.9.3). Launch `node /absolute/path/to/checkout/dist/index.js` via an MCP stdio client with cwd set to the absolute sample directory. After initialization, call:

```json
{"name":"list_components","arguments":{"include_props":true}}
{"name":"check_duplicate","arguments":{"proposed_name":"Entry","proposed_props":["value","onChange"],"purpose":"replace the initial value on the first keypress instead of appending"}}
```

Both components were found. The duplicate tool returned `use_existing`, ranking Entry (0.8) ahead of ReplaceEntry (0.583). The reasons cited name and prop overlap, not first-press behavior. This is a candidate ranking; it does not demonstrate that an AI client would choose the first candidate.

## Decision

Use discovery and linting as useful baselines, not final proof. Verify the proposed import at the consuming file, differentiate exported symbols from barrel membership, and seek interaction evidence before accepting a match. If that evidence is absent, report the unresolved requirement. This probe does not measure runtime interaction, cost, latency, or end-to-end model performance.
