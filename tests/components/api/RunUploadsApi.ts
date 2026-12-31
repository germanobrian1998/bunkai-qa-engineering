import type { RunReadSurface, SeededCiUpload, UploadRequest } from '@data/types';
import type { APIResponse } from '@playwright/test';
import type { CiDetails, CiDetailsRead, RunReportPage, RunResponse, RunUploadResponse } from '@schemas/runs.types';
import type { RunHistoryPage } from '@schemas/tests.types';
import type { ErrorEnvelope } from '@schemas/workspace.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

export class RunUploadsApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private async sendUpload<TBody>(upload: UploadRequest): Promise<[APIResponse, TBody, string]> {
    const query: Record<string, string> = { test_id: upload.testId, environment: upload.environmentName, ...upload.details };
    if (upload.idempotencyKey !== undefined) {
      query.idempotency_key = upload.idempotencyKey;
    }
    const encoded = Object.entries(query).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
    const [response, body, sent] = await this.apiPOST<TBody, string>(`/v1/runs/uploads?${encoded}`, upload.xml, {
      headers: { 'Content-Type': 'application/xml' },
    });
    return [response, body, sent];
  }

  private pickCiDetails(entry: CiDetailsRead | undefined): CiDetailsRead | undefined {
    return entry && { commit: entry.commit, branch: entry.branch, pipeline_name: entry.pipeline_name, pipeline_url: entry.pipeline_url };
  }

  private async readRunEntry(surface: RunReadSurface, run: SeededCiUpload): Promise<[APIResponse, CiDetailsRead | undefined]> {
    const { runId, projectId, upload } = run;
    if (surface === 'detail') {
      const [response, body] = await this.apiGET<RunResponse>(`/v1/runs/${runId}`);
      return [response, body.run];
    }
    if (surface === 'compare') {
      const [response, body] = await this.apiGET<{ run?: { id: string } & CiDetailsRead }>(`/v1/runs/${runId}/compare`);
      return [response, body.run?.id === runId ? body.run : undefined];
    }
    if (surface === 'history') {
      const [response, body] = await this.apiGET<{ items?: (RunHistoryPage['items'][number] & CiDetailsRead)[] }>(`/v1/tests/${upload.testId}/runs`);
      return [response, body.items?.find(item => item.id === runId)];
    }
    const branch = upload.details?.branch ?? '';
    const [response, body] = await this.apiGET<Partial<RunReportPage>>(`/v1/projects/${projectId}/runs/report?branch=${encodeURIComponent(branch)}`);
    return [response, body.items?.find(item => item.id === runId)];
  }

  @step
  async acceptUpload(upload: UploadRequest): Promise<[APIResponse, RunUploadResponse, string]> {
    const [response, body, sent] = await this.sendUpload<RunUploadResponse>(upload);
    expect(response.status(), 'precondition: the upload is accepted').toBe(201);
    return [response, body, sent];
  }

  @atc('BK-3468')
  async recordUploadedCiDetails(args: { upload: UploadRequest, expected: CiDetailsRead }): Promise<[APIResponse, RunUploadResponse, string]> {
    const [response, body, sent] = await this.sendUpload<RunUploadResponse>(args.upload);

    expect(response.status(), 'the upload is accepted').toBe(201);
    expect(body.run.executor_mode).toBe('ci');
    expect(this.pickCiDetails(body.run), 'the run carries exactly the details sent, normalized').toEqual(args.expected);
    return [response, body, sent];
  }

  @atc('BK-3479')
  async refuseUploadWithInvalidDetail(args: {
    upload: UploadRequest
    field: keyof CiDetails
    secrets?: string[]
  }): Promise<[APIResponse, ErrorEnvelope, string]> {
    const [response, body, sent] = await this.sendUpload<ErrorEnvelope>(args.upload);

    expect(response.status()).toBe(422);
    expect(body.error.code).toBe('validation_failed');
    expect(body.error.details, 'the refusal names the invalid field').toMatchObject({ field: args.field });
    const answer = await response.text();
    for (const secret of args.secrets ?? []) {
      expect(answer, 'the refusal does not repeat the credentials').not.toContain(secret);
    }
    return [response, body, sent];
  }

  @atc('BK-3483')
  async refuseUploadToCaller(args: {
    upload: UploadRequest
    reason: 'insufficient_permissions' | 'missing_capability'
  }): Promise<[APIResponse, ErrorEnvelope, string]> {
    const [response, body, sent] = await this.sendUpload<ErrorEnvelope>(args.upload);

    expect(response.status()).toBe(403);
    expect(body.error.code).toBe('forbidden');
    expect(body.error.details).toMatchObject({ reason: args.reason });
    expect(body).not.toHaveProperty('run');
    return [response, body, sent];
  }

  @atc('BK-3492')
  async replayUploadUnderSameKey(args: { upload: UploadRequest, firstRunId: string }): Promise<[APIResponse, RunUploadResponse, string]> {
    const [response, body, sent] = await this.sendUpload<RunUploadResponse>(args.upload);

    expect(response.status(), 'a retry is a replay, not a creation').toBe(200);
    expect(body.run.id, 'the retry returns the first run').toBe(args.firstRunId);
    return [response, body, sent];
  }

  @atc('BK-3493')
  async refuseRetryWithOtherDetails(args: { upload: UploadRequest }): Promise<[APIResponse, ErrorEnvelope, string]> {
    const [response, body, sent] = await this.sendUpload<ErrorEnvelope>(args.upload);

    expect(response.status()).toBe(409);
    expect(body.error.code).toBe('conflict');
    expect(body.error.details).toMatchObject({ reason: 'idempotency_key_conflict' });
    return [response, body, sent];
  }

  @atc('BK-3496')
  async readCiDetailsOnSurface(args: {
    surface: RunReadSurface
    run: SeededCiUpload
    expected: CiDetailsRead
  }): Promise<[APIResponse, CiDetailsRead | undefined]> {
    const [response, entry] = await this.readRunEntry(args.surface, args.run);

    expect(response.status()).toBe(200);
    expect(this.pickCiDetails(entry), `the ${args.surface} entry of the run returns the four details`).toEqual(args.expected);
    return [response, entry];
  }
}
