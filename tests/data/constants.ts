import type { JunitRoundTripRow, JunitTextRow, JunitVerdictRow, ReportWindow, RunRecipe, StepMark } from '@data/types';

export const RUN_REPORT_PAGE_SIZE = 50;

export const RUN_FIXTURES = {
  main: {
    slug: 'qa-bk-225-fixture-20261117',
    recipe: {
      human: { passed: 7, failed: 3, aborted: 1 },
      agent: { passed: 20, failed: 6, aborted: 1 },
      ci: { passed: 20, failed: 5, aborted: 1 },
    },
    window: { dateTo: '2026-11-18' },
  },
  manualOnly: {
    slug: 'qa-bk-225-fixture-20261117-manual-only',
    recipe: {
      human: { passed: 3, failed: 2, aborted: 4 },
      agent: { passed: 1, failed: 1 },
      ci: { aborted: 1 },
    },
  },
  automatedOnly: {
    slug: 'qa-bk-225-fixture-20261117-automated-onl',
    recipe: {
      agent: { passed: 2 },
      ci: { passed: 1 },
    },
  },
  empty: {
    slug: 'kata-bk225-empty-runs',
    recipe: {},
  },
} satisfies Record<string, { slug: string, recipe: RunRecipe, window?: ReportWindow }>;

export const DISPLAY_NAME_MESSAGES = {
  empty: 'The display name cannot be empty.',
  tooLong: 'The name must be at most 80 characters.',
  saved: 'Your display name was saved.',
  unauthenticated: 'Authentication required.',
  patForbidden: 'Personal access tokens cannot change identity details. Use a browser session.',
} as const;

export const DISPLAY_NAME_VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 375, height: 812 },
} as const;

export const TEST_LIFECYCLE = {
  titleRequiredReason: 'title_required',
  titleTooLongReason: 'title_too_long',
  titleRequiredMessage: 'A Test needs a name.',
  blankTitles: {
    empty: '',
    spaces: '   ',
    tabs: '\t\t',
    nonBreakingSpaces: '\u00A0\u00A0',
  },
  characters: { ascii: 'a', accented: 'é', emoji: '😀' },
  archivedReason: 'test_archived',
  versionConflictReason: 'version_conflict',
  seedTags: ['bk596-seed'],
  frozenTags: ['bk596-frozen'],
  staleTags: ['bk596-stale'],
} as const;

export const PLAN_TEARDOWN = {
  verdict: 'passed',
  summary: 'kata teardown: fixture plan closed by automated cleanup',
} as const;

export const PLAN_FIGURES_CLOSE = {
  verdict: 'passed',
  summary: 'kata BK-596: plan closed to freeze its figures',
} as const;

export const RUN_ABORT_TEARDOWN = {
  reason: 'kata teardown: fixture Run aborted by automated cleanup',
} as const;

export const ACTIVE_WORKSPACE_COOKIE = 'bk_active_ws';

export const TEST_LIFECYCLE_FIXTURE = {
  workspaceName: 'QA Kata Test Lifecycle',
  workspaceSlug: 'qa-kata-test-lifecycle',
  projectName: 'kata-bk596',
  moduleName: 'Kata scaffold module',
  storyTitle: 'Kata scaffold story',
  criterionTitle: 'Kata scaffold criterion',
  atcTitle: 'Kata scaffold ATC',
  environmentName: 'kata-bk596-env',
} as const;

export const TEST_LIFECYCLE_FOREIGN_FIXTURE = {
  workspaceName: 'QA Kata BK-596',
} as const;

export const FROZEN_RENAME_ROW = {
  kind: 'rename',
  label: 'a rename',
  expectedStatus: 409,
  expectedCode: 'conflict',
  expectedReason: TEST_LIFECYCLE.archivedReason,
  watchedActions: ['test.renamed'],
} as const;

export const FROZEN_WRITE_ROWS = [
  { kind: 'reorder', label: 'a chain reorder', expectedStatus: 409, expectedCode: 'conflict', expectedReason: TEST_LIFECYCLE.archivedReason },
  { kind: 'tags', label: 'a tag change', expectedStatus: 409, expectedCode: 'conflict', expectedReason: TEST_LIFECYCLE.archivedReason },
] as const;

export type FrozenWriteRow = typeof FROZEN_RENAME_ROW | (typeof FROZEN_WRITE_ROWS)[number];

export const VIEWER_WRITE_ROWS = [
  { action: 'rename', state: 'live', label: 'a rename of a live Test', expectedStatus: 403, expectedCode: 'forbidden' },
  { action: 'archive', state: 'live', label: 'an archive of a live Test', expectedStatus: 403, expectedCode: 'forbidden' },
  { action: 'restore', state: 'archived', label: 'a restore of an archived Test', expectedStatus: 403, expectedCode: 'forbidden' },
] as const;

export type ViewerWriteRow = (typeof VIEWER_WRITE_ROWS)[number];

export const NON_MEMBER_ROWS = [
  { state: 'live', label: 'a live Test', expectedStatus: 404, expectedCode: 'not_found', ownerFinds: true },
  { state: 'archived', label: 'an archived Test', expectedStatus: 404, expectedCode: 'not_found', ownerFinds: false },
] as const;

export type NonMemberRow = (typeof NON_MEMBER_ROWS)[number];

export const TITLE_LENGTH_ROWS = [
  { label: '199 ASCII characters', endpoint: 'rename', character: TEST_LIFECYCLE.characters.ascii, count: 199, expectedStatus: 200, expectedCode: null, expectedReason: null },
  { label: '200 ASCII characters', endpoint: 'rename', character: TEST_LIFECYCLE.characters.ascii, count: 200, expectedStatus: 200, expectedCode: null, expectedReason: null },
  { label: '201 ASCII characters', endpoint: 'rename', character: TEST_LIFECYCLE.characters.ascii, count: 201, expectedStatus: 422, expectedCode: 'validation_failed', expectedReason: TEST_LIFECYCLE.titleTooLongReason },
  { label: '200 accented characters', endpoint: 'rename', character: TEST_LIFECYCLE.characters.accented, count: 200, expectedStatus: 200, expectedCode: null, expectedReason: null },
  { label: '200 emoji', endpoint: 'rename', character: TEST_LIFECYCLE.characters.emoji, count: 200, expectedStatus: 200, expectedCode: null, expectedReason: null },
  { label: '201 emoji', endpoint: 'rename', character: TEST_LIFECYCLE.characters.emoji, count: 201, expectedStatus: 422, expectedCode: 'validation_failed', expectedReason: TEST_LIFECYCLE.titleTooLongReason },
  { label: '200 emoji', endpoint: 'create', character: TEST_LIFECYCLE.characters.emoji, count: 200, expectedStatus: 201, expectedCode: null, expectedReason: null },
  { label: '201 emoji', endpoint: 'create', character: TEST_LIFECYCLE.characters.emoji, count: 201, expectedStatus: 422, expectedCode: 'validation_failed', expectedReason: TEST_LIFECYCLE.titleTooLongReason },
] as const;

export type TitleLengthRow = (typeof TITLE_LENGTH_ROWS)[number];

export const TAG_FILTER_ROWS = [
  { label: 'a tag shared with three live siblings', carriedBy: 'shared', expectedRemaining: 3 },
  { label: 'a tag only the archived Test carries', carriedBy: 'solo', expectedRemaining: 0 },
] as const;

export type TagFilterRow = (typeof TAG_FILTER_ROWS)[number];

export const ATC_USAGE_ROWS = [
  { label: 'a live ATC', state: 'live' },
  { label: 'an archived ATC', state: 'archived' },
] as const;

export type AtcUsageRow = (typeof ATC_USAGE_ROWS)[number];

export const FINISHED_RUN_MIX_ROWS = [
  { label: 'a Run still running and no finished Run', running: 1, finished: 0, expectedRuns: 0 },
  { label: 'finished Runs only', running: 0, finished: 2, expectedRuns: 2 },
] as const;

export type FinishedRunMixRow = (typeof FINISHED_RUN_MIX_ROWS)[number];

export const JUNIT_REPORT = {
  contentType: 'application/xml; charset=utf-8',
  cacheControl: 'private, no-store',
  toastTitle: 'JUnit XML report downloaded',
  buttonLabel: 'Download JUnit XML',
  compareLabel: 'Compare with previous run',
  abortReason: 'Build cancelled',
  failureNote: 'Card form stays disabled',
} as const;

const PASSED: StepMark = { status: 'passed' };
const PENDING: StepMark = { status: 'pending' };
const BLOCKED: StepMark = { status: 'blocked' };
const failed = (note?: string): StepMark => (note === undefined ? { status: 'failed' } : { status: 'failed', note });
const NOTE = JUNIT_REPORT.failureNote;
const NOTE_LINE = `Step 1 failed: ${NOTE}`;

export const JUNIT_VERDICT_ROWS: JunitVerdictRow[] = [
  { label: 'three passed steps', outcome: 'a plain testcase', atcIndexes: [2], steps: [[PASSED, PASSED, PASSED]], verdict: 'passed', expected: { cases: [{ kind: 'passed' }], totals: { tests: 1, failures: 0, skipped: 0 } } },
  { label: 'a failed step then two passed steps', outcome: 'one failure line', atcIndexes: [2], steps: [[failed(NOTE), PASSED, PASSED]], verdict: 'failed', expected: { cases: [{ kind: 'failure', lines: [NOTE_LINE] }], totals: { tests: 1, failures: 1, skipped: 0 } } },
  { label: 'a failed step then a step never executed', outcome: 'one failure line', atcIndexes: [1], steps: [[failed(NOTE), PENDING]], verdict: 'failed', expected: { cases: [{ kind: 'failure', lines: [NOTE_LINE] }], totals: { tests: 1, failures: 1, skipped: 0 } } },
  { label: 'a failed step then a blocked step', outcome: 'one failure line', atcIndexes: [1], steps: [[failed(NOTE), BLOCKED]], verdict: 'failed', expected: { cases: [{ kind: 'failure', lines: [NOTE_LINE] }], totals: { tests: 1, failures: 1, skipped: 0 } } },
  { label: 'a blocked step then two passed steps', outcome: 'a skipped Blocked testcase', atcIndexes: [2], steps: [[BLOCKED, PASSED, PASSED]], verdict: 'failed', expected: { cases: [{ kind: 'skipped', message: 'Blocked' }], totals: { tests: 1, failures: 0, skipped: 1 } } },
  { label: 'a blocked step then a step never executed', outcome: 'a skipped Blocked testcase', atcIndexes: [1], steps: [[BLOCKED, PENDING]], verdict: 'failed', expected: { cases: [{ kind: 'skipped', message: 'Blocked' }], totals: { tests: 1, failures: 0, skipped: 1 } } },
  { label: 'two passed steps then a step never executed', outcome: 'a skipped Not run testcase', atcIndexes: [2], steps: [[PASSED, PASSED, PENDING]], verdict: 'failed', expected: { cases: [{ kind: 'skipped', message: 'Not run' }], totals: { tests: 1, failures: 0, skipped: 1 } } },
  { label: 'one step never executed', outcome: 'a skipped Not run testcase', atcIndexes: [0], steps: [[PENDING]], verdict: 'failed', expected: { cases: [{ kind: 'skipped', message: 'Not run' }], totals: { tests: 1, failures: 0, skipped: 1 } } },
  {
    label: 'three ATCs that pass, fail and block',
    outcome: 'a plain, a failure and a skipped Blocked testcase',
    atcIndexes: [0, 0, 0],
    steps: [[PASSED], [failed(NOTE)], [BLOCKED]],
    verdict: 'failed',
    expected: { cases: [{ kind: 'passed' }, { kind: 'failure', lines: [NOTE_LINE] }, { kind: 'skipped', message: 'Blocked' }], totals: { tests: 3, failures: 1, skipped: 1 } },
  },
  { label: 'a passed step then a failed step', outcome: 'a failure line naming step 2', atcIndexes: [1], steps: [[PASSED, failed(NOTE)]], verdict: 'failed', expected: { cases: [{ kind: 'failure', lines: [`Step 2 failed: ${NOTE}`] }], totals: { tests: 1, failures: 1, skipped: 0 } } },
  {
    label: 'three failed steps, the second without a note',
    outcome: 'three failure lines in step order',
    atcIndexes: [2],
    steps: [[failed('A'), failed(), failed('B')]],
    verdict: 'failed',
    expected: { cases: [{ kind: 'failure', lines: ['Step 1 failed: A', 'Step 2 failed', 'Step 3 failed: B'] }], totals: { tests: 1, failures: 1, skipped: 0 } },
  },
];

export const JUNIT_TEXT_ROWS: JunitTextRow[] = [
  {
    label: 'markup, quotes and accented letters',
    outcome: 'keep readable text unchanged and escape the markup',
    note: '<b>Tom & "Jerry"</b>, \'quotes\', Camión Ñandú é',
    expected: {
      rawFragment: 'Step 1 failed: &lt;b&gt;Tom &amp; &quot;Jerry&quot;&lt;/b&gt;, &apos;quotes&apos;, Camión Ñandú é',
      failureText: 'Step 1 failed: <b>Tom & "Jerry"</b>, \'quotes\', Camión Ñandú é',
      forbiddenRaw: ['<b>Tom'],
    },
  },
  {
    label: 'a DOCTYPE',
    outcome: 'escape the DOCTYPE',
    note: '<!DOCTYPE html>',
    expected: { rawFragment: 'Step 1 failed: &lt;!DOCTYPE html&gt;', failureText: 'Step 1 failed: <!DOCTYPE html>', forbiddenRaw: ['<!DOCTYPE'] },
  },
  {
    label: 'quotes around a line break',
    outcome: 'keep the line break as a character reference',
    note: 'He said "stop"\n"now"',
    expected: { rawFragment: 'Step 1 failed: He said &quot;stop&quot;&#10;&quot;now&quot;', failureText: 'Step 1 failed: He said "stop"\n"now"', forbiddenRaw: [] },
  },
  {
    label: 'tab, line feed and carriage return',
    outcome: 'keep the whitespace controls as character references',
    note: 'a\tb\nc\rd',
    expected: { rawFragment: 'Step 1 failed: a&#9;b&#10;c&#13;d', failureText: 'Step 1 failed: a\tb\nc\rd', forbiddenRaw: [] },
  },
  {
    label: 'control characters XML forbids',
    outcome: 'strip the control characters',
    note: 'a\u0008b\u000Bc\u001Fd',
    expected: { rawFragment: 'Step 1 failed: abcd', failureText: 'Step 1 failed: abcd', forbiddenRaw: ['\u0008', '\u000B', '\u001F'] },
  },
  {
    label: 'the DEL character',
    outcome: 'strip the DEL character',
    note: 'a\u007Fb',
    expected: { rawFragment: 'Step 1 failed: ab', failureText: 'Step 1 failed: ab', forbiddenRaw: ['\u007F'] },
  },
  {
    label: 'U+FFFE and U+FFFF',
    outcome: 'strip the non-characters',
    note: 'a￾b￿c',
    expected: { rawFragment: 'Step 1 failed: abc', failureText: 'Step 1 failed: abc', forbiddenRaw: ['￾', '￿'] },
  },
];

export const JUNIT_ROUND_TRIP_ROWS: JunitRoundTripRow[] = [
  { label: 'a Passed Run whose testcases are all plain', steps: [[PASSED], [PASSED]], close: { kind: 'finish', verdict: 'passed' }, verdict: 'passed' },
  { label: 'a Failed Run with one failure testcase', steps: [[PASSED], [failed(NOTE)]], close: { kind: 'finish', verdict: 'failed' }, verdict: 'failed' },
  { label: 'a Run with one skipped Not run testcase', steps: [[PASSED], [PENDING]], close: { kind: 'finish', verdict: 'failed' }, verdict: 'failed' },
  { label: 'an Aborted Run', steps: [[PASSED], [PENDING]], close: { kind: 'abort', reason: JUNIT_REPORT.abortReason }, verdict: 'failed' },
  { label: 'a Passed Run finished with one step never executed', steps: [[PASSED], [PENDING]], close: { kind: 'finish', verdict: 'passed' }, verdict: 'failed' },
];
