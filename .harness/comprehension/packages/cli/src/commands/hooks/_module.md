---
schemaVersion: 1
module: 'packages/cli/src/commands/hooks'
sourceHash: 'abe2a67821d42755ac939bfcb0770625645acc296203208d96b4ce28c831ce8a'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['add.ts', 'index.ts', 'init.ts', 'list.ts', 'owned-entries.ts', 'remove.ts', 'run.ts']
---

## Interface Contract

```ts
export createHooksCommand
```

## Dependency Slice

```
import { AgentRetrospectResult, installAgentRetrospectHooks } from '../../hooks/agent-retrospect'
import { recordNodePath } from '../../hooks/node-path'
import { HOOK_SCRIPTS, HookProfile, PROFILES, hookLaunchKind } from '../../hooks/profiles'
import { parseCodexNotifyPayload, retrospectLogLine, retrospectSession } from '../../hooks/session-retrospect-core.js'
import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files'
import { logger } from '../../output/logger'
import { createAddCommand } from './add'
import { buildHookCommand, createInitCommand, hashHookContent, isLocallyModified, readRecordedHashes, resolveHookSourceDir, writeHooksGitattributes, writeHooksModuleMarker } from './init'
import { createListCommand } from './list'
import { replaceHookCommand, stripHarnessHooks } from './owned-entries'
import { createRemoveCommand } from './remove'
import { createRunCommand } from './run'
import { Command } from 'commander'
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
```
