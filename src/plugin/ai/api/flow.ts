import { requestClient } from '#/api/request';

export interface AiFlowRow {
  id?: string;
  name?: string;
  description?: string;
  category?: string;
  status?: string;
  version?: number;
  node_count?: number;
  created_at?: number | string;
  updated_at?: number | string;
  [key: string]: unknown;
}

export interface AiFlowTrigger {
  id?: string;
  flow_id?: string;
  type?: string;
  config_json?: string;
  config?: Record<string, any>;
  status?: number;
  next_run_at?: null | number | string;
  [key: string]: unknown;
}

export interface AiFlowRun {
  id?: string;
  flow_id?: string;
  flow_version?: number;
  trigger_type?: string;
  status?: string;
  input_json?: string;
  output_json?: string;
  error_msg?: string;
  duration_ms?: number;
  started_at?: null | number | string;
  finished_at?: null | number | string;
  [key: string]: unknown;
}

export interface AiFlowRunLog {
  id?: string;
  run_id?: string;
  node_id?: string;
  node_type?: string;
  node_name?: string;
  seq?: number;
  status?: string;
  input_json?: string;
  output_json?: string;
  input?: any;
  output?: any;
  tokens?: number;
  latency_ms?: number;
  error_msg?: string;
  [key: string]: unknown;
}

/** 任务编排 */
export const AiFlowService = {
  list: (params?: Record<string, any>) =>
    requestClient.get('/ai/flow/list', { params }),
  get: (id: string) =>
    requestClient.get('/ai/flow/detail', { params: { id } }),
  create: (data: Record<string, any>) =>
    requestClient.post('/ai/flow/create', data),
  templates: () =>
    requestClient.get('/ai/flow/templates'),
  createFromTemplate: (templateKey: string) =>
    requestClient.post('/ai/flow/create-from-template', {
      template_key: templateKey,
    }),
  update: (id: string, data: Record<string, any>) =>
    requestClient.post('/ai/flow/update', { ...data, id }),
  remove: (id: string) =>
    requestClient.delete('/ai/flow/delete', { params: { id } }),
  validate: (graph: Record<string, any>) =>
    requestClient.post('/ai/flow/validate', { graph }),
  publish: (id: string, status: string) =>
    requestClient.post('/ai/flow/publish', { id, status }),
  run: (id: string, input?: Record<string, any>) =>
    requestClient.post('/ai/flow/run', { id, input }),
  runs: (params?: Record<string, any>) =>
    requestClient.get('/ai/flow/runs', { params }),
  runDetail: (runId: string) =>
    requestClient.get('/ai/flow/run/detail', { params: { run_id: runId } }),
  runCancel: (runId: string) =>
    requestClient.post('/ai/flow/run/cancel', { run_id: runId }),
  runConfirm: (runId: string, decision: string) =>
    requestClient.post('/ai/flow/run/confirm', {
      run_id: runId,
      decision,
    }),
  runRetry: (runId: string) =>
    requestClient.post('/ai/flow/run/retry', { run_id: runId }),
  triggerSave: (data: Record<string, any>) =>
    requestClient.post('/ai/flow/trigger/save', data),
  triggerDelete: (id: string) =>
    requestClient.post('/ai/flow/trigger/delete', { id }),
};
