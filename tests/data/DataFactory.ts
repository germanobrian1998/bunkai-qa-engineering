/**
 * KATA Architecture - Data Factory
 *
 * Generador centralizado de datos de prueba.
 * Regla de oro: NUNCA datos estáticos, siempre dinámicos con Faker.
 *
 * Acceso:
 *   - Desde componentes: this.data.createUser()
 *   - Import directo: import { DataFactory } from '@DataFactory'
 */

import type { TestCredentials, TestUser, TestWorkspace } from '@data/types';
import type { CreateAtcRequest } from '@schemas/tests.types';

import { faker } from '@faker-js/faker';

export class DataFactory {
  // ============================================
  // HELPERS PRIVADOS
  // ============================================

  private static uniqueId(): string {
    return `${Date.now()}-${faker.string.alphanumeric(6)}`;
  }

  private static testEmail(prefix = 'test'): string {
    const id = faker.string.alphanumeric(6).toLowerCase();
    const name = faker.person.firstName().toLowerCase();
    return `${prefix}.${name}.${id}@example.com`;
  }

  private static securePassword(): string {
    return `Test${faker.string.alphanumeric(8)}!`;
  }

  // ============================================
  // GENERADORES PRINCIPALES
  // ============================================

  /**
   * Genera un usuario completo para testing
   * @param overrides - Propiedades a sobreescribir
   */
  static createUser(overrides?: Partial<TestUser>): TestUser {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();

    return {
      email: this.testEmail(),
      password: this.securePassword(),
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      ...overrides,
    };
  }

  /**
   * Genera solo credenciales (email + password)
   * @param overrides - Propiedades a sobreescribir
   */
  static createCredentials(overrides?: Partial<TestCredentials>): TestCredentials {
    return {
      email: this.testEmail(),
      password: this.securePassword(),
      ...overrides,
    };
  }

  /**
   * Genera un ID único para identificar datos de test
   * Útil para cleanup y trazabilidad
   */
  static createTestId(prefix = 'test'): string {
    return `${prefix}-${this.uniqueId()}`;
  }

  // ============================================
  // PROJECT-SPECIFIC
  // ============================================

  /**
   * Genera nombre + slug únicos de Workspace.
   * El slug cumple ^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$ (minúsculas, dígitos y guiones).
   * @param overrides - Propiedades a sobreescribir
   */
  static createWorkspace(overrides?: Partial<TestWorkspace>): TestWorkspace {
    const id = this.createTestId('kata').toLowerCase();
    return {
      name: `KATA Workspace ${id}`,
      slug: id,
      ...overrides,
    };
  }

  static createDisplayName(): string {
    return `Kata ${faker.person.lastName()} ${faker.string.alpha({ length: 4, casing: 'mixed' })}`;
  }

  static createTestTitle(): string {
    return `Kata Test ${this.createTestId('bk596')}`;
  }

  static createTag(): string {
    return this.createTestId('bk596').toLowerCase();
  }

  static createPlanName(): string {
    return `Kata Plan ${this.createTestId('bk596')}`;
  }

  static createMilestoneName(): string {
    return `Kata Milestone ${this.createTestId('bk596')}`;
  }

  static createMilestoneTargetDate(): string {
    const day = 24 * 60 * 60 * 1000;
    return new Date(Date.now() + 30 * day).toISOString().slice(0, 10);
  }

  static createIsolatedName(): string {
    return `Kata isolated ${this.createTestId('bk596')}`;
  }

  static createSearchToken(): string {
    return `k${faker.string.alphanumeric({ length: 11, casing: 'lower' })}`;
  }

  static createJiraKey(): string {
    return `KATA-${faker.number.int({ min: 10_000_000, max: 999_999_999 })}`;
  }

  static createKeyOfLength(length: number): string {
    return faker.string.alphanumeric(length);
  }

  static createTitleOfLength(args: { character: string, count: number }): string {
    return args.character.repeat(args.count);
  }

  static createAtcPayload(args: { title: string, moduleId: string, userStoryId: string, acceptanceCriterionIds: string[], stepCount?: number }): CreateAtcRequest {
    return {
      title: args.title,
      module_id: args.moduleId,
      user_story_id: args.userStoryId,
      acceptance_criterion_ids: args.acceptanceCriterionIds,
      layer: 'API',
      steps: Array.from({ length: args.stepCount ?? 2 }, (_, index) => ({ position: index + 1, content: faker.lorem.sentence() })),
    };
  }

  static createPatName(): string {
    return `kata-bk2785-${faker.string.alphanumeric({ length: 10, casing: 'lower' })}`;
  }

  static createEvidenceUrl(): string {
    return `https://evidence.example.test/${faker.string.uuid()}`;
  }

  static createPipelineUrl(): string {
    return `https://ci.example.test/pipelines/${faker.string.uuid()}`;
  }

  static createJunitReport(): string {
    return `<?xml version="1.0" encoding="UTF-8"?><testsuite name="kata" tests="1"><testcase classname="kata" name="${faker.string.uuid()}" time="1"/></testsuite>`;
  }

  static createBranchName(): string {
    return `feature/${faker.string.uuid()}`;
  }

  static createIdempotencyKey(): string {
    return faker.string.uuid();
  }

  static createInvalidToken(): string {
    return `bk_pat_${faker.string.alphanumeric(12)}.${faker.string.alphanumeric(40)}`;
  }
}

export default DataFactory;
