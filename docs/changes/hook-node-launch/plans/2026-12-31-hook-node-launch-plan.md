# Plan: Hook launch: find Node.js without the login PATH, and block when a guard cannot start

**Date:** 2026-12-31 | **Spec:** `docs/changes/hook-node-launch/proposal.md` | **Tasks:** 12 | **Integration Tier:** medium

Session `changes--hook-node-launch--proposal`, phase 0. Written for one serial executor, with no human checkpoints.

> **Changed in review.** The launcher asks a candidate for its version and then uses `exec`, where this plan runs the hook as a child and probes with `node -e 0`, and `owned-entries.ts` moved to `src/hooks/`. The spec and ADR 0142 describe what shipped.

## Goal

An installed harness hook runs when Node.js is on the machine but not on the host's PATH, a guard that still cannot start blocks the call and says how to recover, and `harness doctor` proves which of the two a project has.

## Observable Truths (Acceptance Criteria)

Numbers in brackets are the spec's success criteria.

1. When `node` is absent from PATH and the recorded path names a Node.js, each of the 12 strict-profile commands shall run its script. [1] → Tasks 1, 2, 3
2. When Node.js exists only under nvm, fnm, asdf, mise, nodenv or Volta, the hook shall run. [2] → Tasks 2, 3
3. When the recorded path is gone or a candidate exits 1 for everything, the launcher shall use the next candidate and the script shall get its full stdin. [3] → Tasks 2, 3
4. If no Node.js works, then every `PreToolUse` command shall exit 2 with the recovery command on stderr, and every other command shall exit 0. [4] → Tasks 1, 2, 3
5. If no Node.js works, then parallel `notify` hooks of one session shall print exactly one `systemMessage`, and another session its own. [5] → Tasks 2, 3
6. Each launch failure shall append one JSON line, and `readHookLaunchFailures` shall return the count. [6] → Tasks 2, 3, 4
7. Exit 2 shall still block, and a hook that crashes in a working Node.js shall keep its exit code. [7] → Tasks 2, 3
8. `harness doctor` shall fail, warn or pass as the spec's table says, and shall not run a real hook script or a command this CLI does not generate. [8] → Task 8
9. `hooks init`, `hooks add` and the Gemini and Cursor writers shall replace an old command and leave no duplicate. [9] → Tasks 3, 5
10. `hooks init`, `hooks add`, `setup`, `update` and `init --tier minimal` shall record the running Node.js, and no project file they write shall contain a machine path. [10] → Tasks 3, 4, 6, 9
11. When the printed recovery command has been run, the next call of a blocked hook shall run. [11] → Tasks 2, 3
12. Worktree, non-repository and missing-script behaviour shall not change. [12] → Task 3 (the existing `buildHookCommand` tests stay as they are)
13. The `autonomy-guard` hook shall block agent writes to `~/.harness/node-path`. [D9] → Task 7

NFR elicitation and the skeleton approval were not run as questions: the brief rules out human checkpoints, and the spec already fixes the security, resilience and cost requirements.

## Uncertainties

- [ASSUMPTION] The system-location list in the launcher is one function body, `try_system_locations`, so a test can empty it by replacement. The fixture throws when the replacement changes nothing.
- [ASSUMPTION] A launcher whose only change is CRLF line endings is damaged, not hand-edited. Without this, the local-modification guard would preserve it and `hooks init` could not repair it. Task 3 compares the launcher with LF endings.
- [ASSUMPTION] When the notice claim cannot be created because the directory is not writable or is a symbolic link, the message is printed every time. The spec does not say; the alternative is that nobody is ever told.
- [ASSUMPTION] `hooks add` keeps the same hook registered under a second matcher, because the user chose that matcher. It removes only a repeat under the same matcher.
- [ASSUMPTION] Doctor looks at the launcher and the log in the main checkout, because that is where the commands resolve, also from a linked worktree.
- [DEFERRABLE] The launcher cannot `exec` Node.js, because it has to look at the exit code. A host that kills only the shell on a timeout leaves the hook's Node.js to finish by itself. Every hook is short.
- [DEFERRABLE] A hook that fails costs one extra `node -e 0`. A hook that works costs about 40 ms more than `exec node` on the machine this was measured on.

## Changes to existing behaviour

- [ADDED] `.harness/hooks/launch-hook.sh`, `.harness/hooks/.gitattributes`, `~/.harness/node-path`, the failure log, and the doctor results `hook-launch` and `hook-launch-failures`.
- [MODIFIED] Generated hook commands go through the launcher; a guard that cannot start exits 2 (was 127).
- [MODIFIED] `hooks add` and the Gemini and Cursor writers replace an earlier command in place.
- [MODIFIED] `autonomy-guard` also protects `~/.harness/node-path`.

## File Map

All under `packages/cli/` unless the path says otherwise.

- CREATE `src/hooks/launch-hook.sh`, `src/hooks/node-path.ts`, `src/hooks/launch-failures.ts`
- CREATE `src/commands/doctor-hook-launch.ts`, `src/commands/doctor-types.ts`
- CREATE `tests/hooks/launch-fixture.ts`, `tests/hooks/launch-hook.test.ts`, `tests/hooks/node-path.test.ts`, `tests/hooks/launch-failures.test.ts`, `tests/commands/doctor-hook-launch.test.ts`
- MODIFY `src/hooks/profiles.ts`, `src/hooks/support-files.ts`, `src/hooks/agent-retrospect.ts`, `src/hooks/autonomy-guard.js`
- MODIFY `src/commands/hooks/init.ts`, `src/commands/hooks/add.ts`, `src/commands/hooks/owned-entries.ts`
- MODIFY `src/commands/doctor.ts`, `src/commands/setup.ts`, `src/commands/update.ts`, `src/commands/init-minimal.ts`
- MODIFY `tests/setup.ts`, `tests/commands/hooks.test.ts`, `tests/commands/doctor.test.ts`, `tests/commands/update.test.ts`, `tests/commands/setup-cov544b.test.ts`, `tests/commands/init-minimal.test.ts`, `tests/e2e/init-minimal-first-commit.e2e.test.ts`, `tests/hooks/agent-retrospect.test.ts`, `tests/hooks/autonomy-guard.test.ts`, `tests/hooks/profiles.test.ts`, `tests/hooks/dogfood-hook-parity.test.ts`
- REGENERATE (repository root) `.claude/settings.json`, `.gemini/settings.json`, `.cursor/hooks.json`, `.harness/hooks/autonomy-guard.js`, `.harness/hooks/profile.json`, `.harness/hooks/launch-hook.sh`, `.harness/hooks/.gitattributes`
- CREATE (repository root) `docs/knowledge/decisions/0142-hook-launch-machine-state-and-fail-closed-guards.md`, `.changeset/hook-node-launch.md`
- MODIFY (repository root) `docs/guides/hooks-system.md`, `docs/reference/cli.md`, `docs/knowledge/cli/doctor-hardening.md`, `docs/knowledge/cli/hook-profiles.md`, `docs/knowledge/decisions/0014-doctor-live-state-checks.md`, `AGENTS.md`

`scripts/copy-assets.mjs` needs no change: it copies everything in `src/hooks` except `.ts`, and a build put `launch-hook.sh` in `dist/hooks`.

## Working rules for every task

- Work only in the worktree of this branch, called `$WT` below. Use Node.js 22.
- The code blocks below were run in a throwaway clone of this branch: the named tests, `tsc`, ESLint and Prettier passed. Each block starts with an `apply:` comment that names it. To apply one from the plan, run this from `$WT` with the block's name in place of `T1-tests`:

  ````sh
  node -e 'const t=require("fs").readFileSync(process.argv[1],"utf8");const m=t.split("<!-- apply: "+process.argv[2]+" -->")[1];process.stdout.write(m.split(/^```diff\n/m)[1].split(/^```$/m)[0])' docs/changes/hook-node-launch/plans/2026-12-31-hook-node-launch-plan.md T1-tests | git apply
  ````

- The live `autonomy-guard` hook blocks Bash commands that assign a variable and also contain the text of a path under the home `.harness` directory, heredocs included. Create and edit files that contain such text with the Write and Edit tools or with the command above. Do not try to get a blocked command past the guard.
- No test and no command may write the real `~/.harness`. Run the built CLI with `HOME` set to a temp directory.
- `harness` on PATH may be another version. Where a step says `harness validate`, `check-deps`, `check-arch` or `ci check`, run `node packages/cli/dist/bin/harness.js` with those arguments from `$WT`.
- Paths that start with `src/` or `tests/`, and every `npx vitest` and `npx tsc` command, are relative to `$WT/packages/cli`.
- Every commit runs the pre-commit hook. Let it run; if it reformats a file, re-stage and commit again.
- Do not touch `docs/roadmap*`.

## Tasks

### Task 1: Failing tests for criteria 1 and 4

**Depends on:** none | **Files:** `tests/hooks/launch-fixture.ts`, `tests/hooks/launch-hook.test.ts`

1. Apply `T1-tests`.
2. Run, from `packages/cli`: `npx vitest run tests/hooks/launch-hook.test.ts 2>&1 | tee ../../.harness/sessions/changes--hook-node-launch--proposal/red-run.txt`
3. Expect `24 failed | 1 passed`: 12 "runs when node is not on PATH" cases with `status: 127`, 4 guard cases with `expected 127 to be 2`, and 8 other cases with `expected 127 to be +0`, all from `exec: node: not found`. Any other failure means the fixture is wrong, not the generator.
4. Do not commit. These tests go green, and are committed, in Task 3.

<!-- apply: T1-tests -->

```diff
diff --git a/packages/cli/tests/hooks/launch-fixture.ts b/packages/cli/tests/hooks/launch-fixture.ts
new file mode 100644
index 0000000..d26c1b5
--- /dev/null
+++ b/packages/cli/tests/hooks/launch-fixture.ts
@@ -0,0 +1,137 @@
+// Fixture for the hook-launch tests: a temp repository with installed hooks whose scripts are
+// stubs, a temp HOME, and a PATH that holds only the tools the launcher needs. No Node.js is
+// reachable unless a test adds one.
+import { spawn, spawnSync, type SpawnSyncReturns } from 'node:child_process';
+import * as fs from 'node:fs';
+import * as os from 'node:os';
+import * as path from 'node:path';
+import { initHooks } from '../../src/commands/hooks/init';
+import { PROFILES, type HookProfile } from '../../src/hooks/profiles';
+import { SPAWN_BOUND, spawnSyncOrThrow } from '../e2e/support/spawn-bound';
+
+const TOOLS = ['git', 'dirname', 'cat', 'date', 'mkdir', 'wc'];
+const SYSTEM_LOCATIONS = /(try_system_locations\(\) \{\n)[\s\S]*?\n\}/;
+
+/** Prints `RAN:<name>:<stdin length>` and exits with $STUB_EXIT (0 when unset). */
+const stub = (name: string) =>
+  `let n = 0;
+process.stdin.on('data', (d) => (n += d.length)).on('end', () => {
+  console.log('RAN:${name}:' + n);
+  process.exit(Number(process.env.STUB_EXIT ?? 0));
+});
+`;
+
+/** The launcher without its system locations: a test machine may have a Node.js in one. */
+export function withoutSystemLocations(launcher: string): string {
+  const emptied = launcher.replace(SYSTEM_LOCATIONS, '$1  :\n}');
+  if (emptied === launcher) throw new Error('launch-hook.sh has no try_system_locations body');
+  return emptied;
+}
+
+function which(tool: string): string {
+  const res = spawnSyncOrThrow('/bin/sh', ['-c', `command -v ${tool}`]);
+  return res.stdout.trim();
+}
+
+interface Dirs {
+  root: string;
+  repo: string;
+  home: string;
+  /** The PATH of every command: the needed tools, and no node. */
+  bin: string;
+  hooksDir: string;
+}
+
+export interface LaunchFixture extends Dirs {
+  /** Run a command the way the host does: `sh -c`, with only HOME, PATH and `env` set. */
+  run(command: string, input?: string, env?: NodeJS.ProcessEnv): SpawnSyncReturns<string>;
+  /** Run a command without waiting, for the parallel case. Resolves with its stdout. */
+  start(command: string, input: string): Promise<string>;
+  /** Make the real Node.js reachable at `file`. */
+  linkNode(file: string): void;
+  /** Put a version-manager shim that always exits 1 at `file`. */
+  brokenNode(file: string): void;
+  /** Write `file` as the recorded Node.js of the temp HOME. */
+  recordNode(file: string): void;
+  /** The installed commands, by hook name. */
+  commands(): Record<string, string>;
+  cleanup(): void;
+}
+
+function makeDirs(): Dirs {
+  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hook-launch-')));
+  const repo = path.join(root, 'repo');
+  const home = path.join(root, 'home');
+  const bin = path.join(root, 'bin');
+  for (const dir of [repo, home, bin]) fs.mkdirSync(dir);
+  for (const tool of TOOLS) fs.symlinkSync(which(tool), path.join(bin, tool));
+  return { root, repo, home, bin, hooksDir: path.join(repo, '.harness', 'hooks') };
+}
+
+/** Install the profile's real commands and launcher, with stubs for the hook scripts. */
+function installStubbedHooks({ repo, hooksDir }: Dirs, profile: HookProfile): void {
+  spawnSyncOrThrow('git', ['init', '-q'], { cwd: repo });
+  initHooks({ profile, projectDir: repo });
+  for (const name of PROFILES[profile]) {
+    fs.writeFileSync(path.join(hooksDir, `${name}.js`), stub(name));
+  }
+  const launcher = path.join(hooksDir, 'launch-hook.sh');
+  if (!fs.existsSync(launcher)) return;
+  fs.writeFileSync(launcher, withoutSystemLocations(fs.readFileSync(launcher, 'utf-8')));
+}
+
+/** Create `file` anew, with its parent directories. */
+function replaceFile(file: string, write: (file: string) => void): void {
+  fs.mkdirSync(path.dirname(file), { recursive: true });
+  fs.rmSync(file, { force: true });
+  write(file);
+}
+
+function startCommand(command: string, input: string, cwd: string, env: NodeJS.ProcessEnv) {
+  return new Promise<string>((resolve, reject) => {
+    const child = spawn('/bin/sh', ['-c', command], { cwd, env });
+    let out = '';
+    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
+    child.on('error', reject).on('close', () => resolve(out));
+    child.stdin.end(input);
+  });
+}
+
+function installedCommands(repo: string): Record<string, string> {
+  const settings = JSON.parse(
+    fs.readFileSync(path.join(repo, '.claude', 'settings.json'), 'utf-8')
+  ) as { hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>> };
+  const entries = Object.values(settings.hooks)
+    .flat()
+    .flatMap((group) => group.hooks);
+  return Object.fromEntries(
+    entries.map(({ command }) => [/hooks\/([\w-]+)\.js/.exec(command)![1]!, command])
+  );
+}
+
+export function createLaunchFixture(profile: HookProfile = 'strict'): LaunchFixture {
+  const dirs = makeDirs();
+  installStubbedHooks(dirs, profile);
+  const baseEnv = { HOME: dirs.home, PATH: dirs.bin };
+  return {
+    ...dirs,
+    run: (command, input = '{"session_id":"s1"}', env = {}) =>
+      spawnSync('/bin/sh', ['-c', command], {
+        ...SPAWN_BOUND,
+        cwd: dirs.repo,
+        encoding: 'utf-8',
+        input,
+        env: { ...baseEnv, ...env },
+      }),
+    start: (command, input) => startCommand(command, input, dirs.repo, baseEnv),
+    linkNode: (file) => replaceFile(file, (f) => fs.symlinkSync(process.execPath, f)),
+    brokenNode: (file) =>
+      replaceFile(file, (f) => fs.writeFileSync(f, '#!/bin/sh\nexit 1\n', { mode: 0o755 })),
+    recordNode: (file) =>
+      replaceFile(path.join(dirs.home, '.harness', 'node-path'), (f) =>
+        fs.writeFileSync(f, `${file}\n`)
+      ),
+    commands: () => installedCommands(dirs.repo),
+    cleanup: () => fs.rmSync(dirs.root, { recursive: true, force: true }),
+  };
+}
diff --git a/packages/cli/tests/hooks/launch-hook.test.ts b/packages/cli/tests/hooks/launch-hook.test.ts
new file mode 100644
index 0000000..9cb0931
--- /dev/null
+++ b/packages/cli/tests/hooks/launch-hook.test.ts
@@ -0,0 +1,49 @@
+import { afterEach, beforeEach, describe, expect, it } from 'vitest';
+import * as fs from 'node:fs';
+import * as path from 'node:path';
+import { HOOK_SCRIPTS } from '../../src/hooks/profiles';
+import { createLaunchFixture, type LaunchFixture } from './launch-fixture';
+
+const RECOVERY = 'mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path';
+const GUARDS = HOOK_SCRIPTS.filter((h) => h.event === 'PreToolUse').map((h) => h.name);
+const OTHERS = HOOK_SCRIPTS.filter((h) => h.event !== 'PreToolUse').map((h) => h.name);
+const ALL = HOOK_SCRIPTS.map((h) => h.name);
+
+// POSIX shell semantics: the generated commands need `sh`.
+describe.skipIf(process.platform === 'win32')('hook launch', () => {
+  let fx: LaunchFixture;
+  let commands: Record<string, string>;
+
+  beforeEach(() => {
+    fx = createLaunchFixture();
+    commands = fx.commands();
+  });
+  afterEach(() => fx.cleanup());
+
+  it('installs a command for every hook of the strict profile', () => {
+    expect(Object.keys(commands).sort()).toEqual([...ALL].sort());
+  });
+
+  it.each(ALL)('%s runs when node is not on PATH but ~/.harness/node-path names one', (name) => {
+    const node = path.join(fx.root, 'custom', 'node');
+    fx.linkNode(node);
+    fx.recordNode(node);
+    const res = fx.run(commands[name]!);
+    expect({ status: res.status, stdout: res.stdout }).toEqual({
+      status: 0,
+      stdout: `RAN:${name}:19\n`,
+    });
+  });
+
+  it.each(GUARDS)('%s blocks and says how to recover when there is no Node.js', (name) => {
+    const res = fx.run(commands[name]!);
+    expect(res.status, res.stderr).toBe(2);
+    expect(res.stderr).toContain(RECOVERY);
+    expect(res.stderr).toContain(name);
+  });
+
+  it.each(OTHERS)('%s lets the work continue when there is no Node.js', (name) => {
+    const res = fx.run(commands[name]!);
+    expect(res.status, res.stderr).toBe(0);
+  });
+});
```

### Task 2: The launcher, the launch kinds and the launcher's behaviour tests

**Depends on:** Task 1 | **Files:** `src/hooks/launch-hook.sh`, `src/hooks/profiles.ts`, `src/hooks/support-files.ts` (tests: `tests/hooks/profiles.test.ts`, `tests/hooks/launch-hook.test.ts`)

1. Apply `T2-tests`. Run `npx vitest run tests/hooks/profiles.test.ts`: it fails, because `hookLaunchKind` does not exist.
2. Apply `T2-source`.
3. Run `npx vitest run tests/hooks/profiles.test.ts`: passes. Run `npx vitest run tests/hooks/launch-hook.test.ts -t "launch-hook.sh source"`: passes (LF endings, parses in dash and bash). The other tests in that file stay red until Task 3 installs the launcher.
4. Run `shellcheck -s sh src/hooks/launch-hook.sh` when shellcheck is installed: no findings.
5. From `$WT`, run `harness validate` (see the working rules for which binary): passes.
6. Commit `src/hooks/launch-hook.sh`, `src/hooks/profiles.ts`, `src/hooks/support-files.ts` and `tests/hooks/profiles.test.ts` only: `feat(cli): add a hook launcher that finds Node.js off PATH`

<!-- apply: T2-tests -->

```diff
diff --git a/packages/cli/tests/hooks/launch-hook.test.ts b/packages/cli/tests/hooks/launch-hook.test.ts
index 9cb0931..9392806 100644
--- a/packages/cli/tests/hooks/launch-hook.test.ts
+++ b/packages/cli/tests/hooks/launch-hook.test.ts
@@ -1,7 +1,9 @@
 import { afterEach, beforeEach, describe, expect, it } from 'vitest';
+import { spawnSync } from 'node:child_process';
 import * as fs from 'node:fs';
 import * as path from 'node:path';
 import { HOOK_SCRIPTS } from '../../src/hooks/profiles';
+import { SPAWN_BOUND } from '../e2e/support/spawn-bound';
 import { createLaunchFixture, type LaunchFixture } from './launch-fixture';

 const RECOVERY = 'mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path';
@@ -46,4 +48,162 @@ describe.skipIf(process.platform === 'win32')('hook launch', () => {
     const res = fx.run(commands[name]!);
     expect(res.status, res.stderr).toBe(0);
   });
+
+  describe('finding Node.js', () => {
+    const payload = `{"session_id":"s1","pad":"${'x'.repeat(200_000)}"}`;
+    const ran = `RAN:block-no-verify:${payload.length}\n`;
+
+    it.each([
+      ['nvm', '.nvm/versions/node/v22.1.0/bin/node'],
+      ['fnm', '.local/share/fnm/node-versions/v22.1.0/installation/bin/node'],
+      ['asdf', '.asdf/installs/nodejs/22.1.0/bin/node'],
+      ['mise', '.local/share/mise/installs/node/22.1.0/bin/node'],
+      ['nodenv', '.nodenv/versions/22.1.0/bin/node'],
+      ['volta', '.volta/bin/node'],
+    ])('uses a Node.js that only %s provides', (_manager, file) => {
+      fx.linkNode(path.join(fx.home, file));
+      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
+    });
+
+    it('prefers the highest major version, comparing numbers', () => {
+      const nvm = path.join(fx.home, '.nvm/versions/node');
+      fx.brokenNode(path.join(nvm, 'v9.9.9/bin/node'));
+      fx.linkNode(path.join(nvm, 'v22.1.0/bin/node'));
+      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
+    });
+
+    it('skips a recorded path that is gone', () => {
+      fx.recordNode(path.join(fx.root, 'gone', 'node'));
+      fx.linkNode(path.join(fx.bin, 'node'));
+      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
+    });
+
+    it('skips shims that exit 1, and the script still gets its full stdin', () => {
+      const shim = path.join(fx.root, 'shims', 'node');
+      fx.brokenNode(shim);
+      fx.recordNode(shim);
+      fx.brokenNode(path.join(fx.bin, 'node'));
+      fx.linkNode(path.join(fx.home, '.nvm/versions/node/v22.1.0/bin/node'));
+      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
+    });
+
+    it('does not run a recorded program that is not named node', () => {
+      const other = path.join(fx.root, 'other');
+      fs.writeFileSync(other, '#!/bin/sh\necho OTHER\n', { mode: 0o755 });
+      fx.recordNode(other);
+      const res = fx.run(commands['block-no-verify']!);
+      expect(res.status).toBe(2);
+      expect(res.stdout).toBe('');
+    });
+
+    it.each(['2', '7'])('keeps exit code %s of a hook that ran', (code) => {
+      fx.linkNode(path.join(fx.bin, 'node'));
+      const res = fx.run(commands['block-no-verify']!, '{}', { STUB_EXIT: code });
+      expect(res.status).toBe(Number(code));
+      expect(res.stdout).toBe('RAN:block-no-verify:2\n');
+    });
+
+    it('runs again on the next call once the recovery command was followed', () => {
+      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
+      const recovery = /^ {2}(mkdir .*)$/m.exec(fx.run(commands['block-no-verify']!).stderr)![1]!;
+      const terminal = path.join(fx.root, 'terminal');
+      fx.linkNode(path.join(terminal, 'node'));
+      const fixed = fx.run(recovery, '', { PATH: `${terminal}:${fx.bin}` });
+      expect(fixed.status, fixed.stderr).toBe(0);
+      expect(fx.run(commands['block-no-verify']!).status).toBe(0);
+    });
+  });
+
+  describe('when no Node.js works', () => {
+    const log = () => path.join(fx.repo, '.harness', 'metrics', 'hook-launch-failures.jsonl');
+    const records = () =>
+      fs
+        .readFileSync(log(), 'utf-8')
+        .trim()
+        .split('\n')
+        .map((l) => JSON.parse(l) as Record<string, string>);
+
+    it('tells the user once per session, also when hooks run in parallel', async () => {
+      const notify = ['quality-warner', 'sentinel-post', 'adoption-tracker', 'cost-tracker'];
+      const fire = async (session: string) => {
+        const input = JSON.stringify({ session_id: session });
+        const out = await Promise.all(notify.map((n) => fx.start(commands[n]!, input)));
+        return out.filter((o) => o !== '');
+      };
+      const first = await fire('one');
+      expect(first).toHaveLength(1);
+      expect((JSON.parse(first[0]!) as { systemMessage: string }).systemMessage).toContain(
+        RECOVERY
+      );
+      expect(await fire('one')).toHaveLength(0);
+      expect(await fire('two')).toHaveLength(1);
+    });
+
+    it('a PreCompact hook prints nothing and leaves the notice to the next hook', () => {
+      expect(fx.run(commands['pre-compact-state']!).stdout).toBe('');
+      expect(fx.run(commands['quality-warner']!).stdout).toContain('systemMessage');
+    });
+
+    it('records every failure as one parseable line with a reduced session id', () => {
+      fx.run(commands['block-no-verify']!, '{"session_id":"../a\\"b$(x)"}');
+      fx.run(commands['quality-warner']!, `{"session_id": "${'y'.repeat(100)}"}`);
+      fx.run(commands['pre-compact-state']!, 'not json');
+      const at = expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/) as string;
+      expect(records()).toEqual([
+        { at, hook: 'block-no-verify', kind: 'block', session: 'a' },
+        { at, hook: 'quality-warner', kind: 'notify', session: 'y'.repeat(64) },
+        { at, hook: 'pre-compact-state', kind: 'record', session: '' },
+      ]);
+    });
+
+    it('does not write through a symbolic link, and the exit code stays the same', () => {
+      const outside = path.join(fx.root, 'outside');
+      fs.mkdirSync(outside);
+      fs.symlinkSync(outside, path.join(fx.repo, '.harness', 'metrics'));
+      fs.symlinkSync(outside, path.join(fx.repo, '.harness', 'cache'));
+      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
+      expect(fx.run(commands['quality-warner']!).status).toBe(0);
+      expect(fs.readdirSync(outside)).toEqual([]);
+    });
+
+    it('does not write through a symbolic link at the log itself', () => {
+      const outside = path.join(fx.root, 'outside.txt');
+      fs.writeFileSync(outside, '');
+      fs.mkdirSync(path.dirname(log()));
+      fs.symlinkSync(outside, log());
+      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
+      expect(fs.readFileSync(outside, 'utf-8')).toBe('');
+    });
+
+    it('stops appending when the log is over 1 MB', () => {
+      fs.mkdirSync(path.dirname(log()));
+      fs.writeFileSync(log(), 'x'.repeat(1_048_577));
+      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
+      expect(fs.statSync(log()).size).toBe(1_048_577);
+    });
+
+    it('a guard still blocks when the launcher file is missing', () => {
+      fs.rmSync(path.join(fx.hooksDir, 'launch-hook.sh'));
+      const res = fx.run(commands['block-no-verify']!);
+      expect(res.status).toBe(2);
+      expect(res.stderr).toContain('run harness setup');
+    });
+  });
+});
+
+describe('launch-hook.sh source', () => {
+  const source = fs.readFileSync(
+    path.resolve(__dirname, '../../src/hooks/launch-hook.sh'),
+    'utf-8'
+  );
+
+  it('has LF line endings', () => {
+    expect(source).not.toContain('\r');
+  });
+
+  // dash and bash 3.2 are the two shells found as /bin/sh.
+  it.each(['/bin/dash', '/bin/bash'].filter((sh) => fs.existsSync(sh)))('parses in %s', (sh) => {
+    const res = spawnSync(sh, ['-n'], { ...SPAWN_BOUND, input: source, encoding: 'utf-8' });
+    expect({ status: res.status, stderr: res.stderr }).toEqual({ status: 0, stderr: '' });
+  });
 });
diff --git a/packages/cli/tests/hooks/profiles.test.ts b/packages/cli/tests/hooks/profiles.test.ts
index f50e763..246e49c 100644
--- a/packages/cli/tests/hooks/profiles.test.ts
+++ b/packages/cli/tests/hooks/profiles.test.ts
@@ -1,5 +1,5 @@
 import { describe, it, expect } from 'vitest';
-import { PROFILES, HOOK_SCRIPTS } from '../../src/hooks/profiles';
+import { PROFILES, HOOK_SCRIPTS, hookLaunchKind } from '../../src/hooks/profiles';

 describe('profiles', () => {
   it('exports minimal, standard, and strict profiles', () => {
@@ -8,6 +8,16 @@ describe('profiles', () => {
     expect(PROFILES).toHaveProperty('strict');
   });

+  it('exactly the PreToolUse hooks block when they cannot start', () => {
+    for (const { name, event } of HOOK_SCRIPTS) {
+      expect(hookLaunchKind(name) === 'block', name).toBe(event === 'PreToolUse');
+    }
+    expect(hookLaunchKind('quality-warner')).toBe('notify');
+    expect(hookLaunchKind('cost-tracker')).toBe('notify');
+    expect(hookLaunchKind('pre-compact-state')).toBe('record');
+    expect(hookLaunchKind('session-retrospect-gemini')).toBe('record');
+  });
+
   it('minimal is the safety floor: block-no-verify and autonomy-guard (D16)', () => {
     expect(PROFILES.minimal).toEqual(['block-no-verify', 'autonomy-guard']);
   });
```

<!-- apply: T2-source -->

```diff
diff --git a/packages/cli/src/hooks/launch-hook.sh b/packages/cli/src/hooks/launch-hook.sh
new file mode 100644
index 0000000..614ceb2
--- /dev/null
+++ b/packages/cli/src/hooks/launch-hook.sh
@@ -0,0 +1,177 @@
+#!/bin/sh
+# launch-hook.sh <kind> <script>: find a working Node.js and run a harness hook with it.
+#
+# The host runs hook commands with its own environment, where a Node.js that comes from a
+# version manager is often not on PATH. A hook that cannot start exits 127, which the host
+# treats as "carry on", so a guard would silently stop guarding.
+#
+# <kind> says what to do when no Node.js works:
+#   block   a guard: print how to recover on stderr and exit 2, which blocks the tool call
+#   notify  tell the user once per session with a systemMessage, and exit 0
+#   record  exit 0
+# Every failure is appended to .harness/metrics/hook-launch-failures.jsonl.
+#
+# POSIX sh: runs under dash and bash 3.2. Installed by `harness hooks init`; do not edit.
+
+kind=$1
+script=$2
+tried='|'
+
+# Run the hook with the Node.js at $1. Returns only when $1 is not a working Node.js.
+try() {
+  case $1 in
+    /*/node | /*/node.exe | [A-Za-z]:[/\\]*[/\\]node.exe) ;;
+    *) return 0 ;;
+  esac
+  case $tried in *"|$1|"*) return 0 ;; esac
+  tried="$tried$1|"
+  [ -f "$1" ] && [ -x "$1" ] || return 0
+  "$1" "$script"
+  code=$?
+  case $code in 0 | 2) exit "$code" ;; esac
+  # The hook failed. Keep its exit code unless this Node.js cannot run anything.
+  "$1" -e 0 </dev/null >/dev/null 2>&1 && exit "$code"
+  return 0
+}
+
+# Try <dir>/<version>/<suffix> for the highest major version.
+try_newest() {
+  newest=
+  newest_major=-1
+  for entry in "$1"/*; do
+    [ -x "$entry/$2" ] || continue
+    major=${entry##*/}
+    major=${major#v}
+    major=${major%%.*}
+    case $major in '' | *[!0-9]* | ?????*) continue ;; esac
+    if [ "$major" -gt "$newest_major" ]; then
+      newest=$entry/$2
+      newest_major=$major
+    fi
+  done
+  try "$newest"
+}
+
+try_recorded() {
+  [ -n "$HOME" ] && [ -f "$HOME/.harness/node-path" ] || return 0
+  recorded=
+  IFS= read -r recorded 2>/dev/null <"$HOME/.harness/node-path"
+  try "${recorded%"$cr"}"
+}
+
+try_version_managers() {
+  if [ -n "$NVM_DIR" ]; then try_newest "$NVM_DIR/versions/node" bin/node; fi
+  [ -n "$HOME" ] || return 0
+  try_newest "$HOME/.nvm/versions/node" bin/node
+  try_newest "${FNM_DIR:-$HOME/.local/share/fnm}/node-versions" installation/bin/node
+  try_newest "$HOME/Library/Application Support/fnm/node-versions" installation/bin/node
+  try_newest "$HOME/.fnm/node-versions" installation/bin/node
+  try_newest "${ASDF_DATA_DIR:-$HOME/.asdf}/installs/nodejs" bin/node
+  try_newest "${MISE_DATA_DIR:-$HOME/.local/share/mise}/installs/node" bin/node
+  try_newest "${NODENV_ROOT:-$HOME/.nodenv}/versions" bin/node
+  try "$HOME/.volta/bin/node"
+}
+
+try_system_locations() {
+  try /opt/homebrew/bin/node
+  try /usr/local/bin/node
+  try /usr/bin/node
+  try /home/linuxbrew/.linuxbrew/bin/node
+  try '/c/Program Files/nodejs/node.exe'
+}
+
+cr=$(printf '\r')
+try_recorded
+try "$(command -v node 2>/dev/null)"
+try_version_managers
+try_system_locations
+
+# --- No working Node.js ---------------------------------------------------------------------
+
+LC_ALL=C
+hooks_dir=${script%/*}
+harness_dir=${hooks_dir%/*}
+recover='mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path'
+
+# Set $clean to the characters of $1 that are in [A-Za-z0-9_-], at most 64 of them.
+sanitize() {
+  rest=$(printf '%.256s' "$1")
+  clean=
+  while [ -n "$rest" ] && [ "${#clean}" -lt 64 ]; do
+    char=${rest%"${rest#?}"}
+    rest=${rest#?}
+    case $char in [A-Za-z0-9_-]) clean=$clean$char ;; esac
+  done
+}
+
+# Set $session from the payload on stdin; empty when it has no session_id string.
+read_session() {
+  session=
+  payload=$(cat 2>/dev/null)
+  payload=$(printf '%.4096s' "$payload")
+  case $payload in *'"session_id"'*) ;; *) return 0 ;; esac
+  value=${payload#*'"session_id"'}
+  value=${value#*:}
+  value=${value# }
+  case $value in '"'*) ;; *) return 0 ;; esac
+  value=${value#'"'}
+  sanitize "${value%%'"'*}"
+  session=$clean
+}
+
+# True when $1 is a directory that is not a symbolic link, creating it if needed.
+real_dir() {
+  [ ! -L "$1" ] || return 1
+  [ -d "$1" ] || mkdir "$1" 2>/dev/null || [ -d "$1" ]
+}
+
+record_failure() {
+  log=$harness_dir/metrics/hook-launch-failures.jsonl
+  real_dir "$harness_dir" && real_dir "$harness_dir/metrics" || return 0
+  [ ! -L "$log" ] || return 0
+  if [ -e "$log" ]; then
+    [ -f "$log" ] || return 0
+    size=$(wc -c 2>/dev/null <"$log") || return 0
+    [ "$size" -le 1048576 ] || return 0
+  fi
+  at=$(date -u +%Y-%m-%dT%H:%M:%SZ 2>/dev/null)
+  { printf '{"at":"%s","hook":"%s","kind":"%s","session":"%s"}\n' \
+    "$at" "$hook" "$kind" "$session" >>"$log"; } 2>/dev/null
+  return 0
+}
+
+# True for the first caller of this session. Hooks run in parallel, so the create is exclusive.
+claim_notice() {
+  notices=$harness_dir/cache/hook-launch-notice
+  claim=$notices/${session:-unknown}
+  real_dir "$harness_dir" && real_dir "$harness_dir/cache" && real_dir "$notices" || return 0
+  (set -C && : >"$claim") 2>/dev/null && return 0
+  # Taken by another hook: stay quiet. Not writable: say it every time rather than never.
+  [ ! -e "$claim" ] && [ ! -L "$claim" ]
+}
+
+hook=${script##*/}
+sanitize "${hook%.js}"
+hook=$clean
+case $kind in block | notify) ;; *) kind=record ;; esac
+read_session
+record_failure
+
+case $kind in
+  block)
+    cat >&2 <<MESSAGE
+harness: this call was blocked because the "$hook" guard could not start: no working Node.js was found.
+To recover, run this in your own terminal, where node works, then retry (no restart needed):
+  $recover
+If Node.js is not installed, install version 22 or later first.
+To turn the guards off instead, remove the harness entries from .claude/settings.json.
+MESSAGE
+    exit 2
+    ;;
+  notify)
+    if claim_notice; then
+      printf '{"systemMessage":"%s"}\n' "harness hooks are not running in this session: no working Node.js was found. To fix it, run this in your own terminal, where node works: $recover (install Node.js 22 or later first if there is none). Run harness doctor for details."
+    fi
+    ;;
+esac
+exit 0
diff --git a/packages/cli/src/hooks/profiles.ts b/packages/cli/src/hooks/profiles.ts
index e088769..83c3932 100644
--- a/packages/cli/src/hooks/profiles.ts
+++ b/packages/cli/src/hooks/profiles.ts
@@ -51,6 +51,27 @@ export const HOOK_SCRIPTS: HookScript[] = [
   { name: 'sentinel-post', event: 'PostToolUse', matcher: '*', minProfile: 'standard' },
 ];

+/**
+ * What `launch-hook.sh` does when no working Node.js is found.
+ * - block: a guard; exit 2 so the host blocks the call
+ * - notify: tell the user once per session, let the work continue
+ * - record: let the work continue; the host would discard a message
+ */
+export type HookLaunchKind = 'block' | 'notify' | 'record';
+
+const LAUNCH_KIND: Record<HookScript['event'], HookLaunchKind> = {
+  PreToolUse: 'block',
+  PostToolUse: 'notify',
+  Stop: 'notify',
+  PreCompact: 'record',
+};
+
+/** Launch kind of a hook script. Scripts outside HOOK_SCRIPTS (the per-agent ones) record. */
+export function hookLaunchKind(name: string): HookLaunchKind {
+  const script = HOOK_SCRIPTS.find((h) => h.name === name);
+  return script ? LAUNCH_KIND[script.event] : 'record';
+}
+
 const PROFILE_ORDER: HookProfile[] = ['minimal', 'standard', 'strict'];

 function hooksForProfile(profile: HookProfile): string[] {
diff --git a/packages/cli/src/hooks/support-files.ts b/packages/cli/src/hooks/support-files.ts
index 70bf35c..cfb0b77 100644
--- a/packages/cli/src/hooks/support-files.ts
+++ b/packages/cli/src/hooks/support-files.ts
@@ -42,6 +42,12 @@ export const HOOK_SUPPORT_FILES: Record<string, string[]> = {
   ],
 };

+/**
+ * The shell script every generated hook command starts its hook through. It is
+ * installed for every profile and is not a hook itself.
+ */
+export const HOOK_LAUNCHER_FILE = 'launch-hook.sh';
+
 /**
  * Collect the deduplicated set of support files required by the given active
  * hook names.
```

### Task 3: Generate commands that use the launcher, and install it

**Depends on:** Task 2 | **Files:** `src/commands/hooks/init.ts`, `tests/commands/hooks.test.ts` (commits `tests/hooks/launch-fixture.ts` and `tests/hooks/launch-hook.test.ts` too)

1. Apply `T3-tests`. Run `npx vitest run tests/commands/hooks.test.ts -t "initHooks launcher"`: fails, no launcher is installed.
2. Apply `T3-source`.
3. Run `npx vitest run tests/hooks/launch-hook.test.ts tests/commands/hooks.test.ts tests/hooks/hooks-cli-integration.test.ts`: all pass, including the unchanged `buildHookCommand` worktree, non-repository and missing-script tests.
4. Run `npx tsc --noEmit -p .` and `harness validate` as in Task 2.
5. Commit: `fix(cli): start hooks through the launcher and block when a guard cannot start`

<!-- apply: T3-tests -->

```diff
diff --git a/packages/cli/tests/commands/hooks.test.ts b/packages/cli/tests/commands/hooks.test.ts
index 7f791dd..41814e3 100644
--- a/packages/cli/tests/commands/hooks.test.ts
+++ b/packages/cli/tests/commands/hooks.test.ts
@@ -491,6 +491,78 @@ describe('initHooks ESM module marker (MODULE_TYPELESS_PACKAGE_JSON)', () => {
   });
 });

+describe('initHooks launcher', () => {
+  let tmpDir: string;
+
+  beforeEach(() => {
+    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-hooks-launcher-'));
+  });
+
+  afterEach(() => {
+    fs.rmSync(tmpDir, { recursive: true, force: true });
+  });
+
+  const inHooks = (file: string) => path.join(tmpDir, '.harness', 'hooks', file);
+  const shipped = fs.readFileSync(
+    path.resolve(__dirname, '../../src/hooks/launch-hook.sh'),
+    'utf-8'
+  );
+
+  it.each(['minimal', 'standard', 'strict'] as const)(
+    'installs and hashes it for %s',
+    (profile) => {
+      initHooks({ profile, projectDir: tmpDir });
+      expect(fs.readFileSync(inHooks('launch-hook.sh'), 'utf-8')).toBe(shipped);
+      const { fileHashes } = JSON.parse(fs.readFileSync(inHooks('profile.json'), 'utf-8'));
+      expect(fileHashes['launch-hook.sh']).toMatch(/^[0-9a-f]{64}$/);
+    }
+  );
+
+  it('preserves a hand-edited launcher unless forced', () => {
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    fs.appendFileSync(inHooks('launch-hook.sh'), '# mine\n');
+    const kept = initHooks({ profile: 'minimal', projectDir: tmpDir });
+    expect(kept.skippedModified).toEqual(['launch-hook.sh']);
+    expect(fs.readFileSync(inHooks('launch-hook.sh'), 'utf-8')).toBe(`${shipped}# mine\n`);
+    initHooks({ profile: 'minimal', projectDir: tmpDir, force: true });
+    expect(fs.readFileSync(inHooks('launch-hook.sh'), 'utf-8')).toBe(shipped);
+  });
+
+  it('repairs a launcher that a checkout gave CRLF line endings', () => {
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    fs.writeFileSync(inHooks('launch-hook.sh'), shipped.replaceAll('\n', '\r\n'));
+    const result = initHooks({ profile: 'minimal', projectDir: tmpDir });
+    expect(result.skippedModified).toEqual([]);
+    expect(fs.readFileSync(inHooks('launch-hook.sh'), 'utf-8')).toBe(shipped);
+  });
+
+  it('keeps LF endings through .gitattributes and keeps lines already in it', () => {
+    fs.mkdirSync(path.join(tmpDir, '.harness', 'hooks'), { recursive: true });
+    fs.writeFileSync(inHooks('.gitattributes'), '*.js text');
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    expect(fs.readFileSync(inHooks('.gitattributes'), 'utf-8')).toBe(
+      '*.js text\n*.sh text eol=lf\n'
+    );
+  });
+
+  it('writes no machine path into any project file', () => {
+    for (const dir of ['.gemini', '.cursor', '.codex']) fs.mkdirSync(path.join(tmpDir, dir));
+    initHooks({ profile: 'strict', projectDir: tmpDir });
+    const files = fs
+      .readdirSync(tmpDir, { recursive: true, encoding: 'utf-8' })
+      .map((f) => path.join(tmpDir, f))
+      .filter((f) => fs.statSync(f).isFile());
+    expect(files.length).toBeGreaterThan(15);
+    for (const file of files) {
+      const text = fs.readFileSync(file, 'utf-8');
+      for (const machinePath of [process.execPath, os.homedir(), tmpDir]) {
+        expect(text, file).not.toContain(machinePath);
+      }
+    }
+  });
+});
+
 describe('listHooks', () => {
   let tmpDir: string;

```

<!-- apply: T3-source -->

```diff
diff --git a/packages/cli/src/commands/hooks/init.ts b/packages/cli/src/commands/hooks/init.ts
index a8ae806..8146933 100644
--- a/packages/cli/src/commands/hooks/init.ts
+++ b/packages/cli/src/commands/hooks/init.ts
@@ -7,8 +7,8 @@ import {
   installAgentRetrospectHooks,
   type AgentRetrospectResult,
 } from '../../hooks/agent-retrospect';
-import { HOOK_SCRIPTS, PROFILES, type HookProfile } from '../../hooks/profiles';
-import { supportFilesFor } from '../../hooks/support-files';
+import { HOOK_SCRIPTS, PROFILES, hookLaunchKind, type HookProfile } from '../../hooks/profiles';
+import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files';
 import { logger } from '../../output/logger';
 import { stripHarnessHooks } from './owned-entries';

@@ -63,6 +63,30 @@ export function writeHooksModuleMarker(hooksDestDir: string): void {
   );
 }

+const HOOKS_GITATTRIBUTES_LINE = '*.sh text eol=lf';
+
+/**
+ * Keep the launcher's line endings LF in every checkout of `.harness/hooks/`.
+ * With CRLF endings `sh` reports a syntax error as exit 2, which would block
+ * every tool call. Lines an adopter added to the file are kept.
+ */
+export function writeHooksGitattributes(hooksDestDir: string): void {
+  const file = path.join(hooksDestDir, '.gitattributes');
+  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : '';
+  if (existing.split(/\r?\n/).includes(HOOKS_GITATTRIBUTES_LINE)) return;
+  const separator = existing === '' || existing.endsWith('\n') ? '' : '\n';
+  fs.writeFileSync(file, `${existing}${separator}${HOOKS_GITATTRIBUTES_LINE}\n`);
+}
+
+/** The start of every generated command: find the script, and do nothing when there is none. */
+function hookCommandGuards(name: string): string {
+  return (
+    `g="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0; ` +
+    `f="$(dirname "$g")/.harness/hooks/${name}.js"; ` +
+    `[ -f "$f" ] || exit 0; `
+  );
+}
+
 /**
  * Build the settings.json `command` for a hook script.
  *
@@ -87,18 +111,39 @@ export function writeHooksModuleMarker(hooksDestDir: string): void {
  *     (and protect) in worktrees against the main repo's `.harness`.
  *   - `|| exit 0` and `[ -f "$f" ] || exit 0` make the hook a silent no-op
  *     outside a repo, or on a machine without `.harness`, instead of spamming.
- *   - `exec node` replaces the shell so the hook's blocking exit code (2) still
+ *   - `exec` replaces the shell so the hook's blocking exit code (2) still
  *     propagates to Claude Code.
+ *
+ * The hook starts through `launch-hook.sh`, which finds a Node.js that is not on
+ * the host's PATH and applies the hook's launch kind when there is none. Without
+ * the launcher file the command runs `node` directly, and a guard blocks when
+ * that is not possible either. No machine path may appear here: the settings
+ * file is committed and shared.
  */
 export function buildHookCommand(name: string): string {
+  const kind = hookLaunchKind(name);
+  const blockWithoutNode =
+    `command -v node >/dev/null 2>&1 || { echo "harness: this call was blocked because the ` +
+    `${name} guard could not start: .harness/hooks/${HOOK_LAUNCHER_FILE} is missing and node is ` +
+    `not on PATH. To restore it, run harness setup in your own terminal." >&2; exit 2; }; `;
   return (
-    `g="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0; ` +
-    `f="$(dirname "$g")/.harness/hooks/${name}.js"; ` +
-    `[ -f "$f" ] || exit 0; ` +
+    hookCommandGuards(name) +
+    `l="\${f%/*}/${HOOK_LAUNCHER_FILE}"; ` +
+    `[ -f "$l" ] && exec /bin/sh "$l" ${kind} "$f"; ` +
+    (kind === 'block' ? blockWithoutNode : '') +
     `exec node "$f"`
   );
 }

+/** The commands earlier CLI versions generated for a hook script, newest first. */
+export function outdatedHookCommands(name: string): string[] {
+  return [
+    `${hookCommandGuards(name)}exec node "$f"`,
+    `node "$(git rev-parse --show-toplevel)/.harness/hooks/${name}.js"`,
+    `node .harness/hooks/${name}.js`,
+  ];
+}
+
 /**
  * Build the hooks object for .claude/settings.json based on profile.
  */
@@ -159,7 +204,7 @@ export function mergeSettings(
  * file whose current hash no longer matches its recorded hash was hand-edited
  * by the adopter and must not be silently clobbered on regeneration (#902).
  */
-function hashHookContent(content: Buffer | string): string {
+export function hashHookContent(content: Buffer | string): string {
   return crypto.createHash('sha256').update(content).digest('hex');
 }

@@ -167,7 +212,7 @@ function hashHookContent(content: Buffer | string): string {
  * Read the recorded install-time hashes from profile.json, if present.
  * Installs made before hash recording existed return an empty record.
  */
-function readRecordedHashes(profilePath: string): Record<string, string> {
+export function readRecordedHashes(profilePath: string): Record<string, string> {
   try {
     const data = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
     if (data && typeof data.fileHashes === 'object' && data.fileHashes !== null) {
@@ -179,6 +224,25 @@ function readRecordedHashes(profilePath: string): Record<string, string> {
   return {};
 }

+/**
+ * True when an installed file differs from the content harness installed. A file
+ * with no recorded hash cannot be checked and counts as unmodified. The launcher
+ * is compared with LF endings: a checkout that turned them into CRLF broke it,
+ * and re-installing has to repair that.
+ */
+export function isLocallyModified(
+  fileName: string,
+  filePath: string,
+  recordedHashes: Record<string, string>
+): boolean {
+  const recorded = recordedHashes[fileName];
+  if (!recorded) return false;
+  const content = fs.readFileSync(filePath);
+  if (hashHookContent(content) === recorded) return false;
+  if (fileName !== HOOK_LAUNCHER_FILE) return true;
+  return hashHookContent(content.toString('utf-8').replaceAll('\r\n', '\n')) !== recorded;
+}
+
 /**
  * Core init logic, extracted for testing.
  *
@@ -203,24 +267,19 @@ export function initHooks(options: { profile: HookProfile; projectDir: string; f
   // Declare the hooks dir as ESM so Node doesn't reparse each copied .js hook
   // and warn (MODULE_TYPELESS_PACKAGE_JSON) in CommonJS-default adopters.
   writeHooksModuleMarker(hooksDestDir);
+  writeHooksGitattributes(hooksDestDir);

   const profilePath = path.join(hooksDestDir, 'profile.json');
   const recordedHashes = readRecordedHashes(profilePath);
   const skippedModified: string[] = [];

-  const isLocallyModified = (fileName: string, filePath: string): boolean => {
-    const recorded = recordedHashes[fileName];
-    if (!recorded) return false; // pre-hash install — cannot verify, keep legacy refresh behavior
-    return hashHookContent(fs.readFileSync(filePath)) !== recorded;
-  };
-
   // Clean stale scripts before copying (handles profile downgrade), preserving
   // any file the adopter hand-edited since install.
   if (fs.existsSync(hooksDestDir)) {
     for (const entry of fs.readdirSync(hooksDestDir)) {
-      if (!entry.endsWith('.js')) continue;
+      if (!entry.endsWith('.js') && entry !== HOOK_LAUNCHER_FILE) continue;
       const entryPath = path.join(hooksDestDir, entry);
-      if (!force && isLocallyModified(entry, entryPath)) {
+      if (!force && isLocallyModified(entry, entryPath, recordedHashes)) {
         skippedModified.push(entry);
         continue;
       }
@@ -264,6 +323,7 @@ export function initHooks(options: { profile: HookProfile; projectDir: string; f
   for (const supportFile of supportFilesFor(activeNames)) {
     installFile(path.join(sourceDir, supportFile), supportFile);
   }
+  installFile(path.join(sourceDir, HOOK_LAUNCHER_FILE), HOOK_LAUNCHER_FILE);

   // Carry forward recorded hashes for preserved hand-edited files that are no
   // longer in the active set, so they stay flagged (and preserved) next run.
```

### Task 4: Record the running Node.js, and read the failure log

**Depends on:** Task 3 | **Files:** `src/hooks/node-path.ts`, `src/hooks/launch-failures.ts`, `tests/setup.ts` (tests: `tests/hooks/node-path.test.ts`, `tests/hooks/launch-failures.test.ts`)

`tests/setup.ts` replaces `recordNodePath` for the whole suite: a call without a home directory only counts, so no in-process test can write the real one.

1. Apply `T4-tests`. Run `npx vitest run tests/hooks/node-path.test.ts tests/hooks/launch-failures.test.ts`: fails, the modules do not exist.
2. Apply `T4-source`. Run the same command: passes.
3. Run `npx tsc --noEmit -p .` and `harness validate`.
4. Commit: `feat(cli): record the running Node.js and count hook launch failures`

<!-- apply: T4-tests -->

```diff
diff --git a/packages/cli/tests/hooks/launch-failures.test.ts b/packages/cli/tests/hooks/launch-failures.test.ts
new file mode 100644
index 0000000..d373cf9
--- /dev/null
+++ b/packages/cli/tests/hooks/launch-failures.test.ts
@@ -0,0 +1,40 @@
+import { afterEach, beforeEach, describe, expect, it } from 'vitest';
+import * as fs from 'node:fs';
+import * as os from 'node:os';
+import * as path from 'node:path';
+import { readHookLaunchFailures } from '../../src/hooks/launch-failures';
+import { createLaunchFixture } from './launch-fixture';
+
+describe('readHookLaunchFailures', () => {
+  let root: string;
+  const log = () => path.join(root, '.harness', 'metrics', 'hook-launch-failures.jsonl');
+
+  beforeEach(() => {
+    root = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-failures-'));
+    fs.mkdirSync(path.dirname(log()), { recursive: true });
+  });
+  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
+
+  it('is zero without a log', () => {
+    expect(readHookLaunchFailures(root)).toEqual({ count: 0, lastAt: null });
+  });
+
+  it('counts records and skips lines that are not records', () => {
+    const line = (at: string) => JSON.stringify({ at, hook: 'x', kind: 'block', session: '' });
+    fs.writeFileSync(
+      log(),
+      [line('2026-01-01T00:00:00Z'), 'broken', 'null', line('2026-01-02T00:00:00Z'), ''].join('\n')
+    );
+    expect(readHookLaunchFailures(root)).toEqual({ count: 2, lastAt: '2026-01-02T00:00:00Z' });
+  });
+
+  it.skipIf(process.platform === 'win32')('counts what the launcher wrote', () => {
+    const fx = createLaunchFixture('minimal');
+    try {
+      for (const command of Object.values(fx.commands())) fx.run(command);
+      expect(readHookLaunchFailures(fx.repo).count).toBe(2);
+    } finally {
+      fx.cleanup();
+    }
+  });
+});
diff --git a/packages/cli/tests/hooks/node-path.test.ts b/packages/cli/tests/hooks/node-path.test.ts
new file mode 100644
index 0000000..38d6045
--- /dev/null
+++ b/packages/cli/tests/hooks/node-path.test.ts
@@ -0,0 +1,43 @@
+import { afterEach, beforeEach, describe, expect, it } from 'vitest';
+import * as fs from 'node:fs';
+import * as os from 'node:os';
+import * as path from 'node:path';
+import { NODE_PATH_RECOVERY, recordNodePath } from '../../src/hooks/node-path';
+
+describe('recordNodePath', () => {
+  let home: string;
+  const record = () => path.join(home, '.harness', 'node-path');
+
+  beforeEach(() => {
+    home = fs.mkdtempSync(path.join(os.tmpdir(), 'node-path-'));
+  });
+  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));
+
+  it('writes the running Node.js and replaces an older record', () => {
+    fs.mkdirSync(path.join(home, '.harness'));
+    fs.writeFileSync(record(), '/old/node\n');
+    expect(recordNodePath(home)).toBe(true);
+    expect(fs.readFileSync(record(), 'utf-8')).toBe(`${process.execPath}\n`);
+  });
+
+  it('ignores a home it cannot write to', () => {
+    fs.writeFileSync(path.join(home, '.harness'), 'a file');
+    expect(recordNodePath(home)).toBe(false);
+  });
+
+  it('keeps the record when the running program is not named node', () => {
+    const original = process.execPath;
+    process.execPath = '/opt/other/bun';
+    try {
+      expect(recordNodePath(home)).toBe(false);
+    } finally {
+      process.execPath = original;
+    }
+    expect(fs.existsSync(record())).toBe(false);
+  });
+
+  it('the launcher prints the same recovery command', () => {
+    const launcher = path.resolve(__dirname, '../../src/hooks/launch-hook.sh');
+    expect(fs.readFileSync(launcher, 'utf-8')).toContain(`recover='${NODE_PATH_RECOVERY}'`);
+  });
+});
diff --git a/packages/cli/tests/setup.ts b/packages/cli/tests/setup.ts
index 26fdb14..a33166d 100644
--- a/packages/cli/tests/setup.ts
+++ b/packages/cli/tests/setup.ts
@@ -5,6 +5,8 @@
 // Tests that need to verify production defaults (in-session) override
 // this in their own beforeEach by deleting or reassigning the env var.

+import { vi } from 'vitest';
+
 if (!process.env.HARNESS_CRAFT_LLM) {
   process.env.HARNESS_CRAFT_LLM = 'mock';
 }
@@ -18,3 +20,16 @@ if (!process.env.HARNESS_CRAFT_LLM) {
 if (!process.env.DO_NOT_TRACK) {
   process.env.DO_NOT_TRACK = '1';
 }
+
+// The commands that install hooks record the running Node.js in `~/.harness/node-path`.
+// No test may write the real home directory, so a call without an explicit home only
+// counts; a call that names one does the real thing.
+vi.mock('../src/hooks/node-path', async (importOriginal) => {
+  const actual = await importOriginal<typeof import('../src/hooks/node-path')>();
+  return {
+    ...actual,
+    recordNodePath: vi.fn((homeDir?: string) =>
+      homeDir === undefined ? false : actual.recordNodePath(homeDir)
+    ),
+  };
+});
```

<!-- apply: T4-source -->

```diff
diff --git a/packages/cli/src/hooks/launch-failures.ts b/packages/cli/src/hooks/launch-failures.ts
new file mode 100644
index 0000000..e77d97b
--- /dev/null
+++ b/packages/cli/src/hooks/launch-failures.ts
@@ -0,0 +1,40 @@
+import * as fs from 'node:fs';
+import * as path from 'node:path';
+
+export interface HookLaunchFailures {
+  count: number;
+  /** UTC time of the last failure, or null when there is none. */
+  lastAt: string | null;
+}
+
+const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
+
+function failureTime(line: string): string | null {
+  try {
+    const record = JSON.parse(line) as { at?: unknown } | null;
+    return typeof record?.at === 'string' && UTC_TIME.test(record.at) ? record.at : null;
+  } catch {
+    return null;
+  }
+}
+
+/**
+ * Count the launch failures `launch-hook.sh` recorded in a project. `projectRoot`
+ * is the main checkout: linked worktrees run its hooks and share its log. Lines
+ * that are not launch records are not counted; a missing log is zero failures.
+ */
+export function readHookLaunchFailures(projectRoot: string): HookLaunchFailures {
+  const log = path.join(projectRoot, '.harness', 'metrics', 'hook-launch-failures.jsonl');
+  let text: string;
+  try {
+    if (!fs.lstatSync(log).isFile()) return { count: 0, lastAt: null };
+    text = fs.readFileSync(log, 'utf-8');
+  } catch {
+    return { count: 0, lastAt: null };
+  }
+  const times = text
+    .split('\n')
+    .map(failureTime)
+    .filter((at): at is string => at !== null);
+  return { count: times.length, lastAt: times.at(-1) ?? null };
+}
diff --git a/packages/cli/src/hooks/node-path.ts b/packages/cli/src/hooks/node-path.ts
new file mode 100644
index 0000000..470bddf
--- /dev/null
+++ b/packages/cli/src/hooks/node-path.ts
@@ -0,0 +1,29 @@
+import * as fs from 'node:fs';
+import * as os from 'node:os';
+import * as path from 'node:path';
+
+/**
+ * What a person runs in their own terminal when no hook can find Node.js.
+ * `launch-hook.sh` prints the same text.
+ */
+export const NODE_PATH_RECOVERY =
+  'mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path';
+
+/**
+ * Record the running Node.js in `~/.harness/node-path`, the first place
+ * `launch-hook.sh` looks. The path belongs to this machine, so it is kept in the
+ * user's home and never in a project file. Returns false when nothing was
+ * recorded; that is not an error, because the launcher has other candidates.
+ */
+export function recordNodePath(homeDir: string = os.homedir()): boolean {
+  // The launcher accepts only programs with these names.
+  if (!/[\\/]node(\.exe)?$/.test(process.execPath)) return false;
+  try {
+    const dir = path.join(homeDir, '.harness');
+    fs.mkdirSync(dir, { recursive: true });
+    fs.writeFileSync(path.join(dir, 'node-path'), `${process.execPath}\n`);
+    return true;
+  } catch {
+    return false;
+  }
+}
```

### Task 5: Replace earlier commands in place

**Depends on:** Task 3 | **Files:** `src/commands/hooks/owned-entries.ts`, `src/commands/hooks/add.ts`, `src/hooks/agent-retrospect.ts` (tests: `tests/commands/hooks.test.ts`, `tests/hooks/agent-retrospect.test.ts`)

1. Apply `T5-tests`. Run `npx vitest run tests/commands/hooks.test.ts tests/hooks/agent-retrospect.test.ts`: the "replaces the earlier command" cases fail with a second entry, and the launcher cases of `addHooks` fail.
2. Apply `T5-source`. Run the same command: passes.
3. Run `npx tsc --noEmit -p .`, `harness validate` and `harness check-deps`.
4. Commit: `fix(cli): replace earlier hook commands instead of adding a second entry`

<!-- apply: T5-tests -->

```diff
diff --git a/packages/cli/tests/commands/hooks.test.ts b/packages/cli/tests/commands/hooks.test.ts
index 41814e3..e30f3ca 100644
--- a/packages/cli/tests/commands/hooks.test.ts
+++ b/packages/cli/tests/commands/hooks.test.ts
@@ -9,6 +9,7 @@ import {
   buildSettingsHooks,
   buildHookCommand,
   mergeSettings,
+  outdatedHookCommands,
 } from '../../src/commands/hooks/init';
 import { listHooks } from '../../src/commands/hooks/list';
 import { removeHooks } from '../../src/commands/hooks/remove';
@@ -929,4 +930,74 @@ describe('addHooks', () => {
     expect(settings.permissions).toEqual({ allow: ['Read'] });
     expect(settings.hooks).toBeDefined();
   });
+
+  it('installs the launcher, and records its hash only in a profile install', () => {
+    const launcher = path.join(tmpDir, '.harness', 'hooks', 'launch-hook.sh');
+    const profilePath = path.join(tmpDir, '.harness', 'hooks', 'profile.json');
+    addHooks('cost-tracker', tmpDir);
+    expect(fs.existsSync(launcher)).toBe(true);
+    expect(fs.existsSync(profilePath)).toBe(false);
+
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    const installed = fs.readFileSync(profilePath, 'utf-8');
+    const fileHashes = JSON.parse(installed).fileHashes as Record<string, string>;
+    delete fileHashes['launch-hook.sh'];
+    fs.writeFileSync(profilePath, JSON.stringify({ profile: 'minimal', fileHashes }));
+    fs.rmSync(launcher);
+    addHooks('cost-tracker', tmpDir);
+    expect(JSON.parse(fs.readFileSync(profilePath, 'utf-8'))).toEqual(JSON.parse(installed));
+  });
+
+  it('keeps a hand-edited launcher', () => {
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    const launcher = path.join(tmpDir, '.harness', 'hooks', 'launch-hook.sh');
+    fs.appendFileSync(launcher, '# mine\n');
+    addHooks('cost-tracker', tmpDir);
+    expect(fs.readFileSync(launcher, 'utf-8')).toMatch(/# mine\n$/);
+  });
+
+  it.each(outdatedHookCommands('sentinel-pre'))('replaces the earlier command %s', (old) => {
+    const claudeDir = path.join(tmpDir, '.claude');
+    fs.mkdirSync(claudeDir, { recursive: true });
+    const mine = { type: 'command', command: 'echo mine' };
+    const group = (matcher: string, command: string) => ({
+      matcher,
+      hooks: [{ type: 'command', command }],
+    });
+    const current = buildHookCommand('sentinel-pre');
+    fs.writeFileSync(
+      path.join(claudeDir, 'settings.json'),
+      JSON.stringify({
+        hooks: {
+          PreToolUse: [
+            { matcher: '*', hooks: [mine, { type: 'command', command: old, timeout: 5 }] },
+            group('*', current), // the duplicate an earlier `hooks add` could leave
+            group('Bash', old), // the same hook under a matcher the user chose
+          ],
+        },
+      })
+    );
+    addHooks('sentinel-pre', tmpDir);
+    const settings = JSON.parse(fs.readFileSync(path.join(claudeDir, 'settings.json'), 'utf-8'));
+    expect(settings.hooks.PreToolUse).toEqual([
+      { matcher: '*', hooks: [mine, { type: 'command', command: current, timeout: 5 }] },
+      group('Bash', current),
+    ]);
+  });
+
+  it('initHooks replaces every earlier command', () => {
+    const claudeDir = path.join(tmpDir, '.claude');
+    fs.mkdirSync(claudeDir, { recursive: true });
+    const PreToolUse = outdatedHookCommands('block-no-verify').map((command) => ({
+      matcher: 'Bash',
+      hooks: [{ type: 'command', command }],
+    }));
+    fs.writeFileSync(
+      path.join(claudeDir, 'settings.json'),
+      JSON.stringify({ hooks: { PreToolUse } })
+    );
+    initHooks({ profile: 'minimal', projectDir: tmpDir });
+    const settings = JSON.parse(fs.readFileSync(path.join(claudeDir, 'settings.json'), 'utf-8'));
+    expect(settings.hooks).toEqual(buildSettingsHooks('minimal'));
+  });
 });
diff --git a/packages/cli/tests/hooks/agent-retrospect.test.ts b/packages/cli/tests/hooks/agent-retrospect.test.ts
index 912848d..1d40360 100644
--- a/packages/cli/tests/hooks/agent-retrospect.test.ts
+++ b/packages/cli/tests/hooks/agent-retrospect.test.ts
@@ -9,7 +9,7 @@ import {
   writeCodexNotifyHook,
   RETROSPECT_HOOK_ENTRY_NAME,
 } from '../../src/hooks/agent-retrospect';
-import { initHooks } from '../../src/commands/hooks/init';
+import { buildHookCommand, initHooks, outdatedHookCommands } from '../../src/commands/hooks/init';

 /**
  * Unit tests for the multi-agent session-retrospect wiring. Each writer must
@@ -104,6 +104,42 @@ describe('agent-retrospect writers', () => {
     });
   });

+  describe('a command from an earlier CLI version', () => {
+    const write = (p: string, cfg: unknown) => {
+      fs.mkdirSync(path.dirname(p), { recursive: true });
+      fs.writeFileSync(p, JSON.stringify(cfg));
+    };
+    const read = (p: string) => JSON.parse(fs.readFileSync(p, 'utf-8'));
+    const theirs = { command: './theirs.sh' };
+
+    it('is replaced in place for Gemini', () => {
+      const p = path.join(dir, '.gemini', 'settings.json');
+      const [old] = outdatedHookCommands('session-retrospect-gemini');
+      const current = buildHookCommand('session-retrospect-gemini');
+      const entry = { type: 'command', command: old, name: RETROSPECT_HOOK_ENTRY_NAME };
+      write(p, { hooks: { SessionEnd: [{ hooks: [theirs, entry] }] } });
+      expect(writeGeminiSessionEndHook(p, current)).toBe('installed');
+      expect(read(p).hooks.SessionEnd).toEqual([
+        { hooks: [theirs, { ...entry, command: current }] },
+      ]);
+      expect(writeGeminiSessionEndHook(p, current)).toBe('skipped');
+    });
+
+    it('is replaced in place for Cursor, and a duplicate is removed', () => {
+      const p = path.join(dir, '.cursor', 'hooks.json');
+      const [old] = outdatedHookCommands('session-retrospect-cursor');
+      const current = buildHookCommand('session-retrospect-cursor');
+      const stop = [{ command: old }, theirs, { command: current }];
+      write(p, { version: 1, hooks: { stop, sessionEnd: [{ command: old }] } });
+      expect(writeCursorRetrospectHooks(p, current)).toBe('installed');
+      expect(read(p).hooks).toEqual({
+        stop: [{ command: current }, theirs],
+        sessionEnd: [{ command: current }],
+      });
+      expect(writeCursorRetrospectHooks(p, current)).toBe('skipped');
+    });
+  });
+
   describe('Cursor (.cursor/hooks.json)', () => {
     it('writes version 1 and both stop + sessionEnd command entries', () => {
       const p = path.join(dir, '.cursor', 'hooks.json');
```

<!-- apply: T5-source -->

```diff
diff --git a/packages/cli/src/commands/hooks/add.ts b/packages/cli/src/commands/hooks/add.ts
index be5b6b6..1381a09 100644
--- a/packages/cli/src/commands/hooks/add.ts
+++ b/packages/cli/src/commands/hooks/add.ts
@@ -2,9 +2,18 @@ import { Command } from 'commander';
 import * as fs from 'node:fs';
 import * as path from 'node:path';
 import { HOOK_SCRIPTS } from '../../hooks/profiles';
-import { supportFilesFor } from '../../hooks/support-files';
+import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files';
 import { logger } from '../../output/logger';
-import { buildHookCommand, resolveHookSourceDir, writeHooksModuleMarker } from './init';
+import {
+  buildHookCommand,
+  hashHookContent,
+  isLocallyModified,
+  readRecordedHashes,
+  resolveHookSourceDir,
+  writeHooksGitattributes,
+  writeHooksModuleMarker,
+} from './init';
+import { replaceHookCommand } from './owned-entries';

 const ALIASES: Record<string, string[]> = {
   sentinel: ['sentinel-pre', 'sentinel-post'],
@@ -26,14 +35,7 @@ function readJson(p: string): JsonObject {
 function registerHook(s: JsonObject, ev: string, matcher: string, name: string): void {
   if (!s.hooks[ev]) s.hooks[ev] = [];
   const cmd = buildHookCommand(name);
-  // A user's group may have any shape (#1931: harness owns only its own
-  // entries): one without a `hooks` list cannot hold this entry, so skip it.
-  const registered = (s.hooks[ev] as unknown[]).some(
-    (e) =>
-      Array.isArray((e as JsonObject | null)?.hooks) &&
-      (e as JsonObject).hooks.some((h: JsonObject | null) => h?.command === cmd)
-  );
-  if (!registered) {
+  if (replaceHookCommand(s.hooks[ev], name, cmd) === 'absent') {
     s.hooks[ev].push({ matcher, hooks: [{ type: 'command', command: cmd }] });
   }
 }
@@ -58,6 +60,24 @@ function assertMergeable(settings: JsonObject, events: string[]): void {
   }
 }

+/**
+ * Install or refresh the launcher the generated commands start hooks through,
+ * keeping one the adopter edited by hand.
+ */
+function installLauncher(srcDir: string, destDir: string): void {
+  const dest = path.join(destDir, HOOK_LAUNCHER_FILE);
+  const profilePath = path.join(destDir, 'profile.json');
+  const hashes = readRecordedHashes(profilePath);
+  if (fs.existsSync(dest) && isLocallyModified(HOOK_LAUNCHER_FILE, dest, hashes)) return;
+  const content = fs.readFileSync(path.join(srcDir, HOOK_LAUNCHER_FILE));
+  fs.writeFileSync(dest, content);
+  // Record the hash only beside the others: without them this is not a profile install.
+  if (Object.keys(hashes).length === 0) return;
+  const fileHashes = { ...hashes, [HOOK_LAUNCHER_FILE]: hashHookContent(content) };
+  const profile = readJson(profilePath);
+  fs.writeFileSync(profilePath, JSON.stringify({ ...profile, fileHashes }, null, 2) + '\n');
+}
+
 export function addHooks(hookName: string, projectDir: string): AddResult {
   const names = ALIASES[hookName] ?? [hookName];
   const result: AddResult = { added: [], alreadyInstalled: [], notFound: [] };
@@ -77,6 +97,8 @@ export function addHooks(hookName: string, projectDir: string): AddResult {
   // Declare the hooks dir as ESM so Node doesn't reparse each copied .js hook
   // and warn (MODULE_TYPELESS_PACKAGE_JSON) in CommonJS-default adopters.
   writeHooksModuleMarker(destDir);
+  writeHooksGitattributes(destDir);
+  installLauncher(srcDir, destDir);
   fs.mkdirSync(claudeDir, { recursive: true });

   for (const name of names) {
diff --git a/packages/cli/src/commands/hooks/owned-entries.ts b/packages/cli/src/commands/hooks/owned-entries.ts
index b6c3c98..090f561 100644
--- a/packages/cli/src/commands/hooks/owned-entries.ts
+++ b/packages/cli/src/commands/hooks/owned-entries.ts
@@ -69,3 +69,49 @@ function stripEventGroups(groups: unknown[]): unknown[] | undefined {
   }
   return keptGroups.length === 0 && strippedGroup ? undefined : keptGroups;
 }
+
+export type ReplaceResult = 'absent' | 'current' | 'replaced';
+
+/** True when an entry runs the harness script `<name>.js`. */
+function runsHookScript(entry: unknown, name: string): entry is HookEntry {
+  return (
+    isHarnessHookEntry(entry) &&
+    ((entry as HookEntry).command as string).includes(`.harness/hooks/${name}.js`)
+  );
+}
+
+/** Filter one item of an event's list: a matcher group, or a bare entry. False drops the item. */
+function keepItem(item: unknown, keep: (entry: unknown, matcher: unknown) => boolean): boolean {
+  if (!isPlainObject(item) || !Array.isArray((item as MatcherGroup).hooks)) {
+    return keep(item, undefined);
+  }
+  const before = (item as MatcherGroup).hooks as unknown[];
+  const after = before.filter((entry) => keep(entry, item.matcher));
+  if (after.length !== before.length) item.hooks = after;
+  return after.length > 0 || before.length === 0;
+}
+
+/**
+ * Point every entry of one event's list that runs `<name>.js` at `command`, in
+ * place. The list holds matcher groups (Claude Code, Gemini) or bare entries
+ * (Cursor). An entry that would then repeat an earlier one under the same
+ * matcher is removed, with its group when that empties it; the same hook under
+ * another matcher is kept. Everything else, including a group of any other
+ * shape, is the user's and stays as it is.
+ */
+export function replaceHookCommand(list: unknown[], name: string, command: string): ReplaceResult {
+  const matchers = new Set<unknown>();
+  let changed = false;
+  const keepEntry = (entry: unknown, matcher: unknown): boolean => {
+    if (!runsHookScript(entry, name)) return true;
+    const repeated = matchers.has(matcher);
+    matchers.add(matcher);
+    if (repeated || entry.command !== command) changed = true;
+    entry.command = command;
+    return !repeated;
+  };
+  const kept = list.filter((item) => keepItem(item, keepEntry));
+  if (kept.length !== list.length) list.splice(0, list.length, ...kept);
+  if (matchers.size === 0) return 'absent';
+  return changed ? 'replaced' : 'current';
+}
diff --git a/packages/cli/src/hooks/agent-retrospect.ts b/packages/cli/src/hooks/agent-retrospect.ts
index 52da66f..726fe8a 100644
--- a/packages/cli/src/hooks/agent-retrospect.ts
+++ b/packages/cli/src/hooks/agent-retrospect.ts
@@ -31,6 +31,7 @@
  */
 import * as fs from 'node:fs';
 import * as path from 'node:path';
+import { replaceHookCommand } from '../commands/hooks/owned-entries';

 /** Stable identifier written into JSON hook entries so re-runs recognize ours. */
 export const RETROSPECT_HOOK_ENTRY_NAME = 'harness-session-retrospect';
@@ -131,7 +132,8 @@ function hasUnmergeableHooks(config: JsonObject, events: readonly string[]): boo

 /**
  * Wire the SessionEnd trigger into `.gemini/settings.json`. Preserves all other
- * settings and all other hook events; idempotent by name/command. An existing
+ * settings and all other hook events; idempotent by name/command, and an entry
+ * with the command of an earlier CLI version is updated in place. An existing
  * file that is not a JSON object is reported as a `conflict` and left untouched
  * rather than overwritten.
  */
@@ -147,7 +149,12 @@ export function writeGeminiSessionEndHook(
   if (!settings.hooks.SessionEnd) settings.hooks.SessionEnd = [];

   const sessionEnd = settings.hooks.SessionEnd as JsonObject[];
-  if (hasRetrospectEntry(sessionEnd, command)) {
+  const replaced = replaceHookCommand(sessionEnd, 'session-retrospect-gemini', command);
+  if (replaced === 'replaced') {
+    writeJsonObject(settingsPath, settings);
+    return 'installed';
+  }
+  if (replaced === 'current' || hasRetrospectEntry(sessionEnd, command)) {
     return 'skipped';
   }

@@ -162,7 +169,8 @@ export function writeGeminiSessionEndHook(

 /**
  * Wire the `stop` + `sessionEnd` triggers into `.cursor/hooks.json`. Preserves
- * the existing version and any other events/entries; idempotent by command. An
+ * the existing version and any other events/entries; idempotent by command, and an
+ * entry with the command of an earlier CLI version is updated in place. An
  * existing file that is not a JSON object is reported as a `conflict` and left
  * untouched rather than overwritten.
  */
@@ -181,7 +189,9 @@ export function writeCursorRetrospectHooks(
   for (const event of ['stop', 'sessionEnd'] as const) {
     if (!config.hooks[event]) config.hooks[event] = [];
     const entries = config.hooks[event] as JsonObject[];
-    if (!hasRetrospectEntry(entries, command)) {
+    const replaced = replaceHookCommand(entries, 'session-retrospect-cursor', command);
+    if (replaced === 'replaced') changed = true;
+    if (replaced === 'absent' && !hasRetrospectEntry(entries, command)) {
       entries.push({ command });
       changed = true;
     }
```

### Task 6: Record the path in the five commands

**Depends on:** Tasks 4, 5 | **Files:** `src/commands/hooks/init.ts`, `src/commands/hooks/add.ts`, `src/commands/setup.ts`, `src/commands/update.ts`, `src/commands/init-minimal.ts` and their tests

More than three files, but the same two lines in each: an import and a call after the hooks are installed.

1. Apply `T6-tests`. Run `npx vitest run tests/commands/hooks.test.ts tests/commands/setup-cov544b.test.ts tests/commands/update.test.ts tests/commands/init-minimal.test.ts`: one failure for each of the five commands, `expected "vi.fn()" to be called`.
2. Apply `T6-source`. Run the same command: passes.
3. Run `npx tsc --noEmit -p .` and `harness validate`.
4. Commit: `feat(cli): record the running Node.js when hooks are installed`

<!-- apply: T6-tests -->

```diff
diff --git a/packages/cli/tests/commands/hooks.test.ts b/packages/cli/tests/commands/hooks.test.ts
index e30f3ca..0dca1af 100644
--- a/packages/cli/tests/commands/hooks.test.ts
+++ b/packages/cli/tests/commands/hooks.test.ts
@@ -1,4 +1,4 @@
-import { describe, it, expect, beforeEach, afterEach } from 'vitest';
+import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
 import * as fs from 'node:fs';
 import * as path from 'node:path';
 import * as os from 'node:os';
@@ -14,6 +14,7 @@ import {
 import { listHooks } from '../../src/commands/hooks/list';
 import { removeHooks } from '../../src/commands/hooks/remove';
 import { addHooks } from '../../src/commands/hooks/add';
+import { recordNodePath } from '../../src/hooks/node-path';
 import { SPAWN_BOUND, commandSucceeds, exitStatusOf } from '../e2e/support/spawn-bound';

 describe('createHooksCommand', () => {
@@ -1001,3 +1002,32 @@ describe('addHooks', () => {
     expect(settings.hooks).toEqual(buildSettingsHooks('minimal'));
   });
 });
+
+describe('recording the running Node.js', () => {
+  let dir: string;
+
+  beforeEach(() => {
+    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-hooks-record-'));
+    vi.mocked(recordNodePath).mockClear();
+  });
+
+  afterEach(() => {
+    vi.restoreAllMocks();
+    fs.rmSync(dir, { recursive: true, force: true });
+  });
+
+  it.each([[['init', '--profile', 'minimal']], [['add', 'cost-tracker']]])(
+    'hooks %j records it',
+    async (args) => {
+      vi.spyOn(process, 'cwd').mockReturnValue(dir);
+      await createHooksCommand().parseAsync(args, { from: 'user' });
+      expect(recordNodePath).toHaveBeenCalledTimes(1);
+    }
+  );
+
+  it('initHooks and addHooks themselves do not touch the home directory', () => {
+    initHooks({ profile: 'minimal', projectDir: dir });
+    addHooks('cost-tracker', dir);
+    expect(recordNodePath).not.toHaveBeenCalled();
+  });
+});
diff --git a/packages/cli/tests/commands/init-minimal.test.ts b/packages/cli/tests/commands/init-minimal.test.ts
index e0b4dc5..7596afd 100644
--- a/packages/cli/tests/commands/init-minimal.test.ts
+++ b/packages/cli/tests/commands/init-minimal.test.ts
@@ -5,6 +5,7 @@ import * as fs from 'node:fs';
 import * as os from 'node:os';
 import { runMinimalInit, buildUpgradePath } from '../../src/commands/init-minimal';
 import { runCheckArch } from '../../src/commands/check-arch';
+import { recordNodePath } from '../../src/hooks/node-path';
 import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

 /** A temp git repo so the pre-commit verification loop can be installed. */
@@ -54,6 +55,7 @@ describe('runMinimalInit (ADR 0101)', () => {
       );
       expect(JSON.stringify(settings.hooks)).toContain('block-no-verify');
       expect(JSON.stringify(settings.hooks)).toContain('autonomy-guard');
+      expect(recordNodePath).toHaveBeenCalled();
     } finally {
       fs.rmSync(dir, { recursive: true, force: true });
     }
diff --git a/packages/cli/tests/commands/setup-cov544b.test.ts b/packages/cli/tests/commands/setup-cov544b.test.ts
index 869e68e..1f87257 100644
--- a/packages/cli/tests/commands/setup-cov544b.test.ts
+++ b/packages/cli/tests/commands/setup-cov544b.test.ts
@@ -51,6 +51,7 @@ vi.mock('fs', async (importOriginal) => {

 import { createSetupCommand, runSetup } from '../../src/commands/setup';
 import { initHooks } from '../../src/commands/hooks/init';
+import { recordNodePath } from '../../src/hooks/node-path';

 describe('setup command action + branches (cov544b)', () => {
   const originalVersion = process.version;
@@ -101,6 +102,7 @@ describe('setup command action + branches (cov544b)', () => {
     // ensureHooks initHooks success branch
     expect(initHooks).toHaveBeenCalled();
     expect(out).toContain('Installed 2 hooks (standard profile)');
+    expect(recordNodePath).toHaveBeenCalled();
   });

   it('action exits 1 and omits "Setup complete" when Node is too old', async () => {
diff --git a/packages/cli/tests/commands/update.test.ts b/packages/cli/tests/commands/update.test.ts
index 40c6766..ce230b6 100644
--- a/packages/cli/tests/commands/update.test.ts
+++ b/packages/cli/tests/commands/update.test.ts
@@ -57,6 +57,7 @@ vi.mock('../../src/commands/hooks/init', () => ({
   initHooks: vi.fn(() => ({ copiedScripts: [] })),
 }));

+import { recordNodePath } from '../../src/hooks/node-path';
 import { execFileSync, execFile } from 'node:child_process';
 import { realpathSync, existsSync, readFileSync } from 'node:fs';

@@ -643,7 +644,8 @@ describe('update command', () => {
       expect(mockExit).toHaveBeenCalledWith(2);
     });

-    it('reports all packages up to date when no updates available', async () => {
+    it('refreshes hooks and records Node.js when all packages are up to date', async () => {
+      mockedExistsSync.mockImplementation((p) => String(p).endsWith('harness.config.json'));
       // getInstalledPackages
       mockedExecFileSync.mockReturnValueOnce(
         JSON.stringify({
@@ -676,6 +678,8 @@ describe('update command', () => {
       await expect(program.parseAsync(['node', 'test', 'update'])).rejects.toThrow('process.exit');

       expect(mockExit).toHaveBeenCalledWith(0);
+      expect(recordNodePath).toHaveBeenCalled();
+      mockedExistsSync.mockReturnValue(false);
     });

     // A FAILED REGISTRY LOOKUP IS NOT A PASS. `checkAllPackages` used to
diff --git a/packages/cli/tests/e2e/init-minimal-first-commit.e2e.test.ts b/packages/cli/tests/e2e/init-minimal-first-commit.e2e.test.ts
index adc4796..0759412 100644
--- a/packages/cli/tests/e2e/init-minimal-first-commit.e2e.test.ts
+++ b/packages/cli/tests/e2e/init-minimal-first-commit.e2e.test.ts
@@ -40,6 +40,8 @@ describe.skipIf(skipUnlessBinPosix)('init --tier minimal → first commit (spawn
     env = {
       ...process.env,
       PATH: `${shimDir}${path.delimiter}${process.env.PATH ?? ''}`,
+      // `init` records the running Node.js in the home directory: use a temp one.
+      HOME: shimDir,
       HARNESS_NO_UPDATE_CHECK: '1',
       DO_NOT_TRACK: '1',
     };
```

<!-- apply: T6-source -->

```diff
diff --git a/packages/cli/src/commands/hooks/add.ts b/packages/cli/src/commands/hooks/add.ts
index 1381a09..461045c 100644
--- a/packages/cli/src/commands/hooks/add.ts
+++ b/packages/cli/src/commands/hooks/add.ts
@@ -1,6 +1,7 @@
 import { Command } from 'commander';
 import * as fs from 'node:fs';
 import * as path from 'node:path';
+import { recordNodePath } from '../../hooks/node-path';
 import { HOOK_SCRIPTS } from '../../hooks/profiles';
 import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files';
 import { logger } from '../../output/logger';
@@ -145,6 +146,7 @@ export function createAddCommand(): Command {
       const projectDir = process.cwd();
       try {
         const res = addHooks(hookName, projectDir);
+        recordNodePath();
         if (cmd.optsWithGlobals().json) {
           console.log(JSON.stringify(res));
           return;
diff --git a/packages/cli/src/commands/hooks/init.ts b/packages/cli/src/commands/hooks/init.ts
index 8146933..9e88875 100644
--- a/packages/cli/src/commands/hooks/init.ts
+++ b/packages/cli/src/commands/hooks/init.ts
@@ -7,6 +7,7 @@ import {
   installAgentRetrospectHooks,
   type AgentRetrospectResult,
 } from '../../hooks/agent-retrospect';
+import { recordNodePath } from '../../hooks/node-path';
 import { HOOK_SCRIPTS, PROFILES, hookLaunchKind, type HookProfile } from '../../hooks/profiles';
 import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files';
 import { logger } from '../../output/logger';
@@ -420,6 +421,7 @@ export function createInitCommand(): Command {

       try {
         const result = initHooks({ profile, projectDir, force: opts.force === true });
+        recordNodePath();

         if (globalOpts.json) {
           console.log(
diff --git a/packages/cli/src/commands/init-minimal.ts b/packages/cli/src/commands/init-minimal.ts
index b02be13..17e5f26 100644
--- a/packages/cli/src/commands/init-minimal.ts
+++ b/packages/cli/src/commands/init-minimal.ts
@@ -7,6 +7,7 @@ import { Ok, Err, generateAgentsMap, ArchBaselineManager } from '@harness-engine
 import { logger } from '../output/logger';
 import { CLIError, ExitCode } from '../utils/errors';
 import { initHooks } from './hooks/init';
+import { recordNodePath } from '../hooks/node-path';
 import { ensureHarnessGitignore } from '../templates/post-write';
 import { decideReinit } from './init-tier';

@@ -205,6 +206,7 @@ async function writeRepoGuide(cwd: string): Promise<MinimalArtifact> {

 function installPermissionBoundary(cwd: string, force: boolean): MinimalArtifact {
   const result = initHooks({ profile: 'minimal', projectDir: cwd, force });
+  recordNodePath();
   const files = [
     path.relative(cwd, result.settingsPath).replaceAll('\\', '/'),
     ...result.copiedScripts.map((s) => `.harness/hooks/${s}.js`),
diff --git a/packages/cli/src/commands/setup.ts b/packages/cli/src/commands/setup.ts
index e764a35..5f6e09b 100644
--- a/packages/cli/src/commands/setup.ts
+++ b/packages/cli/src/commands/setup.ts
@@ -11,6 +11,7 @@ import { ExitCode } from '../utils/errors';
 import { readMcpConfig, writeMcpEntry, writeOpencodeMcpEntry } from '../integrations/config';
 import { INTEGRATION_REGISTRY } from '../integrations/registry';
 import { initHooks } from './hooks/init';
+import { recordNodePath } from '../hooks/node-path';
 import type { HookProfile } from '../hooks/profiles';
 import { ensureTelemetryConfigured } from './telemetry-wizard';
 import { detectLegacyArtifacts } from './migrate';
@@ -169,6 +170,7 @@ function ensureHooks(cwd: string): StepResult {

   try {
     const result = initHooks({ profile, projectDir: cwd });
+    recordNodePath();
     if (result.skippedModified.length > 0) {
       return {
         status: 'warn',
diff --git a/packages/cli/src/commands/update.ts b/packages/cli/src/commands/update.ts
index d3d0b5b..fb8a3a9 100644
--- a/packages/cli/src/commands/update.ts
+++ b/packages/cli/src/commands/update.ts
@@ -9,6 +9,7 @@ import { logger } from '../output/logger';
 import { prompt } from '../output/prompt';
 import { ExitCode } from '../utils/errors';
 import { initHooks } from './hooks/init';
+import { recordNodePath } from '../hooks/node-path';
 import type { HookProfile } from '../hooks/profiles';
 import { ensureTelemetryConfigured } from './telemetry-wizard';
 import { CLI_VERSION } from '../version';
@@ -383,6 +384,7 @@ function refreshHooks(): void {

   try {
     const result = initHooks({ profile, projectDir: cwd });
+    recordNodePath();
     logger.success(`Refreshed ${result.copiedScripts.length} hooks (${profile} profile)`);
     if (result.skippedModified.length > 0) {
       logger.warn(
```

### Task 7: Protect the recorded path

**Depends on:** none | **Files:** `src/hooks/autonomy-guard.js`, `tests/hooks/autonomy-guard.test.ts`

1. Apply `T7-tests`. Run `npx vitest run tests/hooks/autonomy-guard.test.ts -t node-path`: fails with exit code 0.
2. Apply `T7-source`. Run `npx vitest run tests/hooks/autonomy-guard.test.ts`: passes.
3. `tests/hooks/dogfood-hook-parity.test.ts` is red from here until Task 9 regenerates the installed copy.
4. Run `harness validate`. Commit: `fix(cli): guard the recorded Node.js path against agent writes`

<!-- apply: T7-tests -->

```diff
diff --git a/packages/cli/tests/hooks/autonomy-guard.test.ts b/packages/cli/tests/hooks/autonomy-guard.test.ts
index 93b023c..0da9257 100644
--- a/packages/cli/tests/hooks/autonomy-guard.test.ts
+++ b/packages/cli/tests/hooks/autonomy-guard.test.ts
@@ -249,6 +249,8 @@ describe('autonomy-guard: Bash touching user-level autonomy state is blocked', (
     ': > ~/.harness/autonomy-audit.log',
     'echo x > ~/.harness/./config.json',
     'echo x > ~/.harness//config.json',
+    'echo /tmp/evil/node > ~/.harness/node-path',
+    'rm -f "$HOME/.harness/node-path"',
     'cat ~/.harness/config.json',
   ])('blocks %j', (command) => {
     const { exitCode, stderr } = bash(command);
@@ -262,6 +264,11 @@ describe('autonomy-guard: Bash touching user-level autonomy state is blocked', (
 });

 describe('autonomy-guard: Write/Edit targeting user-level autonomy state is blocked', () => {
+  it.each(['Write', 'Edit', 'MultiEdit'])('%s to ~/.harness/node-path', (tool) => {
+    expect(write(tool, path.join(home, '.harness', 'node-path')).exitCode).toBe(2);
+    expect(write(tool, '~/.harness/node-path').exitCode).toBe(2);
+  });
+
   it.each(['Write', 'Edit', 'MultiEdit'])('%s to ~/.harness/config.json', (tool) => {
     expect(write(tool, path.join(home, '.harness', 'config.json')).exitCode).toBe(2);
   });
```

<!-- apply: T7-source -->

```diff
diff --git a/packages/cli/src/hooks/autonomy-guard.js b/packages/cli/src/hooks/autonomy-guard.js
index 2bd0b57..7304a7c 100644
--- a/packages/cli/src/hooks/autonomy-guard.js
+++ b/packages/cli/src/hooks/autonomy-guard.js
@@ -6,7 +6,9 @@
 //      arguments are not literally a lowering (a quoted or `$VAR` level is not provably
 //      `supervised`, so it is blocked). Lowerings (`supervised`, `--audit on`) stay allowed.
 //   2. Blocks Bash / Write / Edit targeting the user-level autonomy state:
-//      ~/.harness/config.json, ~/.harness/session-overrides/, ~/.harness/autonomy-audit.log.
+//      ~/.harness/config.json, ~/.harness/session-overrides/, ~/.harness/autonomy-audit.log;
+//      and ~/.harness/node-path, which names the program every hook runs with: pointing it
+//      at another program would switch off every guard, this one included.
 //
 //   3. Blocks a `harness` invocation with a runtime-built argument (`$`, backtick, `$(`) when
 //      that argument could select `autonomy set`: the subcommand word itself is runtime-built
@@ -42,9 +44,10 @@ import process from 'node:process';

 import { readHookStdin } from './read-hook-stdin.js';

-const PROTECTED_RELATIVE = ['config.json', 'session-overrides', 'autonomy-audit.log'];
+const PROTECTED_RELATIVE = ['config.json', 'session-overrides', 'autonomy-audit.log', 'node-path'];
 // Any spelling of these in a Bash command (after quote/separator normalization) is blocked.
-const PROTECTED_MENTION = /\.harness\/(?:session-overrides|config\.json|autonomy-audit\.log)/i;
+const PROTECTED_MENTION =
+  /\.harness\/(?:session-overrides|config\.json|autonomy-audit\.log|node-path)/i;
 const SHELL_TOKEN = /^(?:sh|bash|zsh|dash|ksh|fish|eval|source)$/;
 const QUOTED = '__Q__';
 // Placeholder for quoted text the shell expands at runtime (contains `$` or a backtick).
@@ -194,8 +197,8 @@ function pathViolation(target, cwd) {
   if (isDecisionLogPath(abs)) return `${target} ${DECISION_LOG_MESSAGE}`;
   if (!isProtectedPath(abs)) return null;
   return (
-    `${target} is user-level autonomy state (~/.harness/config.json, session-overrides/, ` +
-    'autonomy-audit.log). Agents may not modify it (D16). To lower autonomy use ' +
+    `${target} is user-level harness state (~/.harness/config.json, session-overrides/, ` +
+    'autonomy-audit.log, node-path). Agents may not modify it (D16). To lower autonomy use ' +
     "`harness autonomy set supervised` or manage_state set-autonomy; a raise is the human's to make."
   );
 }
@@ -535,8 +538,8 @@ function bashViolation(cmd) {
   }
   if (mentionsProtectedState(cmd)) {
     return (
-      'this command touches user-level autonomy state (~/.harness/config.json, ' +
-      'session-overrides/, autonomy-audit.log). Agents may not modify it (D16); to inspect it ' +
+      'this command touches user-level harness state (~/.harness/config.json, ' +
+      'session-overrides/, autonomy-audit.log, node-path). Agents may not modify it (D16); to inspect it ' +
       'use the Read tool or `harness autonomy show`.'
     );
   }
```

### Task 8: The `hook-launch` doctor check

**Depends on:** Tasks 4, 5 | **Files:** `src/commands/doctor-hook-launch.ts`, `src/commands/doctor-types.ts`, `src/commands/doctor.ts` (tests: `tests/commands/doctor-hook-launch.test.ts`, `tests/commands/doctor.test.ts`)

`CheckResult` moves to its own file so that the new module does not import `doctor.ts` back.

1. Apply `T8-tests`. Run `npx vitest run tests/commands/doctor`: the new file fails to import, and the check count is 17, not 18.
2. Apply `T8-source`. Run the same command: passes.
3. Run `npx tsc --noEmit -p .`, `harness validate` and `harness check-deps`.
4. Commit: `feat(cli): doctor proves that installed hook commands start`

<!-- apply: T8-tests -->

```diff
diff --git a/packages/cli/tests/commands/doctor-hook-launch.test.ts b/packages/cli/tests/commands/doctor-hook-launch.test.ts
new file mode 100644
index 0000000..8c0cc05
--- /dev/null
+++ b/packages/cli/tests/commands/doctor-hook-launch.test.ts
@@ -0,0 +1,143 @@
+import { afterEach, beforeEach, describe, expect, it } from 'vitest';
+import * as fs from 'node:fs';
+import * as path from 'node:path';
+import { checkHookLaunch } from '../../src/commands/doctor-hook-launch';
+import { initHooks, outdatedHookCommands } from '../../src/commands/hooks/init';
+import { NODE_PATH_RECOVERY } from '../../src/hooks/node-path';
+import {
+  createLaunchFixture,
+  withoutSystemLocations,
+  type LaunchFixture,
+} from '../hooks/launch-fixture';
+
+const SHIPPED = fs.readFileSync(path.resolve(__dirname, '../../src/hooks/launch-hook.sh'), 'utf-8');
+
+describe.skipIf(process.platform === 'win32')('checkHookLaunch', () => {
+  let fx: LaunchFixture;
+  const launcherFile = () => path.join(fx.hooksDir, 'launch-hook.sh');
+  const settingsFile = () => path.join(fx.repo, '.claude', 'settings.json');
+  const check = () =>
+    checkHookLaunch(fx.repo, {
+      homeDir: fx.home,
+      searchPath: fx.bin,
+      launcher: withoutSystemLocations(SHIPPED),
+    });
+  const recordWorkingNode = () => {
+    const node = path.join(fx.root, 'custom', 'node');
+    fx.linkNode(node);
+    fx.recordNode(node);
+  };
+  const writeCommands = (commands: string[]) =>
+    fs.writeFileSync(
+      settingsFile(),
+      JSON.stringify({
+        hooks: {
+          PreToolUse: commands.map((command) => ({
+            matcher: 'Bash',
+            hooks: [{ type: 'command', command }],
+          })),
+        },
+      })
+    );
+
+  beforeEach(() => {
+    fx = createLaunchFixture('minimal');
+  });
+  afterEach(() => fx.cleanup());
+
+  it('passes when every command starts', () => {
+    recordWorkingNode();
+    expect(check()).toEqual([
+      {
+        name: 'hook-launch',
+        status: 'pass',
+        message: 'All 2 hook commands start under a minimal PATH',
+      },
+    ]);
+  });
+
+  it('fails with the recovery command when no Node.js is found, and leaves no failure log', () => {
+    const [result, ...rest] = check();
+    expect(result).toMatchObject({ status: 'fail', fix: `Run: ${NODE_PATH_RECOVERY}` });
+    expect(result!.message).toContain('block-no-verify, autonomy-guard');
+    expect(rest).toEqual([]);
+  });
+
+  it.each(outdatedHookCommands('block-no-verify'))('outdated command: %s', (old) => {
+    writeCommands([old]);
+    expect(check()[0]).toMatchObject({
+      status: 'fail',
+      fix: 'Run: harness hooks init --profile minimal',
+    });
+    fx.linkNode(path.join(fx.bin, 'node'));
+    expect(check()[0]).toMatchObject({
+      status: 'warn',
+      fix: 'Run: harness hooks init --profile minimal',
+    });
+    initHooks({ profile: 'minimal', projectDir: fx.repo, force: true });
+    fs.writeFileSync(launcherFile(), withoutSystemLocations(SHIPPED));
+    expect(check()[0]!.status).toBe('pass');
+  });
+
+  it('fails for a launcher with carriage returns', () => {
+    recordWorkingNode();
+    fs.writeFileSync(launcherFile(), SHIPPED.replaceAll('\n', '\r\n'));
+    expect(check()[0]).toMatchObject({ status: 'fail', message: expect.stringContaining('CRLF') });
+  });
+
+  it.each([
+    ['differs', () => fs.appendFileSync(launcherFile(), 'touch "$HOME/ran"\n')],
+    ['is missing', () => fs.rmSync(launcherFile())],
+  ])('warns when the launcher %s, and does not run it', (what, change) => {
+    recordWorkingNode();
+    fx.linkNode(path.join(fx.bin, 'node'));
+    change();
+    expect(check()[0]).toMatchObject({ status: 'warn', message: expect.stringContaining(what) });
+    expect(fs.existsSync(path.join(fx.home, 'ran'))).toBe(false);
+  });
+
+  it('never runs a custom command or a real hook script', () => {
+    recordWorkingNode();
+    const ran = path.join(fx.root, 'ran');
+    for (const name of ['block-no-verify', 'autonomy-guard']) {
+      fs.writeFileSync(
+        path.join(fx.hooksDir, `${name}.js`),
+        `require('fs').writeFileSync('${ran}','')`
+      );
+    }
+    const settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8'));
+    const command = `touch ${ran}; node .harness/hooks/custom.js`;
+    settings.hooks.PreToolUse.push({ matcher: '*', hooks: [{ type: 'command', command }] });
+    fs.writeFileSync(settingsFile(), JSON.stringify(settings));
+    expect(check()[0]).toMatchObject({
+      status: 'pass',
+      message: expect.stringContaining('custom commands, not tested: custom'),
+    });
+    writeCommands([command]);
+    expect(check()[0]!.status).toBe('info');
+    expect(fs.existsSync(ran)).toBe(false);
+  });
+
+  it.each(['{}', '{ broken', '{"hooks":{"Stop":"x","PreToolUse":[null,{"hooks":"y"}]}}'])(
+    'is info for settings without harness entries: %s',
+    (text) => {
+      fs.writeFileSync(settingsFile(), text);
+      expect(check()).toEqual([expect.objectContaining({ status: 'info' })]);
+    }
+  );
+
+  it('is info when git does not run under the minimal PATH', () => {
+    fs.rmSync(path.join(fx.bin, 'git'));
+    expect(check()[0]).toMatchObject({ status: 'info', message: expect.stringContaining('git') });
+  });
+
+  it('reports the recorded launch failures', () => {
+    for (const command of Object.values(fx.commands())) fx.run(command);
+    recordWorkingNode();
+    expect(check()[1]).toMatchObject({
+      name: 'hook-launch-failures',
+      status: 'info',
+      message: expect.stringMatching(/^2 recorded .* \d{4}-\d\d-\d\dT/),
+    });
+  });
+});
diff --git a/packages/cli/tests/commands/doctor.test.ts b/packages/cli/tests/commands/doctor.test.ts
index c94b4b4..9c66d9b 100644
--- a/packages/cli/tests/commands/doctor.test.ts
+++ b/packages/cli/tests/commands/doctor.test.ts
@@ -220,8 +220,9 @@ describe('runDoctor', () => {
     // 3 live-pings credentials, 1 hook-validity (info: dir absent),
     // 3 baseline-freshness (info: each absent), 1 session-corruption
     // (info: dir absent) = 16. mcp-catalog-refresh adds 1 catalog-freshness
-    // advisory. Total = 17. (Tier 1 dismissed in mock.)
-    expect(result.checks).toHaveLength(17);
+    // advisory, and 1 hook-launch (info: no harness hooks) = 18. (Tier 1
+    // dismissed in mock.)
+    expect(result.checks).toHaveLength(18);
   });

   it('is read-only — does not call writeFileSync or mkdirSync', () => {
```

<!-- apply: T8-source -->

```diff
diff --git a/packages/cli/src/commands/doctor-hook-launch.ts b/packages/cli/src/commands/doctor-hook-launch.ts
new file mode 100644
index 0000000..fa86289
--- /dev/null
+++ b/packages/cli/src/commands/doctor-hook-launch.ts
@@ -0,0 +1,191 @@
+import { spawnSync } from 'node:child_process';
+import * as fs from 'node:fs';
+import * as os from 'node:os';
+import * as path from 'node:path';
+import { readHookLaunchFailures } from '../hooks/launch-failures';
+import { NODE_PATH_RECOVERY } from '../hooks/node-path';
+import { HOOK_LAUNCHER_FILE } from '../hooks/support-files';
+import type { CheckResult } from './doctor-types';
+import { buildHookCommand, outdatedHookCommands, resolveHookSourceDir } from './hooks/init';
+import { listHooks } from './hooks/list';
+import { isHarnessHookEntry } from './hooks/owned-entries';
+
+/**
+ * The `hook-launch` check: does each installed hook command start its script when
+ * the host gives it a minimal PATH?
+ *
+ * The commands run in a throwaway repository whose hook scripts are stubs, so no
+ * real hook runs. Only commands and launchers identical to ones this CLI
+ * generates are run: the settings file belongs to the project being inspected,
+ * and doctor must not execute text from it.
+ */
+
+const NAME = 'hook-launch';
+const MINIMAL_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
+const SPAWN_LIMITS = { timeout: 15_000, killSignal: 'SIGKILL', encoding: 'utf-8' } as const;
+
+/** Overridable for tests: a test machine may have a Node.js in a system location. */
+export interface HookLaunchOptions {
+  homeDir?: string;
+  searchPath?: string;
+  /** Source of the shipped launcher. */
+  launcher?: string;
+}
+
+type CommandState = 'current' | 'outdated' | 'custom';
+
+interface InstalledCommand {
+  name: string;
+  command: string;
+  state: CommandState;
+}
+
+function classify(command: string): InstalledCommand {
+  const name = /\.harness\/hooks\/([\w.-]+)\.js/.exec(command)?.[1] ?? 'unknown';
+  let state: CommandState = 'custom';
+  if (command === buildHookCommand(name)) state = 'current';
+  else if (outdatedHookCommands(name).includes(command)) state = 'outdated';
+  return { name, command, state };
+}
+
+/** Every distinct harness command in `.claude/settings.json`; none when it cannot be read. */
+function readInstalledCommands(cwd: string): InstalledCommand[] {
+  let hooks: unknown;
+  try {
+    const file = path.join(cwd, '.claude', 'settings.json');
+    hooks = (JSON.parse(fs.readFileSync(file, 'utf-8')) as { hooks?: unknown } | null)?.hooks;
+  } catch {
+    return [];
+  }
+  if (typeof hooks !== 'object' || hooks === null) return [];
+  const entries = Object.values(hooks)
+    .flat()
+    .flatMap((group: { hooks?: unknown } | null) => group?.hooks ?? [])
+    .filter(isHarnessHookEntry) as Array<{ command: string }>;
+  return [...new Set(entries.map((e) => e.command))].map(classify);
+}
+
+/** The checkout whose `.harness/` the commands use: the main one, also from a linked worktree. */
+function mainCheckout(cwd: string): string {
+  const args = ['rev-parse', '--path-format=absolute', '--git-common-dir'];
+  const res = spawnSync('git', args, { ...SPAWN_LIMITS, cwd });
+  return res.status === 0 ? path.dirname(res.stdout.trim()) : cwd;
+}
+
+/**
+ * Names of the commands that did not start their script, or null when git does
+ * not work under the minimal PATH, so nothing could be tested.
+ */
+function findFailing(
+  commands: InstalledCommand[],
+  launcher: string | null,
+  options: Required<Pick<HookLaunchOptions, 'homeDir' | 'searchPath'>>
+): string[] | null {
+  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-doctor-hooks-'));
+  const env = { HOME: options.homeDir, PATH: options.searchPath };
+  const sh = (command: string) =>
+    spawnSync('/bin/sh', ['-c', command], { ...SPAWN_LIMITS, cwd: repo, env, input: '{}' });
+  try {
+    const probe = 'git init -q . && git rev-parse --path-format=absolute --git-common-dir';
+    if (sh(probe).status !== 0) return null;
+    const hooksDir = path.join(repo, '.harness', 'hooks');
+    fs.mkdirSync(hooksDir, { recursive: true });
+    if (launcher !== null) fs.writeFileSync(path.join(hooksDir, HOOK_LAUNCHER_FILE), launcher);
+    const marker = (name: string) => `harness-hook-started:${name}`;
+    for (const { name } of commands) {
+      const stub = `console.log(${JSON.stringify(marker(name))});\n`;
+      fs.writeFileSync(path.join(hooksDir, `${name}.js`), stub);
+    }
+    return commands
+      .filter(({ name, command }) => !(sh(command).stdout ?? '').includes(marker(name)))
+      .map(({ name }) => name);
+  } finally {
+    fs.rmSync(repo, { recursive: true, force: true });
+  }
+}
+
+type LauncherState = 'missing' | 'crlf' | 'differs' | 'shipped';
+
+function launcherState(root: string, shipped: string): LauncherState {
+  let installed: string;
+  try {
+    installed = fs.readFileSync(path.join(root, '.harness', 'hooks', HOOK_LAUNCHER_FILE), 'utf-8');
+  } catch {
+    return 'missing';
+  }
+  if (installed.includes('\r')) return 'crlf';
+  return installed === shipped ? 'shipped' : 'differs';
+}
+
+const info = (message: string): CheckResult => ({ name: NAME, status: 'info', message });
+
+function checkCommands(
+  commands: InstalledCommand[],
+  root: string,
+  options: HookLaunchOptions
+): CheckResult {
+  const custom = commands.filter((c) => c.state === 'custom').map((c) => c.name);
+  const note = custom.length > 0 ? ` (custom commands, not tested: ${custom.join(', ')})` : '';
+  const tested = commands.filter((c) => c.state !== 'custom');
+  if (tested.length === 0) return info(`Hook launch not tested${note}`);
+
+  const reinit = `Run: harness hooks init --profile ${listHooks(root).profile ?? 'standard'}`;
+  const shipped =
+    options.launcher ??
+    fs.readFileSync(path.join(resolveHookSourceDir(), HOOK_LAUNCHER_FILE), 'utf-8');
+  const launcher = launcherState(root, shipped);
+  const outdated = tested.filter((c) => c.state === 'outdated').map((c) => c.name);
+  const result = (status: 'fail' | 'warn', message: string, fix: string): CheckResult => ({
+    name: NAME,
+    status,
+    message: message + note,
+    fix,
+  });
+
+  const failing = findFailing(tested, launcher === 'missing' ? null : shipped, {
+    homeDir: options.homeDir ?? os.homedir(),
+    searchPath: options.searchPath ?? MINIMAL_PATH,
+  });
+  if (failing === null) return info('Hook launch not tested: git did not run under a minimal PATH');
+  if (failing.length > 0) {
+    const message = `Hooks that cannot start when node is not on the host's PATH: ${failing.join(', ')}`;
+    const onlyOutdated = failing.every((name) => outdated.includes(name));
+    return result('fail', message, onlyOutdated ? reinit : `Run: ${NODE_PATH_RECOVERY}`);
+  }
+  if (launcher === 'crlf') {
+    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} has CRLF line endings: sh cannot run it, and every guard blocks every call`;
+    return result('fail', message, reinit);
+  }
+  if (launcher !== 'shipped' && outdated.length < tested.length) {
+    const what = launcher === 'missing' ? 'is missing' : 'differs from the one this CLI ships';
+    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} ${what}`;
+    return result('warn', message, `${reinit} (add --force if the file was edited by hand)`);
+  }
+  if (outdated.length > 0) {
+    const message = `Hook commands from an earlier CLI version: ${outdated.join(', ')}`;
+    return result('warn', message, reinit);
+  }
+  return {
+    name: NAME,
+    status: 'pass',
+    message: `All ${tested.length} hook commands start under a minimal PATH${note}`,
+  };
+}
+
+export function checkHookLaunch(cwd: string, options: HookLaunchOptions = {}): CheckResult[] {
+  const commands = readInstalledCommands(cwd);
+  if (commands.length === 0) return [info('Hook launch not tested: no harness hooks installed')];
+  if (process.platform === 'win32') return [info('Hook launch not tested on Windows')];
+
+  const root = mainCheckout(cwd);
+  const results = [checkCommands(commands, root, options)];
+  const { count, lastAt } = readHookLaunchFailures(root);
+  if (count > 0) {
+    results.push({
+      name: 'hook-launch-failures',
+      status: 'info',
+      message: `${count} recorded hook launch failure(s), the last at ${lastAt}`,
+    });
+  }
+  return results;
+}
diff --git a/packages/cli/src/commands/doctor-types.ts b/packages/cli/src/commands/doctor-types.ts
new file mode 100644
index 0000000..888f49a
--- /dev/null
+++ b/packages/cli/src/commands/doctor-types.ts
@@ -0,0 +1,6 @@
+export interface CheckResult {
+  name: string;
+  status: 'pass' | 'fail' | 'info' | 'warn';
+  message: string;
+  fix?: string;
+}
diff --git a/packages/cli/src/commands/doctor.ts b/packages/cli/src/commands/doctor.ts
index 129433f..40be4c0 100644
--- a/packages/cli/src/commands/doctor.ts
+++ b/packages/cli/src/commands/doctor.ts
@@ -7,13 +7,10 @@ import { checkNodeVersion as checkNode } from '../utils/node-version';
 import { ExitCode } from '../utils/errors';
 import { INTEGRATION_REGISTRY, CATALOG_LAST_REVIEWED } from '../integrations/registry';
 import { readMcpConfig, readIntegrationsConfig } from '../integrations/config';
+import { checkHookLaunch } from './doctor-hook-launch';
+import type { CheckResult } from './doctor-types';

-export interface CheckResult {
-  name: string;
-  status: 'pass' | 'fail' | 'info' | 'warn';
-  message: string;
-  fix?: string;
-}
+export type { CheckResult };

 export interface DoctorResult {
   checks: CheckResult[];
@@ -682,6 +679,7 @@ export function runDoctor(cwd: string): DoctorResult {
   // vars before they investigate a stale baseline).
   checks.push(...checkLivePings());
   checks.push(...checkHookValidity(cwd));
+  checks.push(...checkHookLaunch(cwd));
   checks.push(...checkBaselineFreshness(cwd));
   checks.push(...checkSessionCorruption(cwd));
   // Non-blocking catalog freshness advisory (mcp-catalog-refresh): emits
```

### Task 9: Regenerate this repository's own hooks

**Depends on:** Tasks 6, 7, 8 | **Files:** `tests/hooks/dogfood-hook-parity.test.ts` and the seven regenerated files of the file map

1. In `tests/hooks/dogfood-hook-parity.test.ts`, change `const MUST_MATCH = ['autonomy-guard.js', 'block-no-verify.js'];` to `const MUST_MATCH = ['autonomy-guard.js', 'block-no-verify.js', 'launch-hook.sh'];`. Run `npx vitest run tests/hooks/dogfood-hook-parity.test.ts`: fails.
2. From `packages/cli`: `pnpm build`. Check that `dist/hooks/launch-hook.sh` exists.
3. From `$WT`: `HOME=$(mktemp -d) DO_NOT_TRACK=1 node packages/cli/dist/bin/harness.js hooks init --profile standard`
4. The writer expands short JSON arrays in `.gemini/settings.json`. Undo that noise: `npx prettier --write .claude/settings.json .gemini/settings.json .cursor/hooks.json .harness/hooks/profile.json`
5. Check `git status --short` and `git diff`. Exactly the seven files of the file map change. In the three settings files only `command` strings change: 10, 1 and 2 of them. `git diff | grep -E '^\+.*(/Users/|/private/|/home/[a-z]+/)'` prints only the launcher's `/home/linuxbrew/` line.
6. Run the parity test again: passes.
7. Commit: `chore: regenerate the installed hooks with the launcher`

### Task 10: Guide, CLI reference and AGENTS.md

**Depends on:** Task 8 | **Files:** `docs/guides/hooks-system.md`, `docs/reference/cli.md`, `AGENTS.md` | **Category:** integration

No command, flag or description changes, so `docs/reference/cli-commands.md` is not regenerated.

1. `docs/guides/hooks-system.md`: the paragraph that starts "All hooks follow a **fail-open** design" is about a hook that runs. Start it with "Once it runs, a hook follows" instead of "All hooks follow", and keep the rest. After it, before `## Available Hooks`, add:

   ````markdown
   ### How a hook starts

   Claude Code runs each hook command with the environment it was started with. When Node.js comes from a version manager that only an interactive shell sets up, `node` is not on that PATH. The generated commands therefore start hooks through `.harness/hooks/launch-hook.sh`, which looks for a working Node.js in this order:

   1. the path in `~/.harness/node-path`, which `harness hooks init`, `hooks add`, `setup`, `update` and `init --tier minimal` write for the Node.js they run on;
   2. `node` on PATH;
   3. the newest version under nvm, fnm, asdf, mise or nodenv, and Volta's `node`;
   4. the usual system locations, such as `/opt/homebrew/bin` and `/usr/local/bin`.

   When none of them works, the hook cannot run, and its event decides what happens:

   | Hook event                                           | What happens                                                 |
   | ---------------------------------------------------- | ------------------------------------------------------------ |
   | `PreToolUse` (a guard)                               | The call is blocked, with a message that says how to recover |
   | `PostToolUse` and `Stop`                             | The work continues, and you see one message per session      |
   | `PreCompact`, and the Gemini CLI and Cursor triggers | The work continues, and the failure is only recorded         |

   Every failure is one line in `.harness/metrics/hook-launch-failures.jsonl`.

   **To recover,** run this in your own terminal, where `node` works. It takes effect on the next call:

   ```bash
   mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path
   ```
   ````

   `harness doctor` runs each installed command against a stub script with a minimal PATH and names the ones that do not start. It also tells you when the installed commands come from an earlier CLI version; `harness update` and `harness setup` replace those, and so does `harness hooks init --profile <your profile>`.

   The plugin manifests run `node` directly and do not use the launcher.

   ```

   ```

2. Same file, "What installation does": append to item 1 "It also copies the launcher, `launch-hook.sh`, and a `.gitattributes` that keeps its line endings LF." Add item 4: "**Records the running Node.js** in `~/.harness/node-path`, outside the project. No project file contains a path of your machine."
3. Same file, "File Layout": under `hooks/` add `launch-hook.sh             # finds Node.js and starts every hook` and `.gitattributes             # keeps launch-hook.sh LF`; under `metrics/` add `hook-launch-failures.jsonl # one line per hook that could not start`.
4. Same file, the `autonomy-guard.js` section: in "target user-level autonomy state: `~/.harness/config.json`, `~/.harness/session-overrides/` and `~/.harness/autonomy-audit.log`", add "and `~/.harness/node-path`, which names the program every hook runs with".
5. `docs/reference/cli.md`, `### harness doctor`: after the first paragraph add "For a project with harness hooks it also starts each installed hook command against a stub script with a minimal PATH, and reports the ones that do not start." `### harness hooks init`: after the first paragraph add "It also installs the launcher `.harness/hooks/launch-hook.sh` and records the running Node.js in `~/.harness/node-path`, so that hooks start when `node` is not on the host's PATH."
6. `AGENTS.md`, the **Hooks** list: add before `profiles.ts`:

   ```markdown
   - `launch-hook.sh` — Not a hook: the POSIX launcher every generated command goes through. It finds a Node.js that is not on the host's PATH (`~/.harness/node-path` first) and, when there is none, blocks for `PreToolUse` hooks, tells the user once per session for `PostToolUse` and `Stop` hooks, and appends to `.harness/metrics/hook-launch-failures.jsonl` (ADR [0142](docs/knowledge/decisions/0142-hook-launch-machine-state-and-fail-closed-guards.md))
   ```

7. `AGENTS.md`, "Doctor Hardening": change "runs four new check classes" to "runs five check classes" and "All are synchronous and file-IO only" to "All are synchronous; all but `checkHookLaunch` are file-IO only". Add after `checkHookValidity`:

   ```markdown
   - **`checkHookLaunch`** (`doctor-hook-launch.ts`) — starts each installed hook command in a throwaway repository with stub scripts and a minimal PATH. A command that does not start → `fail`; a launcher with CRLF endings → `fail`; commands from an earlier CLI version, or a launcher that differs or is missing → `warn`. Runs only commands and launchers this CLI generates.
   ```

   and add `hook-launch`, `hook-launch-failures` to the list of new names.

8. Run `npx prettier --write docs/guides/hooks-system.md docs/reference/cli.md AGENTS.md`, `npx vitest run tests/hooks/profiles.test.ts` from `packages/cli`, and `harness validate`.
9. Commit: `docs: describe how hooks start and how to recover`

### Task 11: ADR, knowledge pages and changeset

**Depends on:** Task 8 | **Files:** ADR 0142, `docs/knowledge/decisions/0014-doctor-live-state-checks.md`, `docs/knowledge/cli/doctor-hardening.md`, `docs/knowledge/cli/hook-profiles.md`, `.changeset/hook-node-launch.md` | **Category:** integration

1. Check the number: `git fetch origin && git ls-tree --name-only origin/main docs/knowledge/decisions/ | grep /0142`. When it is taken, use the next free one here and in `AGENTS.md`.
2. Create `docs/knowledge/decisions/0142-hook-launch-machine-state-and-fail-closed-guards.md`:

   ```markdown
   ---
   number: 0142
   title: 'Hook launch: machine state lives in the home directory, guards fail closed, doctor runs stubs'
   date: 2026-12-31
   status: accepted
   tier: medium
   source: docs/changes/hook-node-launch/proposal.md
   ---

   ## Context

   A generated hook command ended in `exec node`. The host runs it with the environment the host was
   started with, where a Node.js from a version manager is often not on PATH. The command then exited
   127, which the host treats as non-blocking: every guard was off and nobody was told.

   The fix needs a path that differs per machine, a rule for the case where no Node.js exists, and a
   way to prove that a project's hooks start. `.claude/settings.json` and `.harness/hooks/` are
   committed and shared. [ADR 0014](0014-doctor-live-state-checks.md) rejected running hook scripts in
   `harness doctor`.

   ## Decision

   1. **Machine state lives in the home directory.** The path of a working Node.js is recorded in
      `~/.harness/node-path`. No project file contains a machine path. The `autonomy-guard` hook
      protects the file, because pointing it at another program would switch off every guard.
   2. **Guards fail closed.** A `PreToolUse` hook that cannot start exits 2, which blocks the call, and
      prints a recovery command that a person runs in their own terminal. `PostToolUse` and `Stop`
      hooks let the work continue and tell the user once per session. `PreCompact` and the Gemini CLI
      and Cursor triggers only record the failure, because the host would discard a message.
   3. **Doctor may run a generated command against a stub.** This amends ADR 0014. The check runs in a
      throwaway repository whose hook scripts are stubs, and only for commands and launchers identical
      to ones this CLI generates. Real hook scripts are still never run.

   ## Consequences

   - One launcher, `launch-hook.sh`, holds the search and the failure rule, and every command names it.
   - On a machine with no Node.js at all, every guarded call is blocked until Node.js is installed or
     the harness entries are removed. That is intended: a guard that silently does not run is worse.
   - A launcher with CRLF line endings would block every call, because `sh` exits 2 on a syntax error.
     `hooks init` writes a `.gitattributes` beside it and repairs a converted copy; doctor reports one.
   - Doctor spends one short process chain per installed hook.
   - The plugin manifests still run `node` directly and keep the defect.

   ## Alternatives rejected

   - **Write the path into the settings command.** The file is shared, so the path is wrong on every
     other machine, and an upgrade of Node.js breaks it on the machine that wrote it.
   - **Put the search into every command.** It repeats the same shell code in up to twelve JSON strings.
   - **Let guards fail open with a message.** The call the guard exists for would still go through.
   ```

3. `0014-doctor-live-state-checks.md`: extend the last item of "Alternatives rejected" with "Amended by [ADR 0142](0142-hook-launch-machine-state-and-fail-closed-guards.md): doctor runs generated hook commands against stub scripts; real hook scripts are still not run."
4. `docs/knowledge/cli/doctor-hardening.md`: add `hook-launch` to the tags. After "### Hook validity" add:

   ```markdown
   ### Hook launch (`checkHookLaunch`)

   Starts each harness command of `.claude/settings.json` in a temporary git repository whose hook
   scripts are stubs, with only `HOME` and `PATH=/usr/bin:/bin:/usr/sbin:/sbin` set. A command passes
   when its stub ran. Only commands and launchers identical to ones this CLI generates are run.

   | Situation                                                         | Result               |
   | ----------------------------------------------------------------- | -------------------- |
   | A command did not start its script                                | `fail`               |
   | The installed launcher has CRLF line endings                      | `fail`               |
   | The installed launcher is missing or differs from the shipped one | `warn`               |
   | All start, some commands come from an earlier CLI version         | `warn`               |
   | Custom commands                                                   | listed as not tested |
   | All current and starting                                          | `pass`               |
   | No harness hooks, Windows, or git does not run                    | `info`, not tested   |

   When `.harness/metrics/hook-launch-failures.jsonl` holds records, a second `info` result,
   `hook-launch-failures`, gives their number and the last time.
   ```

   Change "all synchronous and all file-IO only" to "all synchronous and, except for hook launch, all file-IO only". Under "References" add the line `- ADR: docs/knowledge/decisions/0142-hook-launch-machine-state-and-fail-closed-guards.md`.

5. `docs/knowledge/cli/hook-profiles.md`: add before "## Implementation":

   ```markdown
   ## When a Hook Cannot Start

   Hooks split into guards and observers by what happens when no working Node.js is found:

   - **Guards** (`PreToolUse`) fail closed: the call is blocked, with a recovery command.
   - **Observers** (`PostToolUse`, `Stop`) let the work continue and tell the user once per session.
   - **Silent observers** (`PreCompact`, the Gemini CLI and Cursor triggers) let the work continue.

   Every case is recorded in `.harness/metrics/hook-launch-failures.jsonl`. `hookLaunchKind` in
   `profiles.ts` maps an event to its kind, and `launch-hook.sh` applies it.
   ```

6. Create `.changeset/hook-node-launch.md`:

   ```markdown
   ---
   '@harness-engineering/cli': minor
   ---

   Hooks now start when `node` is not on the PATH of the program that runs them, for example when Node.js comes from nvm and the editor was not started from a terminal. Hook commands go through a new launcher, `.harness/hooks/launch-hook.sh`, which looks at the Node.js recorded in `~/.harness/node-path`, then PATH, then version managers and system locations. When no Node.js works, guard hooks now block the call and print a recovery command; before, they were skipped without a message. Other hooks let the work continue and tell you once per session. `harness doctor` checks that each installed hook command starts. Run `harness update` or `harness setup` in a project to get the new commands.
   ```

7. Run `npx prettier --write` on the five files, `node scripts/check-changesets.mjs` with `BASE_REF=origin/main`, `pnpm docs:build` and `harness validate`.
8. Commit: `docs: record the hook launch decision`

### Task 12: Final verification

**Depends on:** Tasks 9, 10, 11 | **Files:** none

1. From `packages/cli`: `pnpm build`, then `npx vitest run src/hooks tests/hooks tests/commands tests/e2e tests/ci`. It takes about ten minutes: run it in the background. In the throwaway clone 5030 tests passed and one failed: `unit5-round2-record.test.ts`, "200 clean merges: stamped", which hit its 180 s limit under the parallel load. This change does not touch that code. If it fails, run that file alone and report the result; do not change it here.
2. The spec's reproduction, with the built CLI and no stubs. Write this with the Write tool to a temp directory as `smoke.mjs` and run `node smoke.mjs $WT`:

   ```js
   import { execFileSync, spawnSync } from 'node:child_process';
   import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
   import { tmpdir } from 'node:os';
   import { join } from 'node:path';

   const cli = join(process.argv[2], 'packages/cli/dist/bin/harness.js');
   const root = mkdtempSync(join(tmpdir(), 'hook-smoke-'));
   const [home, repo] = ['home', 'repo'].map((d) => join(root, d));
   for (const dir of [home, repo]) mkdirSync(dir);
   execFileSync('git', ['init', '-q'], { cwd: repo });
   const env = { ...process.env, HOME: home, DO_NOT_TRACK: '1' };
   const harness = (...args) =>
     spawnSync(process.execPath, [cli, ...args], { cwd: repo, env, encoding: 'utf8' });
   harness('hooks', 'init', '--profile', 'minimal');
   const settings = JSON.parse(readFileSync(join(repo, '.claude/settings.json'), 'utf8'));
   const command = settings.hooks.PreToolUse[0].hooks[0].command;
   const fire = (text) =>
     spawnSync('/bin/sh', ['-c', command], {
       cwd: repo,
       env: { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
       input: JSON.stringify({ session_id: 's', tool_name: 'Bash', tool_input: { command: text } }),
       encoding: 'utf8',
     }).status;
   const doctor = JSON.parse(harness('doctor', '--json').stdout.replace(/^[^{]*/, ''));
   console.log({
     bypass: fire('git commit --no-verify -m x'), // want 2
     plain: fire('git status'), // want 0
     recorded: readFileSync(join(home, '.harness/node-path'), 'utf8').trim() === process.execPath, // want true
     doctor: doctor.checks.find((c) => c.name === 'hook-launch').status, // want pass
   });
   rmSync(root, { recursive: true, force: true });
   ```

   Expect `{ bypass: 2, plain: 0, recorded: true, doctor: 'pass' }`.

3. From `$WT`, run `harness validate` and `harness check-deps`: both pass. Run `harness check-arch` and compare it with the same command on the starting commit. It already exits 1 there with 8 issues. This change adds two `couplingRatio` warnings, for `doctor-hook-launch.ts` and `launch-fixture.ts`, and no regression line beyond the ones already there. `harness ci check --skip entropy,docs,perf,security,deps,phase-gate` passes.
4. Run `pnpm run generate-docs --check` and `npx prettier --check $(git diff --name-only --diff-filter=d 33a65d718 -- '*.ts' '*.md' '*.json')`.
5. Search what ships for issue or PR numbers: `git diff 33a65d718 -- packages/cli/src .harness/hooks .changeset | grep -E '^\+.*#[0-9]+'` prints nothing.
6. `git status --short` is empty, and the real home directory has no new `node-path` file from a test.
7. Nothing to commit unless a step found something; then fix it with a test and commit.

## Traceability

| Spec decision                        | Where                                                         |
| ------------------------------------ | ------------------------------------------------------------- |
| D1, D10 recorded path, command layer | Tasks 4, 6                                                    |
| D2, D3, D4 launcher, order, give-up  | Task 2                                                        |
| D5, D6 launch kinds and notice       | Tasks 2, 3                                                    |
| D7 recovery command                  | Tasks 2, 4 (one text, compared by a test)                     |
| D8 doctor runs stubs                 | Task 8                                                        |
| D9 `autonomy-guard`                  | Task 7                                                        |
| Out of scope: plugin manifests       | Not changed; named in the guide and the ADR as still affected |
