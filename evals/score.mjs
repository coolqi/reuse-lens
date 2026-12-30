import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const tasks = JSON.parse(
  readFileSync(new URL("./tasks.json", import.meta.url), "utf8"),
);
const valid = (ok, why) => {
  if (!ok) throw new Error(why);
};
const present = (value) => typeof value === "string" && value.trim().length > 0;
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const fraction = (hits, total) => (total ? hits / total : null);
function median(numbers) {
  if (!numbers.length) return null;
  numbers.sort((a, b) => a - b);
  const mid = Math.floor(numbers.length / 2);
  return numbers.length % 2
    ? numbers[mid]
    : (numbers[mid - 1] + numbers[mid]) / 2;
}

export function score(report) {
  for (const key of ["model", "revision", "budget", "permissions", "reviewer"])
    valid(present(report[key]), "Missing run metadata: " + key);
  valid(Array.isArray(report.runs) && report.runs.length, "No reviewed runs");
  const seen = new Set(),
    groups = new Map();
  for (const [index, r] of report.runs.entries()) {
    const check = (ok, key) =>
      valid(ok, "Run " + (index + 1) + ": invalid " + key);
    const task = tasks.find((t) => t.id === r.task);
    check(task, "task");
    check(
      ["A", "B", "C", "D"].includes(r.group) &&
        present(report.tools?.[r.group]),
      "group or tool versions",
    );
    check(
      count(r.repeat) && r.repeat > 0 && ["cold", "warm"].includes(r.cache),
      "repeat or cache",
    );
    const group = r.group + ":" + r.cache;
    const key = [group, r.task, r.repeat].join("/");
    check(!seen.has(key), "duplicate trial");
    seen.add(key);
    check(["reuse", "compose", "ask", "fail"].includes(r.action), "action");
    check(present(r.artifact) && present(r.notes), "artifact or review notes");
    check(
      Array.isArray(r.top3) &&
        r.top3.length <= 3 &&
        r.top3.every(present) &&
        new Set(r.top3).size === r.top3.length,
      "top3",
    );
    check(count(r.invented) && count(r.forbidden), "violation count");
    check(
      Number.isFinite(r.ms) &&
        r.ms > 0 &&
        (r.tokens === null || count(r.tokens)),
      "duration or tokens",
    );
    check(
      typeof r.evidence === "boolean" && typeof r.choice === "boolean",
      "review verdict",
    );
    for (const field of ["types", "behavior"])
      check(
        ["reuse", "compose"].includes(r.action)
          ? typeof r[field] === "boolean"
          : r[field] === null,
        field,
      );
    const asks = r.action === "ask",
      needed = task.action === "ask";
    const passed =
      r.action === task.action &&
      r.choice &&
      r.evidence &&
      !r.invented &&
      !r.forbidden &&
      (asks || (r.types && r.behavior));
    const g = groups.get(group) ?? {
      n: 0,
      passed: 0,
      retrievalCases: 0,
      hits: 0,
      invented: 0,
      forbidden: 0,
      missedAsks: 0,
      extraAsks: 0,
      durations: [],
      tokens: [],
      cases: {},
    };
    g.n++;
    g.passed += Number(passed);
    g.cases[r.task] ??= { passed: 0, n: 0 };
    g.cases[r.task].n++;
    g.cases[r.task].passed += Number(passed);
    if (task.candidates.length) {
      g.retrievalCases++;
      g.hits += Number(r.top3.some((c) => task.candidates.includes(c)));
    }
    g.invented += r.invented;
    g.forbidden += r.forbidden;
    g.missedAsks += Number(needed && !asks);
    g.extraAsks += Number(!needed && asks);
    g.durations.push(r.ms);
    if (r.tokens !== null) g.tokens.push(r.tokens);
    groups.set(group, g);
  }
  return Object.fromEntries(
    [...groups].map(([name, { durations, tokens, ...g }]) => [
      name,
      {
        ...g,
        passRate: fraction(g.passed, g.n),
        recallAt3: fraction(g.hits, g.retrievalCases),
        medianMs: median(durations),
        medianTokens: tokens.length === g.n ? median(tokens) : null,
        missingTasks: tasks.filter((t) => !g.cases[t.id]).map((t) => t.id),
      },
    ]),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    valid(
      process.argv[2],
      "Usage: node evals/score.mjs <reviewed-report.json>",
    );
    console.log(
      JSON.stringify(
        score(JSON.parse(readFileSync(process.argv[2], "utf8"))),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
