import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { EventEmitter } from 'node:events';
import { InteractionQueue, isTransientRenameError } from '../../src/core/interaction-queue';
import type { PendingInteraction } from '../../src/core/interaction-queue';

describe('InteractionQueue', () => {
  let tmpDir: string;
  let queue: InteractionQueue;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'iq-test-'));
    queue = new InteractionQueue(tmpDir);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  describe('push', () => {
    it('creates the interactions directory if it does not exist', async () => {
      const interaction: PendingInteraction = {
        id: 'int-1',
        issueId: 'issue-1',
        type: 'needs-human',
        reasons: ['full-exploration tier always requires human'],
        context: {
          issueTitle: 'Implement new feature',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      };

      await queue.push(interaction);

      const filePath = path.join(tmpDir, 'int-1.json');
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      expect(parsed.id).toBe('int-1');
      expect(parsed.status).toBe('pending');
    });
  });

  describe('list', () => {
    it('returns empty array when no interactions exist', async () => {
      const result = await queue.list();
      expect(result).toEqual([]);
    });

    it('returns all pending interactions', async () => {
      await queue.push({
        id: 'int-1',
        issueId: 'issue-1',
        type: 'needs-human',
        reasons: ['reason-1'],
        context: {
          issueTitle: 'A',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      });
      await queue.push({
        id: 'int-2',
        issueId: 'issue-2',
        type: 'needs-human',
        reasons: ['reason-2'],
        context: {
          issueTitle: 'B',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:01:00Z',
        status: 'pending',
      });

      const result = await queue.list();
      expect(result).toHaveLength(2);
    });
  });

  describe('updateStatus', () => {
    it('updates the status of an interaction', async () => {
      await queue.push({
        id: 'int-1',
        issueId: 'issue-1',
        type: 'needs-human',
        reasons: ['reason-1'],
        context: {
          issueTitle: 'A',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      });

      await queue.updateStatus('int-1', 'resolved');

      const items = await queue.list();
      expect(items[0].status).toBe('resolved');
    });

    it('throws when interaction does not exist', async () => {
      await expect(queue.updateStatus('nonexistent', 'resolved')).rejects.toThrow();
    });
  });

  describe('onPush listener', () => {
    it('calls registered listeners when an interaction is pushed', async () => {
      const listener = vi.fn();
      queue.onPush(listener);

      const interaction: PendingInteraction = {
        id: 'int-callback-1',
        issueId: 'issue-cb',
        type: 'needs-human',
        reasons: ['test callback'],
        context: {
          issueTitle: 'Callback Test',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      };

      await queue.push(interaction);

      expect(listener).toHaveBeenCalledOnce();
      expect(listener).toHaveBeenCalledWith(interaction);
    });
  });

  describe('listPending', () => {
    it('returns only pending interactions', async () => {
      await queue.push({
        id: 'int-1',
        issueId: 'issue-1',
        type: 'needs-human',
        reasons: ['reason-1'],
        context: {
          issueTitle: 'A',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      });
      await queue.push({
        id: 'int-2',
        issueId: 'issue-2',
        type: 'needs-human',
        reasons: ['reason-2'],
        context: {
          issueTitle: 'B',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:01:00Z',
        status: 'resolved',
      });

      const result = await queue.listPending();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('int-1');
    });
  });

  describe('updateStatus idempotency', () => {
    const make = (): PendingInteraction => ({
      id: 'int-dup',
      issueId: 'issue-dup',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 't',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    it('two concurrent resolves transition once and emit once', async () => {
      const bus = new EventEmitter();
      const emits = vi.fn();
      bus.on('interaction.resolved', emits);
      const q = new InteractionQueue(tmpDir, bus);
      await q.push(make());

      const results = await Promise.all([
        q.updateStatus('int-dup', 'resolved'),
        q.updateStatus('int-dup', 'resolved'),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
      expect(emits).toHaveBeenCalledTimes(1);
    });

    it('does not rewrite the file when the status is unchanged', async () => {
      const q = new InteractionQueue(tmpDir);
      await q.push(make());
      await q.updateStatus('int-dup', 'resolved');
      const file = path.join(tmpDir, 'int-dup.json');
      const before = (await fs.stat(file)).mtimeMs;
      const past = new Date(before - 60_000);
      await fs.utimes(file, past, past);
      const pinned = (await fs.stat(file)).mtimeMs;

      expect(await q.updateStatus('int-dup', 'resolved')).toBe(false);
      expect((await fs.stat(file)).mtimeMs).toBe(pinned);
    });
  });

  // Quality round 1 (I2) and review6 S9: both writers must go through a temp
  // file + rename. The injected write pauses halfway through writing its file,
  // and `list()` runs in that window. An in-place write (temp path == the real
  // `.json` path) leaves a torn file there, and `JSON.parse` throws out of
  // `list()`.
  describe('no torn reads during a write', () => {
    function pausingWrite(): {
      writeFile: (p: string, data: string) => Promise<void>;
      paused: Promise<string>;
      release: () => void;
    } {
      let onPaused!: (p: string) => void;
      const paused = new Promise<string>((r) => (onPaused = r));
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      return {
        paused,
        release,
        writeFile: async (p, data) => {
          // Write the first half, pause, then write the rest: exactly what a
          // reader would see of a slow write.
          await fs.writeFile(p, data.slice(0, Math.floor(data.length / 2)), 'utf-8');
          onPaused(p);
          await gate;
          await fs.appendFile(p, data.slice(Math.floor(data.length / 2)), 'utf-8');
        },
      };
    }

    function interaction(id: string, issueId: string): PendingInteraction {
      return {
        id,
        issueId,
        type: 'needs-human',
        reasons: ['r'],
        context: {
          issueTitle: 't',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      };
    }

    it('updateStatus: a concurrent list() sees the old, whole file', async () => {
      const seam = pausingWrite();
      await queue.push(interaction('int-torn', 'issue-torn'));
      const q = new InteractionQueue(tmpDir, undefined, { writeFile: seam.writeFile });

      const updating = q.updateStatus('int-torn', 'resolved');
      const writtenTo = await seam.paused;
      expect(writtenTo).not.toBe(path.join(tmpDir, 'int-torn.json'));

      const mid = await q.list();
      expect(mid).toHaveLength(1);
      expect(mid[0]!.status).toBe('pending');

      seam.release();
      expect(await updating).toBe(true);
      expect((await q.list())[0]!.status).toBe('resolved');
      expect((await fs.readdir(tmpDir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    });

    it('push: a concurrent list() never sees the half-written new file', async () => {
      const seam = pausingWrite();
      await queue.push(interaction('int-old', 'issue-a'));
      const q = new InteractionQueue(tmpDir, undefined, { writeFile: seam.writeFile });

      const pushing = q.push(interaction('int-new', 'issue-b'));
      await seam.paused;

      const mid = await q.list();
      expect(mid.map((i) => i.id)).toEqual(['int-old']);

      seam.release();
      await pushing;
      expect((await q.list()).map((i) => i.id).sort()).toEqual(['int-new', 'int-old']);
      expect((await fs.readdir(tmpDir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    });
  });

  // Windows: renaming over a file another handle has open (a concurrent list(),
  // a dashboard poll, an antivirus scan) fails EPERM/EACCES/EBUSY while that
  // handle lives. One such failure used to lose the resolution for good.
  describe('rename retry on transient sharing errors', () => {
    function seed(id: string): PendingInteraction {
      return {
        id,
        issueId: `issue-${id}`,
        type: 'needs-human',
        reasons: ['r'],
        context: {
          issueTitle: 't',
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      };
    }
    function failingRename(failures: string[]) {
      const calls: string[] = [];
      const rename = async (from: string, to: string): Promise<void> => {
        const code = failures[calls.length];
        calls.push(code ?? 'ok');
        if (code) throw Object.assign(new Error(`${code}: rename`), { code });
        await fs.rename(from, to);
      };
      return { rename, calls };
    }
    const noTmp = async () =>
      expect((await fs.readdir(tmpDir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);

    for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
      it(`updateStatus survives one ${code} on rename`, async () => {
        await queue.push(seed('int-win'));
        const r = failingRename([code]);
        const q = new InteractionQueue(tmpDir, undefined, {
          rename: r.rename,
          renameRetryDelaysMs: [1, 1, 1],
          platform: 'win32',
        });
        expect(await q.updateStatus('int-win', 'resolved')).toBe(true);
        expect(r.calls).toEqual([code, 'ok']);
        expect((await q.list())[0]!.status).toBe('resolved');
        await noTmp();
      });
    }

    it('push survives one EPERM on rename', async () => {
      const r = failingRename(['EPERM']);
      const q = new InteractionQueue(tmpDir, undefined, {
        rename: r.rename,
        renameRetryDelaysMs: [1],
        platform: 'win32',
      });
      await q.push(seed('int-push'));
      expect(r.calls).toEqual(['EPERM', 'ok']);
      expect((await q.list()).map((i) => i.id)).toEqual(['int-push']);
      await noTmp();
    });

    it('gives up after the retry budget, throws, and leaves no temp file', async () => {
      await queue.push(seed('int-stuck'));
      const r = failingRename(['EPERM', 'EPERM', 'EPERM']);
      const q = new InteractionQueue(tmpDir, undefined, {
        rename: r.rename,
        renameRetryDelaysMs: [1, 1],
        platform: 'win32',
      });
      await expect(q.updateStatus('int-stuck', 'resolved')).rejects.toMatchObject({
        code: 'EPERM',
      });
      expect(r.calls).toEqual(['EPERM', 'EPERM', 'EPERM']);
      expect((await q.list())[0]!.status).toBe('pending');
      await noTmp();
    });

    it('does not retry a non-transient error', async () => {
      await queue.push(seed('int-enospc'));
      const r = failingRename(['ENOSPC']);
      const q = new InteractionQueue(tmpDir, undefined, {
        rename: r.rename,
        renameRetryDelaysMs: [1, 1],
        platform: 'win32',
      });
      await expect(q.updateStatus('int-enospc', 'resolved')).rejects.toMatchObject({
        code: 'ENOSPC',
      });
      expect(r.calls).toEqual(['ENOSPC']);
      await noTmp();
    });

    // Quality round 3 S-E: EPERM and EACCES are sharing errors only on Windows.
    // On Linux and macOS they are real permission errors, and retrying them cost
    // about 1.27 s per write before failing anyway.
    for (const platform of ['linux', 'darwin'] as const) {
      for (const code of ['EPERM', 'EACCES']) {
        it(`on ${platform}, ${code} fails at once without a retry`, async () => {
          await queue.push(seed('int-posix'));
          const r = failingRename([code]);
          const q = new InteractionQueue(tmpDir, undefined, {
            rename: r.rename,
            renameRetryDelaysMs: [1, 1],
            platform,
          });
          await expect(q.updateStatus('int-posix', 'resolved')).rejects.toMatchObject({ code });
          expect(r.calls).toEqual([code]);
          await noTmp();
        });
      }
      it(`on ${platform}, EBUSY is still retried`, async () => {
        await queue.push(seed('int-busy'));
        const r = failingRename(['EBUSY']);
        const q = new InteractionQueue(tmpDir, undefined, {
          rename: r.rename,
          renameRetryDelaysMs: [1, 1],
          platform,
        });
        expect(await q.updateStatus('int-busy', 'resolved')).toBe(true);
        expect(r.calls).toEqual(['EBUSY', 'ok']);
      });
    }

    it('isTransientRenameError: EPERM/EACCES only on win32, EBUSY everywhere', () => {
      const err = (code: string) => Object.assign(new Error(code), { code });
      expect(isTransientRenameError(err('EPERM'), 'win32')).toBe(true);
      expect(isTransientRenameError(err('EACCES'), 'win32')).toBe(true);
      expect(isTransientRenameError(err('EBUSY'), 'win32')).toBe(true);
      expect(isTransientRenameError(err('EPERM'), 'linux')).toBe(false);
      expect(isTransientRenameError(err('EACCES'), 'darwin')).toBe(false);
      expect(isTransientRenameError(err('EBUSY'), 'linux')).toBe(true);
      expect(isTransientRenameError(err('ENOSPC'), 'win32')).toBe(false);
    });
  });

  // A process killed between writing its temp file and renaming it leaves the
  // temp file behind for good: list() ignores it and nothing else removed it.
  describe('sweepOrphanedTempFiles', () => {
    it('removes old queue temp files and leaves fresh ones and other files', async () => {
      const old = path.join(tmpDir, 'int-a.json.4242.1700000000000.1.tmp');
      const fresh = path.join(tmpDir, 'int-b.json.4242.1700000000001.2.tmp');
      const foreign = path.join(tmpDir, 'notes.tmp');
      const real = path.join(tmpDir, 'int-c.json');
      for (const f of [old, fresh, foreign, real]) await fs.writeFile(f, '{');
      const longAgo = new Date(Date.now() - 10 * 60_000);
      await fs.utimes(old, longAgo, longAgo);
      await fs.utimes(foreign, longAgo, longAgo);

      expect(await queue.sweepOrphanedTempFiles()).toBe(1);
      expect((await fs.readdir(tmpDir)).sort()).toEqual(
        ['int-b.json.4242.1700000000001.2.tmp', 'int-c.json', 'notes.tmp'].sort()
      );
    });

    it('returns 0 for a missing directory', async () => {
      const q = new InteractionQueue(path.join(tmpDir, 'absent'));
      expect(await q.sweepOrphanedTempFiles()).toBe(0);
    });
  });
});
