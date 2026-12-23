import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { EventEmitter } from 'node:events';

/** The file write {@link InteractionQueue} uses for its temp files. Injectable so
 *  a test can pause a write midway and prove no reader sees the partial file. */
export type InteractionQueueWriteFile = (filePath: string, data: string) => Promise<void>;

/** The rename {@link InteractionQueue} uses to move a temp file into place.
 *  Injectable so a test can make it fail the way Windows does. */
export type InteractionQueueRename = (from: string, to: string) => Promise<void>;

export interface InteractionQueueOptions {
  /** Defaults to `fs.writeFile(path, data, 'utf-8')`. */
  writeFile?: InteractionQueueWriteFile;
  /** Defaults to `fs.rename`. */
  rename?: InteractionQueueRename;
  /** Delays (ms) between rename retries; see {@link RENAME_RETRY_DELAYS_MS}. */
  renameRetryDelaysMs?: readonly number[];
  /** The platform whose rename errors count as transient (see
   *  {@link isTransientRenameError}). Defaults to `process.platform`. */
  platform?: NodeJS.Platform;
}

const defaultWriteFile: InteractionQueueWriteFile = (filePath, data) =>
  fs.writeFile(filePath, data, 'utf-8');

/**
 * On Windows, renaming over a file that another handle has open (a concurrent
 * `list()` reading it, a dashboard poll, an antivirus or indexer scan) fails with
 * EPERM, EACCES or EBUSY for as long as that handle lives, which is usually a few
 * milliseconds. The same codes are what graceful-fs retries. Back off and retry
 * for 1270 ms in total (the sum of the delays) before giving up.
 */
export const RENAME_RETRY_DELAYS_MS: readonly number[] = [10, 20, 40, 80, 160, 320, 640];

/**
 * Whether a rename error is worth retrying on `platform`. EPERM and EACCES are
 * transient only on Windows (another handle has the file open); on Linux and
 * macOS they mean a real permission problem, and retrying them cost about 1.27 s
 * per write before failing anyway. EBUSY is retried on every platform.
 */
export function isTransientRenameError(err: unknown, platform: NodeJS.Platform): boolean {
  const code = (err as NodeJS.ErrnoException)?.code ?? '';
  if (code === 'EBUSY') return true;
  return platform === 'win32' && (code === 'EPERM' || code === 'EACCES');
}

let tmpCounter = 0;

/** The temp-file name {@link InteractionQueue} writes before renaming into place:
 *  `<id>.json.<pid>.<epoch ms>.<counter>.tmp`. */
const TEMP_FILE_RE = /\.json\.\d+\.\d+\.\d+\.tmp$/;

/**
 * How old a temp file must be before {@link InteractionQueue.sweepOrphanedTempFiles}
 * removes it. A live write holds its temp file for the write plus at most the
 * rename retry budget (1270 ms), so a minute is far past any write still running,
 * including one by another process sharing the directory.
 */
export const ORPHANED_TEMP_FILE_MAX_AGE_MS = 60_000;

/**
 * A pending human interaction, typically from an escalation.
 */
export interface PendingInteraction {
  /** Unique interaction ID */
  id: string;
  /** ID of the related issue */
  issueId: string;
  /** Interaction type */
  type: 'needs-human';
  /** Reasons for escalation */
  reasons: string[];
  /** Context for the human */
  context: {
    issueTitle: string;
    issueDescription: string | null;
    specPath: string | null;
    planPath: string | null;
    relatedFiles: string[];
    /** Enriched spec from intelligence pipeline, if available */
    enrichedSpec?: {
      intent: string;
      summary: string;
      affectedSystems: unknown[];
      unknowns: string[];
      ambiguities: string[];
      riskSignals: string[];
    };
    /** Complexity score from intelligence pipeline, if available */
    complexityScore?: {
      overall: number;
      confidence: number;
      riskLevel: string;
      blastRadius: {
        services: number;
        modules: number;
        filesEstimated: number;
        testFilesAffected: number;
      };
      dimensions: {
        structural: number;
        semantic: number;
        historical: number;
      };
      reasoning: string[];
      recommendedRoute: string;
    };
  };
  /** ISO timestamp of creation */
  createdAt: string;
  /** Current status */
  status: 'pending' | 'claimed' | 'resolved';
}

/**
 * Persistent queue of pending human interactions.
 * Each interaction is stored as a separate JSON file in the configured directory.
 */
export class InteractionQueue {
  private dir: string;
  private pushListeners: Array<(interaction: PendingInteraction) => void> = [];
  private emitter: EventEmitter | null;
  private writeFileImpl: InteractionQueueWriteFile;
  private renameImpl: InteractionQueueRename;
  private renameRetryDelaysMs: readonly number[];
  private platform: NodeJS.Platform;

  /**
   * @param dir - Directory path for storing interaction JSON files
   * @param emitter - Optional event bus that receives `interaction.created`
   *   and `interaction.resolved` events. When omitted, the queue behaves as
   *   it did pre-Phase-2 (no emission). Phase 2 Task 8 wires the
   *   orchestrator (itself an EventEmitter) in as the bus so the SSE
   *   handler (`GET /api/v1/events`) can fan these out to clients.
   * @param options - Optional I/O seam (see {@link InteractionQueueOptions}).
   */
  constructor(dir: string, emitter?: EventEmitter, options: InteractionQueueOptions = {}) {
    this.dir = dir;
    this.emitter = emitter ?? null;
    this.writeFileImpl = options.writeFile ?? defaultWriteFile;
    this.renameImpl = options.rename ?? ((from, to) => fs.rename(from, to));
    this.renameRetryDelaysMs = options.renameRetryDelaysMs ?? RENAME_RETRY_DELAYS_MS;
    this.platform = options.platform ?? process.platform;
  }

  /**
   * Write `value` as JSON to `filePath` by write-then-rename, so a concurrent
   * `list()` never reads a half-written file (an in-place `writeFile` truncates
   * first, and `JSON.parse` of the partial content throws out of `list()`). The
   * temp name does not end in `.json`, so `list()` never picks it up.
   */
  private async writeJsonAtomic(
    filePath: string,
    value: unknown,
    signal?: AbortSignal
  ): Promise<void> {
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${++tmpCounter}.tmp`;
    await this.writeFileImpl(tmpPath, JSON.stringify(value, null, 2));
    try {
      await this.renameWithRetry(tmpPath, filePath, signal);
    } catch (err) {
      await fs.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }

  /** Rename, retrying the transient sharing errors with backoff
   *  (see {@link RENAME_RETRY_DELAYS_MS} and {@link isTransientRenameError}). Any other error throws at once. An
   *  aborted `signal` stops the retries (the caller shut down); a rename that
   *  already succeeded is never undone. The backoff timers are unref'd so a
   *  retry never holds the process open. */
  private async renameWithRetry(from: string, to: string, signal?: AbortSignal): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.renameImpl(from, to);
        return;
      } catch (err) {
        const delay = this.renameRetryDelaysMs[attempt];
        if (delay === undefined || !isTransientRenameError(err, this.platform)) throw err;
        await new Promise((r) => setTimeout(r, delay).unref?.());
        signal?.throwIfAborted();
      }
    }
  }

  /**
   * Remove temp files a crashed or killed process left behind between writing a
   * temp file and renaming it into place. `list()` already ignores them (they do
   * not end in `.json`), so they only take disk space, but nothing else ever
   * removes them. Only files that match the queue's own temp-file name and are
   * older than `maxAgeMs` are removed, so a write still in flight is left alone.
   * Returns how many were removed; never throws (a missing directory is 0, and a
   * file that cannot be removed is skipped).
   */
  async sweepOrphanedTempFiles(maxAgeMs: number = ORPHANED_TEMP_FILE_MAX_AGE_MS): Promise<number> {
    let files: string[];
    try {
      files = await fs.readdir(this.dir);
    } catch {
      return 0;
    }
    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    for (const file of files) {
      if (!TEMP_FILE_RE.test(file)) continue;
      const filePath = path.join(this.dir, file);
      try {
        const stat = await fs.stat(filePath);
        if (!stat.isFile() || stat.mtimeMs > cutoff) continue;
        await fs.unlink(filePath);
        removed++;
      } catch {
        // Gone already, or not removable: leave it for the next sweep.
      }
    }
    return removed;
  }

  /**
   * Register a listener that fires after each push.
   */
  onPush(listener: (interaction: PendingInteraction) => void): void {
    this.pushListeners.push(listener);
  }

  /**
   * Push a new interaction to the queue.
   * If a pending interaction for the same issueId already exists, it is
   * replaced (upsert) so the directory never accumulates duplicates.
   */
  async push(interaction: PendingInteraction): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });

    // Remove any existing pending interaction for the same issueId
    const existing = await this.list();
    for (const prev of existing) {
      if (prev.issueId === interaction.issueId && prev.status === 'pending') {
        const oldPath = path.join(this.dir, `${prev.id}.json`);
        await fs.unlink(oldPath).catch(() => {});
      }
    }

    const filePath = path.join(this.dir, `${interaction.id}.json`);
    await this.writeJsonAtomic(filePath, interaction);
    for (const listener of this.pushListeners) {
      listener(interaction);
    }
    // Phase 2 Task 8: fan the new interaction out onto the orchestrator's
    // event bus so SSE subscribers (`GET /api/v1/events`) receive it.
    //
    // Phase 2 review-fix cycle 1 (IMP-1): emit an allow-listed metadata
    // payload only. The read-telemetry scope (required for SSE) historically
    // means "observability metadata", not "issue corpus" — emitting the full
    // PendingInteraction here would leak issueDescription, enrichedSpec,
    // relatedFiles, and complexityScore to every dashboard token. Matches
    // the allow-list pattern used by `interaction.resolved` below.
    //
    // Bridges that need full context can fetch it via the authenticated
    // GET /api/v1/interactions/{id} read path under a tighter scope.
    this.emitter?.emit('interaction.created', {
      id: interaction.id,
      issueId: interaction.issueId,
      type: interaction.type,
      status: interaction.status,
      createdAt: interaction.createdAt,
    });
  }

  /**
   * List all interactions (regardless of status).
   */
  async list(): Promise<PendingInteraction[]> {
    let files: string[];
    try {
      files = await fs.readdir(this.dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }

    const jsonFiles = files.filter((f) => f.endsWith('.json'));
    const interactions: PendingInteraction[] = [];

    for (const file of jsonFiles) {
      const filePath = path.join(this.dir, file);
      let raw: string;
      try {
        raw = await fs.readFile(filePath, 'utf-8');
      } catch (err) {
        // The entry was listed by `readdir` but is gone by the time we read it
        // (a concurrent `push()` unlinks the superseded pending file for an
        // issue). Skip just that entry -- the ENOENT guard above is for a
        // missing DIRECTORY, and letting it also catch a single vanished file
        // discarded every interaction already read and reported an empty queue.
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw err;
      }
      interactions.push(JSON.parse(raw) as PendingInteraction);
    }

    return interactions;
  }

  /**
   * List only pending interactions.
   */
  async listPending(): Promise<PendingInteraction[]> {
    const all = await this.list();
    return all.filter((i) => i.status === 'pending');
  }

  /** Per-interaction serialization of {@link updateStatus}, so two concurrent
   *  callers cannot both read the old status and both emit. */
  private statusLocks = new Map<string, Promise<unknown>>();

  /**
   * Update the status of an interaction.
   *
   * Idempotent: when the interaction already has `status`, nothing is written and
   * nothing is emitted. Calls for the same id are serialized, so of two concurrent
   * `resolved` updates exactly one performs the transition and emits
   * `interaction.resolved`.
   *
   * @returns true when the status changed, false when it already had `status`.
   */
  async updateStatus(
    id: string,
    status: PendingInteraction['status'],
    options: { signal?: AbortSignal } = {}
  ): Promise<boolean> {
    const prior = this.statusLocks.get(id) ?? Promise.resolve();
    const run = prior.then(
      () => this.applyStatus(id, status, options.signal),
      () => this.applyStatus(id, status, options.signal)
    );
    this.statusLocks.set(id, run);
    try {
      return await run;
    } finally {
      if (this.statusLocks.get(id) === run) this.statusLocks.delete(id);
    }
  }

  private async applyStatus(
    id: string,
    status: PendingInteraction['status'],
    signal?: AbortSignal
  ): Promise<boolean> {
    signal?.throwIfAborted();
    const filePath = path.join(this.dir, `${id}.json`);
    let raw: string;
    try {
      raw = await fs.readFile(filePath, 'utf-8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Interaction ${id} not found`, { cause: err });
      }
      throw err;
    }
    const interaction = JSON.parse(raw) as PendingInteraction;
    if (interaction.status === status) return false;
    interaction.status = status;
    await this.writeJsonAtomic(filePath, interaction, signal);
    // Phase 2 Task 8: emit `interaction.resolved` on resolution so SSE
    // subscribers can clear stale UI without polling.
    if (status === 'resolved') {
      this.emitter?.emit('interaction.resolved', {
        id,
        status: 'resolved',
        resolvedAt: new Date().toISOString(),
      });
    }
    return true;
  }
}
