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
  whoami(): Promise<IvWorkWhoami> {
    if (this.checked) return this.checked;
    const attempt = this.auth
      .withToken((token) => this.client.whoami(token))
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
    await this.whoami();
    return this.auth.withToken((token) =>
      this.client.postEvidence(token, report, options.signal ? { signal: options.signal } : {})
    );
  }

  /**
   * The link check: what a person typed (`F-12`, `IV-123`, with or without
   * `ivwork:`) → the feature, with its canonical ref. Null when IV Work has no
   * such feature this credential can see.
   */
  async linkCheck(value: string): Promise<IvWorkFeatureRef | null> {
    const input = ivworkLinkInput(value);
    if (input === null) {
      throw new RangeError('expected a feature ref (F-12) or an issue key (IV-123)');
    }
    await this.whoami();
    try {
      return await this.auth.withToken((token) => this.client.feature(token, input));
    } catch (err) {
      if (err instanceof IvWorkHttpError && err.code === 'not_found') return null;
      throw err;
    }
  }
}
