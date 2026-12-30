<script setup lang="ts">
import { ElMessage, ElTag } from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiAgentService } from '../../api/agent';
import {
  AGENT_MODE_OPTIONS,
  AGENT_SURFACE_OPTIONS,
  AGENT_VISIBILITY_OPTIONS,
  useAgentSchema,
} from './schemas';

defineOptions({ name: 'AiAgent' });

const crudApiRef: { value: any } = { value: null };

const textMap = {
  mode: Object.fromEntries(AGENT_MODE_OPTIONS.map((o) => [o.value, o.label])),
  surface: Object.fromEntries(
    AGENT_SURFACE_OPTIONS.map((o) => [o.value, o.label]),
  ),
  visibility: Object.fromEntries(
    AGENT_VISIBILITY_OPTIONS.map((o) => [o.value, o.label]),
  ),
} as Record<string, Record<string, string>>;

async function toggle(row: any) {
  try {
    await AiAgentService.toggle(String(row.id));
    ElMessage.success(Number(row.status) === 1 ? $t('ai.common.disabled') : $t('ai.common.enabled'));
    crudApiRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.action_failed'));
  }
}

async function copy(row: any) {
  try {
    await AiAgentService.copy(String(row.id));
    ElMessage.success($t('ai.common.copied'));
    crudApiRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.copy_failed'));
  }
}

const schema = useAgentSchema({
  refresh: () => crudApiRef.value?.refreshData?.(),
  toggle,
  copy,
});
const [AgentCrud, crudApi] = useCrud(schema);
crudApiRef.value = crudApi;
</script>

<template>
  <Page auto-content-height>
    <AgentCrud>
      <template #name="{ row }">
        <div class="flex items-center gap-1">
          <span class="font-medium">{{ row.name }}</span>
          <ElTag v-if="Number(row.is_system) === 1" size="small" type="info">
            {{ $t('ai.common.system') }}
          </ElTag>
        </div>
        <div class="lk-desc">{{ row.description || '-' }}</div>
      </template>
      <template #surface="{ row }">
        {{ textMap.surface?.[row.surface] ?? row.surface }}
      </template>
      <template #visibility="{ row }">
        {{ textMap.visibility?.[row.visibility] ?? row.visibility }}
      </template>
      <template #mode="{ row }">
        {{ textMap.mode?.[row.mode] ?? row.mode }}
      </template>
      <template #status="{ row }">
        <ElTag size="small" :type="Number(row.status) ? 'success' : 'info'">
          {{ Number(row.status) ? $t('ai.common.enable') : $t('ai.common.disable') }}
        </ElTag>
      </template>
    </AgentCrud>
  </Page>

</template>

<style scoped>
.lk-desc {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
