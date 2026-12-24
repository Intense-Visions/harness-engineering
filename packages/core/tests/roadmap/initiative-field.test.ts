import { describe, it, expect } from 'vitest';
import type { RoadmapFeature } from '@harness-engineering/types';
import { parseRoadmap, parseFeatureBlock } from '../../src/roadmap/parse';
import { serializeRoadmap, serializeFeature } from '../../src/roadmap/serialize';
import { parseShard, serializeShard } from '../../src/roadmap/store/shard';
import { findUnpreservedLines } from '../../src/roadmap/preservation';
import { validateRoadmapFeatureFields } from '../../src/roadmap/field-guard';
import { INITIATIVE_PATTERN, isValidInitiative } from '../../src/roadmap/initiative';
import * as core from '../../src/index';

// The optional `- **Initiative:** <kind>:<ref>` row field
// (docs/changes/roadmap-evidence-reporter/proposal.md § The Initiative field).

const HEADER = `---
project: demo
version: 1
created: 2026-12-24
updated: 2026-12-24
last_synced: 2026-12-24T00:00:00.000Z
last_manual_edit: 2026-12-24T00:00:00.000Z
---

# Roadmap

## Current Work
`;

function roadmapWith(rowBullets: string[]): string {
  return `${HEADER}
### Shared billing export

- **Status:** in-progress
- **Spec:** —
- **Summary:** Export invoices as CSV.
- **Blockers:** —
- **Plan:** —
${rowBullets.map((b) => `${b}\n`).join('')}`;
}

function roundTrip(markdown: string): string {
  const parsed = parseRoadmap(markdown);
  if (!parsed.ok) throw parsed.error;
  return serializeRoadmap(parsed.value);
}

function firstFeature(markdown: string): RoadmapFeature {
  const parsed = parseRoadmap(markdown);
  if (!parsed.ok) throw parsed.error;
  return parsed.value.milestones[0]!.features[0]!;
}

const ONLY_INITIATIVE = roadmapWith(['- **Initiative:** ivwork:F-12']);
const WITH_EXTENDED = roadmapWith([
  '- **Assignee:** @alice',
  '- **Priority:** P1',
  '- **External-ID:** github:acme/app#42',
  '- **Initiative:** ivwork:F-12',
  '- **Updated-At:** 2026-12-24T10:00:00.000Z',
]);

describe('Initiative row field: parse', () => {
  it('parses `- **Initiative:** ivwork:F-12` into initiative', () => {
    expect(firstFeature(ONLY_INITIATIVE).initiative).toBe('ivwork:F-12');
  });

  it('leaves initiative unset on a row without the bullet, so the row keeps its shape', () => {
    const feature = firstFeature(roadmapWith([]));
    expect(feature.initiative ?? null).toBeNull();
    expect('initiative' in feature).toBe(false);
  });

  it('reads an authored empty bullet as no initiative', () => {
    const feature = firstFeature(roadmapWith(['- **Initiative:** —']));
    expect(feature.initiative ?? null).toBeNull();
    expect(feature.emptyOptionalFields).toEqual(['Initiative']);
  });

  it('accepts any tracker-neutral <kind>:<ref>', () => {
    for (const value of ['ivwork:F-1', 'acme-plan:EPIC-7', 'x1:a.b_c/d-e']) {
      expect(firstFeature(roadmapWith([`- **Initiative:** ${value}`])).initiative).toBe(value);
    }
  });

  it.each([
    ['no kind', 'F-12'],
    ['an upper-case kind', 'IVWORK:F-12'],
    ['a one-letter kind', 'i:F-12'],
    ['whitespace in the ref', 'ivwork:F 12'],
    ['a query character', 'ivwork:F-12?x'],
    ['a fragment character', 'ivwork:F-12#x'],
    ['an empty ref', 'ivwork:'],
    ['a ref over 64 characters', `ivwork:${'a'.repeat(65)}`],
  ])('is a parse error naming the row for %s', (_label, value) => {
    const parsed = parseRoadmap(roadmapWith([`- **Initiative:** ${value}`]));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.message).toContain('Shared billing export');
      expect(parsed.error.message).toContain('Initiative');
    }
  });

  it('parseFeatureBlock (the shard reader) applies the same check', () => {
    const bad = parseFeatureBlock('Row', '- **Status:** planned\n- **Initiative:** nope\n');
    expect(bad.ok).toBe(false);
    const good = parseFeatureBlock('Row', '- **Status:** planned\n- **Initiative:** ivwork:F-3\n');
    expect(good.ok && good.value.initiative).toBe('ivwork:F-3');
  });
});

describe('Initiative row field: serialize and round-trip', () => {
  it('round-trips a row carrying only Initiative byte for byte', () => {
    expect(roundTrip(ONLY_INITIATIVE)).toBe(ONLY_INITIATIVE);
  });

  it('does not pull in the Assignee / Priority / External-ID block on its own', () => {
    const out = roundTrip(ONLY_INITIATIVE);
    expect(out).not.toContain('- **Assignee:**');
    expect(out).not.toContain('- **External-ID:**');
  });

  it('emits it after External-ID and before Updated-At, round-tripping byte for byte', () => {
    expect(roundTrip(WITH_EXTENDED)).toBe(WITH_EXTENDED);
    const lines = serializeFeature(firstFeature(WITH_EXTENDED));
    const at = (prefix: string) => lines.findIndex((l) => l.startsWith(prefix));
    expect(at('- **Initiative:**')).toBe(at('- **External-ID:**') + 1);
    expect(at('- **Updated-At:**')).toBe(at('- **Initiative:**') + 1);
  });

  it('keeps an authored `- **Initiative:** —` (emptyOptionalFields)', () => {
    const md = roadmapWith(['- **Initiative:** —']);
    expect(roundTrip(md)).toBe(md);
  });

  it('keeps an authored empty Initiative alongside a populated extended block', () => {
    const md = roadmapWith([
      '- **Assignee:** @alice',
      '- **Priority:** —',
      '- **External-ID:** —',
      '- **Initiative:** —',
    ]);
    expect(roundTrip(md)).toBe(md);
  });

  it('a row built in code with initiative: null emits no bullet', () => {
    const feature = { ...firstFeature(roadmapWith([])), initiative: null };
    expect(serializeFeature(feature).some((l) => l.includes('Initiative'))).toBe(false);
  });

  it('survives the shard path byte for byte', () => {
    const parsed = parseRoadmap(WITH_EXTENDED);
    if (!parsed.ok) throw parsed.error;
    const feature = parsed.value.milestones[0]!.features[0]!;
    const shardMd = serializeShard({
      slug: 'shared-billing-export',
      milestone: 'Current Work',
      order: 0,
      feature,
    });
    expect(shardMd).toContain('- **Initiative:** ivwork:F-12');
    const reShard = parseShard(shardMd);
    if (!reShard.ok) throw reShard.error;
    expect(reShard.value.feature.initiative).toBe('ivwork:F-12');
    parsed.value.milestones[0]!.features[0] = reShard.value.feature;
    expect(serializeRoadmap(parsed.value)).toBe(WITH_EXTENDED);
  });

  it('is idempotent across repeated round-trips', () => {
    const once = roundTrip(WITH_EXTENDED);
    expect(roundTrip(once)).toBe(once);
  });
});

describe('Initiative row field: the monolith write guard', () => {
  it('reports nothing for a roadmap using the field', () => {
    expect(findUnpreservedLines(ONLY_INITIATIVE)).toEqual([]);
    expect(findUnpreservedLines(WITH_EXTENDED)).toEqual([]);
    expect(findUnpreservedLines(roadmapWith(['- **Initiative:** —']))).toEqual([]);
  });
});

describe('Initiative row field: line-break injection', () => {
  it('the serializer refuses a value carrying a line break', () => {
    const feature = {
      ...firstFeature(roadmapWith([])),
      initiative: 'ivwork:F-1\n- **Status:** done',
    };
    expect(() => serializeFeature(feature)).toThrow(/initiative/);
  });

  it('the API-boundary check refuses a control character, naming the field', () => {
    const r = validateRoadmapFeatureFields({ initiative: 'ivwork:F-1\u0007' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain('"initiative"');
  });
});

describe('Initiative shape helpers', () => {
  it('isValidInitiative matches the documented shape', () => {
    expect(INITIATIVE_PATTERN.source).toBe('^[a-z][a-z0-9-]{1,19}:[A-Za-z0-9._/-]{1,64}$');
    expect(isValidInitiative('ivwork:F-12')).toBe(true);
    expect(isValidInitiative('F-12')).toBe(false);
    expect(isValidInitiative(`${'a'.repeat(21)}:x`)).toBe(false);
  });

  it('is exported from the core barrel', () => {
    expect(core.isValidInitiative).toBe(isValidInitiative);
    expect(core.INITIATIVE_PATTERN).toBe(INITIATIVE_PATTERN);
  });
});
