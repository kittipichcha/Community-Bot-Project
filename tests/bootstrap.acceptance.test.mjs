import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const base = { DEPLOYMENT_MODE: 'managed', NETWORK_MODE: 'outbound_only', API_BIND_HOST: '127.0.0.1', API_PORT: '3000', PUBLIC_BASE_URL: 'http://localhost:3000', DISCORD_ENABLED: 'false', DISCORD_BOT_TOKEN: '', DISCORD_CLIENT_ID: '', DISCORD_CLIENT_SECRET: '', CHECKPOINT_MODE: 'off', TRACING_ENABLED: 'false' };
function run(args, env = {}) {
  assert.ok(existsSync(new URL('../package.json', import.meta.url)), 'root package.json must exist');
  return spawnSync(npm, args, { cwd: root, env: { ...process.env, ...base, ...env }, encoding: 'utf8', shell: process.platform === 'win32', timeout: 120000 });
}
function success(result) { assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}\n${result.error ?? ''}`); }

test('build and secret-free preflight succeed with disabled integrations', () => {
  assert.ok(existsSync(new URL('../package.json', import.meta.url)), 'root package.json must exist');
  success(run(['run', 'build']));
  success(run(['run', 'check:env']));
});

test('preflight rejects invalid configuration without leaking secrets', async t => {
  const cases = [
    { DISCORD_ENABLED: 'true' },
    { DISCORD_ENABLED: 'true', DISCORD_BOT_TOKEN: 'your-token-here', DISCORD_CLIENT_ID: 'your-client-id', DISCORD_CLIENT_SECRET: 'your-client-secret' },
    { API_PORT: '99999' }, { PUBLIC_BASE_URL: 'not a url' },
    { DEPLOYMENT_MODE: 'invalid' }, { CHECKPOINT_MODE: 'invalid' },
  ];
  for (const [index, values] of cases.entries()) await t.test(`invalid configuration ${index + 1}`, () => {
    const secret = 'acceptance-secret-sentinel-829145';
    const result = run(['run', 'check:env'], { DISCORD_CLIENT_SECRET: secret, ...values });
    assert.equal(result.error, undefined, 'preflight must execute without a spawn error');
    assert.ok(Number.isInteger(result.status) && result.status !== 0, 'invalid configuration must fail');
    assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, new RegExp(secret));
  });
});

test('compiled API reports scaffold liveness but not readiness', async () => {
  assert.ok(existsSync(new URL('../package.json', import.meta.url)), 'root package.json must exist');
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const child = spawn(process.execPath, ['apps/api/dist/main.js'], { cwd: root, env: { ...process.env, ...base, API_PORT: String(port) }, stdio: 'ignore' });
  try {
    let response;
    for (let i = 0; i < 150; i++) {
      try { response = await fetch(`http://127.0.0.1:${port}/health/live`); break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    assert.ok(response, 'API did not start');
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.scope, 'scaffold');
    const ready = await fetch(`http://127.0.0.1:${port}/health/ready`);
    assert.notEqual(ready.status, 200);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { child.removeListener('exit', onExit); reject(new Error('API did not exit after termination')); }, 10000);
        const onExit = () => { clearTimeout(timer); resolve(); };
        child.once('exit', onExit);
        child.kill();
      });
    }
  }
});




test('example environment uses safe defaults without credentials', () => {
  const path = new URL('../.env.example', import.meta.url);
  assert.ok(existsSync(path), '.env.example must exist');
  const text = readFileSync(path, 'utf8');
  const values = Object.fromEntries(text.split(/\r?\n/).filter(line => /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)).map(line => { const i = line.indexOf('='); return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]; }));
  assert.equal(values.DISCORD_ENABLED, 'false');
  for (const key of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET']) assert.ok(!values[key], `${key} must be empty`);
});

test('git ignores the local environment file', () => {
  const result = spawnSync('git', ['check-ignore', '--no-index', '.env'], { cwd: root, encoding: 'utf8', timeout: 10000 });
  success(result);
  assert.match(result.stdout, /\.env/);
});

test('API rejects enabled Discord without credentials before listening', async () => {
  assert.ok(existsSync(new URL('../package.json', import.meta.url)), 'root package.json must exist');
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const result = spawnSync(process.execPath, ['apps/api/dist/main.js'], { cwd: root, env: { ...process.env, ...base, API_PORT: String(port), DISCORD_ENABLED: 'true' }, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.error, undefined, 'API must exit promptly without a spawn error');
  assert.ok(Number.isInteger(result.status) && result.status !== 0, 'invalid startup must fail');
  const probe = net.createServer();
  probe.listen(port, '127.0.0.1');
  await once(probe, 'listening');
  await new Promise(resolve => probe.close(resolve));
});

test('Compose configuration validates when Docker CLI is available', t => {
  const version = spawnSync('docker', ['compose', 'version'], { cwd: root, encoding: 'utf8', timeout: 10000 });
  if (version.error?.code === 'ENOENT') return t.skip('Docker CLI unavailable');
  success(version);
  success(spawnSync('docker', ['compose', '-f', 'infra/compose/compose.yaml', 'config', '--quiet'], { cwd: root, env: { ...process.env, ...base }, encoding: 'utf8', timeout: 30000 }));
});


test('worker health and no-op commands complete without work', () => {
  assert.ok(existsSync(new URL('../pyproject.toml', import.meta.url)), 'root pyproject.toml must exist');
  for (const [args, expected] of [[['--health'], /scaffold/i], [[], /no work performed/i]]) {
    const result = spawnSync('uv', ['run', '--locked', '--package', 'agent-worker', 'python', '-m', 'agent_worker', ...args], { cwd: root, env: { ...process.env, ...base, UV_CACHE_DIR: fileURLToPath(new URL('../.uv-cache', import.meta.url)) }, encoding: 'utf8', timeout: 120000 });
    success(result);
    assert.match(result.stdout, expected);
  }
});



test('preflight diagnostics identify invalid fields and redact credentials', async t => {
  const credentials = { DISCORD_BOT_TOKEN: 'synthetic-token-739', DISCORD_CLIENT_ID: 'synthetic-client-739', DISCORD_CLIENT_SECRET: 'synthetic-secret-739' };
  const cases = [
    ['missing credentials', { DISCORD_ENABLED: 'true' }, Object.keys(credentials)],
    ...Object.keys(credentials).flatMap(key => ['', '   ', 'your-value-here'].map(value => [key + ' ' + JSON.stringify(value), { DISCORD_ENABLED: 'true', ...credentials, [key]: value }, [key]])),
    ...Object.entries({ DEPLOYMENT_MODE: 'invalid', NETWORK_MODE: 'invalid', CHECKPOINT_MODE: 'invalid', TRACING_ENABLED: 'invalid', DISCORD_ENABLED: 'invalid', API_PORT: '99999', PUBLIC_BASE_URL: 'not a url' }).map(([key, value]) => [key, { [key]: value }, [key]]),
    ['PUBLIC_BASE_URL protocol', { PUBLIC_BASE_URL: 'ftp://example.com' }, ['PUBLIC_BASE_URL']],
  ];
  for (const [name, values, fields] of cases) await t.test(name, () => {
    const result = run(['run', 'check:env'], values);
    assert.equal(result.error, undefined, 'preflight must execute without a spawn error');
    assert.ok(Number.isInteger(result.status) && result.status !== 0, 'invalid configuration must fail');
    const output = result.stdout + result.stderr;
    for (const value of Object.values(credentials)) assert.ok(!output.includes(value), 'credential values must be redacted');
    for (const field of fields) assert.ok(output.includes(field), 'diagnostic must name ' + field);
  });
  await t.test('valid enabled credentials pass without disclosure', () => {
    const result = run(['run', 'check:env'], { DISCORD_ENABLED: 'true', ...credentials });
    success(result);
    for (const value of Object.values(credentials)) assert.ok(!(result.stdout + result.stderr).includes(value), 'credential values must be redacted');
  });
});

test('API invalid startup identifies fields and redacts credentials before listening', async () => {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const secret = 'synthetic-api-secret-739';
  const result = spawnSync(process.execPath, ['apps/api/dist/main.js'], { cwd: root, env: { ...process.env, ...base, API_PORT: String(port), DISCORD_ENABLED: 'true', DISCORD_CLIENT_SECRET: secret }, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.error, undefined, 'API must exit promptly without a spawn error');
  assert.ok(Number.isInteger(result.status) && result.status !== 0, 'invalid startup must fail');
  const probe = net.createServer();
  probe.listen(port, '127.0.0.1');
  await once(probe, 'listening');
  await new Promise(resolve => probe.close(resolve));
  const output = result.stdout + result.stderr;
  assert.ok(!output.includes(secret), 'credential values must be redacted');
  for (const field of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID']) assert.ok(output.includes(field), 'diagnostic must name ' + field);
});
