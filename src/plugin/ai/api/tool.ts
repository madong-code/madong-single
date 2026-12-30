import { requestClient } from '#/api/request';

export interface AiToolRow {
  code: string;
  name: string;
  kind: string;
  source: string;
  description: string;
  risk_level: number;
  permission_code?: string;
  requires_confirm?: number;
  surfaces?: string[];
  status?: number;
  remark?: string;
  schema?: Record<string, any>;
  [key: string]: unknown;
}

export interface AiToolTestResult {
  status?: 'done' | 'failed' | 'pending' | string;
  output?: any;
  duration_ms?: number;
  error?: string;
  [key: string]: unknown;
}

/** 工具与命令 */
export const AiToolService = {
  list: (params?: Record<string, any>) =>
    requestClient.get('/ai/tool/list', { params }),
  update: (data: Record<string, any>) =>
    requestClient.post('/ai/tool/update', data),
  test: (data: Record<string, any>) =>
    requestClient.post('/ai/tool/test', data),
  testResult: (requestId: string) =>
    requestClient.get('/ai/tool/test-result', {
      params: { request_id: requestId },
    }),
  commands: () => requestClient.get('/ai/tool/commands'),
  executeCommand: (data: Record<string, any>) =>
    requestClient.post('/ai/command/execute', data),
};

/** 可用工具下拉选项 */
export async function fetchToolSelectOptions() {
  const res: any = await AiToolService.list({ page: 1, limit: 200 });
  return (res?.items || []).map((t: any) => ({
    label: `${t.name || t.code} (${t.code})`,
    value: String(t.code),
  }));
}
