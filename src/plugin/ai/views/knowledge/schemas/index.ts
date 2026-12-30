import type { Ref } from 'vue';

import type { CrudSchema } from '#/adapter/crud';
import type { ActionItem } from '#/components/crud/components/table-action';

import { $t } from '#/locales';

import {
  AiKnowledgeService,
  fetchKnowledgeBaseSelectOptions,
} from '../../../api/knowledge';

export const KB_SCOPE_OPTIONS = [
  { label: $t('ai.knowledge.personal'), value: 'personal' },
  { label: $t('ai.knowledge.public'), value: 'public' },
];

export const KB_STATUS_OPTIONS = [
  { label: $t('ai.common.enable'), value: 1 },
  { label: $t('ai.common.disable'), value: 0 },
];

export const DOC_SOURCE_OPTIONS = [
  { label: $t('ai.knowledge.src_text'), value: 'text' },
  { label: $t('ai.knowledge.src_link'), value: 'url' },
];

export interface KnowledgeBaseSchemaActions {
  refresh: () => void;
  reloadBases: () => void;
  openDocs: (row: any) => void;
}

export interface KnowledgeDocSchemaContext {
  currentKbId: Ref<string>;
}

export interface KnowledgeDocSchemaActions {
  refresh: () => void;
  openAdd: () => void;
  pickUpload: () => void;
  openChunks: (row: any) => void;
  reparse: (row: any) => void;
  remove: (row: any) => void;
}

/** 文档表单值 → 接口载荷 */
function buildDocPayload(values: Record<string, any>) {
  const sourceType = values.source_type === 'url' ? 'url' : 'text';
  const payload: Record<string, any> = {
    kb_id: String(values.kb_id || ''),
    source_type: sourceType,
    title: String(values.title || '').trim(),
  };
  if (sourceType === 'text') {
    payload.content = String(values.content || '');
  } else {
    payload.source_url = String(values.source_url || '').trim();
  }
  return payload;
}

export function useKnowledgeBaseSchema(
  actions: KnowledgeBaseSchemaActions,
): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'docs',
      label: $t('ai.common.document'),
      type: 'primary',
      link: true,
      icon: 'ant-design:file-text-outlined',
      sort: 1001,
      auth: 'ai:knowledge:list',
      onClick: (_e: any, record: any) => actions.openDocs(record),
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
      add: 'ai:knowledge:create',
      edit: 'ai:knowledge:update',
      remove: 'ai:knowledge:delete',
    },
    crudApi: {
      list: (params: Record<string, any>) =>
        AiKnowledgeService.baseList(params),
      add: (data: Record<string, any>) =>
        AiKnowledgeService.baseSave(data),
      edit: (data: Record<string, any>) =>
        AiKnowledgeService.baseSave(data),
      remove: (id: number | string) =>
        AiKnowledgeService.baseRemove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      {
        field: 'name',
        title: $t('ai.common.knowledge_base'),
        minWidth: 200,
        slots: { default: 'name' },
      },
      {
        field: 'scope',
        title: $t('ai.knowledge.scope'),
        width: 90,
        slots: { default: 'scope' },
      },
      {
        field: 'doc_count',
        title: $t('ai.knowledge.doc_or_chunk'),
        width: 120,
        slots: { default: 'stat' },
      },
      { field: 'chunk_size', title: $t('ai.knowledge.chunk_size'), width: 90 },
      {
        field: 'status',
        title: $t('ai.common.status'),
        width: 80,
        slots: { default: 'status' },
      },
      {
        field: 'created_at',
        title: $t('ai.common.created_at'),
        width: 170,
        formatter: 'formatDateTime',
      },
    ],
    searchForm: {
      enabled: true,
      collapsed: false,
      schema: [
        { component: 'Input', fieldName: 'keyword', label: $t('ai.common.name') },
        {
          component: 'Select',
          fieldName: 'scope',
          label: $t('ai.knowledge.scope'),
          componentProps: { options: KB_SCOPE_OPTIONS, clearable: true },
        },
      ],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.common.knowledge_base'),
      width: '620px',
      wrapperClass: 'grid-cols-1',
      commonConfig: { labelWidth: 100 },
      onSuccess: () => {
        actions.refresh();
        actions.reloadBases();
      },
      schema: [
        {
          component: 'Input',
          fieldName: 'name',
          label: $t('ai.common.name'),
          rules: 'required',
          componentProps: { maxlength: 64 },
        },
        {
          component: 'Input',
          fieldName: 'description',
          label: $t('ai.common.description'),
          componentProps: { maxlength: 255 },
        },
        {
          component: 'Select',
          fieldName: 'scope',
          label: $t('ai.knowledge.scope'),
          defaultValue: 'personal',
          componentProps: { options: KB_SCOPE_OPTIONS },
        },
        {
          component: 'RadioGroup',
          fieldName: 'status',
          label: $t('ai.common.status'),
          defaultValue: 1,
          componentProps: { options: KB_STATUS_OPTIONS, isBtn: true },
        },
        {
          component: 'InputNumber',
          fieldName: 'chunk_size',
          label: $t('ai.knowledge.chunk_size'),
          defaultValue: 600,
          componentProps: { min: 200, max: 2000, controlsPosition: 'right' },
          help: $t('ai.knowledge.unit_chars'),
        },
        {
          component: 'InputNumber',
          fieldName: 'chunk_overlap',
          label: $t('ai.knowledge.chunk_overlap'),
          defaultValue: 80,
          componentProps: { min: 0, max: 300, controlsPosition: 'right' },
        },
      ],
    },
    tableActions: rowActions,
  };
}

export function useKnowledgeDocSchema(
  context: KnowledgeDocSchemaContext,
  actions: KnowledgeDocSchemaActions,
): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'chunks',
      label: $t('ai.common.chunk'),
      type: 'primary',
      link: true,
      icon: 'ant-design:partition-outlined',
      sort: 1,
      auth: 'ai:knowledge:list',
      onClick: (_e: any, record: any) => actions.openChunks(record),
    },
    {
      key: 'reparse',
      label: $t('ai.knowledge.reparse'),
      type: 'primary',
      link: true,
      icon: 'ant-design:reload-outlined',
      sort: 2,
      auth: 'ai:knowledge:update',
      onClick: (_e: any, record: any) => actions.reparse(record),
    },
    {
      key: 'remove',
      label: $t('ai.common.delete'),
      type: 'danger',
      link: true,
      icon: 'ant-design:delete-outlined',
      sort: 3,
      auth: 'ai:knowledge:delete',
      popConfirm: {
        title: $t('ai.knowledge.delete_doc'),
        content: $t('ai.knowledge.delete_doc_confirm'),
        confirm: async (_e: any, record?: any) => {
          if (record) actions.remove(record);
        },
      },
    },
  ];

  return {
    rowKey: 'id',
    hasAdd: false,
    hasEdit: false,
    hasView: false,
    hasRemove: false,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    crudApi: {
      list: (params: Record<string, any>) => {
        const kbId = context.currentKbId.value;
        if (!kbId) return Promise.resolve({ items: [], total: 0 });
        return AiKnowledgeService.docList({ ...params, kb_id: kbId });
      },
      add: (data: Record<string, any>) =>
        AiKnowledgeService.docCreate(buildDocPayload(data)),
      remove: (id: number | string) =>
        AiKnowledgeService.docRemove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      { field: 'title', title: $t('ai.common.title'), minWidth: 200 },
      {
        field: 'source_type',
        title: $t('ai.common.source'),
        width: 90,
        slots: { default: 'sourceType' },
      },
      {
        field: 'parse_status',
        title: $t('ai.knowledge.parse_status'),
        width: 100,
        slots: { default: 'parseStatus' },
      },
      { field: 'chunk_count', title: $t('ai.common.chunk'), width: 70 },
      { field: 'char_count', title: $t('ai.knowledge.char_count'), width: 80 },
      { field: 'error_msg', title: $t('ai.common.error_msg'), minWidth: 160 },
      {
        field: 'created_at',
        title: $t('ai.common.created_at'),
        width: 170,
        formatter: 'formatDateTime',
      },
    ],
    formDialog: {
      enabled: true,
      title: $t('ai.common.document'),
      width: '680px',
      wrapperClass: 'grid-cols-2',
      commonConfig: { labelWidth: 100 },
      schema: [
        {
          component: 'ApiSelect',
          fieldName: 'kb_id',
          label: $t('ai.common.knowledge_base'),
          rules: 'required',
          componentProps: {
            api: fetchKnowledgeBaseSelectOptions,
            placeholder: $t('ai.knowledge.choose_kb'),
          },
        },
        {
          component: 'Select',
          fieldName: 'source_type',
          label: $t('ai.knowledge.source_type'),
          defaultValue: 'text',
          componentProps: { options: DOC_SOURCE_OPTIONS },
        },
        {
          component: 'Input',
          fieldName: 'title',
          label: $t('ai.common.title'),
          rules: 'required',
          componentProps: { maxlength: 128 },
          formItemClass: 'col-span-2',
        },
        {
          component: 'Textarea',
          fieldName: 'content',
          label: $t('ai.knowledge.body'),
          rules: 'required',
          componentProps: { rows: 8, placeholder: $t('ai.knowledge.body_hint') },
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['source_type'],
            show: (values: Record<string, any>) =>
              (values.source_type || 'text') === 'text',
          },
        },
        {
          component: 'Input',
          fieldName: 'source_url',
          label: $t('ai.knowledge.source_url'),
          rules: 'required',
          componentProps: { placeholder: 'https://...' },
          formItemClass: 'col-span-2',
          dependencies: {
            triggerFields: ['source_type'],
            show: (values: Record<string, any>) => values.source_type === 'url',
          },
        },
      ],
    },
    tableActions: rowActions,
    toolbarActions: [
      {
        key: 'add',
        label: $t('ai.knowledge.add_doc'),
        type: 'primary',
        icon: 'ant-design:plus-outlined',
        sort: 1,
        auth: 'ai:knowledge:create',
        onClick: () => actions.openAdd(),
      },
      {
        key: 'upload',
        label: $t('ai.files.upload_file'),
        type: 'default',
        icon: 'ant-design:upload-outlined',
        sort: 2,
        auth: 'ai:knowledge:create',
        onClick: () => actions.pickUpload(),
      },
    ],
  };
}
