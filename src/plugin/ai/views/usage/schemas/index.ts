import { $t } from '#/locales';
export const USAGE_SCENE_OPTIONS = [
  { label: $t('ai.agent.scene_frontend'), value: 'chat' },
  { label: $t('ai.agent.scene_backend'), value: 'assistant' },
  { label: $t('ai.agent.scene_task_plan'), value: 'task_plan' },
  { label: $t('ai.agent.scene_task_run'), value: 'task_exec' },
  { label: $t('ai.model.for_flow'), value: 'flow_llm' },
  { label: $t('ai.agent.scene_title'), value: 'title' },
  { label: $t('ai.agent.expert_preview'), value: 'agent_preview' },
  { label: $t('ai.model.vectorize'), value: 'embed' },
];

export const USAGE_SCENE_LABELS: Record<string, string> = Object.fromEntries(
  USAGE_SCENE_OPTIONS.map((item) => [item.value, item.label]),
);

export const USAGE_STATUS_OPTIONS = [
  { label: $t('ai.common.success'), value: 'success' },
  { label: $t('ai.common.failed'), value: 'failed' },
];

export const USAGE_CHANNEL_OPTIONS = [
  { label: $t('ai.common.backend'), value: 'admin' },
  { label: $t('ai.common.frontend'), value: 'web' },
  { label: $t('ai.common.system'), value: 'system' },
  { label: $t('ai.common.tasks'), value: 'task' },
];

export const USAGE_GROUP_OPTIONS: Array<{
  label: string;
  value: 'channel' | 'day' | 'model' | 'scene';
}> = [
  { label: $t('ai.usage.by_day'), value: 'day' },
  { label: $t('ai.usage.by_scene'), value: 'scene' },
  { label: $t('ai.usage.by_model'), value: 'model' },
  { label: $t('ai.usage.by_channel'), value: 'channel' },
];

export const USAGE_QUICK_RANGES = [
  { key: 'today', label: $t('ai.common.today'), days: 1 },
  { key: '7d', label: $t('ai.usage.last_7d'), days: 7 },
  { key: '30d', label: $t('ai.usage.last_30d'), days: 30 },
];

export const USAGE_PROCESS_LABELS: Record<string, string> = {
  'agent-worker': $t('ai.usage.worker_agent'),
  'flow-worker': $t('ai.usage.worker_flow'),
  'sandbox-worker': $t('ai.usage.worker_sandbox'),
  scheduler: $t('ai.usage.scheduler'),
  ws: $t('ai.usage.ws'),
};

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDateRange(days: number): [string, string] {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return [formatDateKey(start), formatDateKey(end)];
}
