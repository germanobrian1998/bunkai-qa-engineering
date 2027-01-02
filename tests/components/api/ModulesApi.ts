import type { DuplicateRequest, SeededModuleTree } from '@data/types';
import type { APIResponse } from '@playwright/test';
import type { DuplicateModuleBody, DuplicateModuleResponse, ModuleDuplicateCounts } from '@schemas/modules.types';
import type { TestContextOptions } from '@TestContext';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { atc, step } from '@utils/decorators';

type Sent = DuplicateModuleBody | undefined;
type Duplicated = [APIResponse, DuplicateModuleResponse, Sent];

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
}
