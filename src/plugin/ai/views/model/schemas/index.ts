import type { CrudSchema } from '#/adapter/crud';
import type { ActionItem } from '#/components/crud/components/table-action';

import { $t } from '#/locales';

import {
  AiModelService,
  AiProviderService,
  fetchProviderSelectOptions,
} from '../../../api/model';

export const MODEL_SCENE_LABELS: Record<string, string> = {
  chat: $t('ai.agent.scene_frontend'),
  assistant: $t('ai.agent.scene_backend'),
  task_plan: $t('ai.agent.scene_task_plan'),
  task_exec: $t('ai.agent.scene_task_run'),
  flow_llm: $t('ai.model.for_flow_node'),
  title: $t('ai.agent.scene_title'),
  agent_preview: $t('ai.agent.expert_preview'),
  embed: $t('ai.model.embedding'),
};

export const STATUS_OPTIONS = [
  { label: $t('ai.common.enable'), value: 1 },
  { label: $t('ai.common.disable'), value: 0 },
];

export const YES_NO_OPTIONS = [
  { label: $t('ai.common.yes'), value: 1 },
  { label: $t('ai.common.no'), value: 0 },
];

export interface ProviderSchemaActions {
  refresh: () => void;
  test: (row: any) => void;
}

export interface ModelSchemaActions {
  refresh: () => void;
  test: (row: any) => void;
  toggle: (row: any) => void;
}

function buildProviderPayload(values: Record<string, any>) {
  const { api_key: apiKey, ...rest } = values;
  const payload: Record<string, any> = {
    ...rest,
    base_url: String(values.base_url || '').trim(),
    name: String(values.name || '').trim(),
    remark: String(values.remark || ''),
    sort: Number(values.sort || 0),
    status: Number(values.status ?? 1),
    timeout_seconds: Number(values.timeout_seconds || 120),
  };
  const key = String(apiKey || '').trim();
  if (key) payload.api_key = key;
  return payload;
}

export function useProviderSchema(actions: ProviderSchemaActions): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'test',
      label: $t('ai.common.test'),
      type: 'primary',
      link: true,
      icon: 'ant-design:experiment-outlined',
      sort: 1001,
      auth: 'ai:model:test',
      onClick: (_e: any, record: any) => actions.test(record),
    },
  ];

  return {
    rowKey: 'id',
    hasAdd: true,
    hasEdit: true,
    hasView: false,
    hasRemove: true,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    permissions: {
      add: 'ai:model:create',
      edit: 'ai:model:update',
      remove: 'ai:model:delete',
    },
    crudApi: {
      list: (params: Record<string, any>) => AiProviderService.list(params),
      add: (data: Record<string, any>) =>
        AiProviderService.create(buildProviderPayload(data)),
      edit: (data: Record<string, any>) =>
        AiProviderService.update(
          String(data.id),
          buildProviderPayload(data),
        ),
      remove: (id: number | string) =>
        AiProviderService.remove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      { field: 'name', title: $t('ai.common.name'), minWidth: 140 },
      { field: 'base_url', title: $t('ai.model.api_endpoint'), minWidth: 220 },
      { field: 'api_key_mask', title: 'API Key', width: 150 },
      { field: 'timeout_seconds', title: $t('ai.model.timeout_s'), width: 90 },
      { field: 'sort', title: $t('ai.common.sort'), width: 70 },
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
      schema: [{ component: 'Input', fieldName: 'keyword', label: $t('ai.common.name') }],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.model.endpoint'),
      width: '620px',
      wrapperClass: 'grid-cols-2',
      commonConfig: { labelWidth: 100 },
      schema: [
        {
          component: 'Input',
          fieldName: 'name',
          label: $t('ai.common.name'),
          rules: 'required',
          componentProps: { placeholder: 'DeepSeek' },
        },
        {
          component: 'Input',
          fieldName: 'base_url',
          label: $t('ai.model.api_endpoint'),
          rules: 'required',
          componentProps: { placeholder: 'https://api.deepseek.com/v1' },
          help: $t('ai.model.base_url_hint'),
          formItemClass: 'col-span-2',
        },
        {
          component: 'Password',
          fieldName: 'api_key',
          label: 'API Key',
          componentProps: { showPassword: true, placeholder: 'sk-...' },
          help: $t('ai.model.edit_keep_empty'),
          formItemClass: 'col-span-2',
        },
        {
          component: 'InputNumber',
          fieldName: 'timeout_seconds',
          label: $t('ai.model.timeout_seconds'),
          defaultValue: 120,
          componentProps: { min: 5, max: 300, controlsPosition: 'right' },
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
          componentProps: { options: STATUS_OPTIONS },
        },
        {
          component: 'Input',
          fieldName: 'remark',
          label: $t('ai.common.remark'),
          componentProps: { maxlength: 255 },
        },
      ],
    },
    tableActions: rowActions,
  };
}

/** 详情 → 表单值（能力对象拍平为 cap_* 字段） */
function transformModelForForm(row: any) {
  if (!row) return row;
  const caps =
    typeof row.capabilities === 'string'
      ? safeParse(row.capabilities)
      : row.capabilities || safeParse(row.capabilities_json);
  return {
    ...row,
    cap_embedding: Number(caps?.embedding ?? 0),
    cap_json: Number(caps?.json ?? 0),
    cap_reasoning: Number(caps?.reasoning ?? 0),
    cap_tools: Number(caps?.tools ?? 0),
    cap_vision: Number(caps?.vision ?? 0),
    id: String(row.id ?? ''),
    provider_id: String(row.provider_id ?? ''),
  };
}

/** 表单值 → 接口载荷 */
function buildModelPayload(values: Record<string, any>) {
  const {
    cap_embedding: capEmbedding,
    cap_json: capJson,
    cap_reasoning: capReasoning,
    cap_tools: capTools,
    cap_vision: capVision,
    ...rest
  } = values;
  return {
    ...rest,
    allow_web: Number(values.allow_web ?? 1),
    capabilities: {
      embedding: Number(capEmbedding ?? 0),
      json: Number(capJson ?? 0),
      reasoning: Number(capReasoning ?? 0),
      tools: Number(capTools ?? 0),
      vision: Number(capVision ?? 0),
    },
    context_window: Number(values.context_window || 32_000),
    is_default: Number(values.is_default ?? 0),
    max_output: Number(values.max_output || 4096),
    model_code: String(values.model_code || '').trim(),
    name: String(values.name || '').trim(),
    price_input: Number(values.price_input ?? 0),
    price_output: Number(values.price_output ?? 0),
    provider_id: String(values.provider_id || ''),
    remark: String(values.remark || ''),
    rpm_limit: Number(values.rpm_limit ?? 0),
    sort: Number(values.sort ?? 0),
    status: Number(values.status ?? 1),
    temperature: Number(values.temperature ?? 0.7),
    top_p: Number(values.top_p ?? 1),
  };
}

export function useModelSchema(actions: ModelSchemaActions): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'test',
      label: $t('ai.common.test'),
      type: 'primary',
      link: true,
      icon: 'ant-design:experiment-outlined',
      sort: 1001,
      auth: 'ai:model:test',
      onClick: (_e: any, record: any) => actions.test(record),
    },
    {
      key: 'toggle',
      label: $t('ai.common.enable_or_disable'),
      type: 'primary',
      link: true,
      icon: 'ant-design:poweroff-outlined',
      sort: 1002,
      auth: 'ai:model:update',
      dynamicProps: (record: any) => ({
        label: Number(record?.status) === 1 ? $t('ai.common.disable') : $t('ai.common.enable'),
      }),
      onClick: (_e: any, record: any) => actions.toggle(record),
    },
  ];

  const capField = (
    fieldName: string,
    label: string,
    defaultValue: number,
    help?: string,
  ) => ({
    component: 'RadioGroup' as const,
    fieldName,
    label,
    defaultValue,
    componentProps: { options: YES_NO_OPTIONS, isBtn: true },
    help,
  });

  return {
    rowKey: 'id',
    hasAdd: true,
    hasEdit: true,
    hasView: false,
    hasRemove: true,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    permissions: {
      add: 'ai:model:create',
      edit: 'ai:model:update',
      remove: 'ai:model:delete',
    },
    crudApi: {
      list: (params: Record<string, any>) => AiModelService.list(params),
      add: (data: Record<string, any>) =>
        AiModelService.create(buildModelPayload(data)),
      edit: (data: Record<string, any>) =>
        AiModelService.update(
          String(data.id),
          buildModelPayload(data),
        ),
      view: async (id: number | string) =>
        transformModelForForm(await AiModelService.get(String(id))),
      remove: (id: number | string) => AiModelService.remove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      {
        field: 'name',
        title: $t('ai.common.model'),
        minWidth: 180,
        slots: { default: 'name' },
      },
      { field: 'model_code', title: $t('ai.model.model_code'), minWidth: 150 },
      { field: 'provider_name', title: $t('ai.model.endpoint'), width: 120 },
      {
        field: 'capabilities',
        title: $t('ai.model.capabilities'),
        minWidth: 170,
        slots: { default: 'capabilities' },
      },
      {
        field: 'allow_web',
        title: $t('ai.model.frontend_available'),
        width: 90,
        slots: { default: 'allowWeb' },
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
          component: 'ApiSelect',
          fieldName: 'provider_id',
          label: $t('ai.model.endpoint'),
          componentProps: {
            api: fetchProviderSelectOptions,
            clearable: true,
            placeholder: $t('ai.model.all_endpoints'),
          },
        },
      ],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.common.model'),
      width: '760px',
      wrapperClass: 'grid-cols-1',
      commonConfig: { labelWidth: 110 },
      schema: [
        {
          component: 'ApiSelect',
          fieldName: 'provider_id',
          label: $t('ai.model.endpoint'),
          rules: 'required',
          componentProps: {
            api: fetchProviderSelectOptions,
            placeholder: $t('ai.model.select_endpoint'),
          },
        },
        {
          component: 'Input',
          fieldName: 'name',
          label: $t('ai.common.name'),
          rules: 'required',
          componentProps: { placeholder: 'DeepSeek-V4.1-Flash' },
        },
        {
          component: 'Input',
          fieldName: 'model_code',
          label: $t('ai.model.model_code'),
          rules: 'required',
          componentProps: { placeholder: 'deepseek-flash' },
        },
        {
          component: 'InputNumber',
          fieldName: 'context_window',
          label: $t('ai.model.context_window'),
          defaultValue: 32_000,
          componentProps: { min: 1024, step: 1024, controlsPosition: 'right' },
        },
        {
          component: 'InputNumber',
          fieldName: 'max_output',
          label: $t('ai.model.max_output'),
          defaultValue: 4096,
          componentProps: { min: 1, step: 512, controlsPosition: 'right' },
        },
        {
          component: 'InputNumber',
          fieldName: 'temperature',
          label: $t('ai.model.temperature'),
          defaultValue: 0.7,
          componentProps: { min: 0, max: 2, step: 0.1, controlsPosition: 'right' },
        },
        {
          component: 'InputNumber',
          fieldName: 'top_p',
          label: 'top_p',
          defaultValue: 1,
          componentProps: { min: 0, max: 1, step: 0.05, controlsPosition: 'right' },
        },
        {
          component: 'InputNumber',
          fieldName: 'rpm_limit',
          label: $t('ai.model.rpm_limit'),
          defaultValue: 0,
          componentProps: { min: 0, controlsPosition: 'right' },
          help: $t('ai.model.zero_unlimited'),
        },
        {
          component: 'InputNumber',
          fieldName: 'price_input',
          label: $t('ai.model.input_price'),
          defaultValue: 0,
          componentProps: { min: 0, step: 0.01, controlsPosition: 'right' },
        },
        {
          component: 'InputNumber',
          fieldName: 'price_output',
          label: $t('ai.model.output_price'),
          defaultValue: 0,
          componentProps: { min: 0, step: 0.01, controlsPosition: 'right' },
        },
        capField('cap_tools', $t('ai.usage.tool_calls'), 1),
        capField('cap_json', $t('ai.model.json_output'), 1),
        capField('cap_vision', $t('ai.model.vision'), 0),
        capField('cap_reasoning', $t('ai.model.deep_think'), 0),
        capField('cap_embedding', $t('ai.model.vectorize'), 0, $t('ai.model.embedding_only_hint')),
        {
          component: 'Select',
          fieldName: 'allow_web',
          label: $t('ai.model.allow_frontend'),
          defaultValue: 1,
          componentProps: { options: YES_NO_OPTIONS },
        },
        {
          component: 'Select',
          fieldName: 'is_default',
          label: $t('ai.model.set_default'),
          defaultValue: 0,
          componentProps: { options: YES_NO_OPTIONS },
        },
        {
          component: 'Select',
          fieldName: 'status',
          label: $t('ai.common.status'),
          defaultValue: 1,
          componentProps: { options: STATUS_OPTIONS },
        },
        {
          component: 'InputNumber',
          fieldName: 'sort',
          label: $t('ai.common.sort'),
          defaultValue: 0,
          componentProps: { min: 0, max: 9999, controlsPosition: 'right' },
        },
        {
          component: 'Input',
          fieldName: 'remark',
          label: $t('ai.common.remark'),
          componentProps: { maxlength: 255 },
        },
      ],
    },
    tableActions: rowActions,
  };
}

function safeParse(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw)) || {};
  } catch {
    return {};
  }
}
