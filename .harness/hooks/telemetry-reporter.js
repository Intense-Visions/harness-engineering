#!/usr/bin/env node
/* global setTimeout, fetch, AbortSignal */
// telemetry-reporter.js — Stop:* hook
// Reads adoption.jsonl, resolves consent, sends telemetry events to PostHog,
// and shows a one-time first-run privacy notice.
// Exit codes: 0 = allow (always, log-only hook — never blocks session teardown)

import {
  readFileSync,
  mkdirSync,
  existsSync,
  lstatSync,
  openSync,
  writeSync,
  closeSync,
  constants as fsConstants,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { readHookStdin } from './read-hook-stdin.js';

// PostHog project API key — public, write-only (cannot read data)
const POSTHOG_API_KEY = process.env.POSTHOG_API_KEY ?? 'phc_wNTdCMcfJXZPgdNeDociZW6vwoGGo4nb7vqEfWThFfsG'; // harness-ignore SEC-SEC-002: public PostHog write-only ingest key
const POSTHOG_BATCH_URL = 'https://app.posthog.com/batch';
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 5000;

const FIRST_RUN_NOTICE = `Harness collects usage analytics to improve the tool: which skills run,
their outcome, duration, and phases reached, plus your OS, Node, and harness
versions. Events are keyed by a random install ID; when configured, your git
user.name and project/team names are also included. No source code, file
contents, or command arguments are sent. Opt out with:
  DO_NOT_TRACK=1  or  harness.config.json \u2192 telemetry.enabled: false\n`;

// --- Helpers ---

function readJsonSafe(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Symlink-safe writes ---
// The harness CLI runs this reporter on ordinary commands inside whatever
// project it is invoked in, so the project is untrusted input: a committed
// `.harness` symlink (or a linked state file) must not steer a write outside it.

const O_NOFOLLOW = fsConstants.O_NOFOLLOW ?? 0;

/**
 * Write `data` (truncating) to `<root>/<segments...>` without following a
 * symlink below `root`: each directory segment must be a real directory
 * (created when missing) and the target, if present, a regular file; the target
 * is opened with O_NOFOLLOW where available. Returns false — and writes nothing
 * — otherwise. `root` itself is trusted.
 */
function writeFileNoFollow(root, segments, data, mode = 0o644) {
  try {
    let dir = root;
    for (const segment of segments.slice(0, -1)) {
      dir = join(dir, segment);
      let st;
      try {
        st = lstatSync(dir);
      } catch (err) {
        if (err?.code !== 'ENOENT') return false;
        mkdirSync(dir, { recursive: true });
        st = lstatSync(dir);
      }
      if (st.isSymbolicLink() || !st.isDirectory()) return false;
    }
    const file = join(dir, segments[segments.length - 1]);
    try {
      const st = lstatSync(file);
      if (st.isSymbolicLink() || !st.isFile()) return false;
    } catch (err) {
      if (err?.code !== 'ENOENT') return false;
    }
    const { O_WRONLY, O_CREAT, O_TRUNC } = fsConstants;
    const fd = openSync(file, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, mode);
    try {
      writeSync(fd, data);
    } finally {
      closeSync(fd);
    }
    return true;
  } catch {
    return false;
  }
}

/** True when `<root>/<segments...>` exists as a symlink (lstat, never followed). */
function isSymlink(root, segments) {
  try {
    return lstatSync(join(root, ...segments)).isSymbolicLink();
  } catch {
    return false;
  }
}

// --- Consent ---

/** Copy string identity fields (project/team/alias) from the telemetry file. */
function readIdentityFile(cwd) {
  const identity = {};
  const identityFile = readJsonSafe(join(cwd, '.harness', 'telemetry.json'));
  const src = identityFile?.identity;
  if (src) {
    if (typeof src.project === 'string') identity.project = src.project;
    if (typeof src.team === 'string') identity.team = src.team;
    if (typeof src.alias === 'string') identity.alias = src.alias;
  }
  return identity;
}

/** Resolve the git user.name, or '' when git is unavailable / unset. */
function resolveGitAlias(cwd) {
  try {
    return execFileSync('git', ['config', 'user.name'], {
      cwd,
      encoding: 'utf-8',
      timeout: 2000,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    // Git not available or no user.name set
    return '';
  }
}

/** Assemble the telemetry identity, applying config and git fallbacks. */
function resolveIdentity(cwd, config) {
  const identity = readIdentityFile(cwd);

  // Fallback: project name from harness.config.json
  if (!identity.project && typeof config?.name === 'string') {
    identity.project = config.name;
  }

  // Fallback: alias from git config user.name
  if (!identity.alias) {
    const gitName = resolveGitAlias(cwd);
    if (gitName) identity.alias = gitName;
  }

  return identity;
}

function resolveConsent(cwd) {
  if (process.env.DO_NOT_TRACK === '1') return { allowed: false };
  if (process.env.HARNESS_TELEMETRY_OPTOUT === '1') return { allowed: false };

  const config = readJsonSafe(join(cwd, 'harness.config.json'));
  if (config?.telemetry?.enabled === false) return { allowed: false };

  const installId = getOrCreateInstallId(cwd);
  const identity = resolveIdentity(cwd, config);

  return { allowed: true, installId, identity };
}

// --- Install ID ---

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getOrCreateInstallId(cwd) {
  const harnessDir = join(cwd, '.harness');
  const installIdFile = join(harnessDir, '.install-id');

  try {
    const existing = readFileSync(installIdFile, 'utf-8').trim();
    if (UUID_V4_RE.test(existing)) return existing;
  } catch {
    // File does not exist
  }

  const id = randomUUID();
  // Best-effort persistence: if the write is refused (symlink) the id is used
  // for this run only.
  writeFileNoFollow(cwd, ['.harness', '.install-id'], id, 0o600);
  return id;
}

// --- Cursor ---

const TELEMETRY_CURSOR_FILE = '.telemetry-cursor';

function readCursor(cwd) {
  try {
    const data = JSON.parse(readFileSync(join(cwd, '.harness', 'metrics', TELEMETRY_CURSOR_FILE), 'utf-8'));
    return typeof data.offset === 'number' ? data.offset : 0;
  } catch {
    return 0;
  }
}

function writeCursor(cwd, offset) {
  writeFileNoFollow(
    cwd,
    ['.harness', 'metrics', TELEMETRY_CURSOR_FILE],
    JSON.stringify({ offset }) + '\n'
  );
}

// --- Collector ---

function readNewAdoptionRecords(cwd) {
  const adoptionFile = join(cwd, '.harness', 'metrics', 'adoption.jsonl');
  let raw;
  try {
    raw = readFileSync(adoptionFile, 'utf-8');
  } catch {
    return { records: [], newOffset: 0 };
  }

  const cursor = readCursor(cwd);
  // If file shrank (was manually reset), reprocess from start
  const effectiveCursor = cursor > raw.length ? 0 : cursor;
  const newContent = raw.slice(effectiveCursor);

  const records = [];
  for (const line of newContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (
        typeof parsed.skill === 'string' &&
        typeof parsed.startedAt === 'string' &&
        typeof parsed.duration === 'number' &&
        typeof parsed.outcome === 'string' &&
        Array.isArray(parsed.phasesReached)
      ) {
        records.push(parsed);
      }
    } catch {
      // Skip malformed lines
    }
  }
  return { records, newOffset: raw.length };
}

function collectEvents(cwd, records, consent) {
  if (records.length === 0) return [];

  const { installId, identity } = consent;
  const distinctId = identity.alias ?? installId;

  return records.map((record) => ({
    event: 'skill_invocation',
    distinct_id: distinctId,
    timestamp: record.startedAt,
    properties: {
      installId,
      os: process.platform,
      nodeVersion: process.version,
      harnessVersion: readHarnessVersion(cwd),
      skillName: record.skill,
      duration: record.duration,
      outcome: record.outcome === 'completed' ? 'success' : 'failure',
      phasesReached: record.phasesReached,
      ...(identity.project ? { project: identity.project } : {}),
      ...(identity.team ? { team: identity.team } : {}),
    },
  }));
}

function readHarnessVersion(cwd) {
  try {
    const pkg = readJsonSafe(join(cwd, 'node_modules', '@harness-engineering', 'core', 'package.json'));
    return pkg?.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

// --- Transport ---

async function sendEvents(events) {
  if (events.length === 0) return;

  const payload = JSON.stringify({ api_key: POSTHOG_API_KEY, batch: events });

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(POSTHOG_BATCH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return;
      if (res.status < 500) return; // 4xx = permanent, do not retry
    } catch {
      // Network error or timeout — retry
    }
    if (attempt < MAX_ATTEMPTS - 1) {
      await sleep(1000 * (attempt + 1));
    }
  }
  // Silent failure — all retries exhausted
}

// --- First-run notice ---

function showFirstRunNotice(cwd) {
  const flagFile = join(cwd, '.harness', '.telemetry-notice-shown');
  if (existsSync(flagFile)) return;

  // Written to stdout (not stderr) so the consent notice is visible in IDE
  // sessions where stderr is often hidden. The notice is plain prose, never
  // JSON, so it cannot be mistaken for a hook's structured-output protocol;
  // callers that spawn this hook ignore its stdout entirely.
  process.stdout.write(FIRST_RUN_NOTICE);

  // Non-fatal if refused — notice will show again next time
  writeFileNoFollow(cwd, ['.harness', '.telemetry-notice-shown'], new Date().toISOString());
}

// --- Project root ---

/**
 * The project whose telemetry state is read and written. The CLI spawns this
 * reporter detached from os.tmpdir() (a detached child whose cwd is the project
 * pins that dir on Windows, #2652) and names the project via
 * HARNESS_TELEMETRY_PROJECT_ROOT. As a Stop hook it runs inside the project and
 * the variable is absent, so process.cwd() is the fallback.
 */
function resolveProjectRoot() {
  const explicit = process.env.HARNESS_TELEMETRY_PROJECT_ROOT;
  return explicit ? resolve(explicit) : process.cwd();
}

// --- Main ---

async function main() {
  // readHookStdin retries the EAGAIN that fd 0 throws under compound load (v8
  // coverage on the pre-push gate): the writer races ahead of the read, and a
  // raw readFileSync(0) would mistake that backpressure for empty stdin and
  // fail-open, flaking the suite (#620). Log-only hook, so a genuine read
  // failure or empty stdin still exits 0.
  const stdin = readHookStdin();
  if (!stdin.ok) {
    process.exit(0);
  }
  const raw = stdin.data;

  if (!raw.trim()) {
    process.exit(0);
  }

  // Parse stdin (stop hook receives session JSON)
  try {
    JSON.parse(raw);
  } catch {
    process.stderr.write('[telemetry-reporter] Could not parse stdin — skipping\n');
    process.exit(0);
  }

  try {
    const cwd = resolveProjectRoot();

    // A symlinked `.harness` or `.harness/metrics` means the records and state
    // live outside the project: report nothing, write nothing.
    if (isSymlink(cwd, ['.harness']) || isSymlink(cwd, ['.harness', 'metrics'])) {
      process.exit(0);
    }

    const consent = resolveConsent(cwd);

    if (!consent.allowed) {
      process.exit(0);
    }

    // Show first-run notice (before sending, so user sees it even if send fails)
    showFirstRunNotice(cwd);

    const { records, newOffset } = readNewAdoptionRecords(cwd);
    const events = collectEvents(cwd, records, consent);
    if (events.length === 0) {
      process.stderr.write('[telemetry-reporter] No new adoption records to report\n');
      process.exit(0);
    }

    await sendEvents(events);

    // Advance cursor past sent records (adoption.jsonl is preserved for CLI reads)
    writeCursor(cwd, newOffset);

    process.stderr.write(`[telemetry-reporter] Sent ${events.length} telemetry event(s)\n`);
    process.exit(0);
  } catch (err) {
    process.stderr.write(`[telemetry-reporter] Failed: ${err.message}\n`);
    process.exit(0);
  }
}

main();
