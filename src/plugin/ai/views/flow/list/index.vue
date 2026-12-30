<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { ElButton, ElMessage, ElTag } from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiFlowService } from '../../../api/flow';
import RunDrawer from '../../../components/flow-designer/run-drawer.vue';
import TriggerDrawer from '../../../components/flow-designer/trigger-drawer.vue';
import {
  FLOW_CATEGORY_OPTIONS,
  useFlowSchema,
} from './schemas';

defineOptions({ name: 'AiFlowList' });

const router = useRouter();
const crudRef: { value: any } = { value: null };
const runDrawerRef = ref<InstanceType<typeof RunDrawer> | null>(null);
const triggerDrawerRef = ref<InstanceType<typeof TriggerDrawer> | null>(null);
const flowTemplates = ref<Array<Record<string, any>>>([]);
const templatesLoading = ref(false);

const [TemplateDialog, templateDialogApi] = useDialog({
  width: 520,
  title: $t('ai.flow.create_from_template'),
  closeOnClickModal: false,
});

async function openTemplates() {
  templateDialogApi.open();
  templatesLoading.value = true;
  try {
    const res: any = await AiFlowService.templates();
    flowTemplates.value = res?.items || [];
  } catch {
    flowTemplates.value = [];
  } finally {
    templatesLoading.value = false;
  }
}

async function useTemplate(tpl: Record<string, any>) {
  try {
    const res: any = await AiFlowService.createFromTemplate(String(tpl.template_key));
    templateDialogApi.close();
    ElMessage.success($t('ai.flow.created_from_template'));
    void router.push({
      path: '/ai/orchestration/design',
      query: { id: String(res?.flow_id || '') },
    });
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.flow.create_template_failed'));
  }
}

const categoryMap = Object.fromEntries(
  FLOW_CATEGORY_OPTIONS.map((item) => [item.value, item.label]),
) as Record<string, string>;

const statusText: Record<string, string> = {
  enabled: $t('ai.common.enabled'),
  disabled: $t('ai.common.disabled'),
  draft: $t('ai.common.draft'),
};
const statusType = (
  status: string,
): 'info' | 'success' | 'warning' => {
  if (status === 'enabled') return 'success';
  if (status === 'disabled') return 'info';
  return 'warning';
};

function refresh() {
  crudRef.value?.refreshData?.();
}

async function createFlow(data: Record<string, any>) {
  const res: any = await AiFlowService.create(data);
  ElMessage.success($t('ai.flow.created_open_designer'));
  void router.push({
    path: '/ai/orchestration/design',
    query: { id: String(res?.id || '') },
  });
  return res;
}

function openDesign(row: any) {
  void router.push({
    path: '/ai/orchestration/design',
    query: { id: String(row.id) },
  });
}

function openEdit(row: any) {
  crudRef.value?.openEditDialog?.(row);
}

function openRuns(row: any) {
  runDrawerRef.value?.open(String(row.id));
}

function openTriggers(row: any) {
  triggerDrawerRef.value?.open(String(row.id));
}

async function runFlow(row: any) {
  try {
    const res: any = await AiFlowService.run(String(row.id), {});
    ElMessage.success($t('ai.flow.run_submitted', { id: res?.run_id || '' }));
    runDrawerRef.value?.open(String(row.id));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.flow.run_failed'));
  }
}

async function toggle(row: any) {
  try {
    const next = row.status === 'enabled' ? 'disabled' : 'enabled';
    await AiFlowService.publish(String(row.id), next);
    ElMessage.success(next === 'enabled' ? $t('ai.common.enabled') : $t('ai.common.disabled'));
    crudRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.action_failed'));
  }
}

async function remove(row: any) {
  try {
    await AiFlowService.remove(String(row.id));
    ElMessage.success($t('ai.common.deleted'));
    crudRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.delete_failed'));
  }
}

const schema = useFlowSchema({
  refresh: () => crudRef.value?.refreshData?.(),
  createFlow,
  openTemplates,
  openEdit,
  openDesign,
  openRuns,
  openTriggers,
  run: runFlow,
  toggle,
  remove,
});
const [FlowCrud, flowCrudApi] = useCrud(schema);
crudRef.value = flowCrudApi;
</script>

<template>
  <Page auto-content-height>
    <FlowCrud>
      <template #name="{ row }">
        <div class="font-medium">{{ row.name }}</div>
        <div class="lk-desc">{{ row.description || '-' }}</div>
      </template>
      <template #category="{ row }">
        {{ categoryMap[row.category] || row.category }}
      </template>
      <template #status="{ row }">
        <ElTag size="small" :type="statusType(String(row.status))">
          {{ statusText[String(row.status)] || row.status }}
        </ElTag>
      </template>
    </FlowCrud>

    <TemplateDialog>
      <div class="lk-tpl-list">
        <div v-if="templatesLoading" class="lk-tpl-empty">{{ $t('ai.flow.templates_loading') }}</div>
        <div v-else-if="flowTemplates.length === 0" class="lk-tpl-empty">{{ $t('ai.flow.no_templates') }}</div>
        <button
          v-for="tpl in flowTemplates"
          :key="String(tpl.template_key)"
          type="button"
          class="lk-tpl-item"
          @click="useTemplate(tpl)"
        >
          <strong>{{ tpl.name }}</strong>
          <span>{{ tpl.description || '-' }}</span>
          <em>{{ $t('ai.flow.tpl_node_count', { count: tpl.nodes_count || 0 }) }}</em>
        </button>
      </div>
      <template #footer>
        <ElButton @click="templateDialogApi.close()">{{ $t('ai.common.cancel') }}</ElButton>
      </template>
    </TemplateDialog>

    <TriggerDrawer ref="triggerDrawerRef" @changed="refresh" />
    <RunDrawer ref="runDrawerRef" />
  </Page>

</template>

<style scoped>
.lk-tpl-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lk-tpl-empty {
  padding: 24px 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  text-align: center;
}
.lk-tpl-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: inherit;
  cursor: pointer;
  text-align: left;
}
.lk-tpl-item:hover {
  border-color: var(--el-color-primary);
}
.lk-tpl-item strong {
  font-size: 14px;
}
.lk-tpl-item span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.lk-tpl-item em {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  font-style: normal;
}
.lk-desc {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
