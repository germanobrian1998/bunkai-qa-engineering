import type { TestContextOptions } from '@TestContext';

import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { step } from '@utils/decorators';

const FILTER_CHIPS = [
  'bugs-list-filter-status-open',
  'bugs-list-filter-status-in_progress',
  'bugs-list-filter-status-resolved',
  'bugs-list-filter-status-closed',
  'bugs-list-filter-severity-P1',
  'bugs-list-filter-severity-P2',
  'bugs-list-filter-severity-P3',
  'bugs-list-filter-severity-P4',
] as const;

const WRITE_CONTROLS = [
  'bugs-list-new-button',
  'bugs-list-row-select',
  'bugs-list-select-all',
  'bugs-list-status-advance',
  'bugs-list-assignee-select',
] as const;

export class BugsListPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly rows = () => this.page.getByTestId('bugs-list-rows').getByRole('row');

  @step
  async expectStatusFilter(status: 'open' | 'in_progress' | 'resolved' | 'closed'): Promise<void> {
    await expect(this.page.getByTestId(`bugs-list-filter-status-${status}`), `the list is filtered by status ${status}`).toHaveAttribute('aria-pressed', 'true');
  }

  @step
  async expectOnlyModule(args: { moduleId: string, bugIds: string[] }): Promise<void> {
    await expect(this.page.getByTestId('bugs-list-module-filter')).toHaveValue(args.moduleId);
    for (const chip of FILTER_CHIPS) {
      await expect(this.page.getByTestId(chip), `${chip} is not active`).toHaveAttribute('aria-pressed', 'false');
    }
    await expect.poll(
      async () => this.rows().evaluateAll(rows => rows.map(row => row.getAttribute('data-testid'))),
      { message: 'the list shows exactly the Bugs of the Module' },
    ).toEqual(args.bugIds.map(id => `bugs-list-row-${id}`));
  }

  @step
  async expectReadOnly(): Promise<void> {
    await expect(this.page.getByTestId('bugs-list-assignee-readonly'), 'the Bug row rendered its read-only assignee').toBeVisible();
    for (const control of WRITE_CONTROLS) {
      await expect(this.page.getByTestId(control), `${control} is absent`).toHaveCount(0);
    }
  }
}
