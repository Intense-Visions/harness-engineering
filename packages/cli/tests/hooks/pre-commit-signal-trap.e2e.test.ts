import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The `.husky/pre-commit` ci-check gate writes its output to a per-run temp
 * file and removes it from an EXIT trap. An interrupt (Ctrl+C, SIGTERM from a
 * killed `git commit`) must remove it too, which is what
 * `trap 'exit 1' HUP INT TERM` is for.
 *
 * Without that line the outcome depends on the shell. bash (macOS `/bin/sh`)
 * runs the EXIT trap when a signal kills it, but dash (Linux `/bin/sh`, and
 * `/bin/dash` on macOS) does not: it dies at once and leaks a
 * `harness-pre-commit.*` file in TMPDIR on every interrupted commit. So this
 * test runs the real gate block under every POSIX shell present, dash
 * included, and fails under dash when the signal trap is removed.
 *
 * Like the sibling gate e2e tests, it extracts the REAL gate block from the
 * committed hook and rewrites only the `harness ci check` producer, here into a
 * stub that signals it is running and then waits for a release marker, so the
 * signal always lands while the log file exists.
 */

function findRepoRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error('Could not locate monorepo root (pnpm-workspace.yaml not found)');
    }
    dir = parent;
  }
}

/** Waits up to ~20s for `$SYNC/<name>`, then gives up so a hang is a failure, not a stall. */
function waitFor(name: string): string {
  return `i=0; while [ ! -f "$SYNC/${name}" ]; do i=$((i+1)); [ $i -gt 400 ] && exit 99; sleep 0.05; done`;
}

const PRODUCER = `touch "$SYNC/started"; ${waitFor('release')}; exit 0`;

function buildGateHook(repoRoot: string): string {
  const hookSrc = fs.readFileSync(path.join(repoRoot, '.husky', 'pre-commit'), 'utf-8');
  const lines = hookSrc.split('\n');
  const endIdx = lines.findIndex((l) => l.trim() === 'npx lint-staged');
  if (endIdx === -1) {
    throw new Error('`npx lint-staged` marker not found in .husky/pre-commit');
  }
  const block = lines.slice(0, endIdx).join('\n');
  const rewritten = block.replace(
    /node packages\/cli\/dist\/bin\/harness\.js ci check[^>|]*/,
    () => `sh -c '${PRODUCER}' `
  );
  if (rewritten === block) {
    throw new Error('ci-check producer line not found/rewritten in .husky/pre-commit');
  }
  return `${rewritten}\n`;
}

function gateLogs(tmp: string): string[] {
  return fs.readdirSync(tmp).filter((f) => f.startsWith('harness-pre-commit.'));
}

async function waitForFile(file: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (fs.existsSync(file)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for ${file}`);
}

const SHELLS = ['/bin/sh', '/bin/dash'].filter((s) => fs.existsSync(s));

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'precommit-signal-trap-'));
});

afterEach(() => {
  // Release any producer still waiting, so no stub outlives the test.
  fs.mkdirSync(path.join(root, 'sync'), { recursive: true });
  fs.writeFileSync(path.join(root, 'sync', 'release'), '');
  fs.rmSync(root, { recursive: true, force: true });
});

// POSIX-shell hook; win32 has none of these shells. Skipped there and only
// there: elsewhere a missing shell is a failure below, not a skip.
describe.skipIf(process.platform === 'win32')('pre-commit gate signal trap (e2e)', () => {
  it('runs under the shells the trap matters for', () => {
    // Every POSIX system has /bin/sh, so an empty SHELLS is a broken probe.
    expect(SHELLS).toContain('/bin/sh');
    // Only dash leaks the log without the trap (see above). The CI runners
    // (ubuntu, macOS) ship /bin/dash, so there the dash leg must run; a local
    // distro without dash (e.g. Fedora) still runs the /bin/sh leg.
    if (process.env.CI) expect(SHELLS).toContain('/bin/dash');
  });

  it.each(SHELLS)('%s: SIGTERM mid-check removes the gate log', async (shell) => {
    const repoRoot = findRepoRoot(path.dirname(fileURLToPath(import.meta.url)));
    const sync = path.join(root, 'sync');
    const tmp = path.join(root, 'tmp');
    const cwd = path.join(root, 'repo');
    fs.mkdirSync(sync);
    fs.mkdirSync(tmp);
    // Satisfies the hook's built-CLI guard (#1421), which runs before the producer.
    const cliEntry = path.join(cwd, 'packages', 'cli', 'dist', 'bin', 'harness.js');
    fs.mkdirSync(path.dirname(cliEntry), { recursive: true });
    fs.writeFileSync(cliEntry, '// stub entrypoint\n');
    const hookPath = path.join(root, 'pre-commit-gate.sh');
    fs.writeFileSync(hookPath, buildGateHook(repoRoot));

    const child = spawn(shell, ['-e', hookPath], {
      cwd,
      env: { ...process.env, SYNC: sync, TMPDIR: tmp },
      stdio: 'ignore',
    });
    const exited = new Promise<void>((resolve) => child.on('exit', () => resolve()));

    await waitForFile(path.join(sync, 'started'));
    // Positive control: the log exists while the check runs, so an empty
    // directory afterwards means it was removed, not that we looked elsewhere.
    expect(gateLogs(tmp)).toHaveLength(1);

    child.kill('SIGTERM');
    // A trapped signal is handled once the foreground producer returns.
    fs.writeFileSync(path.join(sync, 'release'), '');
    await exited;

    expect(gateLogs(tmp)).toEqual([]);
  });
});
