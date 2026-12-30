import { requestClient } from '#/api/request';

export interface AiUsageSummary {
  requests?: number;
  success?: number;
  failed?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  avg_latency_ms?: number;
  est_cost?: number;
  [key: string]: unknown;
}

export interface AiUsageTrendItem {
  key: string;
  requests: number;
  tokens: number;
  failed: number;
  [key: string]: unknown;
}

export interface AiUsageLogRow {
  id: string;
  channel: string;
  scene: string;
  user_type?: string;
  user_id?: number | string;
  model_code?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  latency_ms?: number;
  status?: string;
  error_msg?: string;
  created_at?: number | string;
  [key: string]: unknown;
}

export interface AiHealthResult {
  processes?: Record<string, { alive: boolean; heartbeat_at: null | number }>;
  queues?: Record<string, null | number>;
  today_calls?: number;
  llm?: { available?: boolean; library?: string; version?: string; };
  vector?: { available?: boolean; driver?: string; };
  sandbox?: { available?: boolean; enabled?: boolean; runtime?: string; };
  [key: string]: unknown;
}

export interface AiAuditLogRow {
  id: string;
  actor_name?: string;
  action?: string;
  target_type?: string;
  target_id?: string;
  result_status?: string;
  error_code?: string;
  duration_ms?: number;
  channel?: string;
  ip?: string;
  created_at?: number | string;
  user_type?: string;
  user_id?: number | string;
  tenant_id?: number | string;
  request_id?: string;
  params_json?: string;
  user_agent?: string;
  [key: string]: unknown;
}

/** 用量与健康 */
export const AiUsageService = {
  summary: (params?: Record<string, any>) =>
    requestClient.get('/ai/usage/summary', { params }),
  trend: (params?: Record<string, any>) =>
    requestClient.get('/ai/usage/trend', { params }),
  log: (params?: Record<string, any>) =>
    requestClient.get('/ai/usage/log', { params }),
  health: () => requestClient.get('/ai/usage/health'),
};

/** 操作审计 */
export const AiAuditService = {
  log: (params?: Record<string, any>) =>
    requestClient.get('/ai/audit/log', { params }),
  detail: (id: number | string) =>
    requestClient.get('/ai/audit/detail', { params: { id: String(id) } }),
  batchRemove: ({ ids }: { ids: Array<number | string> }) =>
    requestClient.post('/ai/audit/batch-delete', { ids }),
  purge: (days: number) =>
    requestClient.post('/ai/audit/purge', { days }),
  actionOptions: () => requestClient.get('/ai/audit/action-options'),
};
