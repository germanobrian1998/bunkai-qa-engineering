import type { DuplicateModuleBody, DuplicateModuleResponse } from '@schemas/modules.types';
import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const DUPLICATE_REQUEST = /\/v1\/modules\/[\w-]+\/duplicate$/;
const MENU_TIMEOUT_MS = 30_000;

export class ProjectExplorerPage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly visible = (testId: string) => this.page.getByTestId(testId).filter({ visible: true });
  private readonly moduleRow = (moduleId: string) => this.visible(`module-row-${moduleId}`);
  private readonly duplicateEntry = () => this.page.getByTestId('explorer-context-menu').getByTestId('ctx-duplicate');
  private readonly duplicateName = () => this.page.getByTestId('duplicate-module-name');

  @step
  async goto(args: { slug: string, workspaceId: string }): Promise<void> {
    await this.page.context().addCookies([activeWorkspaceCookie({ name: ACTIVE_WORKSPACE_COOKIE, workspaceId: args.workspaceId, hostUrl: this.baseUrl })]);
    await this.page.goto(this.buildUrl(`/projects/${args.slug}`));
    await expect(this.visible('explorer-panel')).toBeVisible();
  }

  private async openModuleMenu(moduleId: string): Promise<void> {
    await expect(async () => {
      if (await this.duplicateEntry().isHidden()) {
        await this.moduleRow(moduleId).click({ button: 'right' });
      }
      await expect(this.duplicateEntry()).toBeVisible({ timeout: 2_000 });
    }, 'a right click on the hydrated Module row opens its menu').toPass({ timeout: MENU_TIMEOUT_MS });
  }

  @step
  async expectListedAfterReload(args: { modules: { id: string, name: string }[], storyIds: string[] }): Promise<void> {
    await this.page.reload();
    for (const { id, name } of args.modules) {
      await expect(this.moduleRow(id)).toBeVisible();
      await expect(this.moduleRow(id), 'the row keeps its name').toContainText(name);
    }
    for (const storyId of args.storyIds) {
      await expect(this.visible(`story-row-${storyId}`)).toBeVisible();
    }
  }

  @atc('BK-3687')
  async duplicateFromMenu(args: { slug: string, workspaceId: string, moduleId: string, expectedName: string, toast: string }): Promise<string> {
    const { slug, workspaceId, moduleId, expectedName, toast } = args;
    await this.goto({ slug, workspaceId });
    await this.openModuleMenu(moduleId);
    await expect(this.duplicateEntry()).toBeEnabled();
    await this.duplicateEntry().click();

    await expect(this.duplicateName()).toHaveValue(expectedName);
    await expect(this.duplicateName()).toBeFocused();
    const { status, responseBody } = await this.interceptResponse<DuplicateModuleBody, DuplicateModuleResponse>({
      action: async () => this.page.getByTestId('duplicate-module-submit').click(),
      urlPattern: DUPLICATE_REQUEST,
    });

    expect(status, 'the copy is created').toBe(201);
    const copyId = responseBody!.module.id;
    await expect(this.page.getByTestId('duplicate-module-form')).toBeHidden();
    await expect(this.page.locator('[data-sonner-toast]')).toHaveText(toast);
    await expect(this.moduleRow(copyId)).toContainText(expectedName);
    await expect(this.moduleRow(copyId), 'the copy is selected').toHaveAttribute('aria-current', 'true');
    return copyId;
  }
}
