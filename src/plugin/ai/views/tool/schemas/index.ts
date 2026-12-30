import type { CrudSchema } from '#/adapter/crud';
import type { ActionItem } from '#/components/crud/components/table-action';

import { $t } from '#/locales';

import { AiToolService } from '../../../api/tool';

export const TOOL_KIND_OPTIONS = [
  { label: $t('ai.common.command'), value: 'command' },
  { label: $t('ai.common.tool'), value: 'tool' },
];

export const TOOL_RISK_OPTIONS = [
  { label: $t('ai.tool.risk_l0'), value: 0 },
  { label: $t('ai.tool.risk_l1'), value: 1 },
  { label: $t('ai.tool.risk_l2'), value: 2 },
  { label: $t('ai.tool.risk_l3'), value: 3 },
];

export interface ToolSchemaActions {
  refresh: () => void;
  openTest: (row: any) => void;
  toggle: (row: any) => void;
}

export function useToolSchema(actions: ToolSchemaActions): CrudSchema {
  const rowActions: ActionItem[] = [
    {
      key: 'test',
      label: $t('ai.common.test'),
      type: 'primary',
      link: true,
      icon: 'ant-design:play-circle-outlined',
      sort: 1,
      auth: 'ai:tool:test',
      onClick: (_e: any, record: any) => actions.openTest(record),
    },
    {
      key: 'toggle',
      label: $t('ai.common.enable_or_disable'),
      type: 'primary',
      link: true,
      icon: 'ant-design:poweroff-outlined',
      sort: 2,
      auth: 'ai:tool:update',
      dynamicProps: (record: any) => ({
        label: Number(record?.status) === 1 ? $t('ai.common.disable') : $t('ai.common.enable'),
      }),
      onClick: (_e: any, record: any) => actions.toggle(record),
    },
  ];

  return {
    rowKey: 'code',
    hasAdd: false,
    hasEdit: false,
    hasView: false,
    hasRemove: false,
    hasBatchRemove: false,
    maxVisibleActions: 1,
    crudApi: {
      list: (params: Record<string, any>) => AiToolService.list(params),
    },
    columns: [
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      { field: 'code', title: $t('ai.common.code'), minWidth: 160 },
      { field: 'name', title: $t('ai.common.name'), minWidth: 130 },
      {
        field: 'kind',
        title: $t('ai.common.type'),
        width: 80,
        slots: { default: 'kind' },
      },
      { field: 'source', title: $t('ai.common.source'), width: 80 },
      {
        field: 'risk_level',
        title: $t('ai.tool.risk'),
        width: 130,
        slots: { default: 'risk' },
      },
      {
        field: 'surfaces',
        title: $t('ai.tool.scenes'),
        minWidth: 150,
        slots: { default: 'surfaces' },
      },
      { field: 'description', title: $t('ai.tool.description'), minWidth: 220 },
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
          fieldName: 'kind',
          label: $t('ai.common.type'),
          componentProps: { options: TOOL_KIND_OPTIONS, clearable: true },
        },
      ],
    },
    tableActions: rowActions,
  };
}
