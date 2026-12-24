// packages/types/src/roadmap-evidence.ts
//
// The `roadmap.evidence` block of `harness.config.json`: which evidence sink a
// roadmap reports to (docs/changes/roadmap-evidence-reporter/proposal.md
// § Config). Absent means the reporter is not installed at all.
//
// The schema is strict: the config file is committed, so a credential key
// (`token`, `key`) or any unknown key is refused. Credentials come from
// `harness login ivwork` or the `IVWORK_KEY` environment variable only.

import { z } from 'zod';

/** An IV Work workspace key. */
export const ROADMAP_EVIDENCE_WORKSPACE_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A source name: `host/owner/repo`, lower-case; no segment may be only dots. */
export const ROADMAP_EVIDENCE_SOURCE_PATTERN =
  /^(?!\.+\/)[a-z0-9.-]{1,100}\/(?!\.+\/)[a-z0-9._-]{1,100}\/(?!\.+$)[a-z0-9._-]{1,100}$/;

export const RoadmapEvidenceConfigSchema = z
  .object({
    /** The sink kind. */
    kind: z.literal('ivwork'),
    /** The workspace key, checked against the credential's own workspace. */
    workspace: z.string().regex(ROADMAP_EVIDENCE_WORKSPACE_PATTERN),
    /** The source name; defaults to `github.com/<owner>/<repo>` from the git remote. */
    source: z.string().regex(ROADMAP_EVIDENCE_SOURCE_PATTERN).optional(),
    /** The API base URL (`https:` only); defaults to the public host. */
    url: z
      .string()
      .url()
      .refine((u) => u.startsWith('https://'), 'must be an https: URL')
      .optional(),
  })
  .strict();

export type RoadmapEvidenceConfig = z.infer<typeof RoadmapEvidenceConfigSchema>;
