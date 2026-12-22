/**
 * Unit tests for the nightly advisory alarm (issue #2203).
 *
 * Pins the state rule (an audit that didn't run, or audited nothing, is
 * indeterminate, never healthy) and the issue upsert against a fake `gh`.
 * Run with: node --test tests/scripts/audit-alarm.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decideAction } from '../../scripts/main-health-check.mjs';
import {
  ALARM_LABEL,
  ALARM_MARKER,
  classifyGate,
  deliver,
  findOpenAlarm,
  renderAlarmBody,
  renderAlarmTitle,
} from '../../scripts/audit-alarm.mjs';

const advisory = {
  id: 'GHSA-aaaa-bbbb-cccc',
  severity: 'high',
  module: 'ws',
  lockfile: 'pnpm-lock.yaml',
};
const gate = (over = {}) => ({
  ok: true,
  advisories: [],
  auditedLockfiles: ['pnpm-lock.yaml'],
  register: {},
  failures: [],
  warnings: [],
  covered: [],
  ...over,
});
const failing = () =>
  gate({
    ok: false,
    advisories: [advisory],
    failures: [{ type: 'uncovered', id: advisory.id, detail: 'no entry' }],
  });

function fakeGh(responses = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    const key = `${args[0]} ${args[1]}`;
    const r = responses[key];
    if (r instanceof Error) throw r;
    return r ?? '';
  };
  return { gh, calls };
}

test('a passing gate is healthy', () => {
  assert.equal(classifyGate(gate()), 'healthy');
});

test('a failing gate is unhealthy', () => {
  assert.equal(classifyGate(failing()), 'unhealthy');
});

test('an audit that could not run is indeterminate, not healthy', () => {
  assert.equal(
    classifyGate(gate({ error: 'pnpm audit produced no output', ok: false })),
    'indeterminate'
  );
});

test('a gate that audited zero lockfiles is indeterminate, not healthy', () => {
  assert.equal(classifyGate(gate({ auditedLockfiles: [] })), 'indeterminate');
});

test('indeterminate never closes an open alarm', () => {
  assert.equal(decideAction('indeterminate', true), 'none');
});

test('the body carries the marker and one row per advisory', () => {
  const body = renderAlarmBody(failing(), { branch: 'main', runUrl: 'https://x/run/1' });
  assert.ok(body.startsWith(ALARM_MARKER));
  assert.match(body, /\| GHSA-aaaa-bbbb-cccc \| high \| `ws` \| `pnpm-lock.yaml` \|/);
  assert.match(body, /https:\/\/x\/run\/1/);
});

test('findOpenAlarm looks up by label and picks the oldest issue', () => {
  const { gh, calls } = fakeGh({ 'issue list': JSON.stringify([{ number: 9 }, { number: 4 }]) });
  assert.deepEqual(findOpenAlarm(gh, 'o/r'), { number: 4 });
  assert.ok(calls[0].includes(ALARM_LABEL));
});

test('findOpenAlarm treats a missing label as no alarm', () => {
  const { gh } = fakeGh({ 'issue list': new Error('label not found') });
  assert.equal(findOpenAlarm(gh, 'o/r'), null);
});

test('findOpenAlarm rethrows other lookup failures instead of reporting no alarm', () => {
  // Reading a transient error as "no alarm" would open a duplicate alarm issue.
  const { gh } = fakeGh({ 'issue list': new Error('HTTP 502: Bad Gateway') });
  assert.throws(() => findOpenAlarm(gh, 'o/r'), /502/);
});

test('findOpenAlarm reads the missing-label signal from stderr too', () => {
  const err = Object.assign(new Error('Command failed: gh issue list'), {
    stderr: `could not add label: '${ALARM_LABEL}' not found`,
  });
  const { gh } = fakeGh({ 'issue list': err });
  assert.equal(findOpenAlarm(gh, 'o/r'), null);
});

test('open creates a labelled issue and returns its number', () => {
  const { gh, calls } = fakeGh({ 'issue create': 'https://github.com/o/r/issues/42\n' });
  const res = deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'open',
    gate: failing(),
    issue: null,
  });
  assert.deepEqual(res, { delivered: true, issueNumber: 42 });
  const create = calls.find((c) => c[0] === 'issue' && c[1] === 'create');
  assert.ok(create.includes(ALARM_LABEL));
});

test('the title counts gate failures, not advisories', () => {
  // A covered advisory is not an alarm; an unaudited lockfile is one.
  const g = gate({
    ok: false,
    advisories: [advisory, { ...advisory, id: 'GHSA-dddd-eeee-ffff' }],
    covered: [advisory.id, 'GHSA-dddd-eeee-ffff'],
    failures: [{ type: 'unaudited-lockfile', detail: 'apps/x/yarn.lock' }],
  });
  assert.equal(renderAlarmTitle(g, 'main'), '🚨 1 uncovered or lapsed audit finding on main');
  assert.match(renderAlarmTitle(failing(), 'main'), /\b1 uncovered/);
  assert.match(
    renderAlarmTitle(gate({ failures: [{}, {}] }), 'main'),
    /2 uncovered or lapsed audit findings/
  );
});

test('open titles the issue from the shared helper', () => {
  const { gh, calls } = fakeGh({ 'issue create': 'https://github.com/o/r/issues/42' });
  const g = failing();
  deliver({ gh, repo: 'o/r', branch: 'main', action: 'open', gate: g, issue: null });
  const create = calls.find((c) => c[0] === 'issue' && c[1] === 'create');
  assert.equal(create[create.indexOf('--title') + 1], renderAlarmTitle(g, 'main'));
});

test('open still lands when the label cannot be created', () => {
  const { gh, calls } = fakeGh({
    'label create': new Error('no scope'),
    'issue create': 'https://github.com/o/r/issues/7',
  });
  const res = deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'open',
    gate: failing(),
    issue: null,
  });
  assert.equal(res.delivered, true);
  // `--label` on a label that doesn't exist would fail the create.
  const create = calls.find((c) => c[0] === 'issue' && c[1] === 'create');
  assert.ok(!create.includes('--label'));
});

test('update rewrites the body instead of commenting', () => {
  const { gh, calls } = fakeGh();
  deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'update',
    gate: failing(),
    issue: { number: 5 },
  });
  assert.deepEqual(
    calls.map((c) => `${c[0]} ${c[1]}`),
    ['issue edit']
  );
});

test('update rewrites the title too, so the count never goes stale', () => {
  const { gh, calls } = fakeGh();
  const g = gate({ ok: false, failures: [{}, {}, {}] });
  deliver({ gh, repo: 'o/r', branch: 'main', action: 'update', gate: g, issue: { number: 5 } });
  const edit = calls[0];
  assert.ok(edit.includes('--title'), 'update must pass --title');
  assert.equal(edit[edit.indexOf('--title') + 1], renderAlarmTitle(g, 'main'));
  assert.match(edit[edit.indexOf('--title') + 1], /^🚨 3 /);
});

test('resolve comments the all-clear and closes', () => {
  const { gh, calls } = fakeGh();
  deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'resolve',
    gate: gate(),
    issue: { number: 5 },
  });
  assert.deepEqual(
    calls.map((c) => `${c[0]} ${c[1]}`),
    ['issue comment', 'issue close']
  );
});

test('a gh failure reports undelivered rather than throwing', () => {
  const { gh } = fakeGh({ 'issue edit': new Error('HTTP 502') });
  const res = deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'update',
    gate: failing(),
    issue: { number: 5 },
  });
  assert.equal(res.delivered, false);
  assert.match(res.error, /502/);
});

test('none and dry-run make no gh calls', () => {
  const { gh, calls } = fakeGh();
  deliver({ gh, repo: 'o/r', branch: 'main', action: 'none', gate: gate(), issue: null });
  deliver({
    gh,
    repo: 'o/r',
    branch: 'main',
    action: 'open',
    gate: failing(),
    issue: null,
    dryRun: true,
  });
  assert.equal(calls.length, 0);
});
