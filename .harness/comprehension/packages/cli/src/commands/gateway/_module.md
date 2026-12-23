---
schemaVersion: 1
module: 'packages/cli/src/commands/gateway'
sourceHash: '88e8674e927de2719ad9f5c32732afe8c9148ba69cc7412f09f8222c3f513904'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['deliveries.test.ts', 'deliveries.ts', 'index.ts', 'token.test.ts', 'token.ts']
---

## Interface Contract

```ts
export createGatewayCommand
```

## Dependency Slice

```
import { integerFlag } from '../../utils/flag-parsers'
import { createDeliveriesCommand, runDeliveriesList, runDeliveriesPurge, runDeliveriesRetry } from './deliveries'
import { createTokenCommand, runTokenCreate, runTokenList, runTokenRevoke } from './token'
import { MAX_ATTEMPTS, QueueRow, TokenStore, WebhookQueue } from '@harness-engineering/orchestrator'
import { TokenScope } from '@harness-engineering/types'
import { Command } from 'commander'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
```
