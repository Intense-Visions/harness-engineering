import type { Roadmap } from '@harness-engineering/types';
import type { EvidenceObservation, ObservationSet } from './types';
import {
  linkedRows,
  presentObservation,
  removedObservation,
  type EvidenceObserveOptions,
} from './observe';

/**
 * The observations one roadmap write makes: linked rows added, removed (or
 * unlinked), relinked (a removal under the old ref and an addition under the
 * new), or whose status or shown name changed. Unchanged rows, unlinked rows and
 * rows linked to another kind are left out. Removals come first.
 */
export function linkedRowDiff(
  before: Roadmap,
  after: Roadmap,
  options: EvidenceObserveOptions
): ObservationSet {
  const was0 = linkedRows(before, options);
  const prev = was0.rows;
  const next = linkedRows(after, options);
  const observations: EvidenceObservation[] = [];
  for (const [key, row] of prev) {
    const now = next.rows.get(key);
    if (!now || now.ref !== row.ref) observations.push(removedObservation(row, options.observedAt));
  }
  for (const [key, row] of next.rows) {
    const was = prev.get(key);
    if (!was || was.ref !== row.ref || was.status !== row.status || was.name !== row.name) {
      observations.push(presentObservation(row, options.observedAt));
    }
  }
  // Only rows that changed are worth telling about; a row skipped in both
  // versions was already told about by the write that added it.
  const prevSkipped = new Set(was0.skipped.map((s) => `${s.name}\u0000${s.initiative}`));
  const skipped = next.skipped.filter((s) => !prevSkipped.has(`${s.name}\u0000${s.initiative}`));
  return { observations, skipped };
}
