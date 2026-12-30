import { test } from "node:test";
import assert from "node:assert/strict";
import { score, tasks } from "./score.mjs";
const trial = {
  task: "public",
  group: "A",
  cache: "cold",
  repeat: 1,
  action: "reuse",
  top3: ["antd/Select"],
  choice: true,
  evidence: true,
  types: true,
  behavior: true,
  invented: 0,
  forbidden: 0,
  ms: 1,
  tokens: null,
  notes: "synthetic test",
  artifact: "test only",
};
const report = (...runs) => ({
  model: "test",
  revision: "test",
  budget: "test",
  permissions: "test",
  reviewer: "test",
  tools: { A: "none" },
  runs,
});
test("fixed task inventory, reject bad or repeated records", () => {
  assert.equal(new Set(tasks.map((t) => t.id)).size, 10);
  for (const invalid of [
    { task: "missing" },
    { choice: undefined },
    { tokens: -1 },
    { artifact: "" },
    { types: null },
    { invented: -2 },
  ])
    assert.throws(() => score(report({ ...trial, ...invalid })));
  assert.throws(() => score(report(trial, trial)));
});
test("separate retrieval from usable output, count both decision errors", () => {
  const ask = {
    ...trial,
    action: "ask",
    types: null,
    behavior: null,
    top3: [],
  };
  const result = score(
    report(
      trial,
      { ...trial, repeat: 2, invented: 1 },
      { ...ask, task: "gap" },
      { ...ask, task: "unfamiliar" },
      { ...trial, task: "unknown" },
    ),
  )["A:cold"];
  assert.equal(result.passRate, 2 / 5);
  assert.equal(result.recallAt3, 2 / 3);
  assert.equal(result.missedAsks, 1);
  assert.equal(result.extraAsks, 1);
  assert.equal(result.medianTokens, null);
});
