#!/usr/bin/env node
/**
 * Nightly advisory alarm for `main` (issue #2203).
 *
 * The audit-exceptions gate used to run on every PR, so any newly published
 * advisory turned every open PR red, including PRs that never touched a
 * dependency (#2087, then #2715). The PR gate now runs only on PRs that change
 * dependency files. This script is the other half: it runs the same gate
 * against `main` on a schedule and keeps one labelled tracking issue current,
 * so a new advisory surfaces within a day without blocking unrelated work.
 *
 * States (the transition rule is main-health's `decideAction`):
 *   - healthy:       gate passes             → close an open alarm (all clear)
 *   - unhealthy:     gate fails              → open or rewrite the alarm
 *   - indeterminate: the audit could not run → leave the alarm alone, exit 3
 * Indeterminate never closes an alarm: an audit that didn't run must not read
 * as an all-clear.
 *
 * Usage: node scripts/audit-alarm.mjs [--dry-run]
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runGate } from './audit-exceptions.mjs';
import { decideAction } from './main-health-check.mjs';

export const ALARM_LABEL = 'audit-advisory-alarm';
export const ALARM_MARKER = '<!-- audit-advisory-alarm:v1 -->';
export const EXIT = { HEALTHY: 0, UNHEALTHY: 1, DELIVERY_FAILED: 2, INDETERMINATE: 3 };

/**
 * @param {ReturnType<typeof runGate>} gate
 * @returns {'healthy'|'unhealthy'|'indeterminate'}
 */
export function classifyGate(gate) {
  if (gate.error) return 'indeterminate';
  // An audit that covered no lockfile checked nothing: an abstention, not a pass.
  if (!gate.auditedLockfiles || gate.auditedLockfiles.length === 0) return 'indeterminate';
  return gate.ok ? 'healthy' : 'unhealthy';
}

/**
 * Issue body, rewritten on every update so it shows the current state.
 *
 * @param {ReturnType<typeof runGate>} gate
 * @param {{branch: string, runUrl?: string}} ctx
 */
export function renderAlarmBody(gate, ctx) {
  const rows = gate.advisories.map(
    (a) => `| ${a.id} | ${a.severity} | \`${a.module}\` | \`${a.lockfile}\` |`
  );
  return [
    ALARM_MARKER,
    `## \`${ctx.branch}\` has ${gate.failures.length} uncovered or lapsed advisory finding(s)`,
    '',
    'PRs that change dependency files will fail `Reconcile audit exceptions` until this is cleared. ' +
      'Other PRs are unaffected (#2203).',
    '',
    '**Fix:** raise the dependency (and its `pnpm.overrides` floor, #2258), or add an ' +
      '`auditExceptions` entry in `package.json` with a justification and an `expires` date.',
    '',
    '| Advisory | Severity | Package | Lockfile |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    '<details><summary>Gate findings</summary>',
    '',
    ...gate.failures.map((f) => `- [${f.type}] ${f.detail}`),
    '</details>',
    '',
    `Audited: ${gate.auditedLockfiles.join(', ')}.` + (ctx.runUrl ? ` Run: ${ctx.runUrl}` : ''),
    '',
    '_Kept current by `.github/workflows/audit-exceptions.yml` (nightly). Closes itself when the gate passes._',
  ].join('\n');
}

/**
 * Issue title, shared by `open` and `update` so the count never goes stale.
 * Counts gate failures (uncovered, lapsed, unaudited lockfile), not advisories:
 * a covered advisory is not an alarm, and an unaudited lockfile is one.
 *
 * @param {ReturnType<typeof runGate>} gate
 * @param {string} branch
 */
export function renderAlarmTitle(gate, branch) {
  const n = gate.failures.length;
  return `🚨 ${n} uncovered or lapsed audit finding${n === 1 ? '' : 's'} on ${branch}`;
}

/**
 * Find the open alarm issue by label (not `gh search`, which lags and turns an
 * upsert into a nightly duplicate).
 *
 * Only a missing label means "no alarm". Any other lookup failure (auth,
 * rate limit, 5xx) throws: treating it as "no alarm" would open a second
 * alarm issue on an unhealthy night.
 *
 * @param {(args: string[]) => string} gh
 * @param {string} repo
 * @returns {{number: number}|null}
 * @throws when the lookup fails for any reason other than a missing label
 */
export function findOpenAlarm(gh, repo) {
  let raw;
  try {
    raw = gh([
      'issue',
      'list',
      '--repo',
      repo,
      '--label',
      ALARM_LABEL,
      '--state',
      'open',
      '--limit',
      '10',
      '--json',
      'number',
    ]);
  } catch (err) {
    // The label may not exist yet on a first run: same meaning as "no alarm".
    // (Current gh returns [] for an unknown label; older versions error.)
    if (isMissingLabelError(err)) return null;
    throw err;
  }
  const issues = JSON.parse(raw || '[]');
  if (!Array.isArray(issues) || issues.length === 0) return null;
  return issues.slice().sort((a, b) => a.number - b.number)[0];
}

/** @param {unknown} err */
function isMissingLabelError(err) {
  const text = [err?.message, err?.stderr].filter((s) => typeof s === 'string').join('\n');
  return /label/i.test(text) && /not found|does not exist|could not find/i.test(text);
}

/**
 * Apply the decided action. Returns whether the side effect landed.
 *
 * @param {{
 *   gh: (args: string[]) => string, repo: string, branch: string, runUrl?: string,
 *   action: 'open'|'update'|'resolve'|'none', gate: ReturnType<typeof runGate>,
 *   issue: {number: number}|null, dryRun?: boolean,
 * }} args
 * @returns {{delivered: boolean, issueNumber: number|null, error?: string}}
 */
export function deliver(args) {
  const { gh, repo, action, gate, issue, dryRun } = args;
  const ctx = { branch: args.branch, runUrl: args.runUrl };
  if (action === 'none') return { delivered: true, issueNumber: issue?.number ?? null };
  if (dryRun) {
    console.log(`[dry-run] would ${action} the advisory alarm issue`);
    return { delivered: true, issueNumber: issue?.number ?? null };
  }
  try {
    if (action === 'open') {
      let labelled = true;
      try {
        gh([
          'label',
          'create',
          ALARM_LABEL,
          '--repo',
          repo,
          '--color',
          'B60205',
          '--description',
          'Automated alarm: uncovered dependency advisory on main',
          '--force',
        ]);
      } catch {
        // No label scope (e.g. a fork): the issue still lands, without fast lookup.
        labelled = false;
      }
      const url = gh([
        'issue',
        'create',
        '--repo',
        repo,
        '--title',
        renderAlarmTitle(gate, args.branch),
        '--body',
        renderAlarmBody(gate, ctx),
        // `gh issue create --label` fails outright on a label that doesn't exist.
        ...(labelled ? ['--label', ALARM_LABEL] : []),
      ]).trim();
      const num = Number(url.split('/').pop());
      return { delivered: true, issueNumber: Number.isFinite(num) ? num : null };
    }
    if (action === 'update') {
      // Rewrite title and body rather than comment nightly: comment noise mutes alarms.
      gh([
        'issue',
        'edit',
        String(issue.number),
        '--repo',
        repo,
        '--title',
        renderAlarmTitle(gate, args.branch),
        '--body',
        renderAlarmBody(gate, ctx),
      ]);
      return { delivered: true, issueNumber: issue.number };
    }
    gh([
      'issue',
      'comment',
      String(issue.number),
      '--repo',
      repo,
      '--body',
      `✅ All clear: the audit-exceptions gate passes on \`${args.branch}\` ` +
        `(${gate.auditedLockfiles.length} lockfiles audited).` +
        (ctx.runUrl ? ` Run: ${ctx.runUrl}` : ''),
    ]);
    gh(['issue', 'close', String(issue.number), '--repo', repo, '--reason', 'completed']);
    return { delivered: true, issueNumber: issue.number };
  } catch (err) {
    return {
      delivered: false,
      issueNumber: issue?.number ?? null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const repo = process.env.GITHUB_REPOSITORY;
  const branch = process.env.AUDIT_ALARM_BRANCH || 'main';
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : undefined;
  const dryRun = process.argv.includes('--dry-run');
  if (!repo && !dryRun) {
    console.error('audit-alarm: GITHUB_REPOSITORY is not set (use --dry-run locally).');
    process.exit(EXIT.INDETERMINATE);
  }
  const gh = (args) => execFileSync('gh', args, { encoding: 'utf-8' });

  const gate = runGate(repoRoot);
  const state = classifyGate(gate);
  let issue;
  try {
    issue = dryRun && !repo ? null : findOpenAlarm(gh, repo);
  } catch (err) {
    // Can't tell whether an alarm is open, so any upsert risks a duplicate.
    console.error(
      `audit-alarm: ${state} — could not look up the open alarm issue: ` +
        (err instanceof Error ? err.message : String(err))
    );
    process.exit(EXIT.DELIVERY_FAILED);
  }
  const action = decideAction(state, issue !== null);
  const result = deliver({ gh, repo, branch, runUrl, action, gate, issue, dryRun });

  const summary =
    `audit-alarm: ${state} — ${gate.advisories.length} active advisories, ` +
    `${gate.failures.length} gate findings, ${gate.auditedLockfiles.length} lockfiles audited; ` +
    `action=${action}${result.issueNumber ? ` (#${result.issueNumber})` : ''}` +
    (gate.error ? `\n  audit could not run: ${gate.error}` : '');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);

  if (!result.delivered) {
    console.error(`audit-alarm: could not ${action} the alarm issue: ${result.error}`);
    process.exit(EXIT.DELIVERY_FAILED);
  }
  // Red when main is red or when we could not tell: never green by abstention.
  process.exit(
    state === 'healthy' ? EXIT.HEALTHY : state === 'unhealthy' ? EXIT.UNHEALTHY : EXIT.INDETERMINATE
  );
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
