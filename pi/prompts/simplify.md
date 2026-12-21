---
description: Review and simplify changed code, optionally scoped to a path or PR
---
Target or focus: $ARGUMENTS

Inspect the relevant diff and surrounding code. Default to the current task's staged, unstaged and new files. Respect a supplied path or PR. For a PR, compare with its base and confirm the local checkout matches before editing. If it does not, report proposed fixes without switching branches.

Review the same diff in four separate passes before editing.

1. Reuse. Search for existing helpers, types, and standard library features that already do the work.
2. Simplification. Remove redundant state, branches, parameters, conversions and indirection.
3. Efficiency. Look for repeated I/O, unnecessary allocations, unbounded work and missed cleanup. Prefer changes with a concrete benefit.
4. Abstraction. Check whether each change belongs at this layer. Keep related responsibilities together and remove speculative generality.

Consolidate findings and apply worthwhile behavior-preserving fixes directly. Skip unrelated edits, speculative changes and correctness review. Preserve existing user work. Run focused checks, inspect the final diff and briefly summarize fixes and verification. If the code is already simple, say so.
