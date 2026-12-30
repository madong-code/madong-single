import { requestClient } from '#/api/request';

export interface AiAgentRow {
  id?: string;
  code?: string;
  name?: string;
  avatar?: string;
  description?: string;
  system_prompt?: string;
  greeting?: string;
  suggestions?: string[];
  model_id?: string;
  tool_codes?: string[];
  kb_ids?: string[];
  params?: Record<string, any>;
  mode?: string;
  surface?: string;
  visibility?: string;
  sort?: number;
  status?: number;
  is_system?: number;
  [key: string]: unknown;
}

export interface AiAgentPreviewResult {
  status?: 'done' | 'failed' | 'pending' | string;
  content?: string;
  usage?: { completion_tokens?: number; prompt_tokens?: number; };
  error?: string;
  [key: string]: unknown;
}

/** 专家管理 */
export const AiAgentService = {
  list: (params?: Record<string, any>) =>
    requestClient.get('/ai/agent/list', { params }),
  get: (id: string) =>
    requestClient.get('/ai/agent/detail', { params: { id } }),
  create: (data: Record<string, any>) =>
    requestClient.post('/ai/agent/create', data),
  update: (id: string, data: Record<string, any>) =>
    requestClient.post('/ai/agent/update', { ...data, id }),
  remove: (id: string) =>
    requestClient.delete('/ai/agent/delete', { params: { id } }),
  toggle: (id: string, status?: number) =>
    requestClient.post(
      '/ai/agent/toggle',
      status === undefined ? { id } : { id, status },
    ),
  copy: (id: string) => requestClient.post('/ai/agent/copy', { id }),
  preview: (data: Record<string, any>) =>
    requestClient.post('/ai/agent/preview', data),
  previewResult: (streamId: string) =>
    requestClient.get('/ai/agent/preview/result', {
      params: { stream_id: streamId },
    }),
};
