import type { CrudSchema } from '#/adapter/crud';
import type { ActionItem } from '#/components/crud/components/table-action';

import { $t } from '#/locales';
import { createStarterGraph } from '#/plugin/ai/components/flow-designer/graph-factory';

import { AiFlowService } from '../../../../api/flow';

export const FLOW_CATEGORY_OPTIONS = [
  { label: $t('ai.flow.category_general'), value: 'general' },
  { label: $t('ai.flow.scene_content'), value: 'content' },
  { label: $t('ai.knowledge.kb_qa'), value: 'knowledge' },
  { label: $t('ai.flow.scene_ops'), value: 'ops' },
];

export const FLOW_STATUS_OPTIONS = [
  { label: $t('ai.common.draft'), value: 'draft' },
  { label: $t('ai.common.enabled'), value: 'enabled' },
  { label: $t('ai.common.disabled'), value: 'disabled' },
];

export interface FlowSchemaActions {
  refresh: () => void;
  createFlow: (data: Record<string, any>) => Promise<any>;
  openTemplates: () => void;
  openEdit: (row: any) => void;
  openDesign: (row: any) => void;
  openRuns: (row: any) => void;
  openTriggers: (row: any) => void;
  run: (row: any) => void;
  toggle: (row: any) => void;
  remove: (row: any) => void;
}

export function useFlowSchema(actions: FlowSchemaActions): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'design',
      label: $t('ai.flow.design'),
      type: 'primary',
      link: true,
      icon: 'ant-design:deployment-unit-outlined',
      sort: 1,
      auth: 'ai:flow:update',
      onClick: (_e: any, record: any) => actions.openDesign(record),
    },
    {
      key: 'edit',
      label: $t('ai.common.edit'),
      type: 'primary',
      link: true,
      icon: 'ant-design:edit-outlined',
      sort: 2,
      auth: 'ai:flow:update',
      onClick: (_e: any, record: any) => actions.openEdit(record),
    },
    {
      key: 'run',
      label: $t('ai.common.run'),
      type: 'primary',
      link: true,
      icon: 'ant-design:play-circle-outlined',
      sort: 1001,
      auth: 'ai:flow:run',
      onClick: (_e: any, record: any) => actions.run(record),
    },
    {
      key: 'triggers',
      label: $t('ai.flow.trigger'),
      type: 'primary',
      link: true,
      icon: 'ant-design:clock-circle-outlined',
      sort: 1002,
      auth: 'ai:flow:update',
      onClick: (_e: any, record: any) => actions.openTriggers(record),
    },
    {
      key: 'runs',
      label: $t('ai.flow.run_logs'),
      type: 'primary',
      link: true,
      icon: 'ant-design:file-text-outlined',
      sort: 1003,
      auth: 'ai:flow:list',
      onClick: (_e: any, record: any) => actions.openRuns(record),
    },
    {
      key: 'toggle',
      label: $t('ai.common.enable_or_disable'),
      type: 'primary',
      link: true,
      icon: 'ant-design:poweroff-outlined',
      sort: 1004,
      auth: 'ai:flow:publish',
      dynamicProps: (record: any) => ({
        label: record?.status === 'enabled' ? $t('ai.common.disable') : $t('ai.common.enable'),
      }),
      onClick: (_e: any, record: any) => actions.toggle(record),
    },
    {
      key: 'remove',
      label: $t('ai.common.delete'),
      type: 'danger',
      link: true,
      icon: 'ant-design:delete-outlined',
      sort: 1005,
      auth: 'ai:flow:delete',
      popConfirm: {
        title: $t('ai.flow.delete_flow'),
        content: $t('ai.flow.delete_confirm'),
        confirm: async (_e: any, record?: any) => {
          if (record) await actions.remove(record);
        },
      },
    },
  ];

  return {
    rowKey: 'id',
    hasAdd: true,
    hasEdit: false,
    hasView: false,
    hasRemove: false,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    permissions: {
      add: 'ai:flow:create',
    },
    toolbarActions: [
      {
        key: 'from-template',
        label: $t('ai.flow.from_template'),
        type: 'default',
        icon: 'ant-design:file-add-outlined',
        auth: 'ai:flow:create',
        onClick: () => actions.openTemplates(),
      },
    ],
    crudApi: {
      list: (params: Record<string, any>) => AiFlowService.list(params),
      add: (data: Record<string, any>) =>
        actions.createFlow({
          ...data,
          graph: createStarterGraph(),
        }),
      edit: (data: Record<string, any>) =>
        AiFlowService.update(String(data.id), {
          name: data.name,
          description: data.description,
          category: data.category,
        }),
      remove: (id: number | string) => AiFlowService.remove(String(id)),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      {
        field: 'name',
        title: $t('ai.common.flow'),
        minWidth: 220,
        slots: { default: 'name' },
      },
      {
        field: 'category',
        title: $t('ai.common.category'),
        width: 100,
        slots: { default: 'category' },
      },
      {
        field: 'status',
        title: $t('ai.common.status'),
        width: 90,
        slots: { default: 'status' },
      },
      { field: 'version', title: $t('ai.common.version'), width: 70 },
      { field: 'node_count', title: $t('ai.flow.node_count'), width: 80 },
      {
        field: 'updated_at',
        title: $t('ai.common.updated_at'),
        width: 170,
        formatter: 'formatDateTime',
      },
    ],
    searchForm: {
      enabled: true,
      collapsed: false,
      schema: [
        { component: 'Input', fieldName: 'keyword', label: $t('ai.flow.flow_name') },
        {
          component: 'Select',
          fieldName: 'status',
          label: $t('ai.common.status'),
          componentProps: {
            options: FLOW_STATUS_OPTIONS,
            clearable: true,
          },
        },
      ],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.common.flow'),
      width: '560px',
      wrapperClass: 'grid-cols-1',
      commonConfig: { labelWidth: 90 },
      onSuccess: (type: string) => {
        if (type === 'edit') actions.refresh();
      },
      schema: [
        {
          component: 'Input',
          fieldName: 'name',
          label: $t('ai.common.name'),
          rules: 'required',
          componentProps: {
            maxlength: 64,
            placeholder: $t('ai.flow.name_hint'),
          },
        },
        {
          component: 'Textarea',
          fieldName: 'description',
          label: $t('ai.common.description'),
          componentProps: { rows: 3, maxlength: 255 },
        },
        {
          component: 'Select',
          fieldName: 'category',
          label: $t('ai.common.category'),
          defaultValue: 'general',
          componentProps: { options: FLOW_CATEGORY_OPTIONS },
        },
      ],
    },
    tableActions: rowActions,
  };
}
