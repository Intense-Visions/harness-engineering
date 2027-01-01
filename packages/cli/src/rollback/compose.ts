import type { BoundedList, RollbackDecision } from '@harness-engineering/core';

export const ROLLBACK_LABEL = 'harness:rollback';

/** Injected gh seam for the composer (real impl shells `gh` in the command). */
export interface ComposeGhSeam {
  /**
   * The OPEN revert PRs labeled ROLLBACK_LABEL for `targetPr` (number + url), and
   * whether every candidate was read. One lookup drives the idempotency skip. An
   * incomplete one without a match cannot rule out a duplicate.
   */
  findOpenRevertPrs(
    targetPr: number,
    label: string
  ): Promise<BoundedList<{ number: number; url: string }>>;
  /** Open the revert PR; returns its URL. */
  openPr(args: { title: string; body: string; label: string; targetPr: number }): Promise<string>;
}

export interface ComposeOptions {
  gh: ComposeGhSeam;
  dryRun?: boolean;
  print?: (line: string) => void;
  /** Human-readable reason (from `--reason`), rendered into the PR body (#4). */
  reason?: string;
}

export interface ComposeResult {
  action: RollbackDecision['action'];
  prUrl?: string;
  /** Why a revert-ready decision opened no PR (absent when it did, or was not ready). */
  reason?: string;
}

/** Full-context revert PR body (SC3): trigger, target, blast-radius, warnings, reasons. */
export function buildRevertBody(
  d: RollbackDecision,
  originalTitle: string,
  reason?: string
): string {
  const lines: (string | undefined)[] = [
    `## Automated rollback proposal`,
    ``,
    `**Trigger:** ${d.trigger}`,
    `**Target PR:** #${d.targetPr} — ${originalTitle}`,
    `**Revert-ready:** ${d.revertReady}`,
    d.blastRadius !== undefined ? `**Blast radius:** ${d.blastRadius}` : undefined,
    // #4: surface the human-provided --reason when present (help text promises it).
    reason && reason.trim() !== '' ? `**Reason:** ${reason.trim()}` : undefined,
    ``,
    `### Classification`,
    ...d.reasons.map((r) => `- ${r}`),
  ];
  if (d.migrationWarnings.length > 0) {
    lines.push(
      ``,
      `### Migration / irreversibility warnings`,
      ...d.migrationWarnings.map((w) => `- ${w}`)
    );
  }
  if (d.dependentMerges.length > 0) {
    lines.push(
      ``,
      `### Dependent later merges`,
      `- ${d.dependentMerges.map((n) => `#${n}`).join(', ')}`
    );
  }
  return lines.filter((l): l is string => l !== undefined).join('\n');
}

/**
 * Compose (or dry-run) the revert PR. Only revert-ready decisions compose; the
 * ROLLBACK_LABEL makes re-runs idempotent (skip if an open revert PR exists, and
 * refuse when the lookup was cut off before it could tell).
 */
export async function composeRevertPr(
  decision: RollbackDecision,
  originalTitle: string,
  opts: ComposeOptions
): Promise<ComposeResult> {
  if (!decision.revertReady) return { action: decision.action };

  const body = buildRevertBody(decision, originalTitle, opts.reason);

  if (opts.dryRun) {
    const print = opts.print ?? ((s: string) => process.stdout.write(`${s}\n`));
    print(body);
    return { action: 'proposed' };
  }

  const open = await opts.gh.findOpenRevertPrs(decision.targetPr, ROLLBACK_LABEL);
  const existing = open.items[0];
  if (existing !== undefined) {
    return {
      action: 'skipped',
      ...(existing.url ? { prUrl: existing.url } : {}),
      reason: `open revert PR #${existing.number} already mentions this pull request`,
    };
  }
  if (!open.complete) {
    return { action: 'blocked', reason: `a revert PR may already be open: ${open.reason}` };
  }

  const prUrl = await opts.gh.openPr({
    title: `revert: ${originalTitle} (automated rollback)`,
    body,
    label: ROLLBACK_LABEL,
    targetPr: decision.targetPr,
  });
  return { action: 'proposed', prUrl };
}
