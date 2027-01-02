import type { ApiFixture } from '@ApiFixture';
import type { TestLifecycleArena } from '@data/types';

import { TEST_LIFECYCLE_FIXTURE } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { expect } from '@playwright/test';
import { TestContext } from '@TestContext';

interface CreatedItem {
  api: ApiFixture
  id: string
}

interface SeedArgs {
  api: ApiFixture
  arena: TestLifecycleArena
}

export interface ModuleWithBug {
  moduleId: string
  bugId: string
  projectName: string
  slug: string
}

export class CommandPaletteSteps extends TestContext {
  private readonly createdModules: CreatedItem[] = [];
  private readonly createdBugs: CreatedItem[] = [];

  constructor() {
    super();
  }

  private async seedBug(args: SeedArgs & { moduleId: string, title: string }): Promise<string> {
    const { api, arena, moduleId, title } = args;
    const [, body] = await api.bug.provisionBug({ projectId: arena.project.id, moduleId, title });
    this.createdBugs.push({ api, id: body.bug.id });
    return body.bug.id;
  }

  private async seedModule(args: SeedArgs & { name: string }): Promise<ModuleWithBug> {
    const { api, arena, name } = args;
    const [, body] = await api.structure.createModule({ projectId: arena.project.id, name });
    this.createdModules.push({ api, id: body.module.id });
    const bugId = await this.seedBug({ api, arena, moduleId: body.module.id, title: `Bug of ${name}` });
    return { moduleId: body.module.id, bugId, projectName: arena.project.slug, slug: arena.project.slug };
  }

  private async seedBugElsewhere(args: SeedArgs & { name: string }): Promise<void> {
    const { api, arena, name } = args;
    const [response, tree] = await api.bug.listModules(arena.project.id);
    expect(response.status(), 'palette seed: module tree').toBe(200);
    const scaffold = tree.modules.find(module => module.name === TEST_LIFECYCLE_FIXTURE.moduleName);
    if (!scaffold) {
      throw new Error(`fixture broken: Module "${TEST_LIFECYCLE_FIXTURE.moduleName}" not found in Project ${arena.project.slug}`);
    }
    await this.seedBug({ api, arena, moduleId: scaffold.id, title: `Bug outside ${name}` });
  }

  async seedUniqueModule(args: SeedArgs): Promise<{ name: string, module: ModuleWithBug }> {
    const name = `Kata BK-2548 ${DataFactory.createSearchToken()}`;
    const module = await this.seedModule({ ...args, name });
    await this.seedBugElsewhere({ ...args, name });
    return { name, module };
  }

  async seedNamesakeModules(args: { api: ApiFixture, first: TestLifecycleArena, second: TestLifecycleArena }): Promise<{ name: string, first: ModuleWithBug, second: ModuleWithBug }> {
    const { api } = args;
    const { name, module: first } = await this.seedUniqueModule({ api, arena: args.first });
    const second = await this.seedModule({ api, arena: args.second, name });
    return { name, first, second };
  }

  async listCreatedSinceTest(args: { api: ApiFixture, workspaceId: string, testId: string }): Promise<{ action: string, id: string | null }[]> {
    const { api, workspaceId, testId } = args;
    const [meResponse, me] = await api.auth.getCurrentUser();
    expect(meResponse.status(), 'created items: GET /me').toBe(200);
    const items = await api.activity.listActivityBackTo({
      workspaceId,
      target: `the creation of Test ${testId}`,
      reached: found => found.some(item => item.action === 'test.created' && item.item.entity_id === testId),
    });
    const seedIndex = items.findIndex(item => item.action === 'test.created' && item.item.entity_id === testId);
    return items
      .slice(0, seedIndex + 1)
      .filter(item => item.actor.user_id === me.user.id)
      .filter(item => item.action === 'atc.created' || item.action === 'test.created')
      .map(item => ({ action: item.action, id: item.item.entity_id }));
  }

  async teardown(): Promise<void> {
    const errors: unknown[] = [];
    const failures: string[] = [];
    for (const bug of this.createdBugs.splice(0)) {
      try {
        await bug.api.bug.archiveBug(bug.id);
      }
      catch (error) {
        failures.push(`Bug ${bug.id}`);
        errors.push(error);
      }
    }
    for (const module of this.createdModules.splice(0)) {
      try {
        await module.api.structure.archiveModule(module.id);
      }
      catch (error) {
        failures.push(`Module ${module.id}`);
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw new AggregateError(errors, `teardown failed: could not archive ${failures.join(', ')}`);
    }
  }
}
