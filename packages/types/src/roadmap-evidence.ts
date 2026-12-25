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

// This package compiles without DOM or Node typings; WHATWG `URL` is a global
// in every runtime harness supports (Node 22+, browsers). Only what the check
// reads is declared.
interface ParsedUrl {
  protocol: string;
  username: string;
  password: string;
  search: string;
  hash: string;
  origin: string;
  pathname: string;
}
declare const URL: new (input: string) => ParsedUrl;

/**
 * The evidence API base URL, normalised (origin + path, trailing slashes
 * dropped), or null when it isn't one: `https:` only (any letter case), with no
 * user, password, query or fragment. The one predicate both the schema
 * (`harness validate`) and the runtime loader use, so they can't disagree.
 */
export function normalizeEvidenceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let url: ParsedUrl;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    return null;
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

export const RoadmapEvidenceConfigSchema = z
  .object({
    /** The sink kind. */
    kind: z.literal('ivwork'),
    /** The workspace key, checked against the credential's own workspace. */
    workspace: z.string().regex(ROADMAP_EVIDENCE_WORKSPACE_PATTERN),
    /** The source name; defaults to `github.com/<owner>/<repo>` from the git remote. */
    source: z.string().regex(ROADMAP_EVIDENCE_SOURCE_PATTERN).optional(),
    /** The API base URL (see {@link normalizeEvidenceUrl}); defaults to the public host. */
    url: z
      .string()
      .refine(
        (u) => normalizeEvidenceUrl(u) !== null,
        'must be an https: URL with no user, query or fragment'
      )
      .optional(),
  })
  .strict();

export type RoadmapEvidenceConfig = z.infer<typeof RoadmapEvidenceConfigSchema>;
