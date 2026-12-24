---
schemaVersion: 1
module: 'packages/orchestrator/src/tui'
sourceHash: '3b32cd0c76725c8e93c119f359e109e12fe1e6dd1869072bb5a6876e4a1aff89'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['app.test.ts', 'app.tsx', 'launcher.test.ts', 'launcher.ts', 'render.tsx']
---

## Interface Contract

```ts
export Dashboard
export launchTUI
export renderDashboard
```

## Dependency Slice

```
import { Orchestrator } from '../orchestrator'
import { RetryEntry, RunningEntry, TokenTotals } from '../types/internal'
import { Dashboard } from './app'
import { AgentsTable } from './components/AgentsTable'
import { Header } from './components/Header'
import { Stats } from './components/Stats'
import { launchTUI } from './launcher'
import './render'
import { Box, Text, render, useApp, useInput } from 'ink'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import React, { useEffect, useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
```
