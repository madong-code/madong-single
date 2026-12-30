import { requestClient } from '#/api/request';

export interface AiProviderRow {
  id: string;
  name: string;
  base_url: string;
  api_key_mask?: string;
  timeout_seconds?: number;
  sort?: number;
  status?: number;
  remark?: string;
  [key: string]: unknown;
}

export interface AiModelRow {
  id: string;
  provider_id: string;
  provider_name?: string;
  name: string;
  model_code: string;
  capabilities?: Record<string, number>;
  capabilities_json?: string;
  context_window?: number;
  max_output?: number;
  temperature?: number;
  top_p?: number;
  price_input?: number;
  price_output?: number;
  rpm_limit?: number;
  allow_web?: number;
  is_default?: number;
  status?: number;
  sort?: number;
  remark?: string;
  [key: string]: unknown;
}

export interface AiSceneItem {
  scene: string;
  model_id: string;
  [key: string]: unknown;
}

export interface AiTestResult {
  status?: 'done' | 'failed' | 'pending' | string;
  latency?: number;
  latency_ms?: number;
  reply?: string;
  error?: string;
  [key: string]: unknown;
}

/** 供应商接入点 */
export const AiProviderService = {
  list: (params?: Record<string, any>) =>
    requestClient.get('/ai/provider/list', { params }),
  get: (id: string) =>
    requestClient.get('/ai/provider/detail', { params: { id } }),
  create: (data: Record<string, any>) =>
    requestClient.post('/ai/provider/create', data),
  update: (id: string, data: Record<string, any>) =>
    requestClient.post('/ai/provider/update', { ...data, id }),
  remove: (id: string) =>
    requestClient.delete('/ai/provider/delete', { params: { id } }),
  test: (data: Record<string, any>) =>
    requestClient.post('/ai/provider/test', data),
  testResult: (requestId: string) =>
    requestClient.get('/ai/model/test-result', {
      params: { request_id: requestId },
    }),
};

/** 模型 */
export const AiModelService = {
  list: (params?: Record<string, any>) =>
    requestClient.get('/ai/model/list', { params }),
  get: (id: string) =>
    requestClient.get('/ai/model/detail', { params: { id } }),
  create: (data: Record<string, any>) =>
    requestClient.post('/ai/model/create', data),
  update: (id: string, data: Record<string, any>) =>
    requestClient.post('/ai/model/update', { ...data, id }),
  remove: (id: string) =>
    requestClient.post('/ai/model/delete', { id }),
  toggle: (id: string, action: string) =>
    requestClient.post('/ai/model/toggle', { id, action }),
  test: (data: Record<string, any>) =>
    requestClient.post('/ai/model/test', data),
  testResult: (requestId: string) =>
    requestClient.get('/ai/model/test-result', {
      params: { request_id: requestId },
    }),
  scenes: () => requestClient.get('/ai/model/scenes'),
  sceneSave: (items: Array<{ model_id: string; scene: string; }>) =>
    requestClient.post('/ai/model/scene/save', { items }),
};

/** 场景默认模型绑定 */
export const AiSceneService = {
  list: (): Promise<{ items: AiSceneItem[] }> =>
    requestClient.get('/ai/model/scenes') as any,
  save: (items: Array<{ model_id: string; scene: string; }>) =>
    AiModelService.sceneSave(items),
};

/** 接入点下拉选项 */
export async function fetchProviderSelectOptions() {
  const res: any = await AiProviderService.list({ page: 1, limit: 100 });
  return (res?.items || []).map((p: any) => ({
    label: String(p.name ?? p.id),
    value: String(p.id),
  }));
}

/** 模型下拉选项（默认排除 embedding 模型） */
export async function fetchModelSelectOptions() {
  const res: any = await AiModelService.list({ page: 1, limit: 100 });
  return (res?.items || [])
    .filter((m: any) => Number(m?.capabilities?.embedding ?? 0) !== 1)
    .map((m: any) => ({
      label: `${m.name} (${m.model_code})`,
      value: String(m.id),
    }));
}

/** Embedding 模型下拉选项 */
export async function fetchEmbeddingModelSelectOptions() {
  const res: any = await AiModelService.list({ page: 1, limit: 100 });
  return (res?.items || [])
    .filter((m: any) => Number(m?.capabilities?.embedding ?? 0) === 1)
    .map((m: any) => ({
      label: `${m.name} (${m.model_code})`,
      value: String(m.id),
    }));
}
