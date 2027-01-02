/**
 * KATA Architecture - Layer 4: UI Fixture
 *
 * Dependency Injection container for all UI components.
 * Provides unified access to UI testing capabilities.
 *
 * All UI components share the same page context from TestContext,
 * ensuring consistent browser state across components.
 *
 * HOW TO ADD NEW UI COMPONENTS:
 * 1. Create your component in tests/components/ui/YourPage.ts
 * 2. Import it here
 * 3. Add as readonly property
 * 4. Initialize in constructor passing the options
 */

import type { TestContextOptions } from '@TestContext';

import { AccountPage } from '@ui/AccountPage';
import { AtcDetailPage } from '@ui/AtcDetailPage';
import { BugsListPage } from '@ui/BugsListPage';
import { CommandPalettePage } from '@ui/CommandPalettePage';
import { LoginPage } from '@ui/LoginPage';
import { MembersPage } from '@ui/MembersPage';
import { PlanFiguresPage } from '@ui/PlanFiguresPage';
import { ProjectExplorerPage } from '@ui/ProjectExplorerPage';
import { RunDetailPage } from '@ui/RunDetailPage';
import { RunsReportPage } from '@ui/RunsReportPage';
import { TestDetailPage } from '@ui/TestDetailPage';
import { TestsListPage } from '@ui/TestsListPage';
import { TraceabilityPage } from '@ui/TraceabilityPage';
import { UiBase } from '@ui/UiBase';

// ============================================
// UI Fixture Class
// ============================================

export class UiFixture extends UiBase {
  /** Login page component - handles authentication flows */
  readonly login: LoginPage;

  /** Members page component - workspace members screen and removal */
  readonly members: MembersPage;

  /** Runs report page component - project Runs view and its Mode filter */
  readonly runsReport: RunsReportPage;

  readonly account: AccountPage;

  readonly testDetail: TestDetailPage;

  readonly testsList: TestsListPage;

  readonly planFigures: PlanFiguresPage;

  readonly runDetail: RunDetailPage;

  readonly traceability: TraceabilityPage;

  readonly atcDetail: AtcDetailPage;

  readonly explorer: ProjectExplorerPage;

  readonly palette: CommandPalettePage;

  readonly bugsList: BugsListPage;

  constructor(options: TestContextOptions) {
    super(options);

    // All components receive the same options (same page context)
    this.login = new LoginPage(options);
    this.members = new MembersPage(options);
    this.runsReport = new RunsReportPage(options);
    this.account = new AccountPage(options);
    this.testDetail = new TestDetailPage(options);
    this.testsList = new TestsListPage(options);
    this.planFigures = new PlanFiguresPage(options);
    this.runDetail = new RunDetailPage(options);
    this.traceability = new TraceabilityPage(options);
    this.atcDetail = new AtcDetailPage(options);
    this.explorer = new ProjectExplorerPage(options);
    this.palette = new CommandPalettePage(options);
    this.bugsList = new BugsListPage(options);
  }
}
