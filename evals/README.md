# Component decision benchmark

This is a **human-reviewed protocol**, not a claim about model performance. The scorer checks records and aggregates verdicts; it cannot authenticate a transcript or prove a reviewer's judgment. The two unit tests use synthetic rows only.

1. Use the pinned project revision and dependencies. Prepare the `setup` in [tasks.json](tasks.json) once per task in a disposable copy. Some cases require a modified fixture (e.g. a declarations-only package); they are not prebuilt. Archive the prepared inputs or their hashes. Hide the answer key, reference solutions, unrelated examples and scoring tests from the client. Keep the target module's rules and relevant imports, unless setup says otherwise. Do not leave a reference implementation in an empty target.
2. Run the identical `prompt` with its target in fresh sessions using the same model, permissions and budget. Ask all groups to show up to three ranked candidates, public import and decisive evidence. A = client only, B = Skill only, C = same Skill with an existing MCP, D = integrated solution. Record actual versions. Keep different MCP baselines in separate reports. If C is the final configuration omit D. Record unavailable setups separately, never as failed model answers.
3. Pilot with public, unfamiliar and gap. For a comparison use all ten, ideally three repeats each, with matching trial numbers and cache conditions. Separate cold and warm starts. Review the actual output and verify types and required interactions in the disposable project (the read-only server does not run tests). Existing reference tests alone do not verify generated output. Preserve failure artifacts too.
4. Store a private JSON file with these top-level fields: nonempty strings `model`, `revision`, `permissions`, `budget`, `reviewer`; `tools` mapping each used group letter to its actual configuration/version string; and a nonempty `runs` array. Keep raw transcripts out of source control.

Each run needs:

| Key                        | Value                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| task, group, repeat, cache | Task id, A–D, positive trial number, cold or warm                                                                                     |
| action                     | reuse, compose, ask, or fail (valid session but no usable response)                                                                   |
| top3                       | Ordered array of 0–3 unique qualified candidates, using task names such as custom/EntityPicker. Empty if no candidates reported.      |
| choice, evidence           | Booleans: reviewer confirms the selection or question meets the rubric; key facts or uncertainties have traceable support             |
| types, behavior            | Booleans for reuse/compose: type checks and required interactions actually passed. False if not demonstrated. Both null for ask/fail. |
| invented, forbidden        | Nonnegative integer counts of invented APIs and prohibited imports                                                                    |
| ms, tokens                 | Positive elapsed milliseconds, total measured tokens or null when unavailable                                                         |
| artifact, notes            | Nonempty local evidence reference and reviewer explanation                                                                            |

Run from the repository root:

```sh
node --test evals/check-score.mjs
node evals/score.mjs /path/to/reviewed-report.json
```

Pass requires the expected action, correct choice and evidence, no violations and all applicable checks. Recall@3 counts at least one expected candidate in the first three for tasks with a single ranking; composition still requires both controls to pass. No-candidate and multi-context tasks are excluded from retrieval denominators. Median tokens are omitted (null) for a group if any measurement is absent. Compare only matching case sets and repetition counts; per-case counts and missing tasks expose partial pilots. Report both missed and unnecessary questions, not just the number of components reused.
