import React, { useState, useEffect, useRef } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { Orchestrator } from '../orchestrator';
import { Header } from './components/Header';
import { Stats } from './components/Stats';
import { AgentsTable } from './components/AgentsTable';
import { quitDashboard } from './quit';
import { TokenTotals, RunningEntry, RetryEntry } from '../types/internal';

export interface DashboardProps {
  orchestrator: Orchestrator;
}

interface DashboardState {
  running: [string, RunningEntry][];
  retryAttempts: [string, RetryEntry][];
  claimed: string[];
  tokenTotals: TokenTotals;
  maxConcurrentAgents: number;
  globalCooldownUntilMs: number | null;
  recentRequestTimestamps: number[];
  recentInputTokens: { timestamp: number; tokens: number }[];
  recentOutputTokens: { timestamp: number; tokens: number }[];
  maxRequestsPerMinute: number;
  maxRequestsPerSecond: number;
  maxInputTokensPerMinute: number;
  maxOutputTokensPerMinute: number;
}

export const Dashboard: React.FC<DashboardProps> = ({ orchestrator }) => {
  const [state, setState] = useState<DashboardState>(
    orchestrator.getSnapshot() as unknown as DashboardState
  );
  const { exit } = useApp();
  const quitting = useRef(false);

  useEffect(() => {
    const handleStateChange = (newState: DashboardState) => {
      setState(newState);
    };

    orchestrator.on('state_change', handleStateChange);

    return () => {
      orchestrator.off('state_change', handleStateChange);
    };
  }, [orchestrator]);

  useInput((input, key) => {
    if (input === 'q' || (key.ctrl && input === 'c')) {
      // A second press while stopping unmounts at once.
      if (quitting.current) {
        exit();
        return;
      }
      quitting.current = true;
      void quitDashboard(orchestrator, exit);
    }
  });

  const runningAgents = state.running.map(([_, entry]: [string, RunningEntry]) => entry);

  return (
    <Box flexDirection="column" padding={1}>
      <Header />
      <Stats
        tokenTotals={state.tokenTotals}
        runningCount={state.running.length}
        maxConcurrency={state.maxConcurrentAgents}
        globalCooldownUntilMs={state.globalCooldownUntilMs}
        recentRequestTimestampsCount={state.recentRequestTimestamps.length}
        recentInputTokensCount={
          state.recentInputTokens
            ?.filter((t) => Date.now() - t.timestamp < 60000)
            .reduce((sum, t) => sum + t.tokens, 0) || 0
        }
        recentOutputTokensCount={
          state.recentOutputTokens
            ?.filter((t) => Date.now() - t.timestamp < 60000)
            .reduce((sum, t) => sum + t.tokens, 0) || 0
        }
        maxRequestsPerMinute={state.maxRequestsPerMinute}
        maxRequestsPerSecond={state.maxRequestsPerSecond}
        maxInputTokensPerMinute={state.maxInputTokensPerMinute}
        maxOutputTokensPerMinute={state.maxOutputTokensPerMinute}
      />
      <AgentsTable agents={runningAgents} />
      <Box marginTop={1}>
        <Text color="gray">Press 'q' to quit</Text>
      </Box>
    </Box>
  );
};
