import type { components, paths } from '@openapi';

export type RunReportPage = components['schemas']['RunReportPage'];
export type RunReportItem = components['schemas']['RunReportItem'];
export type RunReportTotals = components['schemas']['RunReportTotals'];
export type RunComparison = components['schemas']['RunComparison'];
export type WorkspaceRuns = components['schemas']['WorkspaceRuns'];
export type WorkspaceRun = components['schemas']['WorkspaceRun'];
export type RunResponse = paths['/api/v1/runs/{id}']['get']['responses']['200']['content']['application/json'];
export type RunUploadResponse = paths['/api/v1/runs/uploads']['post']['responses']['201']['content']['application/json'];
export type RunSubmissionBody = components['schemas']['RunSubmissionBody'];
export type RunSubmissionResponse = paths['/api/v1/runs/submissions']['post']['responses']['201']['content']['application/json'];
export type CiDetails = Pick<paths['/api/v1/runs/uploads']['post']['parameters']['query'], 'commit' | 'branch' | 'pipeline_name' | 'pipeline_url'>;
export type CiDetailsRead = Pick<components['schemas']['Run'], 'commit' | 'branch' | 'pipeline_name' | 'pipeline_url'>;
