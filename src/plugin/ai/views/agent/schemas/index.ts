import type { CrudSchema } from '#/adapter/crud';
import type { ActionItem } from '#/components/crud/components/table-action';

import { ElMessage } from 'element-plus';

import { $t } from '#/locales';

import { AiAgentService } from '../../../api/agent';
import { fetchKnowledgeBaseSelectOptions } from '../../../api/knowledge';
import { fetchModelSelectOptions } from '../../../api/model';
import { fetchToolSelectOptions } from '../../../api/tool';

export const AGENT_MODE_OPTIONS = [
  { label: $t('ai.assistant.chat'), value: 'chat' },
  { label: $t('ai.common.tasks'), value: 'task' },
  { label: $t('ai.assistant.chat_task'), value: 'both' },
];

export const AGENT_SURFACE_OPTIONS = [
  { label: $t('ai.agent.both_surfaces'), value: 'both' },
  { label: $t('ai.common.frontend'), value: 'web' },
  { label: $t('ai.common.backend'), value: 'admin' },
];

export const AGENT_VISIBILITY_OPTIONS = [
  { label: $t('ai.common.public'), value: 'public' },
  { label: $t('ai.agent.login_visible'), value: 'login' },
  { label: $t('ai.agent.backend_only'), value: 'admin' },
];

const ENABLE_OPTIONS = [
  { label: $t('ai.common.enable'), value: 1 },
  { label: $t('ai.common.disable'), value: 0 },
];

export interface AgentSchemaActions {
  refresh: () => void;
  toggle: (row: any) => void;
  copy: (row: any) => void;
}

async function fetchAgentModelOptions() {
  const options = await fetchModelSelectOptions();
  return [{ label: $t('ai.designer.global_scene_model'), value: '0' }, ...options];
}

/** 详情 → 表单值（suggestions 数组转多行文本，雪花 ID 保持字符串） */
function transformAgentForForm(row: any) {
  if (!row) return row;
  return {
    ...row,
    id: String(row.id ?? ''),
    kb_ids: Array.isArray(row.kb_ids) ? row.kb_ids.map(String) : [],
    model_id: String(row.model_id ?? '0') || '0',
    suggestions_text: Array.isArray(row.suggestions)
      ? row.suggestions.join('\n')
      : '',
    tool_codes: Array.isArray(row.tool_codes) ? row.tool_codes.map(String) : [],
  };
}

/** 表单值 → 接口载荷 */
function buildAgentPayload(values: Record<string, any>) {
  const {
    code: rawCode,
    suggestions_text: suggestionsText,
    ...rest
  } = values;
  const suggestions = String(suggestionsText || '')
    .split('\n')
    .map((item: string) => item.trim())
    .filter(Boolean);
  const payload: Record<string, any> = {
    ...rest,
    kb_ids: Array.isArray(values.kb_ids)
      ? values.kb_ids.map(String)
      : [],
    model_id: String(values.model_id || '0'),
    sort: Number(values.sort || 0),
    status: Number(values.status ?? 1),
    suggestions,
    tool_codes: Array.isArray(values.tool_codes) ? values.tool_codes : [],
  };
  const code = String(rawCode || '').trim();
  if (code) payload.code = code;
  return payload;
}

export function useAgentSchema(actions: AgentSchemaActions): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'toggle',
      label: $t('ai.common.enable_or_disable'),
      type: 'primary',
      link: true,
      icon: 'ant-design:poweroff-outlined',
      sort: 1001,
      auth: 'ai:agent:update',
      dynamicProps: (record: any) => ({
        label: Number(record?.status) === 1 ? $t('ai.common.disable') : $t('ai.common.enable'),
      }),
      onClick: (_e: any, record: any) => actions.toggle(record),
    },
    {
      key: 'copy',
      label: $t('ai.common.copy'),
      type: 'primary',
      link: true,
      icon: 'ant-design:copy-outlined',
      sort: 1002,
      auth: 'ai:agent:create',
      onClick: (_e: any, record: any) => actions.copy(record),
    },
    {
      key: 'remove',
      label: $t('ai.common.delete'),
      type: 'danger',
      link: true,
      icon: 'ant-design:delete-outlined',
      sort: 1003,
      auth: 'ai:agent:delete',
      ifShow: (_a: ActionItem, record: any) => Number(record?.is_system) !== 1,
      popConfirm: {
        title: $t('ai.agent.delete_expert'),
        content: $t('ai.agent.delete_confirm'),
        confirm: async (_e: any, record?: any) => {
          if (!record?.id) return;
          try {
            await AiAgentService.remove(String(record.id));
            ElMessage.success($t('ai.common.deleted'));
            actions.refresh();
          } catch (error: any) {
            ElMessage.error(error?.message || $t('ai.common.delete_failed'));
          }
        },
      },
    },
  ];

  return {
    rowKey: 'id',
    hasAdd: true,
    hasEdit: true,
    hasView: false,
    hasRemove: false,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    permissions: {
      add: 'ai:agent:create',
      edit: 'ai:agent:update',
    },
    crudApi: {
      list: (params: Record<string, any>) => AiAgentService.list(params),
      add: (data: Record<string, any>) =>
        AiAgentService.create(buildAgentPayload(data)),
      edit: (data: Record<string, any>) =>
        AiAgentService.update(String(data.id), buildAgentPayload(data)),
      view: async (id: number | string) =>
        transformAgentForForm(await AiAgentService.get(String(id))),
      remove: (id: number | string) => AiAgentService.remove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      {
        field: 'name',
        title: $t('ai.common.expert'),
        minWidth: 220,
        slots: { default: 'name' },
      },
      { field: 'code', title: $t('ai.common.code'), width: 140 },
      {
        field: 'surface',
        title: $t('ai.tool.surfaces'),
        width: 90,
        slots: { default: 'surface' },
      },
      {
        field: 'visibility',
        title: $t('ai.agent.visibility'),
        width: 100,
        slots: { default: 'visibility' },
      },
      {
        field: 'mode',
        title: $t('ai.common.mode'),
        width: 100,
        slots: { default: 'mode' },
      },
      {
        field: 'status',
        title: $t('ai.common.status'),
        width: 80,
        slots: { default: 'status' },
      },
    ],
    searchForm: {
      enabled: true,
      collapsed: false,
      schema: [
        { component: 'Input', fieldName: 'keyword', label: $t('ai.common.keyword') },
        {
          component: 'Select',
          fieldName: 'surface',
          label: $t('ai.tool.surfaces'),
          componentProps: {
            options: AGENT_SURFACE_OPTIONS,
            clearable: true,
          },
        },
      ],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.common.expert'),
      width: '720px',
      wrapperClass: 'grid-cols-1',
      commonConfig: { labelWidth: 110 },
      schema: [
        {
          component: 'Input',
          fieldName: 'name',
          label: $t('ai.common.name'),
          rules: 'required',
          componentProps: { maxlength: 64 },
          help: $t('ai.agent.name_hint'),
        },
        {
          component: 'Input',
          fieldName: 'code',
          label: $t('ai.common.code'),
          componentProps: {
            placeholder: $t('ai.agent.code_hint'),
            maxlength: 64,
          },
          help: $t('ai.agent.code_auto_hint'),
        },
        {
          component: 'Input',
          fieldName: 'description',
          label: $t('ai.agent.brief'),
          componentProps: { maxlength: 255, placeholder: $t('ai.agent.brief_hint') },
        },
        {
          component: 'Textarea',
          fieldName: 'system_prompt',
          label: $t('ai.agent.system_prompt'),
          rules: 'required',
          componentProps: {
            rows: 6,
            placeholder: $t('ai.agent.system_prompt_hint'),
          },
        },
        {
          component: 'Input',
          fieldName: 'greeting',
          label: $t('ai.agent.greeting'),
          componentProps: { maxlength: 255 },
        },
        {
          component: 'Textarea',
          fieldName: 'suggestions_text',
          label: $t('ai.agent.suggestions'),
          componentProps: { rows: 2, placeholder: $t('ai.agent.one_per_line') },
          help: $t('ai.agent.suggestions_hint'),
        },
        {
          component: 'ApiSelect',
          fieldName: 'model_id',
          label: $t('ai.agent.bound_model'),
          defaultValue: '0',
          componentProps: {
            api: fetchAgentModelOptions,
            placeholder: $t('ai.designer.global_scene_model'),
          },
        },
        {
          component: 'ApiSelect',
          fieldName: 'tool_codes',
          label: $t('ai.agent.allowed_tools'),
          defaultValue: [],
          componentProps: {
            api: fetchToolSelectOptions,
            multiple: true,
            filterable: true,
            placeholder: $t('ai.agent.tools_default'),
          },
        },
        {
          component: 'ApiSelect',
          fieldName: 'kb_ids',
          label: $t('ai.agent.knowledge'),
          defaultValue: [],
          componentProps: {
            api: fetchKnowledgeBaseSelectOptions,
            multiple: true,
            filterable: true,
            placeholder: $t('ai.agent.optional'),
          },
        },
        {
          component: 'Select',
          fieldName: 'mode',
          label: $t('ai.common.mode'),
          defaultValue: 'chat',
          componentProps: { options: AGENT_MODE_OPTIONS },
        },
        {
          component: 'Select',
          fieldName: 'surface',
          label: $t('ai.tool.surfaces'),
          defaultValue: 'both',
          componentProps: { options: AGENT_SURFACE_OPTIONS },
        },
        {
          component: 'Select',
          fieldName: 'visibility',
          label: $t('ai.agent.visibility'),
          defaultValue: 'public',
          componentProps: { options: AGENT_VISIBILITY_OPTIONS },
        },
        {
          component: 'InputNumber',
          fieldName: 'sort',
          label: $t('ai.common.sort'),
          defaultValue: 0,
          componentProps: { min: 0, max: 9999, controlsPosition: 'right' },
        },
        {
          component: 'Select',
          fieldName: 'status',
          label: $t('ai.common.status'),
          defaultValue: 1,
          componentProps: { options: ENABLE_OPTIONS },
        },
      ],
    },
    tableActions: rowActions,
  };
}
