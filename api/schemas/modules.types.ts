import type { components, paths } from '@openapi';

type DuplicatePath = paths['/api/v1/modules/{id}/duplicate']['post'];
type ModuleTree = paths['/api/v1/projects/{id}/modules']['get']['responses']['200']['content']['application/json'];

export type DuplicateModuleBody = components['schemas']['ModuleDuplicateBody'];
export type DuplicateModuleResponse = DuplicatePath['responses']['201']['content']['application/json'];
export type DuplicatedModule = components['schemas']['DuplicatedModule'];
export type ModuleDuplicateCounts = components['schemas']['ModuleDuplicateCounts'];

export type ModuleNode = ModuleTree['modules'][number];
export type StoryNode = ModuleTree['user_stories'][number];
export type CriterionNode = ModuleTree['acceptance_criteria'][number];

type AtcPath = paths['/api/v1/atcs/{id}'];

type Atc = AtcPath['get']['responses']['200']['content']['application/json']['atc'];

export type AtcDetail = Omit<Atc, 'acceptance_criterion_ids'> & Required<Pick<Atc, 'steps' | 'assertions'>> & {
  acceptance_criteria: { id: string, title: string }[]
};
export interface GetAtcResponse { atc: AtcDetail }
export type UpdateAtcBody = components['schemas']['AtcUpdateBody'];
export type UpdateAtcResponse = AtcPath['patch']['responses']['200']['content']['application/json'];

export type UpdateUserStoryBody = components['schemas']['UserStoryUpdateBody'];
export type UpdateUserStoryResponse = paths['/api/v1/user-stories/{id}']['patch']['responses']['200']['content']['application/json'];

export type ActivityItemModuleDuplicated = components['schemas']['ActivityItemModuleDuplicated'];
