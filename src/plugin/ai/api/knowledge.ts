import { requestClient } from '#/api/request';

export interface AiKnowledgeBaseRow {
  id?: string;
  name?: string;
  description?: string;
  scope?: string;
  owner_type?: string;
  owner_id?: string;
  chunk_size?: number;
  chunk_overlap?: number;
  doc_count?: number;
  chunk_count?: number;
  total_chars?: number;
  status?: number;
  vector_collection?: string;
  created_at?: number | string;
  [key: string]: unknown;
}

export interface AiKnowledgeDocRow {
  id?: string;
  kb_id?: string;
  title?: string;
  source_type?: string;
  file_id?: string;
  file_name?: string;
  source_url?: string;
  parse_status?: string;
  vector_status?: string;
  chunk_count?: number;
  char_count?: number;
  error_msg?: string;
  created_at?: number | string;
  [key: string]: unknown;
}

export interface AiKnowledgeChunkRow {
  id?: string;
  kb_id?: string;
  doc_id?: string;
  seq?: number;
  content?: string;
  char_len?: number;
  vector_status?: string;
  [key: string]: unknown;
}

export interface AiKnowledgeSearchItem {
  chunk_id: string;
  doc_id: string;
  doc_title: string;
  kb_id: string;
  seq: number;
  content: string;
  score: number;
  [key: string]: unknown;
}

/** 知识库 */
export const AiKnowledgeService = {
  baseList: (params?: Record<string, any>) =>
    requestClient.get('/ai/knowledge/base/list', { params }),
  baseSave: (data: Record<string, any>) =>
    requestClient.post('/ai/knowledge/base/save', data),
  baseRemove: (id: string) =>
    requestClient.delete('/ai/knowledge/base/delete', { params: { id } }),
  docList: (params?: Record<string, any>) =>
    requestClient.get('/ai/knowledge/doc/list', { params }),
  docCreate: (data: Record<string, any>) =>
    requestClient.post('/ai/knowledge/doc/create', data),
  docUpload: (formData: FormData) =>
    requestClient.post('/ai/knowledge/doc/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  docChunks: (params?: Record<string, any>) =>
    requestClient.get('/ai/knowledge/doc/chunks', { params }),
  docRemove: (id: string) =>
    requestClient.delete('/ai/knowledge/doc/delete', { params: { id } }),
  docReparse: (docId: string) =>
    requestClient.post('/ai/knowledge/doc/reparse', { doc_id: docId }),
  search: (data: Record<string, any>) =>
    requestClient.post('/ai/knowledge/search', data),
};

/** 知识库下拉选项 */
export async function fetchKnowledgeBaseSelectOptions() {
  const res: any = await AiKnowledgeService.baseList({
    page: 1,
    limit: 100,
  });
  return (res?.items || []).map((k: any) => ({
    label: String(k.name ?? k.id),
    value: String(k.id),
  }));
}
