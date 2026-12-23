---
schemaVersion: 1
module: 'packages/orchestrator/src/notifications'
sourceHash: '6d6a0efe0a36653b4cf92e2fdc1520989f99297431cb002a7ee88e2248bc8f37'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'envelope.test.ts',
    'envelope.ts',
    'events.test.ts',
    'events.ts',
    'index.ts',
    'registry.test.ts',
    'registry.ts',
    'sink.ts',
    'slack-sink.test.ts',
    'slack-sink.ts',
  ]
---

## Interface Contract

```ts
export FromConfigOptions
export NotificationSink
export NotificationSinkDeliverInput
export RegistryEntry
export SinkConfigError
export SinkRegistry
export SlackSink
export SlackSinkOptions
export wireNotificationSinks
export wrapAsEnvelope
```

## Dependency Slice

```
import { eventMatches } from '../gateway/webhooks/signer.js'
import { wrapAsEnvelope } from './envelope'
import { wrapAsEnvelope } from './envelope.js'
import { wireNotificationSinks } from './events'
import { SinkConfigError, SinkRegistry } from './registry'
import { SinkRegistry } from './registry.js'
import { NotificationSink, NotificationSinkDeliverInput } from './sink.js'
import { SlackSink } from './slack-sink'
import { SlackSink } from './slack-sink.js'
import { GatewayEvent, NotificationDeliveryResult, NotificationEnvelope, NotificationSeverity, NotificationSinkConfig, NotificationSinkKind, NotificationsConfig } from '@harness-engineering/types'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
```
