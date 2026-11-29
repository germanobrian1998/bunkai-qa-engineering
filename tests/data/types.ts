/**
 * KATA Architecture - Test Data Types
 *
 * Types for test data generation and fixture state.
 * These are TEST-ONLY concepts — NOT API contract types.
 *
 * API contract types (request/response schemas) belong in:
 *   api/schemas/{domain}.types.ts → import from '@schemas/{domain}.types'
 */

import type { RunComparison, RunReportItem, RunReportPage, WorkspaceRun } from '@schemas/runs.types';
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
