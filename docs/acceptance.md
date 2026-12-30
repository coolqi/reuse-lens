# Acceptance notes — 0.1.0

Local verification on macOS, Node 22.14.0 and pnpm 8.10.0. The sample uses React 18, TypeScript 5.9.3 and Ant Design 5.29.3.

- A separate agent received the skill, the consumer path and the two-digit request, without the expected selection. Through a real SDK stdio connection it identified ReplaceAmount and the public barrel import. It checked the implementation and assertions; this was a read-only selection exercise, not a generated-code benchmark.
- The initial snippets clipped the parameterized test's first row and alternate imports competed for the first results. A failing regression test reproduced the clipped row. Search now puts distinct names ahead of alternate paths, and the evidence window includes the decision table. The executable demo shows both behaviors.
- The protocol test launches the server, queries all six tools, checks the installed Select API, module rules, occurrence locations and path rejection. The interaction suite separately executes both input sequences and selection across local searches.
- The full ten-task model comparison has not been run. The scoring tests check the evaluator, not model performance. Local results do not establish cross-client compatibility or performance gains.

## Consumer checks

Read-only trials in two private React workspaces revealed three issues: camel-case names ranked below shorter matches, repeated JSX uses in one file collapsed to the last location, and solution-level tsconfig files masked application resolution options. After fixes, the exact candidate ranked first in both trials, both call sites were returned and both source and installed subpath imports resolved. Both scans were partial, so these are targeted checks, not full repository coverage. See the independent regression fixture in [lens.test.ts](../test/lens.test.ts).
