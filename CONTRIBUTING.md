# Contributing

Start with an issue and its linked Implementation Issues row. Read applicable requirements, tests, evidence, dependencies, module ownership and source revisions before work. Record acceptance criterion IDs and their requirement, test and evidence links. Use the actual GitHub issue number in the branch and pull request; distinguish it from a planning ID.

Work in a scoped branch and submit a pull request against the appropriate protected branch. Obtain independent review and required successful checks for the current head before merge. Direct pushes and bypass merges to protected branches are prohibited. Hosted rules must enforce these controls; local documentation does not establish enforcement. Obtain explicit user approval for each commit, push, pull request and merge as required by AGENTS.md.

Start the issue branch from the current `dev` checkout. Run `bash scripts/create-worktree.sh <issue-number> <lowercase-slug>` to create the issue worktree and branch. After the exact branch is merged and the worktree is clean, run `bash scripts/cleanup-worktree.sh <issue-number>`. Preserve local files and follow the cleanup script's checks.

Run `npm run ci:check` and `npm test`, plus relevant targeted checks, before review. Record actual results and ensure the required hosted checks pass on the current pull request head.

Record commands, source SHA, date, environment, fixtures, assertions, outcomes and artifact locations in evidence. Mark unexecuted tests Not Run and partial coverage Partial; a merge alone does not prove completion. Document design decisions in an ADR when applicable.
