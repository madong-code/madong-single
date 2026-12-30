<script setup lang="ts">
import type { DesignerOptions, FlowGraph, TopoIssue } from '#/plugin/ai/components/flow-designer/types';

import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { ElButton, ElInput, ElMessage, ElMessageBox, ElTag } from 'element-plus';

import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';
import { AiAgentService } from '#/plugin/ai/api/agent';
import { AiFlowService } from '#/plugin/ai/api/flow';
import { AiKnowledgeService } from '#/plugin/ai/api/knowledge';
import { AiModelService } from '#/plugin/ai/api/model';
import { AiToolService } from '#/plugin/ai/api/tool';
import { createStarterGraph } from '#/plugin/ai/components/flow-designer/graph-factory';
import FlowDesigner from '#/plugin/ai/components/flow-designer/index.vue';
import RunDrawer from '#/plugin/ai/components/flow-designer/run-drawer.vue';
import { validateTopology } from '#/plugin/ai/components/flow-designer/topology-validator';
import TriggerDrawer from '#/plugin/ai/components/flow-designer/trigger-drawer.vue';


defineOptions({ name: 'AiFlowDesign' });

const route = useRoute();
const router = useRouter();

const designerRef = ref<InstanceType<typeof FlowDesigner> | null>(null);
const runDrawerRef = ref<InstanceType<typeof RunDrawer> | null>(null);
const triggerDrawerRef = ref<InstanceType<typeof TriggerDrawer> | null>(null);

const loading = ref(false);
const initialized = ref(false);
const saving = ref(false);
const dirty = ref(false);
const flow = reactive<any>({
  id: '',
  name: $t('ai.flow.unnamed'),
  description: '',
  category: 'general',
  status: 'draft',
  version: 0,
});
const graph = ref<FlowGraph>(createStarterGraph());
const issues = ref<TopoIssue[]>([]);
const editable = computed(() => String(route.query.readonly || '') !== '1');

const options = reactive<DesignerOptions>({
  models: [],
  agents: [],
  tools: [],
  kbs: [],
});

const runInput = ref('{}');

const [RunDialog, runDialogApi] = useDialog({
  width: 520,
  title: $t('ai.flow.run_flow'),
  closeOnClickModal: false,
});

const statusText = computed(() => {
  if (flow.status === 'enabled') return $t('ai.common.enabled');
  if (flow.status === 'disabled') return $t('ai.common.disabled');
  return $t('ai.common.draft');
});
const statusType = computed(() => (flow.status === 'enabled' ? 'success' : flow.status === 'disabled' ? 'info' : 'warning'));
const issueErrorCount = computed(() => issues.value.filter((i) => i.level === 'error').length);

async function loadOptions() {
  const safe = async (fn: () => Promise<any>, pick: (r: any) => any[]) => {
    try {
      const res: any = await fn();
      return pick(res);
    } catch {
      return [];
    }
  };
  const [models, agents, tools, kbs] = await Promise.all([
    safe(() => AiModelService.list({ page: 1, limit: 200 }), (r) => r?.items || []),
    safe(() => AiAgentService.list({ page: 1, limit: 200 }), (r) => r?.items || []),
    safe(() => AiToolService.list({ page: 1, limit: 200 }), (r) => r?.items || []),
    safe(() => AiKnowledgeService.baseList({ page: 1, limit: 200 }), (r) => r?.items || []),
  ]);
  options.models = models.map((m: any) => ({ id: String(m.id), name: String(m.name || m.model_code), model_code: m.model_code }));
  options.agents = agents.map((a: any) => ({ id: String(a.id), name: String(a.name) }));
  options.tools = tools
    .filter((t: any) => {
      const surfaces = Array.isArray(t.surfaces) ? t.surfaces : [];
      return surfaces.includes('flow') && (Number(t.risk_level ?? 0) <= 1 || t.code === 'run_code');
    })
    .map((t: any) => ({ code: String(t.code), name: String(t.name || t.code), risk_level: t.risk_level }));
  options.kbs = kbs.map((k: any) => ({ id: String(k.id), name: String(k.name) }));
}

async function loadFlow() {
  const id = String(route.query.id || '');
  if (!id) {
    graph.value = createStarterGraph();
    issues.value = validateTopology(graph.value);
    return;
  }
  loading.value = true;
  try {
    const res: any = await AiFlowService.get(id);
    flow.id = String(res.id || id);
    flow.name = String(res.name || $t('ai.flow.unnamed'));
    flow.description = String(res.description || '');
    flow.category = String(res.category || 'general');
    flow.status = String(res.status || 'draft');
    flow.version = Number(res.version || 1);
    const g = res.graph && Array.isArray(res.graph.nodes) ? res.graph : { nodes: [], edges: [] };
    graph.value = g;
    issues.value = validateTopology(g);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.flow.load_failed'));
  } finally {
    loading.value = false;
  }
}

function onGraphChanged(g: FlowGraph) {
  graph.value = g;
  issues.value = validateTopology(g);
  dirty.value = true;
}

function validateNow() {
  const g = designerRef.value?.getGraph() || graph.value;
  graph.value = g;
  issues.value = validateTopology(g);
  const errors = issues.value.filter((i) => i.level === 'error').length;
  const warnings = issues.value.filter((i) => i.level === 'warning').length;
  if (errors > 0) {
    ElMessage.error($t('ai.designer.validation_issues', { errors, warnings }));
  } else {
    ElMessage.success(warnings > 0 ? $t('ai.designer.validation_pass_warn', { warnings }) : $t('ai.flow.validation_passed'));
  }
  return errors === 0;
}

async function saveDraft(silent = false): Promise<boolean> {
  if (!flow.name.trim()) {
    ElMessage.warning($t('ai.flow.name_required'));
    return false;
  }
  const g = designerRef.value?.getGraph() || graph.value;
  issues.value = validateTopology(g);
  const errors = issues.value.filter((i) => i.level === 'error').length;
  if (errors > 0) {
    ElMessage.error($t('ai.designer.save_blocked', { errors }));
    return false;
  }
  saving.value = true;
  try {
    if (flow.id) {
      const res: any = await AiFlowService.update(String(flow.id), {
        name: flow.name.trim(),
        description: flow.description,
        category: flow.category,
        version: flow.version,
        graph: g,
      });
      flow.version = Number(res?.version || flow.version + 1);
    } else {
      const res: any = await AiFlowService.create({
        name: flow.name.trim(),
        description: flow.description,
        category: flow.category,
        graph: g,
      });
      flow.id = String(res.id);
      flow.version = 1;
      await router.replace({ path: route.path, query: { ...route.query, id: flow.id } });
    }
    graph.value = g;
    dirty.value = false;
    if (!silent) ElMessage.success($t('ai.designer.draft_saved', { version: flow.version }));
    return true;
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
    return false;
  } finally {
    saving.value = false;
  }
}

async function togglePublish() {
  if (!flow.id) {
    const ok = await saveDraft(true);
    if (!ok) return;
  }
  if (flow.status === 'enabled') {
    try {
      await ElMessageBox.confirm($t('ai.flow.disable_confirm'), $t('ai.flow.disable_flow'), { type: 'warning' });
    } catch {
      return;
    }
    try {
      await AiFlowService.publish(flow.id, 'disabled');
      flow.status = 'disabled';
      ElMessage.success($t('ai.flow.disabled'));
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.common.action_failed'));
    }
    return;
  }
  if (!validateNow()) return;
  if (dirty.value || !flow.id) {
    const ok = await saveDraft(true);
    if (!ok) return;
  }
  try {
    await AiFlowService.publish(flow.id, 'enabled');
    flow.status = 'enabled';
    ElMessage.success($t('ai.flow.enabled'));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.flow.enable_failed'));
  }
}

function openRunDialog() {
  if (!flow.id) {
    ElMessage.warning($t('ai.flow.save_first'));
    return;
  }
  runInput.value = '{}';
  runDialogApi.open();
}

async function submitRun() {
  let input: any = {};
  const raw = runInput.value.trim();
  if (raw) {
    try {
      input = JSON.parse(raw);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        ElMessage.warning($t('ai.flow.run_input_object'));
        return;
      }
    } catch {
      ElMessage.warning($t('ai.flow.run_input_invalid'));
      return;
    }
  }
  try {
    const res: any = await AiFlowService.run(flow.id, input);
    ElMessage.success($t('ai.flow.run_submitted', { id: res?.run_id || '' }));
    runDialogApi.close();
    runDrawerRef.value?.open(flow.id);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.flow.run_failed'));
  }
}

function openTriggers() {
  if (!flow.id) {
    ElMessage.warning($t('ai.flow.save_first'));
    return;
  }
  triggerDrawerRef.value?.open(flow.id);
}

function openRuns() {
  if (!flow.id) {
    ElMessage.warning($t('ai.flow.not_saved'));
    return;
  }
  runDrawerRef.value?.open(flow.id);
}

async function backToList() {
  if (dirty.value && editable.value) {
    try {
      await ElMessageBox.confirm($t('ai.flow.unsaved_confirm'), $t('ai.common.back_list'), { type: 'warning' });
    } catch {
      return;
    }
  }
  await router.push('/ai/orchestration');
}

const designerActions = {
  validate: () => validateNow(),
  save: () => {
    void saveDraft();
  },
  triggers: () => openTriggers(),
  runs: () => openRuns(),
  run: () => openRunDialog(),
  togglePublish: () => {
    void togglePublish();
  },
};

onMounted(async () => {
  await loadOptions();
  await loadFlow();
  initialized.value = true;
});
</script>

<template>
  <Page auto-content-height>
    <div class="lk-design-page" v-loading="loading">
      <div class="lk-design-body">
        <FlowDesigner
          v-if="initialized"
          ref="designerRef"
          :graph="graph"
          :editable="editable"
          :issues="issues"
          :options="options"
          :flow-status="flow.status"
          :saving="saving"
          :actions="designerActions"
          @changed="onGraphChanged"
        >
          <template #meta>
            <ElButton size="small" @click="backToList">← {{ $t('ai.common.back_list') }}</ElButton>
            <ElInput v-model="flow.name" size="small" class="lk-name-input" maxlength="64" :placeholder="$t('ai.flow.flow_name')" :disabled="!editable" />
            <ElTag size="small" :type="statusType">{{ statusText }}</ElTag>
            <ElTag v-if="flow.id" size="small" type="info">v{{ flow.version }}</ElTag>
            <ElTag v-if="issueErrorCount > 0" size="small" type="danger">{{ $t('ai.flow.error_count', { count: issueErrorCount }) }}</ElTag>
            <ElTag v-else-if="issues.length > 0" size="small" type="warning">{{ $t('ai.flow.hint_count', { count: issues.length }) }}</ElTag>
          </template>
        </FlowDesigner>
        <div v-else class="lk-designer-loading">{{ $t('ai.designer.canvas_preparing') }}</div>
      </div>
    </div>

    <RunDialog @confirm="submitRun">
      <div class="lk-run-form">
        <p class="lk-run-tip">{{ $t('ai.designer.run_input_hint') }}</p>
        <ElInput v-model="runInput" type="textarea" :rows="10" placeholder="{&quot;topic&quot;:&quot;人工智能&quot;}" />
      </div>
    </RunDialog>

    <TriggerDrawer ref="triggerDrawerRef" />
    <RunDrawer ref="runDrawerRef" />
  </Page>

</template>

<style scoped>
.lk-design-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 480px;
}
.lk-name-input {
  width: 160px;
}
.lk-design-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.lk-run-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lk-run-tip {
  margin: 0;
  font-size: 12px;
  color: #86909c;
}
.lk-designer-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}
</style>
