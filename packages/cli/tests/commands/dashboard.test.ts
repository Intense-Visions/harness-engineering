import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Command } from 'commander';

const mockSpawn = vi.fn();
vi.mock('node:child_process', () => ({
  spawn: (...args: unknown[]) => mockSpawn(...args),
}));

vi.mock('node:fs', () => ({
  existsSync: vi.fn(() => false),
}));

vi.mock('node:timers', () => ({
  setTimeout: vi.fn((_cb: () => void, _ms: number) => {}),
}));

import { existsSync } from 'node:fs';
import { setTimeout as mockedSetTimeout } from 'node:timers';
import { createDashboardCommand } from '../../src/commands/dashboard';

const mockedExistsSync = vi.mocked(existsSync);

function createMockChild() {
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  return {
    on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
      handlers[event] = cb;
    }),
    unref: vi.fn(),
    kill: vi.fn(),
    _handlers: handlers,
  };
}

function createProgram(): Command {
  const program = new Command();
  program.exitOverride();
  program.addCommand(createDashboardCommand());
  return program;
}

describe('createDashboardCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawn.mockReturnValue(createMockChild());
  });

  it('creates a command named "dashboard"', () => {
    const cmd = createDashboardCommand();
    expect(cmd.name()).toBe('dashboard');
  });

  it('has a description', () => {
    const cmd = createDashboardCommand();
    expect(cmd.description()).toContain('dashboard');
  });

  it('has --port option with default 3700', () => {
    const cmd = createDashboardCommand();
    const portOpt = cmd.options.find((o) => o.long === '--port');
    expect(portOpt).toBeDefined();
    expect(portOpt?.defaultValue).toBe(3700);
  });

  it('has --api-port option with default 3701', () => {
    const cmd = createDashboardCommand();
    const apiPortOpt = cmd.options.find((o) => o.long === '--api-port');
    expect(apiPortOpt).toBeDefined();
    expect(apiPortOpt?.defaultValue).toBe(3701);
  });

  it('has --no-open option', () => {
    const cmd = createDashboardCommand();
    const noOpenOpt = cmd.options.find((o) => o.long === '--no-open');
    expect(noOpenOpt).toBeDefined();
  });

  it('has --cwd option', () => {
    const cmd = createDashboardCommand();
    const cwdOpt = cmd.options.find((o) => o.long === '--cwd');
    expect(cwdOpt).toBeDefined();
  });
});

describe('dashboard action', () => {
  const mockExit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('process.exit');
  });
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawn.mockReturnValue(createMockChild());
  });

  afterEach(() => {
    errorSpy.mockClear();
    logSpy.mockClear();
  });

  it('exits when server script cannot be resolved', async () => {
    // All existsSync calls return false (no server found)
    mockedExistsSync.mockReturnValue(false);

    const program = createProgram();
    await expect(program.parseAsync(['node', 'test', 'dashboard', '--no-open'])).rejects.toThrow(
      'process.exit'
    );

    expect(mockExit).toHaveBeenCalledWith(1);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Could not locate the dashboard server')
    );
  });

  it('spawns node for built server script', async () => {
    // Make the require.resolve path fail but a built fallback path succeed
    let callCount = 0;
    mockedExistsSync.mockImplementation((_p) => {
      callCount++;
      // Return true on a specific fallback call (the first built fallback)
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync(['node', 'test', 'dashboard', '--no-open']);

    expect(mockSpawn).toHaveBeenCalledWith(
      'node',
      expect.arrayContaining([expect.stringContaining('serve.js')]),
      expect.objectContaining({ env: expect.any(Object) })
    );
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Dashboard API starting'));
  });

  it('sets up browser open with setTimeout when --open (default)', async () => {
    let callCount = 0;
    mockedExistsSync.mockImplementation(() => {
      callCount++;
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync(['node', 'test', 'dashboard']);

    expect(vi.mocked(mockedSetTimeout)).toHaveBeenCalledWith(expect.any(Function), 1_500);
  });

  // THIS TEST PASSED THROUGHOUT THE BUG IT IS NAMED FOR. It asserted
  // `expect(mockSpawn).toHaveBeenCalled()` -- true because the SERVER was
  // spawned -- and said so: "The action runs through regardless. We just
  // verify it doesn't crash." Its own comment stated the Commander semantics
  // the source got wrong, and then it declined to check them. A test named
  // after a flag must assert what the flag DOES.
  it('does not schedule a browser open when --no-open is passed', async () => {
    let callCount = 0;
    mockedExistsSync.mockImplementation(() => {
      callCount++;
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync(['node', 'test', 'dashboard', '--no-open']);

    // Commander maps --no-open to opts.open === false.
    expect(vi.mocked(mockedSetTimeout)).not.toHaveBeenCalled();
    // ...and the server still starts. Suppressing the browser is not
    // suppressing the dashboard.
    expect(mockSpawn).toHaveBeenCalled();
  });

  describe('openBrowser', () => {
    const realPlatform = process.platform;

    function setPlatform(value: string): void {
      Object.defineProperty(process, 'platform', { value, configurable: true });
    }

    afterEach(() => {
      setPlatform(realPlatform);
    });

    async function runAndFireBrowserOpen(): Promise<void> {
      let callCount = 0;
      mockedExistsSync.mockImplementation(() => {
        callCount++;
        return callCount === 1;
      });
      vi.mocked(mockedSetTimeout).mockImplementation(((cb: () => void) => {
        cb();
        return 0 as unknown as NodeJS.Timeout;
      }) as unknown as typeof mockedSetTimeout);

      const program = createProgram();
      await program.parseAsync(['node', 'test', 'dashboard']);
    }

    // `start` is a cmd.exe BUILTIN. There is no start.exe on any Windows
    // install, so without `shell` this call can only raise ENOENT -- and it
    // did, on every Windows run of `harness dashboard`.
    it('spawns the Windows opener through a shell', async () => {
      setPlatform('win32');
      await runAndFireBrowserOpen();

      const browserCall = mockSpawn.mock.calls.find((call) => call[0] === 'start');
      expect(browserCall).toBeDefined();
      expect(browserCall?.[2]).toMatchObject({ shell: true });
    });

    it('does not use a shell on darwin, where the opener is a real binary', async () => {
      setPlatform('darwin');
      await runAndFireBrowserOpen();

      const browserCall = mockSpawn.mock.calls.find((call) => call[0] === 'open');
      expect(browserCall).toBeDefined();
      expect(browserCall?.[2]).toMatchObject({ shell: false });
    });

    // The regression that actually cost a user their dashboard: `spawn`
    // reports ENOENT asynchronously, and an 'error' event with no listener is
    // FATAL. The banner printed, then the process died.
    it('survives an opener that cannot be spawned', async () => {
      setPlatform('win32');
      const child = createMockChild();
      mockSpawn.mockReturnValue(child);

      await runAndFireBrowserOpen();

      expect(child.on).toHaveBeenCalledWith('error', expect.any(Function));
      const onError = child._handlers.error;
      expect(onError).toBeDefined();
      expect(() => onError?.(new Error('spawn start ENOENT'))).not.toThrow();
    });
  });

  it('passes custom ports to environment', async () => {
    let callCount = 0;
    mockedExistsSync.mockImplementation(() => {
      callCount++;
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync([
      'node',
      'test',
      'dashboard',
      '--port',
      '4000',
      '--api-port',
      '4001',
      '--no-open',
    ]);

    const spawnCall = mockSpawn.mock.calls[0];
    const env = spawnCall[2].env;
    expect(env.DASHBOARD_API_PORT).toBe('4001');
    expect(env.DASHBOARD_CLIENT_PORT).toBe('4000');
  });

  it('handles child process error event', async () => {
    const child = createMockChild();
    mockSpawn.mockReturnValue(child);
    let callCount = 0;
    mockedExistsSync.mockImplementation(() => {
      callCount++;
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync(['node', 'test', 'dashboard', '--no-open']);

    // Trigger the error handler
    expect(() => {
      child._handlers['error']?.(new Error('spawn failed'));
    }).toThrow('process.exit');

    expect(mockExit).toHaveBeenCalledWith(1);
  });

  it('handles child process non-zero exit', async () => {
    const child = createMockChild();
    mockSpawn.mockReturnValue(child);
    let callCount = 0;
    mockedExistsSync.mockImplementation(() => {
      callCount++;
      return callCount === 1;
    });

    const program = createProgram();
    await program.parseAsync(['node', 'test', 'dashboard', '--no-open']);

    // Trigger the exit handler with non-zero code
    expect(() => {
      child._handlers['exit']?.(1);
    }).toThrow('process.exit');

    expect(mockExit).toHaveBeenCalledWith(1);
  });

  // review9 on #2823: a SIGTERM to `harness dashboard` killed it and orphaned
  // the server it spawned (still holding the API port).
  describe('signal forwarding', () => {
    const realPlatformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
    const before = { SIGINT: 0, SIGTERM: 0 };
    beforeEach(() => {
      before.SIGINT = process.listenerCount('SIGINT');
      before.SIGTERM = process.listenerCount('SIGTERM');
    });
    afterEach(() => {
      for (const sig of ['SIGINT', 'SIGTERM'] as const) {
        for (const l of process.listeners(sig).slice(before[sig])) process.removeListener(sig, l);
      }
    });

    // Run a test under a given process.platform, restoring the real value even
    // when the test throws, so the stub never leaks into another test. Each
    // test names its platform, so both branches are pinned on every CI leg
    // (#2827: the POSIX assertions ran unstubbed and failed on Windows).
    async function onPlatform(platform: NodeJS.Platform, body: () => Promise<void>): Promise<void> {
      const real = Object.getOwnPropertyDescriptor(process, 'platform')!;
      Object.defineProperty(process, 'platform', { value: platform, configurable: true });
      try {
        await body();
      } finally {
        Object.defineProperty(process, 'platform', real);
      }
    }

    async function startDashboard(): Promise<ReturnType<typeof createMockChild>> {
      const child = createMockChild();
      mockSpawn.mockReturnValue(child);
      let callCount = 0;
      mockedExistsSync.mockImplementation(() => {
        callCount++;
        return callCount === 1;
      });
      await createProgram().parseAsync(['node', 'test', 'dashboard', '--no-open']);
      return child;
    }

    it.each(['linux', 'darwin'] as const)(
      'forwards SIGTERM and SIGINT to the server on %s',
      (platform) =>
        onPlatform(platform, async () => {
          const child = await startDashboard();
          process.emit('SIGTERM');
          expect(child.kill).toHaveBeenCalledWith('SIGTERM');
          process.emit('SIGINT');
          expect(child.kill).toHaveBeenCalledWith('SIGINT');
        })
    );

    // review9 on #2827: on Windows child.kill() terminates the child outright,
    // and the console already delivers Ctrl+C to it, so forwarding would kill
    // the server before its graceful shutdown.
    it('forwards nothing on win32', () =>
      onPlatform('win32', async () => {
        const child = await startDashboard();
        expect(process.listenerCount('SIGINT')).toBe(before.SIGINT);
        expect(process.listenerCount('SIGTERM')).toBe(before.SIGTERM);
        process.emit('SIGTERM');
        process.emit('SIGINT');
        expect(child.kill).not.toHaveBeenCalled();
      }));

    it('stops forwarding once the server has exited', () =>
      onPlatform('linux', async () => {
        const child = await startDashboard();
        expect(process.listenerCount('SIGTERM') - before.SIGTERM).toBe(1);
        expect(process.listenerCount('SIGINT') - before.SIGINT).toBe(1);
        child._handlers['exit']?.(0);
        expect(process.listenerCount('SIGTERM')).toBe(before.SIGTERM);
        expect(process.listenerCount('SIGINT')).toBe(before.SIGINT);
      }));

    it('leaves process.platform as it found it', () => {
      expect(Object.getOwnPropertyDescriptor(process, 'platform')).toEqual(realPlatformDescriptor);
    });
  });
});
