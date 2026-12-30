import type { CrudSchema } from '#/adapter/crud';

import { $t } from '#/locales';

import { AiAuditService } from '../../../api/governance';

export const AUDIT_ACTION_OPTIONS = [
  { label: $t('ai.audit.all_actions'), value: '' },
  { label: $t('ai.usage.tool_calls'), value: 'tool.' },
  { label: $t('ai.audit.action_command'), value: 'command.' },
  { label: $t('ai.audit.action_confirm'), value: 'action.' },
  { label: $t('ai.audit.action_model_test'), value: 'model.test' },
  { label: $t('ai.audit.action_sandbox'), value: 'sandbox.run' },
];

const AUDIT_RESULT_OPTIONS = [
  { label: $t('ai.common.success'), value: 'success' },
  { label: $t('ai.common.failed'), value: 'failed' },
];

const AUDIT_TARGET_TYPE_OPTIONS = [
  { label: $t('ai.common.tool'), value: 'tool' },
  { label: $t('ai.audit.confirmation'), value: 'action' },
  { label: $t('ai.common.model'), value: 'model' },
  { label: $t('ai.audit.sandbox'), value: 'sandbox' },
];

interface AuditSchemaOptions {
  onPurge?: () => void;
}

export function useAuditSchema(options: AuditSchemaOptions = {}): CrudSchema {
  return {
    rowKey: 'id',
    hasAdd: false,
    hasEdit: false,
    hasView: true,
    hasRemove: false,
    hasBatchRemove: true,
    maxVisibleActions: 1,
    authMode: 'disable',
    permissions: {
      view: 'ai:audit:list',
      remove: 'ai:audit:delete',
    },
    toolbar: {
      refresh: true,
      custom: true,
      zoom: true,
      export: false,
    },
    toolbarActions: [
      {
        key: 'purge',
        label: $t('ai.audit.purge'),
        type: 'danger',
        icon: 'ant-design:delete-outlined',
        auth: 'ai:audit:delete',
        sort: 1010,
        onClick: () => {
          options.onPurge?.();
        },
      },
    ],
    crudApi: {
      list: (params: Record<string, any>) => AiAuditService.log(params),
      view: (id: number | string) => AiAuditService.detail(String(id)),
      batchRemove: ({ ids }: { ids: Array<number | string> }) =>
        AiAuditService.batchRemove({ ids }),
    },
    columns: [
      { type: 'checkbox', width: 50, align: 'center' },
      { align: 'center', title: $t('ai.common.index'), type: 'seq', width: 60 },
      { field: 'actor_name', title: $t('ai.common.operator'), width: 110 },
      { field: 'action', title: $t('ai.common.action'), minWidth: 190 },
      { field: 'target_type', title: $t('ai.audit.target_type'), width: 110, visible: false },
      { field: 'target_id', title: $t('ai.audit.target_id'), minWidth: 160 },
      {
        field: 'result_status',
        title: $t('ai.common.result'),
        width: 90,
        slots: { default: 'resultStatus' },
      },
      { field: 'error_code', title: $t('ai.audit.error_code'), width: 150, visible: false },
      { field: 'duration_ms', title: $t('ai.audit.duration_ms'), width: 90, align: 'center' },
      { field: 'channel', title: $t('ai.audit.channel'), width: 80, visible: false },
      { field: 'ip', title: 'IP', width: 140 },
      {
        field: 'created_at',
        title: $t('ai.common.time'),
        width: 170,
        formatter: 'formatDateTime',
      },
    ],
    searchForm: {
      enabled: true,
      collapsed: false,
      schema: [
        {
          component: 'Input',
          fieldName: 'keyword',
          label: $t('ai.common.keyword'),
          componentProps: {
            placeholder: $t('ai.audit.keyword_placeholder'),
          },
        },
        {
          component: 'Select',
          fieldName: 'action',
          label: $t('ai.common.action'),
          componentProps: { options: AUDIT_ACTION_OPTIONS, clearable: true },
        },
      ],
    },
    formDialog: {
      enabled: true,
      title: $t('ai.audit.log_title'),
      dialogType: 'drawer',
      width: 'w-[48%]',
      wrapperClass: 'grid-cols-2',
      commonConfig: { labelWidth: 96, detailLabelAlign: 'right' },
      schema: [
        { component: 'Input', fieldName: 'actor_name', label: $t('ai.common.operator') },
        {
          component: 'Select',
          fieldName: 'result_status',
          label: $t('ai.common.result'),
          viewComponent: 'ReadSelect',
          viewComponentProps: { options: AUDIT_RESULT_OPTIONS },
        },
        {
          component: 'Input',
          fieldName: 'action',
          label: $t('ai.common.action'),
          formItemClass: 'col-span-2',
        },
        {
          component: 'Select',
          fieldName: 'target_type',
          label: $t('ai.audit.target_type'),
          viewComponent: 'ReadSelect',
          viewComponentProps: { options: AUDIT_TARGET_TYPE_OPTIONS },
        },
        { component: 'Input', fieldName: 'target_id', label: $t('ai.audit.target_id') },
        { component: 'Input', fieldName: 'channel', label: $t('ai.audit.channel') },
        { component: 'Input', fieldName: 'ip', label: 'IP' },
        {
          component: 'Input',
          fieldName: 'duration_ms',
          label: $t('ai.audit.duration_ms'),
        },
        { component: 'Input', fieldName: 'error_code', label: $t('ai.audit.error_code') },
        { component: 'Input', fieldName: 'user_type', label: $t('ai.audit.user_type') },
        { component: 'Input', fieldName: 'user_id', label: $t('ai.audit.user_id') },
        { component: 'Input', fieldName: 'tenant_id', label: $t('ai.audit.tenant_id') },
        { component: 'Input', fieldName: 'request_id', label: $t('ai.audit.request_id') },
        { component: 'Input', fieldName: 'id', label: $t('ai.audit.log_id') },
        {
          component: 'DatePicker',
          fieldName: 'created_at',
          label: $t('ai.common.time'),
          viewComponent: 'ReadDate',
        },
        {
          component: 'Textarea',
          fieldName: 'params_json',
          label: $t('ai.audit.params'),
          viewComponent: 'ReadTextarea',
          viewComponentProps: { formatJson: true, rows: 10 },
          formItemClass: 'col-span-2',
        },
        {
          component: 'Textarea',
          fieldName: 'user_agent',
          label: 'User-Agent',
          viewComponent: 'ReadTextarea',
          viewComponentProps: { rows: 3 },
          formItemClass: 'col-span-2',
        },
      ],
    },
  };
}
