#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || ! $1 =~ ^[1-9][0-9]*$ ]]; then
  echo 'Usage: cleanup-worktree.sh <positive issue number>' >&2
  exit 1
fi
common=$(git rev-parse --path-format=absolute --git-common-dir)
root=$(dirname "$common")
target="$root/.worktrees/issue-$1"
if [[ -L "$root/.worktrees" || -L "$target" || ! -d "$target" ]]; then
  echo 'Invalid worktree location' >&2
  exit 1
fi
if [[ $(git -C "$target" rev-parse --path-format=absolute --git-common-dir) != "$common" || $(git -C "$target" rev-parse --show-toplevel) != "$target" ]]; then
  echo 'Worktree identity mismatch' >&2
  exit 1
fi
branch=$(git -C "$target" symbolic-ref --quiet --short HEAD) || exit 1
if [[ ! $branch =~ ^feat/$1-[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
  echo 'Not the expected issue branch' >&2
  exit 1
fi
if [[ -n $(git -C "$target" status --porcelain --untracked-files=all --ignored=matching) ]]; then
  echo 'Worktree contains local changes or files' >&2
  exit 1
fi
merged=false
for base in dev main; do
  if git -C "$root" show-ref --verify --quiet "refs/heads/$base" && git -C "$root" merge-base --is-ancestor "$branch" "$base"; then
    merged=true
    break
  fi
done
if [[ $merged != true ]]; then
  echo 'Exact branch tip is not merged into dev or main' >&2
  exit 1
fi
git -C "$root" worktree remove "$target"
