# Issue worktrees

Run `bash scripts/create-worktree.sh <issue-number> <lowercase-slug>` to create `.worktrees/issue-N` on `feat/N-slug`. The starting commit is the current primary checkout HEAD.

Run `bash scripts/cleanup-worktree.sh <issue-number>` only after integration. Cleanup refuses protected or unexpected branches, local changes including ignored files, and branch tips not ancestral to local `dev` or `main`. Squash and cherry-pick integration do not establish exact branch ancestry. The script removes the worktree only; it does not delete the branch. Local branch ancestry does not establish hosted merge or approval.
