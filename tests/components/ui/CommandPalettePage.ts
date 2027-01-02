import type { Request } from '@playwright/test';
import type { TestContextOptions } from '@TestContext';

import { ACTIVE_WORKSPACE_COOKIE } from '@data/constants';
import { errors, expect } from '@playwright/test';
import { UiBase } from '@ui/UiBase';
import { activeWorkspaceCookie } from '@utils/cookies';
import { atc, step } from '@utils/decorators';

const OPEN_TIMEOUT_MS = 30_000;
const SCREEN_TIMEOUT_MS = 30_000;
const LATE_SEARCH_MS = 1_000;
const SEARCH_PATH = '/api/v1/search';
const CREATE_PATHS = /^\/api\/v1\/(?:atcs|tests)(?:\/|$)/;
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const SCREENS = {
  'workbench': { suffix: '', ready: 'explorer-panel' },
  'bugs': { suffix: '/bugs', ready: 'bugs-list-view' },
  'open-bugs': { suffix: '/bugs?status=open', ready: 'bugs-list-view' },
  'atc': { suffix: '/atcs/', ready: 'atc-editor-code' },
  'test': { suffix: '/tests/', ready: 'test-tabs' },
} as const;

export type ProjectScreen = keyof typeof SCREENS;
export type CreateAction = 'Create ATC' | 'Create Test';
export type ChoiceInput = 'Enter, without arrows' | 'Arrow Down and Enter' | 'a mouse click';

interface SentRequest {
  method: string
  path: string
}

export interface ShowBugsEntry {
  moduleId: string
  slug: string
}

export class CommandPalettePage extends UiBase {
  constructor(options: TestContextOptions) {
    super(options);
  }

  private readonly palette = () => this.page.getByTestId('command-palette');
  private readonly input = () => this.palette().getByRole('combobox');
  private readonly guidance = () => this.page.getByTestId('command-palette-guidance');
  private readonly actions = () => this.page.getByTestId('command-palette-actions');
  private readonly createAtc = () => this.page.getByTestId('command-palette-action-create-atc');
  private readonly createTest = () => this.page.getByTestId('command-palette-action-create-test');
  private readonly showBugs = (moduleId: string) => this.page.getByTestId(`command-palette-action-bugs-${moduleId}`);

  @step
  async goto(args: { screen: ProjectScreen, slug: string, workspaceId: string, itemId?: string }): Promise<void> {
    const { screen, slug, workspaceId, itemId = '' } = args;
    const { suffix, ready } = SCREENS[screen];
    await this.page.context().addCookies([activeWorkspaceCookie({ name: ACTIVE_WORKSPACE_COOKIE, workspaceId, hostUrl: this.baseUrl })]);
    await this.page.goto(this.buildUrl(`/projects/${slug}${suffix}${itemId}`));
    await expect(this.page.getByTestId(ready).filter({ visible: true }), `the ${screen} screen rendered`).toBeVisible({ timeout: SCREEN_TIMEOUT_MS });
  }

  private async open(): Promise<void> {
    await expect(async () => {
      await this.page.keyboard.press('Control+K');
      await expect(this.palette()).toBeVisible({ timeout: 2_000 });
    }, 'Ctrl+K opens the palette once the page has hydrated').toPass({ timeout: OPEN_TIMEOUT_MS });
    await expect(this.input()).toBeFocused();
    await expect(this.guidance()).toBeVisible();
  }

  private async expectNoSearch(requests: SentRequest[]): Promise<void> {
    const lateSearch = await this.page
      .waitForRequest(request => new URL(request.url()).pathname === SEARCH_PATH, { timeout: LATE_SEARCH_MS })
      .then(request => request.url(), (error: unknown) => {
        if (error instanceof errors.TimeoutError) {
          return null;
        }
        throw error;
      });
    expect(lateSearch, 'no debounced search was sent while the palette waited for a choice').toBeNull();
    expect(requests.filter(request => request.path === SEARCH_PATH), 'no search was sent since before the palette opened').toEqual([]);
  }

  private async choose(args: { action: CreateAction, input: ChoiceInput }): Promise<void> {
    const { action, input } = args;
    if (input === 'a mouse click') {
      await (action === 'Create ATC' ? this.createAtc() : this.createTest()).click();
      return;
    }
    if (input === 'Arrow Down and Enter') {
      await this.page.keyboard.press('ArrowDown');
      await expect(this.createTest(), 'Arrow Down highlights the second action').toHaveAttribute('aria-selected', 'true');
    }
    await this.page.keyboard.press('Enter');
  }

  private async expectEmptyForm(action: CreateAction): Promise<void> {
    if (action === 'Create Test') {
      await expect(this.page.getByTestId('new-test-builder')).toBeVisible();
      await expect(this.page.getByTestId('new-test-title')).toHaveValue('');
      await expect(this.page.locator('[data-testid^="new-test-chain-row-"]'), 'the chain is empty').toHaveCount(0);
      await expect(this.page.getByTestId('new-test-tags'), 'no tags are prefilled').toHaveCount(0);
      return;
    }
    const editor = this.page.getByTestId('new-atc-editor');
    await expect(editor).toBeVisible();
    for (const field of ['new-atc-title', 'new-atc-module', 'atc-technique-select', 'atc-priority-select', 'new-atc-tag-input']) {
      await expect(this.page.getByTestId(field), `${field} is unset`).toHaveValue('');
    }
    await expect(this.page.getByTestId('new-atc-tags').getByRole('button'), 'no tag is set').toHaveCount(0);
    await expect(editor.getByText(/select a user story/i), 'no User Story is anchored').toBeVisible();
  }

  private async expectNoCreateEntry(moment: string): Promise<void> {
    await expect(this.createAtc(), `Create ATC is absent ${moment}`).toHaveCount(0);
    await expect(this.createTest(), `Create Test is absent ${moment}`).toHaveCount(0);
  }

  @atc('BK-2847')
  async openCreateForm(args: { action: CreateAction, input: ChoiceInput, path: string }): Promise<void> {
    const { action, input, path } = args;
    const requests: SentRequest[] = [];
    const record = (request: Request) => requests.push({ method: request.method(), path: new URL(request.url()).pathname });
    this.page.on('request', record);
    try {
      await this.open();
      await expect(this.actions().getByRole('option')).toHaveText(['Create ATC', 'Create Test']);
      await expect(this.createAtc(), 'the first action is highlighted').toHaveAttribute('aria-selected', 'true');
      await expect(this.createTest()).toHaveAttribute('aria-selected', 'false');
      await this.expectNoSearch(requests);

      await this.choose({ action, input });

      await expect(this.palette()).toBeHidden();
      await expect(this.page).toHaveURL(this.buildUrl(path));
      await this.expectEmptyForm(action);
      const writes = requests.filter(request => CREATE_PATHS.test(request.path) && !READ_METHODS.includes(request.method));
      expect(writes, 'the browser sent no write to ATCs or Tests').toEqual([]);
    }
    finally {
      this.page.off('request', record);
    }
  }

  @atc('BK-2853')
  async showModuleBugs(args: { moduleName: string, entries: ShowBugsEntry[], target: ShowBugsEntry }): Promise<void> {
    const { moduleName, entries, target } = args;
    await this.open();
    await this.input().fill(moduleName);

    for (const { moduleId, slug } of entries) {
      await expect(this.showBugs(moduleId)).toContainText(`Show Bugs in ${moduleName}`);
      await expect(this.showBugs(moduleId), 'the entry names its Project').toContainText(slug);
    }
    await expect(this.page.locator('[data-testid^="command-palette-action-bugs-"]'), 'one entry per Project and no other').toHaveCount(entries.length);
    await this.showBugs(target.moduleId).click();

    await expect(this.palette()).toBeHidden();
    await expect(this.page).toHaveURL(this.buildUrl(`/projects/${target.slug}/bugs?module=${target.moduleId}`));
  }

  @atc('BK-2861')
  async showModuleBugsAsViewer(args: { moduleName: string, moduleId: string, slug: string }): Promise<void> {
    const { moduleName, moduleId, slug } = args;
    await this.open();
    await expect(this.page.getByTestId('project-new-atc'), 'the header has no New ATC button').toHaveCount(0);
    await expect(this.page.getByTestId('project-new-test'), 'the header has no New Test button').toHaveCount(0);
    await expect(this.actions(), 'no Actions group before typing').toHaveCount(0);
    await this.expectNoCreateEntry('before typing');

    await this.input().fill(moduleName);
    await expect(this.showBugs(moduleId)).toBeVisible();

    await this.input().fill('');
    await expect(this.guidance()).toBeVisible();
    await expect(this.actions(), 'no Actions group after the input is cleared').toHaveCount(0);
    await this.expectNoCreateEntry('after the input is cleared');

    await this.input().fill(moduleName);
    await this.showBugs(moduleId).click();

    await expect(this.palette()).toBeHidden();
    await expect(this.page).toHaveURL(this.buildUrl(`/projects/${slug}/bugs?module=${moduleId}`));
  }
}
