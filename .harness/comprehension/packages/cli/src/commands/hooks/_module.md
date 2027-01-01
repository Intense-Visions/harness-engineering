---
schemaVersion: 1
module: 'packages/cli/src/commands/hooks'
sourceHash: 'a0157e5f6a81f0b70e2462e9a3e6eb89a2271a10ba1bcb9ac884dbbd61a4809f'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['add.ts', 'index.ts', 'init.ts', 'list.ts', 'remove.ts', 'run.ts']
---

## Interface Contract

```ts
export createHooksCommand
```

## Dependency Slice

```
import { AgentRetrospectResult, installAgentRetrospectHooks } from '../../hooks/agent-retrospect'
import { recordNodePath } from '../../hooks/node-path'
import { replaceHookCommand, stripHarnessHooks } from '../../hooks/owned-entries'
import { HOOK_SCRIPTS, HookProfile, PROFILES, hookLaunchKind } from '../../hooks/profiles'
import { parseCodexNotifyPayload, retrospectLogLine, retrospectSession } from '../../hooks/session-retrospect-core.js'
import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files'
import { writeHookFile } from '../../hooks/write-hook-file'
import { logger } from '../../output/logger'
import { REQUIRED_NODE_MAJOR } from '../../utils/node-version'
import { createAddCommand } from './add'
import { buildHookCommand, createInitCommand, hashHookContent, isLocallyModified, outdatedHookCommands, readRecordedHashes, resolveHookSourceDir, writeHooksGitattributes, writeHooksModuleMarker } from './init'
import { createListCommand } from './list'
import { createRemoveCommand } from './remove'
import { createRunCommand } from './run'
import { Command } from 'commander'
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
```
