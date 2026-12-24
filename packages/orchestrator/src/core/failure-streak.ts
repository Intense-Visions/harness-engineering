/**
 * Counts consecutive failures of a recurring job (a poll tick) so its error log
 * is rate-limited and its health is visible.
 *
 * A tick that fails on every interval used to log on every interval, forever:
 * every 500 ms for the webhook worker. Now the first failure of a streak is
 * logged, then the 2nd, 4th, 8th, ... (so an hour of 500 ms failures logs about
 * 13 times, not 7200), and the end of a streak is reported once. The count is
 * exposed as a health signal.
 */
export class FailureStreak {
  private count = 0;

  /** Failures since the last success. 0 when healthy. */
  get consecutiveFailures(): number {
    return this.count;
  }

  /** Record a failure. True when this one should be logged (a power of two). */
  fail(): boolean {
    this.count++;
    return (this.count & (this.count - 1)) === 0;
  }

  /** Record a success. Returns the length of the streak it ended (0 if none). */
  succeed(): number {
    const ended = this.count;
    this.count = 0;
    return ended;
  }
}
