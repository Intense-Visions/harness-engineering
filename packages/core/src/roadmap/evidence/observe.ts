/**
 * Turning roadmap rows into observations: the one place that decides what of a
 * row leaves harness. Only the ref, the slug, the name, the status and the
 * observation time; never the summary, spec or plan paths, assignee, blockers,
 * priority, External-ID or anything else.
 */
import type { Roadmap, RoadmapFeature } from '@harness-engineering/types';
import { slugifyFeatureName } from '../store/monolith-store';
import { EVIDENCE_LIMITS, EVIDENCE_ROW_KEY_RE } from './types';
import type { EvidenceObservation, EvidenceSkippedRow } from './types';
import type { RefOutcome } from './ivwork/ref';

/** How a sink reads rows: its Initiative kind, its ref check, and the observation time. */
export interface EvidenceObserveOptions {
  kind: string;
  refOf: (initiative: string) => RefOutcome;
  observedAt: string;
}

/** A linked row as the reporter sees it. */
export interface LinkedRow {
  key: string;
  ref: string;
  name: string;
  status: RoadmapFeature['status'];
}

/** A row's name cut to the published 200-character limit, never splitting a surrogate pair. */
export function shownName(name: string): string {
  if (name.length <= EVIDENCE_LIMITS.rowName) return name;
  let cut = name.slice(0, EVIDENCE_LIMITS.rowName);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

/**
 * Every row linked to `kind`, by slug. A linked row this sink can't send (a ref
 * of the wrong shape, a slug that isn't a row key) goes to `skipped`.
 */
export function linkedRows(
  roadmap: Roadmap,
  options: EvidenceObserveOptions
): { rows: Map<string, LinkedRow>; skipped: EvidenceSkippedRow[] } {
  const rows = new Map<string, LinkedRow>();
  const skipped: EvidenceSkippedRow[] = [];
  const prefix = `${options.kind}:`;
  for (const milestone of roadmap.milestones) {
    for (const feature of milestone.features) {
      const initiative = feature.initiative;
      if (typeof initiative !== 'string' || !initiative.startsWith(prefix)) continue;
      const ref = options.refOf(initiative);
      if (!ref.ok) {
        skipped.push({ name: feature.name, initiative, reason: ref.reason });
        continue;
      }
      const key = slugifyFeatureName(feature.name);
      if (!EVIDENCE_ROW_KEY_RE.test(key)) {
        skipped.push({
          name: feature.name,
          initiative,
          reason: `its name doesn't make a row key (1-100 lower-case letters, digits or "-"); rename the row`,
        });
        continue;
      }
      rows.set(key, { key, ref: ref.ref, name: shownName(feature.name), status: feature.status });
    }
  }
  return { rows, skipped };
}

export function presentObservation(row: LinkedRow, observedAt: string): EvidenceObservation {
  return { feature: row.ref, key: row.key, name: row.name, status: row.status, observedAt };
}

export function removedObservation(row: LinkedRow, observedAt: string): EvidenceObservation {
  return { feature: row.ref, key: row.key, removed: true, observedAt };
}
