---
schemaVersion: 1
module: 'packages/cli/src/commands/hooks'
sourceHash: '0f39614398f9cc90d200f6dfebde37f69ed77540cdc31498a1e1f8063d166b80'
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
import { HOOK_SCRIPTS, HookProfile, PROFILES } from '../../hooks/profiles'
import { parseCodexNotifyPayload, retrospectLogLine, retrospectSession } from '../../hooks/session-retrospect-core.js'
import { supportFilesFor } from '../../hooks/support-files'
import { logger } from '../../output/logger'
import { createAddCommand } from './add'
import { buildHookCommand, createInitCommand, resolveHookSourceDir, writeHooksModuleMarker } from './init'
import { createListCommand } from './list'
import { stripHarnessHooks } from './owned-entries'
import { createRemoveCommand } from './remove'
import { createRunCommand } from './run'
import { Command } from 'commander'
import * as crypto from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
```
