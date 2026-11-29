import type { APIResponse } from '@playwright/test';
import type {
  CreateAcceptanceCriterionBody,
  CreateAcceptanceCriterionResponse,
  CreateEnvironmentBody,
  CreateEnvironmentResponse,
  CreateModuleBody,
  CreateModuleResponse,
  CreateUserStoryBody,
  CreateUserStoryResponse,
  ListEnvironmentsResponse,
  StoryTraceabilityPayload,
} from '@schemas/tests.types';
import type { TestContextOptions } from '@TestContext';

import { randomUUID } from 'node:crypto';

import { ApiBase } from '@api/ApiBase';
import { expect } from '@playwright/test';
import { step } from '@utils/decorators';

export class StructureApi extends ApiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  @step
  async createModule(args: { projectId: string, name: string }): Promise<[APIResponse, CreateModuleResponse]> {
    const [response, body] = await this.apiPOST<CreateModuleResponse, CreateModuleBody>(
      `/v1/projects/${args.projectId}/modules`,
      { name: args.name },
    );
    expect(response.status()).toBe(201);
    return [response, body];
  }

  @step
  async archiveModule(moduleId: string): Promise<APIResponse> {
    const [response] = await this.apiDELETE(`/v1/modules/${moduleId}`);
    expect(response.status()).toBe(200);
    return response;
  }

  @step
  async createUserStory(args: { moduleId: string, title: string }): Promise<[APIResponse, CreateUserStoryResponse]> {
    const [response, body] = await this.apiPOST<CreateUserStoryResponse, CreateUserStoryBody>(
      `/v1/modules/${args.moduleId}/user-stories`,
      { title: args.title },
      { headers: { 'Idempotency-Key': randomUUID() } },
    );
    expect(response.status()).toBe(201);
    return [response, body];
  }

  @step
  async createAcceptanceCriterion(
    args: { userStoryId: string, title: string },
  ): Promise<[APIResponse, CreateAcceptanceCriterionResponse]> {
    const [response, body] = await this.apiPOST<CreateAcceptanceCriterionResponse, CreateAcceptanceCriterionBody>(
      `/v1/user-stories/${args.userStoryId}/acceptance-criteria`,
      { title: args.title },
    );
    expect(response.status()).toBe(201);
    return [response, body];
  }

  @step
  async readStoryTraceability(args: { projectId: string, storyId: string }): Promise<[APIResponse, StoryTraceabilityPayload]> {
    const [response, body] = await this.apiGET<StoryTraceabilityPayload>(
      `/v1/projects/${args.projectId}/traceability`,
      { params: { story: args.storyId } },
    );
    expect(response.status()).toBe(200);
    return [response, body];
  }

  @step
  async listEnvironments(projectId: string): Promise<[APIResponse, ListEnvironmentsResponse]> {
    const [response, body] = await this.apiGET<ListEnvironmentsResponse>(`/v1/projects/${projectId}/environments`);
    expect(response.status()).toBe(200);
    return [response, body];
  }

  @step
  async createEnvironment(args: { projectId: string, name: string }): Promise<[APIResponse, CreateEnvironmentResponse]> {
    const [response, body] = await this.apiPOST<CreateEnvironmentResponse, CreateEnvironmentBody>(
      `/v1/projects/${args.projectId}/environments`,
      { name: args.name },
    );
    expect(response.status()).toBe(201);
    return [response, body];
  }
}
