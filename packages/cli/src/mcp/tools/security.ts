import * as fs from 'node:fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { sanitizePath } from '../utils/sanitize-path.js';
import { loadAnalysisExclude } from '../../config/analysis-schema.js';

// ============ run_security_scan ============

export const runSecurityScanDefinition = {
  name: 'run_security_scan',
  description:
    'Run the built-in security scanner on a project or specific files. Detects secrets, injection, XSS, weak crypto, and other vulnerabilities.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      path: { type: 'string', description: 'Path to project root' },
      files: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional list of specific files to scan. If omitted, scans all source files.',
      },
      strict: {
        type: 'boolean',
        description: 'Override strict mode — promotes all warnings to errors',
      },
      record: {
        type: 'boolean',
        description:
          'Append this scan to the tracked .harness/security/timeline.json (default true). Pass false for a read-only scan, such as a code review, that must leave the working tree clean.',
      },
    },
    required: ['path'],
  },
};

export async function handleRunSecurityScan(input: {
  path: string;
  files?: string[];
  strict?: boolean;
  /**
   * Append this scan to the tracked `.harness/security/timeline.json` (default
   * true, the MCP tool's behaviour). Internal read-only callers such as the health
   * snapshot pass false so probing never dirties tracked state (#2474).
   */
  record?: boolean;
}) {
  try {
    const core = await import('@harness-engineering/core');

    const projectRoot = sanitizePath(input.path);

    // A path that is not a directory cannot be scanned. Without this guard the
    // glob matched nothing and the tool returned `scannedFiles: 0, findings: []`
    // — byte-identical to a clean scan — for a typo'd path (#2622).
    const rootError = projectRootError(projectRoot);
    if (rootError) throw new Error(rootError);

    // Load config from project
    let configData: Record<string, unknown> = {};
    try {
      const configPath = path.join(projectRoot, 'harness.config.json');
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf-8');
        const parsed = JSON.parse(raw);
        configData = (parsed.security as Record<string, unknown>) ?? {};
      }
    } catch {
      // No config file — use defaults
    }

    // Apply overrides
    if (input.strict !== undefined) {
      configData.strict = input.strict;
    }

    const securityConfig = core.parseSecurityConfig(configData);
    const scanner = new core.SecurityScanner(securityConfig);
    scanner.configureForProject(projectRoot);

    let filesToScan: string[];

    if (input.files && input.files.length > 0) {
      filesToScan = input.files.map((f: string) => path.resolve(projectRoot, f));
    } else {
      // Use core's glob utility to find source files. Project-wide
      // analysis.exclude globs apply on top of security-specific excludes.
      const { globFiles } = await import('../utils/glob-helper.js');
      filesToScan = await globFiles(projectRoot, [
        ...((securityConfig.exclude as string[] | undefined) ?? []),
        ...loadAnalysisExclude(projectRoot),
      ]);
    }

    const result = await scanner.scanFiles(filesToScan);

    // A scan that read zero files abstained: nothing was verified, so it must
    // neither read as a clean pass nor be recorded as a posture point (#2622).
    const abstained = result.scannedFiles === 0;

    // Best-effort timeline capture — never break the scan response
    if (input.record !== false && !abstained) {
      try {
        const commitHash = execSync('git rev-parse HEAD', {
          cwd: projectRoot,
          encoding: 'utf-8',
        }).trim();
        const timelineManager = new core.SecurityTimelineManager(projectRoot);
        timelineManager.capture(result, commitHash);
        timelineManager.updateLifecycles(result.findings, commitHash);
      } catch {
        // Timeline capture is best-effort
      }
    }

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({
            ...result,
            ...(abstained && {
              abstained: true,
              abstentionReason:
                'ABSTAINED: 0 files scanned — nothing was verified. This is not a clean result; ' +
                'check the path and `security.exclude` in harness.config.json.',
            }),
            summary: {
              errors: result.findings.filter((f: { severity: string }) => f.severity === 'error')
                .length,
              warnings: result.findings.filter(
                (f: { severity: string }) => f.severity === 'warning'
              ).length,
              info: result.findings.filter((f: { severity: string }) => f.severity === 'info')
                .length,
            },
          }),
        },
      ],
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
}

/** Why `root` cannot be scanned, or null when it is an existing directory. */
function projectRootError(root: string): string | null {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(root);
  } catch {
    return `Invalid path: ${root} does not exist — nothing was scanned`;
  }
  if (!stat.isDirectory()) {
    return `Invalid path: ${root} is not a directory — run_security_scan expects a project root (use \`files\` to scan specific files)`;
  }
  return null;
}

// ============ get_security_trends ============

export const getSecurityTrendsDefinition = {
  name: 'get_security_trends',
  description:
    'Get security posture trends showing how security score, findings, and supply chain metrics are changing over time.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      path: { type: 'string', description: 'Path to project root' },
      last: {
        type: 'number',
        description: 'Return trends from the last N snapshots',
      },
      since: {
        type: 'string',
        description: 'Return trends since this ISO date (e.g. 2025-01-01)',
      },
    },
    required: ['path'],
  },
};

export async function handleGetSecurityTrends(input: {
  path: string;
  last?: number;
  since?: string;
}) {
  try {
    const core = await import('@harness-engineering/core');

    const projectRoot = sanitizePath(input.path);
    const manager = new core.SecurityTimelineManager(projectRoot);
    const trendOptions: { last?: number; since?: string } = {};
    if (input.last !== undefined) trendOptions.last = input.last;
    if (input.since !== undefined) trendOptions.since = input.since;
    const trends = manager.trends(trendOptions);

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(trends),
        },
      ],
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
}
