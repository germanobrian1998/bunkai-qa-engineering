import { isWellFormed, parseJunit } from '@utils/junitReport';
import { describe, expect, it } from 'bun:test';

const REPORT = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<testsuites>',
  '  <testsuite name="Pay &amp; go" tests="3" failures="1" skipped="1" errors="0" timestamp="2026-12-02T10:00:00Z" time="7">',
  '    <properties>',
  '      <property name="bunkai.run_id" value="r-1"/>',
  '      <property name="bunkai.status" value="failed"/>',
  '    </properties>',
  '    <testcase name="Enter card" classname="Pay &amp; go"/>',
  '    <testcase name="Confirm" classname="Pay &amp; go">',
  '      <failure message="Step 1 failed: He said &quot;stop&quot;&#10;&apos;now&apos;&#9;&lt;b&gt;&#13;end"/>',
  '    </testcase>',
  '    <testcase name="Receipt" classname="Pay &amp; go">',
  '      <skipped message="Blocked"/>',
  '    </testcase>',
  '  </testsuite>',
  '</testsuites>',
  '',
].join('\n');

describe('parseJunit', () => {
  const parsed = parseJunit(REPORT);

  it('reads the suite attributes and decodes entities', () => {
    expect(parsed.suites).toBe(1);
    expect(parsed.suite).toEqual({
      name: 'Pay & go',
      tests: '3',
      failures: '1',
      skipped: '1',
      errors: '0',
      timestamp: '2026-12-02T10:00:00Z',
      time: '7',
    });
  });

  it('reads the properties by name', () => {
    expect(parsed.properties).toEqual({ 'bunkai.run_id': 'r-1', 'bunkai.status': 'failed' });
  });

  it('reads one case per testcase in document order with its children', () => {
    expect(parsed.cases.map(testcase => testcase.name)).toEqual(['Enter card', 'Confirm', 'Receipt']);
    expect(parsed.cases.map(testcase => testcase.children)).toEqual([[], ['failure'], ['skipped']]);
    expect(parsed.cases[0].time).toBeUndefined();
    expect(parsed.cases[2].skipped).toBe('Blocked');
  });

  it('decodes quotes, tab, line feed and carriage return character references', () => {
    expect(parsed.cases[1].failure).toBe('Step 1 failed: He said "stop"\n\'now\'\t<b>\rend');
  });
});

describe('parseJunit children', () => {
  const parsed = parseJunit([
    '<testsuites><testsuite name="s">',
    '<testcase name="bare error" classname="c"><error/></testcase>',
    '<testcase name="bare skipped" classname="c"><skipped/></testcase>',
    '<testcase name="text failure" classname="c"><failure>boom</failure></testcase>',
    '<testcase name="two failures" classname="c"><failure message="a"/><failure message="b"/></testcase>',
    '</testsuite></testsuites>',
  ].join(''));

  it('counts attribute-less children as children', () => {
    expect(parsed.cases.map(testcase => testcase.children)).toEqual([['error'], ['skipped'], ['failure'], ['failure', 'failure']]);
  });

  it('keeps child names out of the attributes and reads no message from a text-only child', () => {
    expect(parsed.cases.map(testcase => testcase.name)).toEqual(['bare error', 'bare skipped', 'text failure', 'two failures']);
    expect(parsed.cases[2].failure).toBeUndefined();
    expect(parsed.cases[3].failure).toBe('a');
    expect(parsed.cases.map(testcase => testcase.time)).toEqual([undefined, undefined, undefined, undefined]);
  });
});

describe('isWellFormed', () => {
  it('accepts the report', () => {
    expect(isWellFormed(REPORT)).toBe(true);
  });

  it('rejects a raw less-than inside an attribute', () => {
    expect(isWellFormed('<a b="<c"/>')).toBe(false);
  });

  it('rejects an unclosed element', () => {
    expect(isWellFormed('<a><b></a>')).toBe(false);
  });
});
