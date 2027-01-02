#!/usr/bin/env node
// pre-compact-state.js — PreCompact:* hook
// Prints where harness work stands before context compaction. Claude Code adds a
// PreCompact hook's stdout to the instructions for the compaction summary.
// Reads .harness/state.snapshot.json and .harness/sessions/*/autopilot-state.json,
// ignoring finished sessions and anything untouched for a day. Prints nothing when
// there is nothing current to report. Writes no files.
// Fail-open: parse errors and unexpected exceptions log to stderr and exit 0.
// Exit codes: 0 = allow (always)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { readHookStdin } from './read-hook-stdin.js';

/** State older than this belongs to earlier work, not to the conversation being compacted. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_ITEMS = 5;
const MAX_ITEM_CHARS = 300;
const FINISHED_STATES = new Set(['DONE', 'COMPLETE']);

/** Parsed JSON object and its age, or null when missing, invalid or stale. */
function readRecentJson(filePath) {
  try {
    const { mtimeMs } = statSync(filePath);
    if (Date.now() - mtimeMs > MAX_AGE_MS) return null;
    const data = JSON.parse(readFileSync(filePath, 'utf-8'));
    return data && typeof data === 'object' ? { data, mtimeMs } : null;
  } catch {
    return null;
  }
}

/** Unfinished autopilot sessions touched within the last day, most recent first. */
function findActiveSessions(sessionsDir) {
  let entries;
  try {
    entries = readdirSync(sessionsDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const active = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const read = readRecentJson(join(sessionsDir, entry.name, 'autopilot-state.json'));
    const currentState = read?.data.currentState;
    if (typeof currentState !== 'string' || FINISHED_STATES.has(currentState)) continue;
    active.push({ slug: entry.name, currentState, state: read.data, mtimeMs: read.mtimeMs });
  }
  return active.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, MAX_ITEMS);
}

/** One line of bounded length, whatever shape the entry has. */
function toLine(entry) {
  const text =
    typeof entry === 'string'
      ? entry
      : (entry?.decision ?? entry?.description ?? entry?.summary ?? JSON.stringify(entry));
  const line = String(text).replace(/\s+/g, ' ').trim();
  return line.length > MAX_ITEM_CHARS ? `${line.slice(0, MAX_ITEM_CHARS)}…` : line;
}

function section(title, items) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return [`${title}:`, ...items.slice(-MAX_ITEMS).map((item) => `- ${toLine(item)}`)];
}

function describeSession({ slug, currentState, state }) {
  const phase = Array.isArray(state.phases) ? state.phases[state.currentPhase] : undefined;
  const where = phase?.name ? `, phase ${state.currentPhase}: ${toLine(phase.name)}` : '';
  return `${toLine(slug)} is at ${toLine(currentState)}${where} (.harness/sessions/${toLine(slug)}/autopilot-state.json)`;
}

/** Lines to keep in the compaction summary; empty when nothing is in progress. */
function buildNotes(harnessDir) {
  const core = readRecentJson(join(harnessDir, 'state.snapshot.json'))?.data.coreState ?? {};
  const { phase, task } = core.position ?? {};
  const position = [phase && `phase ${toLine(phase)}`, task && toLine(task)].filter(Boolean);
  return [
    ...section(
      'Unfinished autopilot sessions (keep the one this conversation is running, and its file path)',
      findActiveSessions(join(harnessDir, 'sessions')).map(describeSession)
    ),
    ...(position.length > 0 ? [`Recorded position: ${position.join(', ')}`] : []),
    ...section('Recent decisions', core.decisions),
    ...section('Open blockers', core.blockers),
  ];
}

/** Why stdin is unusable, or null when it holds valid JSON. */
function stdinProblem() {
  // readHookStdin retries the EAGAIN that fd 0 throws under compound load (#620).
  const stdin = readHookStdin();
  if (!stdin.ok) return 'Could not read stdin';
  if (!stdin.data.trim()) return 'Empty stdin';
  try {
    JSON.parse(stdin.data);
    return null;
  } catch {
    return 'Could not parse stdin';
  }
}

function main() {
  const problem = stdinProblem();
  if (problem) {
    process.stderr.write(`[pre-compact-state] ${problem} — allowing (fail-open)\n`);
    return;
  }
  try {
    const notes = buildNotes(join(process.cwd(), '.harness'));
    if (notes.length === 0) return;
    process.stdout.write(
      ['Harness state on disk. Keep what applies to this conversation:', ...notes].join('\n') + '\n'
    );
  } catch (err) {
    process.stderr.write(
      `[pre-compact-state] Failed to read state: ${String(err?.message ?? err)}\n`
    );
  }
}

main();
