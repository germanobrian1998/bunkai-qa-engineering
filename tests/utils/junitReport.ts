import type { JunitCase, ParsedJunit } from '@data/types';

import { XMLParser, XMLValidator } from 'fast-xml-parser';

const RAW_LESS_THAN_IN_ATTRIBUTE = /="[^"]*</;
const ATTRIBUTE_PREFIX = '@_';
const TEXT_KEY = '#text';
const REPEATED_ELEMENTS = new Set(['testsuite', 'testcase', 'property', 'failure', 'skipped', 'error']);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: ATTRIBUTE_PREFIX,
  parseAttributeValue: false,
  htmlEntities: true,
  isArray: name => REPEATED_ELEMENTS.has(name),
});

type XmlNode = Record<string, unknown>;

function asNode(value: unknown): XmlNode {
  return typeof value === 'object' && value !== null ? (value as XmlNode) : {};
}

function attributesOf(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(asNode(value))
      .filter((entry): entry is [string, string] => entry[0].startsWith(ATTRIBUTE_PREFIX))
      .map(([name, attribute]) => [name.slice(ATTRIBUTE_PREFIX.length), attribute]),
  );
}

function childNamesOf(node: XmlNode): string[] {
  return Object.entries(node)
    .filter(([name]) => !name.startsWith(ATTRIBUTE_PREFIX) && name !== TEXT_KEY)
    .flatMap(([name, value]) => Array.from({ length: Array.isArray(value) ? value.length : 1 }).map(() => name));
}

function messageOf(value: unknown): string | undefined {
  return attributesOf(Array.isArray(value) ? value[0] : value).message;
}

function toCase(value: unknown): JunitCase {
  const node = asNode(value);
  const attributes = attributesOf(node);
  return {
    name: attributes.name,
    classname: attributes.classname,
    time: attributes.time,
    failure: messageOf(node.failure),
    skipped: messageOf(node.skipped),
    children: childNamesOf(node),
  };
}

export function isWellFormed(xml: string): boolean {
  return XMLValidator.validate(xml) === true && !RAW_LESS_THAN_IN_ATTRIBUTE.test(xml);
}

export function parseJunit(xml: string): ParsedJunit {
  const root = asNode(asNode(parser.parse(xml)).testsuites);
  const suites = (root.testsuite as unknown[] | undefined) ?? [];
  const suite = asNode(suites[0]);
  const properties = (asNode(suite.properties).property as unknown[] | undefined) ?? [];
  return {
    suites: suites.length,
    suite: attributesOf(suite),
    properties: Object.fromEntries(properties.map((property) => {
      const { name, value } = attributesOf(property);
      return [name, value];
    })),
    cases: ((suite.testcase as unknown[] | undefined) ?? []).map(toCase),
  };
}
