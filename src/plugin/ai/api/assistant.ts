import { requestClient } from '#/api/request';
import { useAccessStore } from '#/core/stores';

/** 为 iframe / window.open / a.download 等浏览器直开地址注入 Token（后端 CurrentUser 支持 ?token=Bearer ...） */
export function withAdminAuthToken(url: string): string {
  if (!url || !url.startsWith('/adminapi/')) return url;
  const token = useAccessStore().accessToken;
  if (!token) return url;
  const bearer = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  const [pathAndQuery = '', hash = ''] = url.split('#', 2);
  const sep = pathAndQuery.includes('?') ? '&' : '?';
  return `${pathAndQuery}${sep}token=${encodeURIComponent(bearer)}${hash ? `#${hash}` : ''}`;
}

export interface AiAssistantCommand {
  code: string;
  name: string;
  description: string;
}

export interface AiAssistantTool {
  code: string;
  name: string;
  description: string;
  source: 'builtin' | 'mcp' | 'plugin' | string;
  plugin?: string;
  risk_level?: number;
  requires_confirm?: number;
}

export interface AiAssistantDomainSuggestion {
  key: string;
  label: string;
  prompt: string;
}

export interface AiAssistantDomain {
  key: string;
  label: string;
  description?: string;
  suggestions?: AiAssistantDomainSuggestion[];
}

export interface AiChatAttachment {
  id: string;
  name: string;
  ext?: string;
  size?: number;
  parse_status?: string;
  mime?: string;
  [key: string]: unknown;
}

export interface AiAssistantBootstrap {
  agents: Array<{
    avatar?: string;
    code: string;
    description?: string;
    greeting?: string;
    id: string;
    name: string;
    suggestions?: string[];
  }>;
  models: Array<{
    capabilities?: Record<string, number>;
    id: string;
    model_code?: string;
    name: string;
  }>;
  commands: AiAssistantCommand[];
  tools?: AiAssistantTool[];
  domains?: AiAssistantDomain[];
  default_domain?: string;
  welcome_text?: string;
  disclaimer?: string;
  float_enabled?: boolean;
  ws_url?: string;
  default_agent_id?: string;
  model_available?: boolean;
  [key: string]: unknown;
}

export interface AiProject {
  category?: string;
  created_at?: number;
  conversation_count?: number;
  description?: string;
  file_count?: number;
  id: string;
  last_active_at?: number;
  name: string;
  space_id?: string;
}

/** 后台 AI助手 */
export const AiAssistantService = {
  bootstrap: (): Promise<AiAssistantBootstrap> =>
    requestClient.get('/ai/assistant/bootstrap') as any,
  conversations: (params?: Record<string, any>) =>
    requestClient.get('/ai/chat/conversations', { params }),
  messages: (params: Record<string, any>) =>
    requestClient.get('/ai/chat/messages', { params }),
  send: (data: Record<string, any>) =>
    requestClient.post('/ai/chat/send', data),
  stop: (data: Record<string, any>) =>
    requestClient.post('/ai/chat/stop', data),
  rename: (data: Record<string, any>) =>
    requestClient.post('/ai/chat/rename', data),
  pin: (data: Record<string, any>) =>
    requestClient.post('/ai/chat/pin', data),
  remove: (id: string) =>
    requestClient.delete(`/ai/chat/conversation/${id}`),
  batchRemove: (ids: string[]) =>
    requestClient.post('/ai/chat/conversations/batch-delete', { ids }),
  decide: (data: Record<string, any>) =>
    requestClient.post('/ai/action/decide', data),
  continueChat: (data: Record<string, any>) =>
    requestClient.post('/ai/chat/continue', data),
  uploadAttachment: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return requestClient.post('/ai/chat/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  files: (params?: Record<string, any>) =>
    requestClient.get('/ai/file/list', { params }),
  filePreview: (id: string) =>
    requestClient.get('/ai/file/preview', { params: { id } }),
  fileUpdate: (id: string, content: string) =>
    requestClient.post('/ai/file/update', { id, content }),
  fileDownloadUrl: (id: string, inline = false) =>
    withAdminAuthToken(`/adminapi/ai/file/download/${id}${inline ? '?inline=1' : ''}`),
  fileVersions: (id: string) =>
    requestClient.get('/ai/file/versions', { params: { id } }),
  fileVersionPreview: (id: string, versionId: string) =>
    requestClient.get('/ai/file/version/preview', { params: { id, version_id: versionId } }),
  fileVersionRollback: (id: string, versionId: string) =>
    requestClient.post('/ai/file/version/rollback', { id, version_id: versionId }),
  projects: (params?: Record<string, any>) =>
    requestClient.get('/ai/project/list', { params }),
  projectCreate: (data: Record<string, any>) =>
    requestClient.post('/ai/project/create', data),
  projectUpdate: (data: Record<string, any>) =>
    requestClient.post('/ai/project/update', data),
  projectDelete: (id: string) =>
    requestClient.post('/ai/project/delete', { id }),
  projectDownloadUrl: (id: string) =>
    withAdminAuthToken(`/adminapi/ai/project/download/${id}`),
  ticket: () => requestClient.post('/ai/ws/ticket'),
  tasks: (params?: Record<string, any>) =>
    requestClient.get('/ai/task/list', { params }),
  taskDetail: (id: string) =>
    requestClient.get('/ai/task/detail', { params: { id } }),
  taskCreate: (data: Record<string, any>) =>
    requestClient.post('/ai/task/create', data),
  taskCancel: (id: string) =>
    requestClient.post('/ai/task/cancel', { id }),
  taskDelete: (id: string) =>
    requestClient.post('/ai/task/delete', { id }),
};
