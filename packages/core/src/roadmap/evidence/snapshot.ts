import type { Roadmap } from '@harness-engineering/types';
import { EVIDENCE_LIMITS } from './types';
import type { EvidenceReport, ObservationSet, EvidenceSkippedRow } from './types';
import { linkedRows, presentObservation, type EvidenceObserveOptions } from './observe';

/**
 * Every linked row of a roadmap, for a snapshot report: the receiver marks
 * removed any row of this source it holds that the snapshot lacks, so a missed
 * write-time report settles on the next snapshot. May be empty.
 */
export function buildEvidenceSnapshot(
  roadmap: Roadmap,
  options: EvidenceObserveOptions
): ObservationSet {
  const { rows, skipped } = linkedRows(roadmap, options);
  return {
    observations: [...rows.values()].map((row) => presentObservation(row, options.observedAt)),
    skipped,
  };
}

/** A snapshot report ready to send, or why it can't be one report. */
export type EvidenceSnapshotReport =
  | { ok: true; report: EvidenceReport; skipped: EvidenceSkippedRow[] }
  | { ok: false; error: string; skipped: EvidenceSkippedRow[] };

/**
 * The snapshot report for a roadmap. A snapshot must be one report (the
 * receiver removes whatever of this source it lacks), so more linked rows than
 * one report may carry is refused rather than split.
 */
export function buildEvidenceSnapshotReport(
  roadmap: Roadmap,
  source: string,
  options: EvidenceObserveOptions
): EvidenceSnapshotReport {
  const { observations, skipped } = buildEvidenceSnapshot(roadmap, options);
  if (observations.length > EVIDENCE_LIMITS.observations) {
    return {
      ok: false,
      error:
        `this roadmap has ${observations.length} linked rows; a snapshot carries at most ` +
        `${EVIDENCE_LIMITS.observations}`,
      skipped,
    };
  }
  return { ok: true, report: { source, snapshot: true, observations }, skipped };
}
