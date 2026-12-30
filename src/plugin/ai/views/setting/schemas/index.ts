import type { AiSettingMeta } from '../../../api/setting';

import { $t } from '#/locales';

export type SettingFieldType =
  | 'avatar'
  | 'input'
  | 'number'
  | 'password'
  | 'select'
  | 'switch'
  | 'textarea';

export interface SettingFieldDef {
  label: string;
  type: SettingFieldType;
  options?: Array<{ label: string; value: string }>;
  help?: string;
  placeholder?: string;
}

export const SETTING_GROUP_ORDER = [
  'general',
  'task',
  'storage',
  'knowledge',
  'vector',
  'search',
  'sandbox',
  'card',
  'client',
  'realtime',
];

export const SETTING_GROUP_TITLES: Record<string, string> = {
  general: $t('ai.setting.basic'),
  task: $t('ai.setting.task_upload'),
  storage: $t('ai.setting.storage'),
  knowledge: $t('ai.common.knowledge_base'),
  vector: $t('ai.setting.vector'),
  search: $t('ai.setting.web_search'),
  sandbox: $t('ai.setting.sandbox'),
  card: $t('ai.setting.task_card'),
  client: $t('ai.setting.client'),
  realtime: $t('ai.setting.realtime'),
};

const SWITCH_KEYS = new Set([
  'admin_float_enabled',
  'guest_enabled',
  'sandbox_enabled',
  'sandbox_in_flow',
  'sandbox_in_task',
  'sandbox_network',
]);

const NUMBER_KEYS = new Set([
  'default_agent_id',
  'default_model_id',
  'log_retention_days',
  'vector_score_min',
]);

export const SETTING_FIELDS: Record<string, SettingFieldDef> = {
  workbench_name: {
    label: $t('ai.setting.workspace_name'),
    type: 'input',
    placeholder: $t('ai.setting.workspace_name_hint'),
    help: $t('ai.setting.workspace_name_desc'),
  },
  workbench_logo: {
    label: $t('ai.setting.workspace_logo'),
    type: 'avatar',
    help: $t('ai.setting.workspace_logo_desc'),
  },
  workbench_subtitle: {
    label: $t('ai.setting.workspace_subtitle'),
    type: 'input',
    placeholder: $t('ai.common.ai_workspace'),
    help: $t('ai.setting.workspace_subtitle_desc'),
  },
  workbench_favicon: {
    label: $t('ai.setting.workspace_favicon'),
    type: 'avatar',
    help: $t('ai.setting.workspace_favicon_desc'),
  },

  guest_enabled: {
    label: $t('ai.setting.allow_guest'),
    type: 'switch',
    help: $t('ai.setting.allow_guest_desc'),
  },
  admin_float_enabled: {
    label: $t('ai.setting.header_entry'),
    type: 'switch',
    help: $t('ai.setting.header_entry_desc'),
  },
  default_agent_id: { label: $t('ai.setting.default_expert_id'), type: 'number', help: $t('ai.setting.zero_default_expert') },
  default_model_id: { label: $t('ai.setting.default_model_id'), type: 'number', help: $t('ai.setting.zero_default_model') },
  welcome_text: { label: $t('ai.setting.welcome'), type: 'input' },
  disclaimer: { label: $t('ai.setting.disclaimer'), type: 'input' },
  rate_limit_per_hour: { label: $t('ai.setting.hourly_limit'), type: 'number', help: $t('ai.model.zero_unlimited') },
  conversation_context: { label: $t('ai.setting.context_count'), type: 'number' },
  ws_public_url: {
    label: $t('ai.setting.ws_public_url'),
    type: 'input',
    placeholder: 'wss://example.com/ws/ai',
    help: $t('ai.setting.ws_public_hint'),
  },

  task_max_steps: { label: $t('ai.setting.max_steps'), type: 'number' },
  task_max_concurrent: { label: $t('ai.setting.user_concurrent_tasks'), type: 'number' },
  task_timeout_s: { label: $t('ai.setting.task_timeout'), type: 'number' },
  upload_max_mb: { label: $t('ai.setting.upload_max_mb'), type: 'number' },
  upload_ext_allow: {
    label: $t('ai.setting.allowed_exts'),
    type: 'input',
    help: $t('ai.setting.allowed_exts_hint'),
  },

  upload_video_max_mb: {
    label: $t('ai.setting.video_max_mb'),
    type: 'number',
    help: $t('ai.setting.video_max_hint'),
  },
  file_retention_days_guest: {
    label: $t('ai.setting.guest_retention'),
    type: 'number',
    help: $t('ai.setting.guest_retention_hint'),
  },
  file_retention_days_member: {
    label: $t('ai.setting.artifact_retention'),
    type: 'number',
    help: $t('ai.setting.artifact_retention_hint'),
  },
  artifact_version_retention_days: {
    label: $t('ai.setting.version_retention'),
    type: 'number',
    help: $t('ai.setting.version_retention_hint'),
  },

  kb_max_per_user: { label: $t('ai.setting.kb_per_user'), type: 'number' },
  kb_max_docs: { label: $t('ai.setting.docs_per_kb'), type: 'number' },
  kb_max_mb: { label: $t('ai.setting.kb_total_mb'), type: 'number' },
  kb_top_k: { label: $t('ai.setting.recall_count'), type: 'number' },

  vector_driver: {
    label: $t('ai.setting.vector_driver'),
    type: 'select',
    options: [
      { label: $t('ai.setting.vector_none'), value: 'none' },
      { label: 'Chroma', value: 'chroma' },
      { label: 'Pinecone', value: 'pinecone' },
    ],
  },
  vector_base_url: { label: $t('ai.setting.vector_url'), type: 'input', placeholder: 'http://127.0.0.1:8000' },
  vector_api_key: { label: $t('ai.setting.vector_key'), type: 'password' },
  vector_index: { label: $t('ai.setting.vector_collection'), type: 'input' },
  vector_top_k: { label: $t('ai.setting.vector_recall'), type: 'number' },
  vector_score_min: { label: $t('ai.setting.min_similarity'), type: 'number', help: $t('ai.setting.min_similarity_hint') },

  search_provider: {
    label: $t('ai.setting.search_channel'),
    type: 'select',
    options: [{ label: $t('ai.setting.bocha'), value: 'bocha' }],
  },
  search_base_url: { label: $t('ai.setting.search_url'), type: 'input' },
  search_api_key: { label: $t('ai.setting.search_key'), type: 'password' },

  sandbox_enabled: { label: $t('ai.setting.sandbox_enable'), type: 'switch' },
  sandbox_python_image: { label: $t('ai.setting.python_image'), type: 'input', placeholder: 'python:3.11-alpine' },
  sandbox_timeout_s: { label: $t('ai.setting.exec_timeout'), type: 'number' },
  sandbox_memory_mb: { label: $t('ai.setting.memory_limit'), type: 'number' },
  sandbox_cpus: { label: $t('ai.setting.cpu_cores'), type: 'number' },
  sandbox_pids_limit: { label: $t('ai.setting.pids_limit'), type: 'number' },
  sandbox_network: {
    label: $t('ai.setting.allow_network'),
    type: 'switch',
    help: $t('ai.setting.network_locked'),
  },
  sandbox_in_task: { label: $t('ai.setting.sandbox_in_task'), type: 'switch' },
  sandbox_in_flow: { label: $t('ai.setting.sandbox_in_flow'), type: 'switch' },
  sandbox_max_output_kb: { label: $t('ai.setting.output_limit_kb'), type: 'number' },

  card_max_per_user: { label: $t('ai.setting.cards_per_user'), type: 'number' },

  client_min_version: { label: $t('ai.setting.client_min_version'), type: 'input' },
  client_downloads: {
    label: $t('ai.setting.client_download'),
    type: 'textarea',
    help: $t('ai.setting.client_download_hint'),
  },

  log_retention_days: { label: $t('ai.setting.log_retention'), type: 'number' },
};

export function resolveSettingField(
  meta: AiSettingMeta,
): SettingFieldDef {
  if (SETTING_FIELDS[meta.key]) {
    return SETTING_FIELDS[meta.key]!;
  }
  if (meta.secret) {
    return { label: meta.key, type: 'password' };
  }
  if (meta.range || NUMBER_KEYS.has(meta.key)) {
    return { label: meta.key, type: 'number' };
  }
  if (SWITCH_KEYS.has(meta.key)) {
    return { label: meta.key, type: 'switch' };
  }
  return { label: meta.key, type: 'input' };
}

export function isNumericSetting(meta: AiSettingMeta): boolean {
  if (meta.secret) return false;
  if (meta.range) return true;
  return NUMBER_KEYS.has(meta.key);
}

export function isSwitchSetting(meta: AiSettingMeta): boolean {
  return SWITCH_KEYS.has(meta.key) || resolveSettingField(meta).type === 'switch';
}
