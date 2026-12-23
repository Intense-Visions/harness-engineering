---
schemaVersion: 1
module: 'packages/orchestrator/src/tui'
sourceHash: '76c73a86eddb5f2d9b9bcd468ead81d5f7376fef4951467909ce1ac35955c8f3'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['app.tsx', 'launcher.test.ts', 'launcher.ts', 'quit.test.ts', 'quit.ts', 'render.tsx']
---

## Interface Contract

```ts
export Dashboard
export TUI_STOP_TIMEOUT_MS
export launchTUI
export quitDashboard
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
import { quitDashboard } from './quit'
import './render'
import { Box, Text, render, useApp, useInput } from 'ink'
import React, { useEffect, useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
