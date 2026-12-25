/**
 * The `ivwork` evidence sink: sends reports with whichever credential applies,
 * after checking once per process that the credential belongs to the workspace
 * the config names (so a credential in the wrong repository fails loudly).
 */
import type {
  EvidenceAnswer,
  EvidenceReport,
  EvidenceSink,
  IvWorkFeatureRef,
  IvWorkWhoami,
} from '../types';
import { IvWorkAuthError, type IvWorkAuth } from './credentials';
import { IvWorkHttpError, safeText, type IvWorkClient } from './http';
import { IVWORK_KIND, ivworkLinkInput } from './ref';

export interface IvWorkSinkOptions {
  client: IvWorkClient;
  auth: IvWorkAuth;
  workspace: string;
}

/**
 * `work`, or a rejection as soon as `signal` aborts. The once-per-process
 * whoami is shared between sends, so a send stops waiting for it at its own
 * deadline even when an earlier caller started it.
 */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return work;
  const stopped = (): IvWorkHttpError =>
    new IvWorkHttpError('IV Work did not answer in time.', { status: null, code: 'unavailable' });
  if (signal.aborted) return Promise.reject(stopped());
  let onAbort = (): void => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(stopped());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  return Promise.race([work, aborted]).finally(() => signal.removeEventListener('abort', onAbort));
}

export class IvWorkSink implements EvidenceSink {
  readonly kind = IVWORK_KIND;
  private readonly client: IvWorkClient;
  private readonly auth: IvWorkAuth;
  private readonly workspace: string;
  private checked: Promise<IvWorkWhoami> | null = null;

  constructor(options: IvWorkSinkOptions) {
    this.client = options.client;
    this.auth = options.auth;
    this.workspace = options.workspace;
  }

  /**
   * `whoami`, once per process: refuses a credential for another workspace. A
   * passing failure (unreachable) isn't remembered, so the next call asks again.
   */
  whoami(options: { signal?: AbortSignal } = {}): Promise<IvWorkWhoami> {
    if (this.checked) return this.checked;
    const signal = options.signal;
    const attempt = this.auth
      .withToken((token) => this.client.whoami(token, signal ? { signal } : {}), options)
      .then((who) => {
        if (who.workspace.key !== this.workspace) {
          throw new IvWorkAuthError(
            'workspace_mismatch',
            `the credential is for the IV Work workspace "${safeText(who.workspace.key)}", but ` +
              `roadmap.evidence.workspace is "${this.workspace}"`
          );
        }
        return who;
      });
    this.checked = attempt;
    attempt.catch((err: unknown) => {
      const lasting =
        err instanceof IvWorkAuthError &&
        (err.code === 'workspace_mismatch' || err.code === 'invalid_key');
      if (!lasting) this.checked = null;
    });
    return attempt;
  }

  async send(
    report: EvidenceReport,
    options: { signal?: AbortSignal } = {}
  ): Promise<EvidenceAnswer> {
    await untilAborted(this.whoami(options), options.signal);
    return this.auth.withToken(
      (token) =>
        this.client.postEvidence(token, report, options.signal ? { signal: options.signal } : {}),
      options
    );
  }

  /**
   * The link check: what a person typed (`F-12`, `IV-123`, with or without
   * `ivwork:`) → the feature, with its canonical ref. Null when IV Work has no
   * such feature this credential can see.
   */
  async linkCheck(
    value: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<IvWorkFeatureRef | null> {
    const input = ivworkLinkInput(value);
    if (input === null) {
      throw new RangeError('expected a feature ref (F-12) or an issue key (IV-123)');
    }
    await untilAborted(this.whoami(options), options.signal);
    const signal = options.signal;
    try {
      return await this.auth.withToken(
        (token) => this.client.feature(token, input, signal ? { signal } : {}),
        options
      );
    } catch (err) {
      if (err instanceof IvWorkHttpError && err.code === 'not_found') return null;
      throw err;
    }
  }
}
