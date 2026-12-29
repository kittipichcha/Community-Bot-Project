#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || ! $1 =~ ^[1-9][0-9]*$ || ! $2 =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
  echo 'Usage: create-worktree.sh <positive issue number> <lowercase slug>' >&2
  exit 1
fi
common=$(git rev-parse --path-format=absolute --git-common-dir)
root=$(dirname "$common")
target="$root/.worktrees/issue-$1"
branch="feat/$1-$2"
if [[ -L "$root/.worktrees" || -e "$target" || -L "$target" ]]; then
  echo 'Worktree location already exists or is a symlink' >&2
  exit 1
fi
git -C "$root" worktree add -b "$branch" "$target"
