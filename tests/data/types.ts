/**
 * KATA Architecture - Test Data Types
 *
 * Types for test data generation and fixture state.
 * These are TEST-ONLY concepts — NOT API contract types.
 *
 * API contract types (request/response schemas) belong in:
 *   api/schemas/{domain}.types.ts → import from '@schemas/{domain}.types'
 */

import type { AtcDetail, CriterionNode, ModuleDuplicateCounts, ModuleNode, StoryNode } from '@schemas/modules.types';
import type { CiDetails, CiDetailsRead, RunComparison, RunReportItem, RunReportPage, WorkspaceRun } from '@schemas/runs.types';
import type { FinishRunBody, GetTestResponse, MarkStepBody } from '@schemas/tests.types';

// ============================================
// Generic Types
// ============================================

export interface TestUser {
  email: string
  password: string
  name: string
  firstName?: string
  lastName?: string
}

export interface TestCredentials {
  email: string
  password: string
}

// ============================================
// Project-Specific Types
// ============================================

export interface TestWorkspace {
  name: string
  slug: string
}

// ============================================
// Auth/Fixture State Types
// ============================================

/**
 * Stored API state for test fixtures
 * Used by setup files and TestFixture for token propagation
 */
export interface ApiState {
  token: string
  tokenType: string
  expiresIn: number
  refreshToken: string | null
  source: 'ui-login' | 'api-login'
  createdAt: string
}

export type RunExecutor = RunReportItem['executor_mode'];
export type RunOutcome = RunReportItem['status'];
export type RunVerdicts = Partial<Record<RunOutcome, number>>;
export type RunRecipe = Partial<Record<RunExecutor, RunVerdicts>>;

export interface ReportWindow {
  dateTo: string
}

export interface FixtureProject {
  id: string
  slug: string
  workspaceId: string
}

export interface TestLifecycleArena {
  workspaceId: string
  project: FixtureProject
  atcId: string
}

export type SeededTest = GetTestResponse['test'];

export interface PlanMembership {
  id: string
  added_at: string
  added_by: string | null
}

export interface RunReadsScope {
  workspaceId: string
  projectId: string
  moduleId: string
  testId: string
  testCreatedAt: string
  runId: string
}

export interface RunReadsBaseline {
  report: Pick<RunReportPage, 'totals' | 'scope' | 'items'>
  workspaceRuns: WorkspaceRun[]
  workspaceRunCount: number
  compare: RunComparison
}

export interface PlanFiguresScope {
  projectSlug: string
  workspaceId: string
  openPlanId: string
  closedPlanId: string
  milestoneId: string
}

export interface PlanFigure {
  percent: string
  passedLabel: string
  chips: string[]
  note: string
}

export interface MilestoneFigure {
  percent: string
  chips: string[]
  note: string
}

export interface PlanFiguresBaseline {
  openPlan: PlanFigure
  milestone: MilestoneFigure
  closedPlan: PlanFigure
}

export interface IsolatedArena {
  arena: TestLifecycleArena
  moduleId: string
  userStoryId: string
  atcIds: string[]
}

type ExpectedStepStatus = Extract<MarkStepBody['status'], 'passed' | 'failed'>;

export interface ExpectedRunStep {
  position: number
  content: string
  status: ExpectedStepStatus
}

export interface ExpectedRunAtc {
  position: number
  title: string
  status: ExpectedStepStatus
  steps: ExpectedRunStep[]
}

export interface SeededRun {
  id: string
  verdict: FinishRunBody['verdict']
  title: string
  atcs: ExpectedRunAtc[]
}

export interface RunHistorySeed {
  test: SeededTest
  runs: SeededRun[]
}

export interface PlanFigureSeed {
  passedTestId: string
  idleTestId: string
  openPlanId: string
  closedPlanId: string
  milestoneId: string
}

export interface StepMark {
  status: 'passed' | 'failed' | 'blocked' | 'pending'
  note?: string
  evidenceUrl?: string
}

export interface RunCiContext {
  branch: string
  commit: string
  pipelineName: string
  pipelineUrl: string
}

export interface ClosedRunRecipe {
  atcIds: string[]
  steps: StepMark[][]
  close: { kind: 'finish', verdict: FinishRunBody['verdict'] } | { kind: 'abort', reason: string }
  executor?: { mode: 'agent' | 'ci', ci?: RunCiContext }
}

export interface SeededClosedRun {
  runId: string
  testId: string
  testTitle: string
  atcTitles: string[]
  environmentId: string
  environmentName: string
  projectSlug: string
  workspaceId: string
}

export interface JunitCase {
  name: string
  classname: string
  time?: string
  failure?: string
  skipped?: string
  children: string[]
}

export interface ParsedJunit {
  suites: number
  suite: Record<string, string>
  properties: Record<string, string>
  cases: JunitCase[]
}

export type JunitCaseExpectation
  = | { kind: 'passed' }
    | { kind: 'failure', lines: string[] }
    | { kind: 'skipped', message: 'Blocked' | 'Not run' };

export interface JunitVerdictExpectation {
  cases: JunitCaseExpectation[]
  totals: { tests: number, failures: number, skipped: number }
}

export interface JunitTextExpectation {
  failureText: string
  rawFragment: string
  forbiddenRaw: string[]
}

export interface JunitStructureExpectation {
  testTitle: string
  atcTitles: string[]
  properties: Record<string, string>
  startedAt: string
  finishedAt: string | null
}

export interface JunitVerdictRow {
  label: string
  outcome: string
  atcIndexes: number[]
  steps: StepMark[][]
  verdict: FinishRunBody['verdict']
  expected: JunitVerdictExpectation
}

export interface JunitTextRow {
  label: string
  outcome: string
  note: string
  expected: JunitTextExpectation
}

export interface JunitRoundTripRow {
  label: string
  steps: StepMark[][]
  close: ClosedRunRecipe['close']
  verdict: FinishRunBody['verdict']
}

export interface UploadRequest {
  testId: string
  environmentName: string
  xml: string
  details?: CiDetails
  idempotencyKey?: string
}

export interface SeededCiUpload {
  runId: string
  projectId: string
  upload: UploadRequest
}

export type RunReadSurface = 'detail' | 'history' | 'report' | 'compare';

export interface RecordDetailsRow {
  label: string
  sent: CiDetails
  stored: CiDetailsRead
}

export interface InvalidDetailRow {
  label: string
  field: keyof CiDetails
  value: string
  secrets?: string[]
}

export interface ReplayRow {
  label: string
  first: CiDetails
  retry: CiDetails
  stored: CiDetailsRead
}

export interface ConflictRow {
  label: string
  retry: CiDetails
}

export interface DuplicateRequest {
  moduleId: string
  newName?: string
  idempotencyKey?: string
}

export interface SeededModuleTree {
  projectId: string
  workspaceId: string
  storeId: string
  searchToken: string
  source: { id: string, name: string, parentId: string, description: string }
  storyId: string
  criterionIds: string[]
  atcIds: string[]
}

export interface ModuleSnapshot {
  modules: ModuleNode[]
  stories: StoryNode[]
  criteria: CriterionNode[]
  atcs: AtcDetail[]
}

export interface ModuleOutline {
  name: string
  description: string | null
  stories: { title: string, description: string | null, criteria: { position: number, title: string, description: string | null }[] }[]
  atcs: (Pick<AtcDetail, 'title' | 'layer' | 'technique' | 'priority' | 'tags'> & {
    steps: Omit<AtcDetail['steps'][number], 'id'>[]
    assertions: Omit<AtcDetail['assertions'][number], 'id'>[]
    story: string
    criteria: string[]
  })[]
  children: (ModuleOutline & { position: number })[]
}

export type ArchivedItem = 'sub-module' | 'story' | 'criterion' | 'atc' | 'bound criterion' | 'only criterion';

export interface ArchivedItemRow {
  archived: ArchivedItem
  label: string
  counts: ModuleDuplicateCounts
  copied: { modules: string[], stories: string[], criteria: string[], atcs: { title: string, criteria: string[] }[] }
}

export interface TakenNameRow {
  label: string
  holder: 'active' | 'archived'
  newName: string
}
