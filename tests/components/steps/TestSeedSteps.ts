import type { ApiFixture } from '@ApiFixture';

import type { ClosedRunRecipe, ExpectedRunAtc, ExpectedRunStep, IsolatedArena, PlanFigureSeed, RunHistorySeed, SeededCiUpload, SeededClosedRun, SeededRun, SeededTest, TestLifecycleArena } from '@data/types';
import type { CiDetails } from '@schemas/runs.types';
import { PLAN_FIGURES_CLOSE, PLAN_TEARDOWN, RUN_ABORT_TEARDOWN, TEST_LIFECYCLE_FIXTURE } from '@data/constants';
import { DataFactory } from '@DataFactory';
import { TestContext } from '@TestContext';

interface CreatedTest {
  api: ApiFixture
  id: string
}

interface CreatedPlan {
  api: ApiFixture
  id: string
}

interface CreatedModule {
  api: ApiFixture
  id: string
}

interface CreatedMilestone {
  api: ApiFixture
  id: string
}

interface CreatedRun {
  api: ApiFixture
  id: string
}

export class TestSeedSteps extends TestContext {
  private readonly created: CreatedTest[] = [];
  private readonly createdPlans: CreatedPlan[] = [];
  private readonly createdMilestones: CreatedMilestone[] = [];
  private readonly createdModules: CreatedModule[] = [];
  private readonly createdRuns: CreatedRun[] = [];
  private readonly environments = new Map<string, string>();
  private readonly atcTitles = new Map<string, string>();

  constructor() {
    super();
  }

  async seedTest(args: { api: ApiFixture, arena: TestLifecycleArena, chainLength?: number, atcIds?: string[], title?: string }): Promise<SeededTest> {
    const { api, arena, chainLength = 1, atcIds } = args;
    const [, created] = await api.tests.createTest({
      title: args.title ?? DataFactory.createTestTitle(),
      atcIds: atcIds ?? Array.from({ length: chainLength }).map(() => arena.atcId),
      workspaceId: arena.workspaceId,
    });
    this.adopt({ api, testId: created.test.id });
    const [, read] = await api.tests.getTest(created.test.id);
    return read.test;
  }

  async seedInState(args: {
    api: ApiFixture
    arena: TestLifecycleArena
    state: 'live' | 'archived'
    chainLength?: number
    atcIds?: string[]
    tags?: string[]
  }): Promise<SeededTest> {
    const { api, arena, state, chainLength, atcIds, tags } = args;
    const seed = await this.seedTest({ api, arena, chainLength, atcIds });
    if (!tags && state === 'live') {
      return seed;
    }
    if (tags) {
      await api.tests.setTags({ testId: seed.id, tags });
    }
    if (state === 'archived') {
      await api.tests.archiveTest(seed.id);
    }
    const [, read] = await api.tests.getTest(seed.id);
    return read.test;
  }

  async ensureEnvironment(args: { api: ApiFixture, projectId: string }): Promise<string> {
    const cached = this.environments.get(args.projectId);
    if (cached) {
      return cached;
    }
    const [, listed] = await args.api.structure.listEnvironments(args.projectId);
    const found = listed.environments.find(environment => environment.name === TEST_LIFECYCLE_FIXTURE.environmentName);
    const environmentId = found
      ? found.id
      : (await args.api.structure.createEnvironment({ projectId: args.projectId, name: TEST_LIFECYCLE_FIXTURE.environmentName }))[1].environment.id;
    this.environments.set(args.projectId, environmentId);
    return environmentId;
  }

  private async finishPassedRun(args: { api: ApiFixture, testId: string, environmentId: string }): Promise<void> {
    const { api, testId, environmentId } = args;
    const [, started] = await api.runs.startRun({ testId, environmentId });
    this.createdRuns.push({ api, id: started.run.id });
    for (const atc of started.run.atcs) {
      for (const runStep of atc.steps) {
        await api.runs.markStep({ runId: started.run.id, stepId: runStep.id, status: 'passed' });
      }
    }
    await api.runs.finishRun({ runId: started.run.id, verdict: 'passed' });
  }

  async seedWithHistory(args: {
    api: ApiFixture
    arena: TestLifecycleArena
    chainLength: number
    atcIds?: string[]
    tags: string[]
    finishedRuns: number
    plans: number
  }): Promise<SeededTest> {
    const { api, arena, chainLength, atcIds, tags, finishedRuns, plans } = args;
    const seed = await this.seedInState({ api, arena, state: 'live', chainLength, atcIds, tags });
    const environmentId = await this.ensureEnvironment({ api, projectId: arena.project.id });
    for (let run = 0; run < finishedRuns; run++) {
      await this.finishPassedRun({ api, testId: seed.id, environmentId });
    }
    for (let plan = 0; plan < plans; plan++) {
      const [, created] = await api.plans.createPlan({ projectId: arena.project.id, name: DataFactory.createPlanName() });
      this.createdPlans.push({ api, id: created.test_plan.id });
      await api.plans.addTests({ planId: created.test_plan.id, testIds: [seed.id] });
    }
    const [, read] = await api.tests.getTest(seed.id);
    return read.test;
  }

  private async finishRecordedRun(args: {
    api: ApiFixture
    testId: string
    environmentId: string
    failedStep?: { atcPosition: number, stepPosition: number }
  }): Promise<SeededRun> {
    const { api, testId, environmentId, failedStep } = args;
    const [, started] = await api.runs.startRun({ testId, environmentId });
    const { run } = started;
    this.createdRuns.push({ api, id: run.id });
    const atcs: ExpectedRunAtc[] = [];
    for (const atc of run.atcs) {
      const steps: ExpectedRunStep[] = [];
      for (const runStep of atc.steps) {
        const isFailed = failedStep?.atcPosition === atc.position && failedStep.stepPosition === runStep.position;
        const status: ExpectedRunStep['status'] = isFailed ? 'failed' : 'passed';
        await api.runs.markStep({ runId: run.id, stepId: runStep.id, status });
        steps.push({ position: runStep.position, content: runStep.content, status });
      }
      atcs.push({
        position: atc.position,
        title: atc.atc_title,
        status: steps.some(recorded => recorded.status === 'failed') ? 'failed' : 'passed',
        steps,
      });
    }
    const verdict: SeededRun['verdict'] = failedStep ? 'failed' : 'passed';
    await api.runs.finishRun({ runId: run.id, verdict });
    return { id: run.id, verdict, title: run.test_title, atcs };
  }

  async seedRunHistory(args: { api: ApiFixture, arena: TestLifecycleArena }): Promise<RunHistorySeed> {
    const { api, arena } = args;
    const test = await this.seedInState({ api, arena, state: 'live', chainLength: 2 });
    const environmentId = await this.ensureEnvironment({ api, projectId: arena.project.id });
    const passed = await this.finishRecordedRun({ api, testId: test.id, environmentId });
    const failed = await this.finishRecordedRun({ api, testId: test.id, environmentId, failedStep: { atcPosition: 2, stepPosition: 1 } });
    return { test, runs: [passed, failed] };
  }

  async startRunningRun(args: { api: ApiFixture, testId: string, environmentId: string }): Promise<string> {
    const [, started] = await args.api.runs.startRun({ testId: args.testId, environmentId: args.environmentId });
    this.createdRuns.push({ api: args.api, id: started.run.id });
    return started.run.id;
  }

  async seedIsolatedModule(args: { api: ApiFixture, arena: TestLifecycleArena, atcCount?: number, stepCounts?: number[] }): Promise<IsolatedArena> {
    const { api, arena, atcCount = 1 } = args;
    const stepCounts = args.stepCounts ?? Array.from({ length: atcCount }).map(() => undefined);
    const [, module] = await api.structure.createModule({ projectId: arena.project.id, name: DataFactory.createIsolatedName() });
    this.createdModules.push({ api, id: module.module.id });
    const [, story] = await api.structure.createUserStory({ moduleId: module.module.id, title: DataFactory.createIsolatedName() });
    const [, criterion] = await api.structure.createAcceptanceCriterion({ userStoryId: story.user_story.id, title: DataFactory.createIsolatedName() });
    const atcIds: string[] = [];
    for (const stepCount of stepCounts) {
      const title = DataFactory.createIsolatedName();
      const [, atc] = await api.atcs.createAtc(DataFactory.createAtcPayload({
        title,
        moduleId: module.module.id,
        userStoryId: story.user_story.id,
        acceptanceCriterionIds: [criterion.acceptance_criterion.id],
        stepCount,
      }));
      this.atcTitles.set(atc.atc.id, title);
      atcIds.push(atc.atc.id);
    }
    return {
      arena: { ...arena, atcId: atcIds[0] },
      moduleId: module.module.id,
      userStoryId: story.user_story.id,
      atcIds,
    };
  }

  private createdAtcTitle(args: { atcId: string, arena: TestLifecycleArena }): string {
    const title = this.atcTitles.get(args.atcId) ?? (args.atcId === args.arena.atcId ? TEST_LIFECYCLE_FIXTURE.atcTitle : undefined);
    if (title === undefined) {
      throw new Error(`fixture broken: ATC ${args.atcId} was not created by this seed`);
    }
    return title;
  }

  async seedClosedRun(args: {
    api: ApiFixture
    arena: TestLifecycleArena
    recipe: ClosedRunRecipe
    runner?: ApiFixture
  }): Promise<SeededClosedRun> {
    const { api, arena, recipe } = args;
    const runner = args.runner ?? api;
    const testTitle = DataFactory.createTestTitle();
    const test = await this.seedTest({ api, arena, atcIds: recipe.atcIds, title: testTitle });
    const environmentId = await this.ensureEnvironment({ api, projectId: arena.project.id });
    const [, started] = await runner.runs.startRun({
      testId: test.id,
      environmentId,
      executorMode: recipe.executor?.mode,
      ci: recipe.executor?.ci,
    });
    const { run } = started;
    const pending: CreatedRun = { api: runner, id: run.id };
    this.createdRuns.push(pending);
    for (const [atcIndex, marks] of recipe.steps.entries()) {
      for (const [stepIndex, mark] of marks.entries()) {
        if (mark.status !== 'pending') {
          await runner.runs.markStep({
            runId: run.id,
            stepId: run.atcs[atcIndex].steps[stepIndex].id,
            status: mark.status,
            note: mark.note,
            evidenceUrl: mark.evidenceUrl,
          });
        }
      }
    }
    if (recipe.close.kind === 'finish') {
      await runner.runs.finishRun({ runId: run.id, verdict: recipe.close.verdict });
    }
    else {
      await runner.runs.abortRun({ runId: run.id, reason: recipe.close.reason });
    }
    this.createdRuns.splice(this.createdRuns.indexOf(pending), 1);
    return {
      runId: run.id,
      testId: test.id,
      testTitle,
      atcTitles: recipe.atcIds.map(atcId => this.createdAtcTitle({ atcId, arena })),
      environmentId,
      environmentName: TEST_LIFECYCLE_FIXTURE.environmentName,
      projectSlug: arena.project.slug,
      workspaceId: arena.workspaceId,
    };
  }

  async seedSubmittedRun(args: {
    api: ApiFixture
    runner: ApiFixture
    arena: TestLifecycleArena
    evidenceUrls: string[]
  }): Promise<SeededClosedRun> {
    const { api, runner, arena, evidenceUrls } = args;
    const testTitle = DataFactory.createTestTitle();
    const test = await this.seedTest({ api, arena, chainLength: 1, title: testTitle });
    const environmentId = await this.ensureEnvironment({ api, projectId: arena.project.id });
    const [, submitted] = await runner.runs.submitRun({
      testId: test.id,
      environment: TEST_LIFECYCLE_FIXTURE.environmentName,
      verdict: 'passed',
      results: ['pass'],
      evidenceUrls,
    });
    return {
      runId: submitted.run.id,
      testId: test.id,
      testTitle,
      atcTitles: [this.createdAtcTitle({ atcId: arena.atcId, arena })],
      environmentId,
      environmentName: TEST_LIFECYCLE_FIXTURE.environmentName,
      projectSlug: arena.project.slug,
      workspaceId: arena.workspaceId,
    };
  }

  async seedCiUpload(args: {
    api: ApiFixture
    runner: ApiFixture
    arena: TestLifecycleArena
    details: CiDetails
  }): Promise<SeededCiUpload> {
    const { api, runner, arena, details } = args;
    const test = await this.seedTest({ api, arena });
    await this.ensureEnvironment({ api, projectId: arena.project.id });
    const upload = {
      testId: test.id,
      environmentName: TEST_LIFECYCLE_FIXTURE.environmentName,
      xml: DataFactory.createJunitReport(),
      details,
      idempotencyKey: DataFactory.createIdempotencyKey(),
    };
    const [, body] = await runner.runUploads.acceptUpload(upload);
    return { runId: body.run.id, projectId: arena.project.id, upload };
  }

  async seedPlanFigures(args: { api: ApiFixture, arena: TestLifecycleArena }): Promise<PlanFigureSeed> {
    const { api, arena } = args;
    const projectId = arena.project.id;
    const passed = await this.seedTest({ api, arena });
    const idle = await this.seedTest({ api, arena });
    const testIds = [passed.id, idle.id];
    const [, open] = await api.plans.createPlan({ projectId, name: DataFactory.createPlanName() });
    this.createdPlans.push({ api, id: open.test_plan.id });
    await api.plans.addTests({ planId: open.test_plan.id, testIds });
    const [, closed] = await api.plans.createPlan({ projectId, name: DataFactory.createPlanName() });
    const pending: CreatedPlan = { api, id: closed.test_plan.id };
    this.createdPlans.push(pending);
    await api.plans.addTests({ planId: closed.test_plan.id, testIds });
    await api.plans.closePlan({ planId: closed.test_plan.id, verdict: PLAN_FIGURES_CLOSE.verdict, summary: PLAN_FIGURES_CLOSE.summary });
    this.createdPlans.splice(this.createdPlans.indexOf(pending), 1);
    const environmentId = await this.ensureEnvironment({ api, projectId });
    await this.finishPassedRun({ api, testId: passed.id, environmentId });
    const [, milestone] = await api.plans.createMilestone({
      projectId,
      name: DataFactory.createMilestoneName(),
      targetDate: DataFactory.createMilestoneTargetDate(),
    });
    this.createdMilestones.push({ api, id: milestone.milestone.id });
    await api.plans.attachPlans({ projectId, milestoneId: milestone.milestone.id, planIds: [open.test_plan.id] });
    return {
      openPlanId: open.test_plan.id,
      closedPlanId: closed.test_plan.id,
      milestoneId: milestone.milestone.id,
      passedTestId: passed.id,
      idleTestId: idle.id,
    };
  }

  adopt(args: { api: ApiFixture, testId: string }): void {
    this.created.push({ api: args.api, id: args.testId });
  }

  async teardown(): Promise<void> {
    const errors: unknown[] = [];
    const failedIds: string[] = [];
    const failedRunIds: string[] = [];
    const failedPlanIds: string[] = [];
    const failedMilestoneIds: string[] = [];
    const failedModuleIds: string[] = [];
    for (const run of this.createdRuns) {
      try {
        await run.api.runs.abortRun({ runId: run.id, reason: RUN_ABORT_TEARDOWN.reason });
      }
      catch (error) {
        failedRunIds.push(run.id);
        errors.push(error);
      }
    }
    for (const plan of this.createdPlans) {
      try {
        await plan.api.plans.closePlan({ planId: plan.id, verdict: PLAN_TEARDOWN.verdict, summary: PLAN_TEARDOWN.summary });
      }
      catch (error) {
        failedPlanIds.push(plan.id);
        errors.push(error);
      }
    }
    for (const milestone of this.createdMilestones) {
      try {
        await milestone.api.plans.archiveMilestone(milestone.id);
      }
      catch (error) {
        failedMilestoneIds.push(milestone.id);
        errors.push(error);
      }
    }
    for (const test of this.created) {
      try {
        await test.api.tests.archiveTest(test.id);
      }
      catch (error) {
        failedIds.push(test.id);
        errors.push(error);
      }
    }
    for (const module of this.createdModules) {
      try {
        await module.api.structure.archiveModule(module.id);
      }
      catch (error) {
        failedModuleIds.push(module.id);
        errors.push(error);
      }
    }
    if (errors.length > 0) {
      throw new AggregateError(errors, `teardown failed: could not abort Run ids [${failedRunIds.join(', ')}], close plan ids [${failedPlanIds.join(', ')}], archive milestone ids [${failedMilestoneIds.join(', ')}], archive Test ids [${failedIds.join(', ')}] or archive module ids [${failedModuleIds.join(', ')}]`);
    }
  }
}
