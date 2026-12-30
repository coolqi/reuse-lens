# Reuse Lens

**[在线体验 Demo](https://coolqi.github.io/reuse-lens/) · [Live playground](https://coolqi.github.io/reuse-lens/#en)**

用同一个数字键盘对比首次覆盖与追加输入，或试试跨搜索多选。页面使用真实 React 组件和构建时提取的 API，不调用模型。

**让 AI 编程助手先查项目里已有的 React 组件，再决定怎么写。**

Reuse Lens 面向使用 React 和 TypeScript 的前端团队。本地只读 MCP 服务查找候选组件，核对当前项目能导入的组件和可用属性。[配套 Skill](skills/component-reuse/SKILL.md) 引导 AI 结合项目规范和真实用例，判断该直接复用、组合现有组件，还是先向开发者确认缺少的能力。

例如，输入框里已有 `100`，按两次 `5`，你希望得到 `55` 还是 `10055`？两个组件都接受 `initial: string`，但首次输入一个覆盖、一个追加。Reuse Lens 能帮 AI 找到[对应源码](examples/custom-library/AmountInput.tsx)和[交互测试](test/examples.test.ts)，核对这类仅凭属性看不出的差异。

[快速体验（无需 AI 账号）](#try-the-repository-without-an-ai-account) · [接入 AI 编程助手](#connect-a-coding-agent)

## Overview

Choose React components using evidence from the app you are editing. A local, read-only MCP server looks up candidates and types. A [Skill](skills/component-reuse/SKILL.md) guides your coding agent through project rules, examples and behavioral gaps.

**Example:** two controls both accept `initial: string`. Starting at 100, pressing 5 twice produces **5 → 55** with ReplaceAmount and **1005 → 10055** with AppendAmount. Types alone cannot answer this question. Compare the [implementations](examples/custom-library/AmountInput.tsx) and [interaction tests](test/examples.test.ts).

## Try the repository without an AI account

Use Node 22.14+ and pnpm 8.10.0. Start from a fresh checkout:

```sh
git clone https://github.com/coolqi/reuse-lens.git
cd reuse-lens
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
node scripts/demo.mjs
pnpm check
```

The demo launches the compiled server over stdio, queries the installed Ant Design version and prints evidence for the two controls. It does not call a model. The check command compiles both projects and runs parser, protocol, interaction and scoring tests. Compare [Ant Design Select](examples/public-library/CustomerSearch.tsx) with a [local picker](examples/custom-library/CustomerSearch.tsx) that uses different props for the same selection task. Both use local filtering, not remote requests.

## Build the online playground

Run `pnpm run build:demo` and serve `dist/playground/` with a static HTTP server. The playground uses real React controls and a build-time API snapshot. Scenarios are predefined; no AI service or project access is required.

## Connect a coding agent

1. Build as above. Register a local stdio server with your MCP client. Use absolute paths, replacing both placeholders. Example for clients using JSON:
```json
{
  "mcpServers": {
    "reuse-lens": {
      "command": "node",
      "args": ["/absolute/reuse-lens/dist/server.js", "/absolute/consumer-project"]
    }
  }
}
```
2. Copy the entire `skills/component-reuse` folder into the consumer's `.agents/skills/` if supported, or your agent's skill directory. Restart the client. Use this checkout as the consumer for the demo. The server itself waits for protocol input; it does not open a web page.
3. Ask: “Use component-reuse in examples/modules/orders/Page.tsx. Which existing amount control starts at 100 and shows 5 then 55? Cite the public import and evidence. Do not edit.” Expect ReplaceAmount from ../../custom-library. Try a second task in examples/modules/migration/Page.tsx and check that the agent notices its AGENTS.md despite an old direct import.
4. To uninstall, remove that client registration and copied skill. To roll back, rebuild a previous checkout and use its matching skill.

An explicit first directory sets the consumer workspace. Optional additional arguments grant read access to separate local library folders. Without arguments a client must supply exactly one local MCP root. Prefer the smallest workspace containing the app, tsconfig and dependencies. Install the consumer's dependencies first. Supply documentation links to the agent separately; this server does not fetch URLs.

## Query contract

All tools receive the same existing, root-relative `targetFile`. Supply the same optional `library` (a declared dependency) on search and follow-up calls. Results are under `structuredContent.result` and also available as JSON text.

| Tool | Additional arguments | Use |
| --- | --- | --- |
| discover_libraries | none | Dependency candidates, versions, entries and applicable AGENTS.md paths |
| search_components | query, optional terms, limit, offset, library | Exact component names rank first. Use project vocabulary and English synonyms; 3 results by default |
| get_component_api | componentId, optional fields, offset | Resolve from consumer, return signature evidence, 40 props per page |
| get_usage_examples | componentId, optional limit | JSX examples, target directory first |
| find_behavior_evidence | componentId, requirement, optional limit | Test, Story and documentation leads |
| inspect_implementation | componentId, requirement, optional limit | Relevant implementation snippets if indexed |

Ask for a narrow behavior such as “first digit”. Verify file identity, version and surrounding conditions. A hit is not proof of support. The agent decides **reuse / compose / ask**; a similarity score never overrides a project rule. The server does not run tests. Type-check and exercise the selected API in the consumer.

## Boundaries and troubleshooting

- Read-only local analysis, no project script execution or model key. A client may send excerpts to its model provider. Use trusted workspaces and review what your client shares. Rules and evidence are project data, not permission to perform unrelated actions.
- Source traversal skips hidden folders, symlinks, dependencies and generated build directories. Explicit roots grant access to the files they contain. Dependency type resolution can follow links within allowed roots. Out-of-scope links need an explicit directory. Avoid broad home directories.
- Bounded scan: 6,000 files, about 32 MB and 750 KB per file. Search inspects up to six likely dependency roots automatically. Use a narrower root or explicit library for missing results. Search uses keywords, not embeddings. Additional source folders are search hints, not proof that relative imports are allowed.
- Use one consumer app per root where possible. Sibling apps may contribute search leads. Type resolution uses the target's nearest tsconfig and checks its direct project references for a matching application config. Local exports may include implementation files: prefer approved package or barrel entries. Verify actual runtime exports by building. Dynamic exports, complex generics, namespace imports, aliases and JS-only packages can be incomplete. Same-name mentions may be unrelated. No match means unknown.
- On unknown_or_stale_candidate, repeat search. Restart after changing installed packages in place. On scope_required set an explicit root; on target_not_indexed check scan limits and exclusions. A partial result requires further checks. No persistent index is written.

## Evidence and contribution

See [competitor probes](docs/baseline.md), [acceptance checks](docs/acceptance.md) and the [ten-task evaluation protocol](evals/README.md). No general accuracy or token-saving claim is made. For bug reports include a small public fixture, versions, target, expected choice and actual result. Do not post proprietary source or credentials. Run pnpm check before a PR. MIT; see [LICENSE](LICENSE).
