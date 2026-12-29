import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(cwd, '.fixture-gitconfig') } });
}
function git(dir, ...args) {
  const result = run('git', args, dir);
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
}
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'governance-worktree-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-b', 'dev');
  git(dir, 'config', 'user.name', 'Fixture');
  git(dir, 'config', 'user.email', 'fixture@example.test');
  fs.writeFileSync(path.join(dir, 'README.md'), 'fixture\n');
  fs.mkdirSync(path.join(dir, 'scripts'));
  for (const file of ['create-worktree.sh', 'cleanup-worktree.sh']) {
    assert.ok(fs.existsSync(path.join(root, 'scripts', file)), `missing ${file}`);
    fs.copyFileSync(path.join(root, 'scripts', file), path.join(dir, 'scripts', file));
  }
  git(dir, 'add', '.'); git(dir, 'commit', '-m', 'fixture');
  return dir;
}

test('AC-06/07: create isolated issue branch and clean only after merge', (t) => {
  const dir = setup(t);
  assert.equal(run('bash', ['scripts/create-worktree.sh', '123', 'fixture'], dir).status, 0);
  const worktree = path.join(dir, '.worktrees', 'issue-123');
  assert.ok(fs.existsSync(worktree));
  assert.equal(run('git', ['branch', '--show-current'], worktree).stdout.trim(), 'feat/123-fixture');
  fs.writeFileSync(path.join(worktree, 'new.txt'), 'new\n');
  assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '123'], dir).status, 0, 'dirty worktree must be preserved');
  assert.ok(fs.existsSync(path.join(worktree, 'new.txt')));
  git(worktree, 'add', 'new.txt'); git(worktree, 'commit', '-m', 'change');
  assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '123'], dir).status, 0, 'unmerged branch must be preserved');
  assert.ok(fs.existsSync(worktree));
  git(dir, 'merge', '--no-edit', 'feat/123-fixture');
  assert.equal(run('bash', ['scripts/cleanup-worktree.sh', '123'], dir).status, 0);
  assert.equal(fs.existsSync(worktree), false);
});

test('AC-06/07: reject invalid identifiers and protected worktrees', (t) => {
  const dir = setup(t);
  for (const args of [['../escape', 'fixture'], ['123', '../escape'], ['0', 'fixture']]) {
    assert.notEqual(run('bash', ['scripts/create-worktree.sh', ...args], dir).status, 0);
  }
  git(dir, 'branch', 'main');
  fs.mkdirSync(path.join(dir, '.worktrees'));
  git(dir, 'worktree', 'add', path.join(dir, '.worktrees', 'issue-123'), 'main');
  assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '123'], dir).status, 0);
  assert.ok(fs.existsSync(path.join(dir, '.worktrees', 'issue-123')));
});


test('AC-06/07: tracked modifications and commits after merge prevent cleanup', (t) => {
  const dir = setup(t);
  assert.equal(run('bash', ['scripts/create-worktree.sh', '124', 'fixture'], dir).status, 0);
  const worktree = path.join(dir, '.worktrees', 'issue-124');
  fs.writeFileSync(path.join(worktree, 'README.md'), 'changed\n');
  assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '124'], dir).status, 0);
  assert.equal(fs.readFileSync(path.join(worktree, 'README.md'), 'utf8'), 'changed\n');
  git(worktree, 'add', 'README.md'); git(worktree, 'commit', '-m', 'first change');
  git(dir, 'merge', '--no-edit', 'feat/124-fixture');
  fs.writeFileSync(path.join(worktree, 'README.md'), 'later\n');
  git(worktree, 'add', 'README.md'); git(worktree, 'commit', '-m', 'post-merge change');
  assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '124'], dir).status, 0);
  assert.ok(fs.existsSync(worktree));
});

for (const method of ['squash', 'rebase']) {
  test(`AC-06/07: ${method} integration without exact merge identity preserves the worktree`, (t) => {
    const dir = setup(t);
    assert.equal(run('bash', ['scripts/create-worktree.sh', '125', 'fixture'], dir).status, 0);
    const worktree = path.join(dir, '.worktrees', 'issue-125');
    fs.writeFileSync(path.join(worktree, 'feature.txt'), 'feature\n');
    git(worktree, 'add', 'feature.txt'); git(worktree, 'commit', '-m', 'feature');
    if (method === 'squash') {
      git(dir, 'merge', '--squash', 'feat/125-fixture');
      git(dir, 'commit', '-m', 'squashed feature');
    } else {
      fs.writeFileSync(path.join(dir, 'other.txt'), 'other\n');
      git(dir, 'add', 'other.txt'); git(dir, 'commit', '-m', 'advance dev');
      git(dir, 'cherry-pick', 'feat/125-fixture');
    }
    assert.notEqual(run('bash', ['scripts/cleanup-worktree.sh', '125'], dir).status, 0);
    assert.ok(fs.existsSync(path.join(worktree, 'feature.txt')));
  });
}
