import type { DuplicateRequest, SeededModuleTree } from '@data/types';
import type { APIResponse } from '@playwright/test';
import type { DuplicateModuleBody, DuplicateModuleResponse, ModuleDuplicateCounts } from '@schemas/modules.types';
import type { ErrorEnvelope } from '@schemas/workspace.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

type KeyedRequest = DuplicateRequest & { idempotencyKey: string };
type Sent = DuplicateModuleBody | undefined;
type Duplicated = [APIResponse, DuplicateModuleResponse, Sent];
type Refused = [APIResponse, ErrorEnvelope, Sent];

export class ModulesApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private async sendDuplicate<TBody>(request: DuplicateRequest): Promise<[APIResponse, TBody, Sent]> {
    return this.apiPOST<TBody, Sent>(
      `/v1/modules/${request.moduleId}/duplicate`,
      request.newName === undefined ? undefined : { new_name: request.newName },
      request.idempotencyKey === undefined ? {} : { headers: { 'Idempotency-Key': request.idempotencyKey } },
    );
  }

  @step
  async acceptDuplicate(request: DuplicateRequest): Promise<Duplicated> {
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>(request);
    expect(response.status(), 'precondition: the first duplicate is accepted').toBe(201);
    return [response, body, sent];
  }

  @atc('BK-3624')
  async duplicateModuleSuccessfully(args: {
    source: SeededModuleTree['source']
    expected: { name: string, counts: ModuleDuplicateCounts }
  }): Promise<Duplicated> {
    const { source, expected } = args;
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>({ moduleId: source.id });

    expect(response.status()).toBe(201);
    expect(body.counts).toEqual(expected.counts);
    expect(body.module).toMatchObject({
      name: expected.name,
      parent_module_id: source.parentId,
      description: source.description,
    });
    return [response, body, sent];
  }

  @atc('BK-3634')
  async duplicateWithoutArchived(args: { moduleId: string, counts: ModuleDuplicateCounts }): Promise<Duplicated> {
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>({ moduleId: args.moduleId });

    expect(response.status()).toBe(201);
    expect(body.counts.atcs_skipped, 'an archived item is not a skipped ATC').toBe(0);
    expect(body.counts, 'only active items are counted and none is skipped').toEqual(args.counts);
    return [response, body, sent];
  }

  @atc('BK-3638')
  async duplicateKeepingStoryAbove(args: { moduleId: string, counts: ModuleDuplicateCounts }): Promise<Duplicated> {
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>({ moduleId: args.moduleId });

    expect(response.status()).toBe(201);
    expect(body.counts, 'the Story above is not copied and the ATC is not skipped').toMatchObject({ user_stories: 0, acceptance_criteria: 0, atcs_skipped: 0 });
    expect(body.counts).toEqual(args.counts);
    return [response, body, sent];
  }

  @atc('BK-3639')
  async duplicateLeavingOutAtc(args: { moduleId: string, counts: ModuleDuplicateCounts }): Promise<Duplicated> {
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>({ moduleId: args.moduleId });

    expect(response.status()).toBe(201);
    expect(body.counts.atcs_skipped, 'the ATC that cannot keep its Story is counted as skipped').toBeGreaterThan(0);
    expect(body.counts).toEqual(args.counts);
    return [response, body, sent];
  }

  @atc('BK-3650')
  async refuseTakenName(args: {
    moduleId: string
    newName: string
    archivedHolder?: { id: string, name: string }
  }): Promise<Refused> {
    const { moduleId, newName, archivedHolder } = args;
    const [response, body, sent] = await this.sendDuplicate<ErrorEnvelope>({ moduleId, newName });

    expect(response.status()).toBe(409);
    expect(body.error.code).toBe('conflict');
    expect(body.error.details, 'the details name the holder only when it is archived').toEqual(archivedHolder
      ? { reason: 'module_name_archived', archived_module_id: archivedHolder.id, archived_module_name: archivedHolder.name }
      : { reason: 'module_slug_duplicate' });
    return [response, body, sent];
  }

  @atc('BK-3661')
  async refuseDuplicateToCaller(args: {
    moduleId: string
    reason: 'forbidden_role' | 'missing_capability' | 'token_workspace_mismatch'
  }): Promise<Refused> {
    const [response, body, sent] = await this.sendDuplicate<ErrorEnvelope>({ moduleId: args.moduleId });

    expect(response.status()).toBe(403);
    expect(body.error.code).toBe('forbidden');
    expect(body.error.details).toMatchObject({ reason: args.reason });
    return [response, body, sent];
  }

  @atc('BK-3659')
  async hideModuleFromNonMember(args: { moduleId: string, unknownId: string }): Promise<Refused> {
    const [unknownResponse, unknown] = await this.sendDuplicate<ErrorEnvelope>({ moduleId: args.unknownId });
    const [response, body, sent] = await this.sendDuplicate<ErrorEnvelope>({ moduleId: args.moduleId });

    expect(unknownResponse.status()).toBe(404);
    expect(response.status()).toBe(404);
    expect(body.error.code).toBe('not_found');
    const { request_id: _knownRequest, ...shown } = body.error;
    const { request_id: _unknownRequest, ...expected } = unknown.error;
    expect(shown, 'the answer does not reveal that the Module exists').toEqual(expected);
    return [response, body, sent];
  }

  @atc('BK-3671')
  async replayDuplicateUnderSameKey(args: { request: KeyedRequest, first: DuplicateModuleResponse }): Promise<Duplicated> {
    const [response, body, sent] = await this.sendDuplicate<DuplicateModuleResponse>(args.request);

    expect(response.status()).toBe(201);
    expect(body, 'the retry returns the first result').toEqual(args.first);
    return [response, body, sent];
  }

  @atc('BK-3672')
  async refuseKeyWithOtherPayload(request: KeyedRequest): Promise<Refused> {
    const [response, body, sent] = await this.sendDuplicate<ErrorEnvelope>(request);

    expect(response.status()).toBe(409);
    expect(body.error.code).toBe('conflict');
    expect(body.error.message).toContain('Idempotency-Key reused with a different request payload');
    return [response, body, sent];
  }
}
