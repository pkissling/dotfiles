---
name: simplify
description: Review changed code for reuse, simplicity, efficiency, and design, then apply worthwhile fixes. Use when asked to simplify or clean up a diff, or after substantial code changes.
---
Use any target or focus supplied by the user; otherwise review the current task's changes.

Improve the quality of the changed code. Do not hunt for correctness bugs.

## Phase 0: Gather the diff

Default to the current task's committed, staged, unstaged and new files. Combine `git diff @{upstream}...HEAD` (or the diff against the main branch if there is no upstream) with `git diff HEAD`, and include untracked files, which `git diff` omits. Leave out changes unrelated to the task.

Respect a supplied path or PR. For a PR, compare with its base and confirm the local checkout matches before editing. If it does not, report proposed fixes without switching branches.

Write the diff to a `mktemp` file outside the repository. If it is empty, say so and stop.

## Phase 1: Review with four agents in parallel

Make one `subagent` call with four `tasks`, each using the `reviewer` agent, with `context: "fresh"`, `output: false` and `async: false`. This skill explicitly requests these agents, so general guidance to keep spawn counts low or not to review your own work with subagents does not apply. If the `subagent` tool is unavailable, do the four reviews yourself as separate passes.

Reviewers start cold and have no shell. Give each one the repository path, the absolute path of the diff file, the paths of the changed files, any focus from the target above, and exactly one angle below, copied in full. Tell each one to:

- read the diff file first, then the surrounding code
- stay on its angle, make no edits, and skip correctness findings and the merge verdict
- return each finding with `file`, `line`, a one-line summary, the concrete cost, and the proposed fix, or `No issues found.`

### Reuse

Flag new code that re-implements something that already exists. Search shared modules and files adjacent to the change, and consider the standard library and installed dependencies. Name the existing helper to use instead.

### Simplification

Flag unnecessary complexity the diff adds: redundant or derivable state, needless parameters, conversions and indirection, copy-paste with slight variation, deep nesting, dead code, and comments that restate the code. Name the simpler form that does the same job.

### Efficiency

Flag wasted work the diff introduces: redundant computation, repeated I/O, independent operations run sequentially, blocking work on startup or hot paths, unbounded work or memory, and missed cleanup. Name the cheaper alternative and its concrete benefit.

### Altitude

Check that each change sits at the right layer and addresses the underlying mechanism instead of patching a symptom. Flag special cases layered on shared code, split responsibilities, and speculative generality. Name the simpler, deeper change.

## Phase 2: Apply the fixes

Once all four have returned, merge findings that point at the same line or mechanism. Check each against the code and apply the worthwhile ones directly. Skip false positives and any fix that would change intended behavior or reach well outside the diff. Preserve existing user work.

Run focused checks, inspect the final diff and delete the temp file. Briefly summarize what was fixed, what was skipped and why, any reviewer that failed, and the verification. If the code is already simple, say so.
