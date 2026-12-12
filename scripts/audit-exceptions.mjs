#!/usr/bin/env node
/**
 * Enforce the `auditExceptions` register in the root package.json so a
 * time-boxed deferral cannot silently become a permanent exemption (issue
 * #1324).
 *
 * Before this gate the register was decorative: no source read it and no
 * workflow ran `pnpm audit`, so a NEW advisory never failed CI and a listed
 * advisory was exempt forever. This script closes both holes.
 *
 * It runs `pnpm audit --json`, matches each active advisory (by its
 * `github_advisory_id`, i.e. GHSA id) against the register, and FAILS when:
 *   (a) an active advisory has no register entry, or
 *   (b) a covering entry has lapsed — past its `expires` date, or missing one.
 *
 * A MISSING `expires` is treated as ALREADY LAPSED (fail closed): silence must
 * not re-enter through an entry that never expires. Register entries that no
 * longer match any active advisory are reported as warnings (stale hygiene),
 * not failures.
 *
 * Lockfiles outside the pnpm workspace (issue #2262): `pnpm audit` reads only
 * the root pnpm-lock.yaml, so a committed npm lockfile (e.g. an example app's
 * package-lock.json) was an unaudited surface — Dependabot alerted on it while
 * this gate reported 0. The gate now enumerates every git-tracked lockfile,
 * runs `npm audit --json --package-lock-only` for each npm lockfile (networked,
 * the same class as `pnpm audit`), and reconciles those advisories against the
 * same register. A tracked lockfile kind it has no auditor for (yarn, bun, a
 * nested pnpm lockfile) FAILS rather than being silently skipped.
 *
 * The reconcile logic (`extractAdvisories`, `extractNpmAdvisories`,
 * `classifyLockfiles`, `lapseReason`, `reconcile`) is exported as pure
 * functions for unit testing; only `main()` touches git and the network.
 * Importing this module has no side effects.
 *
 * Usage: node scripts/audit-exceptions.mjs
 */
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Extract the active advisories from `pnpm audit --json` output.
 *
 * pnpm keys its `advisories` map by an internal numeric id but carries the
 * canonical `github_advisory_id` (GHSA) on each entry — the register is
 * GHSA-keyed, so that is the id we reconcile on. Entries without a GHSA fall
 * back to a `numeric:<key>` sentinel so they still surface as uncovered rather
 * than vanishing.
 *
 * @param {unknown} auditJson Parsed `pnpm audit --json` object.
 * @returns {Array<{ id: string, severity: string, module: string }>}
 */
export function extractAdvisories(auditJson) {
  const advisories = auditJson && typeof auditJson === 'object' ? auditJson.advisories : undefined;
  if (!advisories || typeof advisories !== 'object') return [];
  const out = [];
  for (const [numericKey, a] of Object.entries(advisories)) {
    if (!a || typeof a !== 'object') continue;
    const id = a.github_advisory_id || `numeric:${numericKey}`;
    out.push({
      id,
      severity: a.severity || 'unknown',
      module: a.module_name || 'unknown',
    });
  }
  return out;
}

/**
 * Extract the active advisories from `npm audit --json` output (npm 7+,
 * `auditReportVersion: 2`).
 *
 * Each entry in `vulnerabilities` lists its causes in `via`: an object is a
 * direct advisory (carrying a `url` of the form
 * https://github.com/advisories/GHSA-...), a string is a transitive pointer to
 * another vulnerable package that is reported on its own entry — so only the
 * objects are collected. Results are deduped by id. An advisory without a GHSA
 * url falls back to a `npm:<source>` sentinel so it still surfaces as
 * uncovered.
 *
 * Unlike `extractAdvisories`, an unrecognized shape THROWS: `npm audit` reports
 * failures (no lockfile, registry error) as `{ error: ... }` JSON, and reading
 * that as "no advisories" would turn a broken audit into a pass.
 *
 * @param {unknown} auditJson Parsed `npm audit --json` object.
 * @returns {Array<{ id: string, severity: string, module: string }>}
 */
export function extractNpmAdvisories(auditJson) {
  if (!auditJson || typeof auditJson !== 'object') {
    throw new Error('`npm audit --json` output is not an object — cannot reconcile.');
  }
  if (auditJson.error) {
    const e = auditJson.error;
    const code = e && typeof e === 'object' ? e.code : undefined;
    const summary = e && typeof e === 'object' ? e.summary : String(e);
    throw new Error(`\`npm audit\` reported an error${code ? ` (${code})` : ''}: ${summary}`);
  }
  const vulns = auditJson.vulnerabilities;
  if (!vulns || typeof vulns !== 'object') {
    throw new Error(
      '`npm audit --json` output has no `vulnerabilities` map (expected auditReportVersion 2) — cannot reconcile.'
    );
  }
  const byId = new Map();
  for (const [name, v] of Object.entries(vulns)) {
    const via = v && typeof v === 'object' && Array.isArray(v.via) ? v.via : [];
    for (const cause of via) {
      if (!cause || typeof cause !== 'object') continue; // transitive string pointer
      const ghsa =
        typeof cause.url === 'string'
          ? cause.url.match(/GHSA-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}/i)
          : null;
      const id = ghsa ? ghsa[0] : `npm:${cause.source ?? name}`;
      if (byId.has(id)) continue;
      byId.set(id, {
        id,
        severity: cause.severity || v.severity || 'unknown',
        module: cause.name || name,
      });
    }
  }
  return [...byId.values()];
}

const NPM_LOCKFILES = new Set(['package-lock.json', 'npm-shrinkwrap.json']);
const UNAUDITED_LOCKFILES = new Set(['yarn.lock', 'bun.lock', 'bun.lockb', 'pnpm-lock.yaml']);

/**
 * Sort git-tracked paths into the lockfiles this gate must audit.
 *
 * The root `pnpm-lock.yaml` is covered by `pnpm audit` and is excluded. npm
 * lockfiles (`package-lock.json`, `npm-shrinkwrap.json`) anywhere in the tree
 * are audited with `npm audit`. Any other lockfile kind — yarn, bun, or a
 * nested pnpm lockfile, none of which `pnpm audit` at the root reads — is
 * returned as `unaudited` so the caller can fail on it instead of skipping it.
 *
 * @param {string[]} trackedPaths Repo-relative paths (either separator).
 * @returns {{ npm: string[], unaudited: string[] }} Sorted, '/'-separated.
 */
export function classifyLockfiles(trackedPaths) {
  const npm = [];
  const unaudited = [];
  for (const raw of trackedPaths || []) {
    const p = String(raw).replace(/\\/g, '/');
    const base = posix.basename(p);
    if (NPM_LOCKFILES.has(base)) {
      npm.push(p);
    } else if (UNAUDITED_LOCKFILES.has(base) && p !== 'pnpm-lock.yaml') {
      unaudited.push(p);
    }
  }
  return { npm: npm.sort(), unaudited: unaudited.sort() };
}

/**
 * Return a human-readable reason when a register entry is lapsed, or `null`
 * when it is still valid.
 *
 * The entry must be an object carrying an ISO-date `expires`. A missing or
 * malformed `expires` is lapsed (fail closed). `expires` is inclusive of its
 * whole UTC day: an entry dated D stays valid through the end of D and lapses
 * at the first instant of D+1 — this avoids a same-day off-by-one where an
 * entry dated today would read as already expired.
 *
 * @param {unknown} entry
 * @param {Date} now
 * @returns {string | null}
 */
export function lapseReason(entry, now) {
  if (!entry || typeof entry !== 'object') {
    return 'entry is not an object with a `reason` and `expires` — treated as already lapsed.';
  }
  const expires = entry.expires;
  if (!expires || typeof expires !== 'string') {
    return 'missing `expires` — treated as already lapsed.';
  }
  const parsed = Date.parse(expires);
  if (Number.isNaN(parsed)) {
    return `invalid \`expires\` date: ${JSON.stringify(expires)} — treated as already lapsed.`;
  }
  // Inclusive of the whole expiry day: valid until the start of the next day.
  const deadline = parsed + MS_PER_DAY;
  if (now.getTime() >= deadline) {
    return `exception expired on ${expires}.`;
  }
  return null;
}

/**
 * Reconcile active advisories against the `auditExceptions` register.
 *
 * For every active advisory there must be a register entry that is not lapsed.
 * Register entries that match no active advisory become warnings (stale, safe
 * to remove) — never failures.
 *
 * @param {object} args
 * @param {string[]} args.activeAdvisoryIds GHSA ids of currently active advisories.
 * @param {Record<string, unknown>} args.register The `auditExceptions` map.
 * @param {Date} [args.now]
 * @returns {{
 *   ok: boolean,
 *   failures: Array<{ type: 'uncovered' | 'expired', id: string, detail: string }>,
 *   warnings: Array<{ type: 'stale', id: string, detail: string }>,
 *   covered: string[],
 * }}
 */
export function reconcile({ activeAdvisoryIds, register, now = new Date() }) {
  const reg = register && typeof register === 'object' ? register : {};
  const active = new Set(activeAdvisoryIds || []);
  const failures = [];
  const warnings = [];
  const covered = [];

  for (const id of active) {
    if (!Object.prototype.hasOwnProperty.call(reg, id)) {
      failures.push({
        type: 'uncovered',
        id,
        detail: `Active advisory ${id} has no auditExceptions entry. Fix the dependency, or add an entry with a justification and an \`expires\` date.`,
      });
      continue;
    }
    const reason = lapseReason(reg[id], now);
    if (reason) {
      failures.push({
        type: 'expired',
        id,
        detail: `auditExceptions entry ${id}: ${reason} Re-evaluate the advisory and either resolve it or renew the deferral with a new \`expires\` date.`,
      });
      continue;
    }
    covered.push(id);
  }

  for (const id of Object.keys(reg)) {
    if (!active.has(id)) {
      warnings.push({
        type: 'stale',
        id,
        detail: `auditExceptions entry ${id} no longer matches any active advisory — safe to remove.`,
      });
    }
  }

  return { ok: failures.length === 0, failures, warnings, covered };
}

/**
 * Run `pnpm audit --json` and return its parsed output.
 *
 * `pnpm audit` exits non-zero when it finds vulnerabilities, so we capture
 * stdout from the thrown error too. Throws only when the output cannot be
 * parsed as JSON (so the caller fails closed rather than passing silently).
 *
 * Runs in `repoRoot` so the root lockfile is audited whatever the caller's cwd.
 *
 * @param {string} repoRoot
 * @returns {unknown}
 */
function runAudit(repoRoot) {
  let stdout;
  try {
    stdout = execSync('pnpm audit --json', {
      cwd: repoRoot,
      encoding: 'utf-8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    // Non-zero exit (vulnerabilities present) still delivers JSON on stdout.
    stdout = err && typeof err.stdout === 'string' ? err.stdout : '';
  }
  const trimmed = (stdout || '').trim();
  if (!trimmed) {
    throw new Error('`pnpm audit --json` produced no output — cannot reconcile audit exceptions.');
  }
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `Could not parse \`pnpm audit --json\` output as JSON: ${err.message}\n` +
        `First 300 chars:\n${trimmed.slice(0, 300)}`,
      { cause: err }
    );
  }
}

/**
 * Run `npm audit --json --package-lock-only` in the lockfile's directory and
 * return its parsed output. Like `runAudit`, a non-zero exit still delivers
 * JSON on stdout; unparseable or empty output throws (fail closed).
 *
 * @param {string} lockfileAbsPath
 * @returns {unknown}
 */
function runNpmAudit(lockfileAbsPath) {
  let stdout;
  try {
    stdout = execFileSync('npm', ['audit', '--json', '--package-lock-only'], {
      cwd: dirname(lockfileAbsPath),
      encoding: 'utf-8',
      maxBuffer: 64 * 1024 * 1024,
      shell: process.platform === 'win32',
    });
  } catch (err) {
    stdout = err && typeof err.stdout === 'string' ? err.stdout : '';
  }
  const trimmed = (stdout || '').trim();
  if (!trimmed) {
    throw new Error(`\`npm audit --json\` produced no output for ${lockfileAbsPath}.`);
  }
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `Could not parse \`npm audit --json\` output for ${lockfileAbsPath}: ${err.message}\n` +
        `First 300 chars:\n${trimmed.slice(0, 300)}`,
      { cause: err }
    );
  }
}

function listTrackedFiles(repoRoot) {
  const out = execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split('\0').filter(Boolean);
}

function loadRegister(repoRoot) {
  const pkgPath = resolve(repoRoot, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  return pkg.auditExceptions || {};
}

/**
 * Run the audits and reconcile them against the register, without printing or
 * exiting. Shared by the PR gate (`main`) and the nightly alarm
 * (`scripts/audit-alarm.mjs`, issue #2203), so both judge by the same rules.
 *
 * `error` is set when the audit itself could not run: callers must treat that
 * as "could not tell", never as a pass.
 *
 * @param {string} repoRoot
 * @returns {{
 *   error?: string,
 *   ok: boolean,
 *   advisories: Array<{id: string, severity: string, module: string, lockfile: string}>,
 *   auditedLockfiles: string[],
 *   register: Record<string, unknown>,
 *   failures: Array<{type: string, id: string, detail: string}>,
 *   warnings: Array<{type: string, id: string, detail: string}>,
 *   covered: string[],
 * }}
 */
export function runGate(repoRoot) {
  let advisories;
  let lockfiles;
  let register;
  try {
    // Inside the try: a malformed package.json means we cannot judge, so it
    // reports as `error` (indeterminate), never as a crash or a pass.
    register = loadRegister(repoRoot);
    advisories = extractAdvisories(runAudit(repoRoot)).map((a) => ({
      ...a,
      lockfile: 'pnpm-lock.yaml',
    }));
    lockfiles = classifyLockfiles(listTrackedFiles(repoRoot));
    for (const lf of lockfiles.npm) {
      const found = extractNpmAdvisories(runNpmAudit(resolve(repoRoot, lf)));
      advisories.push(...found.map((a) => ({ ...a, lockfile: lf })));
    }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : String(err),
      ok: false,
      advisories: [],
      auditedLockfiles: [],
      register: {},
      failures: [],
      warnings: [],
      covered: [],
    };
  }

  const result = reconcile({
    activeAdvisoryIds: advisories.map((a) => a.id),
    register,
    now: new Date(),
  });
  const failures = [
    ...lockfiles.unaudited.map((lf) => ({
      type: 'unaudited-lockfile',
      id: lf,
      detail: `Committed lockfile ${lf} has no auditor in this gate (only the root pnpm-lock.yaml and npm lockfiles are audited). Remove it, convert it to an npm lockfile, or extend scripts/audit-exceptions.mjs to audit it.`,
    })),
    ...result.failures,
  ];
  return {
    ok: failures.length === 0,
    advisories,
    auditedLockfiles: ['pnpm-lock.yaml', ...lockfiles.npm],
    register,
    failures,
    warnings: result.warnings,
    covered: result.covered,
  };
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(here, '..');

  const gate = runGate(repoRoot);
  if (gate.error) {
    console.error(`\naudit-exceptions: ${gate.error}\n`);
    process.exit(1);
  }
  const { advisories, register, warnings, covered, failures, ok, auditedLockfiles } = gate;
  const activeAdvisoryIds = advisories.map((a) => a.id);

  console.log(
    `audit-exceptions: audited ${auditedLockfiles.length} ${auditedLockfiles.length === 1 ? 'lockfile' : 'lockfiles'} (${auditedLockfiles.join(', ')}); ` +
      `${new Set(activeAdvisoryIds).size} active ${new Set(activeAdvisoryIds).size === 1 ? 'advisory' : 'advisories'}, ` +
      `${Object.keys(register).length} register ${Object.keys(register).length === 1 ? 'entry' : 'entries'}.`
  );
  if (advisories.length > 0) {
    console.log('Active advisories:');
    for (const a of advisories) {
      console.log(`  - ${a.id} (${a.severity}, ${a.module}) in ${a.lockfile}`);
    }
  }

  for (const w of warnings) {
    console.log(`  [warn] ${w.detail}`);
  }

  if (ok) {
    console.log(
      covered.length > 0
        ? `\nOK — all ${covered.length} active ${covered.length === 1 ? 'advisory is' : 'advisories are'} covered by an unexpired exception.`
        : '\nOK — no active advisories.'
    );
    process.exit(0);
  }

  console.error('\naudit-exceptions FAILED:');
  for (const f of failures) {
    console.error(`  [${f.type}] ${f.detail}`);
  }
  console.error(
    '\nThe auditExceptions register in package.json converts time-boxed deferrals into\n' +
      'enforced, expiring exemptions. Every active dependency advisory must be covered by\n' +
      'an entry with a justification and a future `expires` date. See issue #1324.'
  );
  process.exit(1);
}

// Only run the audit-driven gate when invoked as a script; importing the module
// (e.g. from tests) exposes the pure functions without side effects.
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
