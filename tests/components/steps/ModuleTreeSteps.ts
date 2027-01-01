import type { ApiFixture } from '@ApiFixture';
import type { ArchivedItem, ArchivedItemRow, ModuleOutline, ModuleSnapshot, SeededModuleTree, TestLifecycleArena } from '@data/types';
import type { AtcDetail } from '@schemas/modules.types';
import type { TestSeedSteps } from '@steps/TestSeedSteps';

import { MODULE_DUPLICATE_SEEDS } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { expect } from '@playwright/test';
import { TestContext } from '@TestContext';

interface CreatedModule {
  api: ApiFixture
  id: string
}

interface SeedArgs {
  api: ApiFixture
  arena: TestLifecycleArena
}

interface Scope {
  api: ApiFixture
  projectId: string
  rootId: string
  atcQuery: string
}

const UNBOUND = 'not in this Module';

export class ModuleTreeSteps extends TestContext {
  private readonly created: CreatedModule[] = [];

  constructor() {
    super();
  }

  adopt(args: CreatedModule): void {
    this.created.push(args);
  }

  async createStore(args: SeedArgs): Promise<{ id: string, token: string }> {
    const token = DataFactory.createSearchToken();
    const [, body] = await args.api.structure.createModule({ projectId: args.arena.project.id, name: `Store ${token}` });
    this.adopt({ api: args.api, id: body.module.id });
    return { id: body.module.id, token };
  }

  async createChild(args: SeedArgs & { parentId: string, name: string, description?: string }): Promise<string> {
    const { api, arena, parentId, name, description } = args;
    const [, body] = await api.structure.createModule({ projectId: arena.project.id, parentId, name, description });
    return body.module.id;
  }

  private async addStory(args: { api: ApiFixture, moduleId: string, title: string, criteria: string[], externalId?: string }): Promise<{ id: string, criterionIds: string[] }> {
    const { api, moduleId, title, criteria, externalId } = args;
    const [, story] = await api.structure.createUserStory({ moduleId, title, externalId });
    const criterionIds: string[] = [];
    for (const criterion of criteria) {
      const [, body] = await api.structure.createAcceptanceCriterion({ userStoryId: story.user_story.id, title: criterion });
      criterionIds.push(body.acceptance_criterion.id);
    }
    return { id: story.user_story.id, criterionIds };
  }

  private async addAtc(args: { api: ApiFixture, moduleId: string, storyId: string, criterionIds: string[], title: string }): Promise<string> {
    const { api, moduleId, storyId, criterionIds, title } = args;
    const [, body] = await api.atcs.createAtc(DataFactory.createAtcPayload({ title, moduleId, userStoryId: storyId, acceptanceCriterionIds: criterionIds }));
    return body.atc.id;
  }

  async seedCheckoutTree(args: SeedArgs & { externalId?: string }): Promise<SeededModuleTree> {
    const { api, arena, externalId } = args;
    const store = await this.createStore({ api, arena });
    const source = { name: 'Checkout', parentId: store.id, description: 'From cart to payment' };
    const id = await this.createChild({ api, arena, ...source });
    await this.createChild({ api, arena, parentId: id, name: 'Payment' });
    const story = await this.addStory({ api, moduleId: id, title: 'Guest checkout', criteria: ['The cart is kept', 'The total is shown'], externalId });
    const atc = { api, moduleId: id, storyId: story.id };
    const atcIds = [
      await this.addAtc({ ...atc, criterionIds: story.criterionIds, title: `Pay with a card ${store.token}` }),
      await this.addAtc({ ...atc, criterionIds: [story.criterionIds[0]], title: `Pay with a wallet ${store.token}` }),
    ];
    return {
      projectId: arena.project.id,
      workspaceId: arena.workspaceId,
      storeId: store.id,
      token: store.token,
      source: { id, ...source },
      storyId: story.id,
      criterionIds: story.criterionIds,
      atcIds,
    };
  }

  async seedFullTree(args: SeedArgs & { seeds: TestSeedSteps }): Promise<SeededModuleTree> {
    const { api, arena, seeds } = args;
    const tree = await this.seedCheckoutTree({ api, arena, externalId: DataFactory.createJiraKey() });
    const shippingId = await this.createChild({ api, arena, parentId: tree.source.id, name: 'Shipping', description: 'Address and carrier' });
    await this.createChild({ api, arena, parentId: shippingId, name: 'Carriers' });
    await this.addStory({ api, moduleId: tree.source.id, title: 'Member checkout', criteria: ['The saved address is offered'] });
    for (const name of ['Returns', 'Invoices']) {
      await this.createChild({ api, arena, parentId: tree.storeId, name });
    }
    await api.structure.markStoryReady(tree.storyId);
    await api.atcs.editAtc({
      atcId: tree.atcIds[0],
      version: 1,
      changes: {
        title: `Pay with a card ${tree.token}`,
        layer: 'UI',
        acceptance_criterion_ids: tree.criterionIds,
        technique: 'Decision Table',
        priority: 'High',
        tags: ['checkout', 'card'],
        steps: [
          { position: 1, content: 'Open the cart', input_data: '2 items', expected: 'The cart lists 2 items' },
          { position: 2, content: 'Pay with the card', input_data: null, expected: null },
        ],
        assertions: [{ content: 'The order is paid' }, { content: 'The cart is empty' }],
      },
    });
    await seeds.seedWithHistory({ api, arena, chainLength: 1, atcIds: [tree.atcIds[0]], tags: ['bk-3318'], finishedRuns: 1, plans: 0 });
    return tree;
  }

  async seedWithArchived(args: SeedArgs & { archived: ArchivedItem }): Promise<SeededModuleTree> {
    const { api, arena, archived } = args;
    if (archived === 'bound criterion' || archived === 'only criterion') {
      return this.seedWithArchivedBinding({ api, arena, archived });
    }
    const tree = await this.seedCheckoutTree({ api, arena });
    const title = `Archived ATC ${tree.token}`;
    if (archived === 'atc') {
      await api.atcs.archiveAtc(await this.addAtc({ api, moduleId: tree.source.id, storyId: tree.storyId, criterionIds: tree.criterionIds, title }));
      return tree;
    }
    if (archived === 'criterion') {
      const [, body] = await api.structure.createAcceptanceCriterion({ userStoryId: tree.storyId, title: 'Archived AC' });
      await api.structure.archiveAcceptanceCriterion(body.acceptance_criterion.id);
      return tree;
    }
    const moduleId = archived === 'sub-module'
      ? await this.createChild({ api, arena, parentId: tree.source.id, name: 'Archived sub-module' })
      : tree.source.id;
    const story = await this.addStory({ api, moduleId, title: 'Archived Story', criteria: ['Archived AC'] });
    await this.addAtc({ api, moduleId, storyId: story.id, criterionIds: story.criterionIds, title });
    await (archived === 'sub-module' ? api.structure.archiveModule(moduleId) : api.structure.archiveUserStory(story.id));
    return tree;
  }

  private async seedWithArchivedBinding(args: SeedArgs & { archived: 'bound criterion' | 'only criterion' }): Promise<SeededModuleTree> {
    const { api, arena, archived } = args;
    const store = await this.createStore({ api, arena });
    const source = { name: 'Checkout', parentId: store.id, description: 'From cart to payment' };
    const id = await this.createChild({ api, arena, ...source });
    const criteria = archived === 'bound criterion' ? ['The cart is kept', 'Archived AC'] : ['Archived AC'];
    const story = await this.addStory({ api, moduleId: id, title: 'Guest checkout', criteria });
    const atcId = await this.addAtc({ api, moduleId: id, storyId: story.id, criterionIds: story.criterionIds, title: `Pay with a card ${store.token}` });
    await api.structure.archiveAcceptanceCriterion(story.criterionIds.at(-1)!);
    return {
      projectId: arena.project.id,
      workspaceId: arena.workspaceId,
      storeId: store.id,
      token: store.token,
      source: { id, ...source },
      storyId: story.id,
      criterionIds: story.criterionIds,
      atcIds: [atcId],
    };
  }

  async seedAtcUnderStoryAbove(args: SeedArgs & { levels: 1 | 2 }): Promise<SeededModuleTree> {
    const { api, arena, levels } = args;
    const store = await this.createStore({ api, arena });
    const story = await this.addStory({ api, moduleId: store.id, title: 'Store checkout', criteria: ['The cart is kept', 'The total is shown'] });
    const parentId = levels === 1 ? store.id : await this.createChild({ api, arena, parentId: store.id, name: 'Sales' });
    const source = { name: 'Checkout', parentId, description: 'From cart to payment' };
    const id = await this.createChild({ api, arena, ...source });
    const atcId = await this.addAtc({ api, moduleId: id, storyId: story.id, criterionIds: story.criterionIds, title: `Pay with a card ${store.token}` });
    return {
      projectId: arena.project.id,
      workspaceId: arena.workspaceId,
      storeId: store.id,
      token: store.token,
      source: { id, ...source },
      storyId: story.id,
      criterionIds: story.criterionIds,
      atcIds: [atcId],
    };
  }

  async findSeededModule(args: { api: ApiFixture, workspaceId: string, name: string }): Promise<{ id: string, projectId: string }> {
    const { api, workspaceId, name } = args;
    const slug = MODULE_DUPLICATE_SEEDS.projectSlug;
    const [, found] = await api.workspace.findProjectBySlug({ workspaceId, slug });
    const project = found.projects[0];
    if (!project) {
      throw new Error(`fixture broken: project ${slug} not found in workspace ${workspaceId}`);
    }
    const [, tree] = await api.bug.listModules(project.id);
    const seeded = tree.modules.find(module => module.name === name);
    if (!seeded) {
      throw new Error(`fixture broken: seeded Module ${name} not found in project ${slug}; the app cannot rebuild it`);
    }
    return { id: seeded.id, projectId: project.id };
  }

  async snapshot(args: Scope): Promise<ModuleSnapshot> {
    const { api, projectId, rootId, atcQuery } = args;
    const [response, tree] = await api.bug.listModules(projectId);
    expect(response.status(), 'snapshot: module tree').toBe(200);
    const [searchResponse, found] = await api.atcs.searchAtcs({ projectId, query: atcQuery, moduleId: rootId });
    expect(searchResponse.status(), 'snapshot: ATC search').toBe(200);
    const atcs: AtcDetail[] = [];
    for (const item of found.items) {
      const [, read] = await api.atcs.readAtc(item.id);
      atcs.push(read.atc);
    }
    return this.scopeTo({
      snapshot: { modules: tree.modules, stories: tree.user_stories, criteria: tree.acceptance_criteria, atcs },
      moduleId: rootId,
    });
  }

  scopeTo(args: { snapshot: ModuleSnapshot, moduleId: string }): ModuleSnapshot {
    const { snapshot, moduleId } = args;
    const root = snapshot.modules.find(module => module.id === moduleId);
    if (!root) {
      throw new Error(`snapshot: Module ${moduleId} is not in the active tree`);
    }
    const modules = snapshot.modules.filter(module => module.id === moduleId || module.path.startsWith(`${root.path}/`));
    const moduleIds = new Set(modules.map(module => module.id));
    const stories = snapshot.stories.filter(story => moduleIds.has(story.module_id));
    const storyIds = new Set(stories.map(story => story.id));
    return {
      modules,
      stories,
      criteria: snapshot.criteria.filter(criterion => storyIds.has(criterion.user_story_id)),
      atcs: snapshot.atcs.filter(atc => moduleIds.has(atc.module_id)).sort((a, b) => a.title.localeCompare(b.title)),
    };
  }

  outline(args: { snapshot: ModuleSnapshot, moduleId: string }): ModuleOutline {
    const { snapshot, moduleId } = args;
    const module = snapshot.modules.find(item => item.id === moduleId)!;
    const criteriaOf = (storyId: string) => snapshot.criteria
      .filter(criterion => criterion.user_story_id === storyId)
      .sort((a, b) => a.position - b.position);
    return {
      name: module.name,
      description: module.description,
      stories: snapshot.stories.filter(story => story.module_id === moduleId).map(story => ({
        title: story.title,
        description: story.description,
        criteria: criteriaOf(story.id).map(({ title, description }) => ({ title, description })),
      })),
      atcs: snapshot.atcs.filter(atc => atc.module_id === moduleId).map(atc => ({
        title: atc.title,
        layer: atc.layer,
        technique: atc.technique,
        priority: atc.priority,
        tags: atc.tags,
        steps: atc.steps.map(({ id: _id, ...content }) => content),
        assertions: atc.assertions.map(({ id: _id, ...content }) => content),
        story: snapshot.stories.find(story => story.id === atc.user_story_id)?.title ?? UNBOUND,
        criteria: this.criterionTitles({ snapshot, atc }),
      })),
      children: snapshot.modules
        .filter(item => item.parent_module_id === moduleId)
        .sort((a, b) => a.position - b.position)
        .map(child => this.outline({ snapshot, moduleId: child.id })),
    };
  }

  private criterionTitles(args: { snapshot: ModuleSnapshot, atc: AtcDetail }): string[] {
    return args.atc.acceptance_criteria
      .map(({ id }) => args.snapshot.criteria.find(criterion => criterion.id === id)?.title ?? UNBOUND)
      .sort();
  }

  contents(args: { snapshot: ModuleSnapshot, token: string }): ArchivedItemRow['copied'] {
    const { snapshot, token } = args;
    return {
      modules: snapshot.modules.map(module => module.name).sort(),
      stories: snapshot.stories.map(story => story.title).sort(),
      criteria: snapshot.criteria.map(criterion => criterion.title).sort(),
      atcs: snapshot.atcs.map(atc => ({ title: atc.title.replace(` ${token}`, ''), criteria: this.criterionTitles({ snapshot, atc }) })),
    };
  }

  async teardown(): Promise<void> {
    const errors: unknown[] = [];
    const failedIds: string[] = [];
    for (const module of this.created.splice(0)) {
      try {
        await module.api.structure.archiveModule(module.id);
      }
      catch (error) {
        failedIds.push(module.id);
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw new AggregateError(errors, `teardown failed: could not archive Module ids [${failedIds.join(', ')}]`);
    }
  }
}
