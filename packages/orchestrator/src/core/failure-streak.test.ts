import { describe, it, expect } from 'vitest';
import { FailureStreak } from './failure-streak';

describe('FailureStreak', () => {
  it('asks to log the 1st, 2nd, 4th, 8th, ... failure of a streak', () => {
    const streak = new FailureStreak();
    const logged: number[] = [];
    for (let i = 1; i <= 20; i++) if (streak.fail()) logged.push(i);
    expect(logged).toEqual([1, 2, 4, 8, 16]);
    expect(streak.consecutiveFailures).toBe(20);
  });

  it('a success ends the streak, reports its length, and restarts the schedule', () => {
    const streak = new FailureStreak();
    expect(streak.succeed()).toBe(0);
    streak.fail();
    streak.fail();
    streak.fail();
    expect(streak.succeed()).toBe(3);
    expect(streak.consecutiveFailures).toBe(0);
    expect(streak.fail()).toBe(true);
  });
});
