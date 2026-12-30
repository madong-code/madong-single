<script setup lang="ts">
import type {
  DesignerOptions,
  FlowGraphEdge,
  FlowGraphNode,
  FlowNodeKind,
} from './types';

import { computed, nextTick, reactive, ref, watch } from 'vue';

import {
  ElButton,
  ElInput,
  ElInputNumber,
  ElOption,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElTag,
} from 'element-plus';

import { useDialog } from '#/components/dialog';
import { $t } from '#/locales';

import { NODE_META } from './types';

defineOptions({ name: 'AiFlowPropertyDrawer' });

const props = defineProps<{
  availableVars: string[];
  editable: boolean;
  options: DesignerOptions;
}>();

const emit = defineEmits<{
  applyEdge: [edge: FlowGraphEdge];
  applyNode: [node: FlowGraphNode];
}>();

const [Drawer, drawerApi] = useDialog({
  dialogType: 'drawer',
  width: 520,
  title: $t('ai.designer.properties'),
  closeOnClickModal: true,
  destroyOnClose: false,
  footer: false,
});

const mode = ref<'edge' | 'node' | null>(null);
const node = ref<FlowGraphNode | null>(null);
const edge = ref<FlowGraphEdge | null>(null);
const sourceKind = ref<FlowNodeKind | null>(null);
const activeField = ref('prompt');

const nodeForm = reactive<FlowGraphNode>({
  id: '',
  type: 'llm',
  name: '',
  config: {},
});

const edgeForm = reactive<FlowGraphEdge>({
  id: '',
  source: '',
  target: '',
  sourceHandle: null,
  label: '',
});

const kindMeta = computed(() =>
  node.value ? NODE_META[node.value.type] : null,
);

const handleModel = computed({
  get: () => edgeForm.sourceHandle || undefined,
  set: (value: any) => {
    edgeForm.sourceHandle = value ? String(value) : null;
  },
});

const defaultFieldOfKind: Record<FlowNodeKind, string> = {
  start: '',
  llm: 'prompt',
  knowledge: 'query',
  tool: 'args',
  condition: 'left',
  delay: '',
  set: 'value',
  template: 'template',
  confirm: 'content',
  http: 'url',
  end: '',
};

function cloneJson<T>(value: T): T {
  // eslint-disable-next-line unicorn/prefer-structured-clone
  return JSON.parse(JSON.stringify(value)) as T;
}

function openNode(target: FlowGraphNode) {
  suppressApply = true;
  cancelPendingApply();
  mode.value = 'node';
  node.value = target;
  edge.value = null;
  activeField.value = defaultFieldOfKind[target.type] || '';
  const config = cloneJson(target.config || {});
  if (!Array.isArray(config.inputs)) config.inputs = [];
  if (!Array.isArray(config.kb_ids)) config.kb_ids = [];
  if (!Array.isArray(config.outputs)) config.outputs = [];
  if (target.type === 'llm') {
    config.model_id = String(config.model_id ?? '0') || '0';
    config.agent_id = String(config.agent_id ?? '0') || '0';
  }
  if (target.type === 'http') {
    if (
      config.headers !== undefined &&
      config.headers !== null &&
      typeof config.headers === 'object'
    ) {
      config.headers = JSON.stringify(config.headers, null, 2);
    } else if (!config.headers) {
      config.headers = '{}';
    }
    if (config.timeout === undefined) config.timeout = 15;
    if (!config.output_key) config.output_key = 'http_output';
  }
  if (target.type === 'delay' && config.seconds === undefined) {
    config.seconds = 3;
  }
  if (target.type === 'set' && !config.variable) {
    config.variable = 'my_var';
  }
  if (target.type === 'template' && !config.output_key) {
    config.output_key = 'template_output';
  }
  Object.assign(nodeForm, {
    id: target.id,
    type: target.type,
    name: target.name,
    position: target.position
      ? { ...target.position }
      : { x: 0, y: 0 },
    config,
  });
  void nextTick(() => {
    suppressApply = false;
  });
  void drawerApi.setState({ title: $t('ai.designer.node_config_title', { name: target.name }) });
  drawerApi.open();
}

function openEdge(target: FlowGraphEdge, srcKind: FlowNodeKind | null) {
  suppressApply = true;
  cancelPendingApply();
  mode.value = 'edge';
  node.value = null;
  edge.value = target;
  sourceKind.value = srcKind;
  Object.assign(edgeForm, {
    id: target.id || '',
    source: target.source,
    target: target.target,
    sourceHandle: target.sourceHandle || null,
    label: target.label || '',
  });
  void nextTick(() => {
    suppressApply = false;
  });
  void drawerApi.setState({ title: $t('ai.designer.edge_config') });
  drawerApi.open();
}

function addInput() {
  nodeForm.config.inputs = [
    ...(nodeForm.config.inputs || []),
    { key: '', label: '', default: '' },
  ];
}

function removeInput(index: number) {
  const list = [...(nodeForm.config.inputs || [])];
  list.splice(index, 1);
  nodeForm.config.inputs = list;
}

function insertVar(key: string) {
  const token = `{{${key}}}`;
  const field = activeField.value;
  if (!field) return;
  nodeForm.config[field] = String(nodeForm.config[field] || '') + token;
}

function varLabel(key: string): string {
  return `{{${key}}}`;
}

let suppressApply = false;
let applyTimer: null | ReturnType<typeof setTimeout> = null;
const APPLY_DEBOUNCE_MS = 180;

function cancelPendingApply() {
  if (applyTimer) {
    clearTimeout(applyTimer);
    applyTimer = null;
  }
}

function applyNow() {
  cancelPendingApply();
  if (suppressApply || !props.editable) return;
  if (mode.value === 'node' && nodeForm.id) {
    const config = cloneJson(nodeForm.config || {});
    if (nodeForm.type === 'start' && Array.isArray(config.inputs)) {
      config.inputs = config.inputs.filter(
        (item: any) => String(item?.key || '').trim() !== '',
      );
    }
    emit('applyNode', {
      id: nodeForm.id,
      type: nodeForm.type,
      name:
        nodeForm.name.trim() ||
        node.value?.name ||
        kindMeta.value?.label ||
        nodeForm.type,
      position: nodeForm.position
        ? { ...nodeForm.position }
        : undefined,
      config,
    });
    return;
  }
  if (mode.value === 'edge' && edgeForm.id) {
    emit('applyEdge', {
      id: edgeForm.id,
      source: edgeForm.source,
      target: edgeForm.target,
      sourceHandle: edgeForm.sourceHandle || null,
      label: edgeForm.label || '',
    });
  }
}

function scheduleApply() {
  if (suppressApply || !props.editable) return;
  cancelPendingApply();
  applyTimer = setTimeout(() => {
    applyTimer = null;
    applyNow();
  }, APPLY_DEBOUNCE_MS);
}

watch(nodeForm, scheduleApply, { deep: true });
watch(edgeForm, scheduleApply, { deep: true });

watch(mode, () => {
  cancelPendingApply();
});

defineExpose({
  close: () => {
    cancelPendingApply();
    drawerApi.close();
  },
  openNode,
  openEdge,
});
</script>

<template>
  <Drawer>
    <div v-if="mode === 'node'" class="lk-prop">
      <div class="lk-prop-banner">
        <span
          class="lk-prop-icon"
          :style="{ color: kindMeta?.color, background: kindMeta?.bg }"
        >
          {{ kindMeta?.icon }}
        </span>
        <div class="lk-prop-banner-info">
          <div class="lk-prop-banner-title">{{ kindMeta?.label }}</div>
          <div class="lk-prop-banner-desc">{{ kindMeta?.desc }}</div>
        </div>
      </div>

      <div class="lk-section-title">{{ $t('ai.designer.basic_info') }}</div>
      <div class="lk-field">
        <label>{{ $t('ai.designer.node_name') }}</label>
        <ElInput
          v-model="nodeForm.name"
          maxlength="64"
          :placeholder="$t('ai.designer.node_display_name')"
        />
      </div>

      <!-- 开始 -->
      <template v-if="nodeForm.type === 'start'">
        <div class="lk-section-title">{{ $t('ai.designer.input_vars_section') }}</div>
        <div
          v-for="(inp, idx) in nodeForm.config.inputs"
          :key="idx"
          class="lk-input-row"
        >
          <ElInput v-model="inp.key" :placeholder="$t('ai.designer.var_key_hint')" />
          <ElInput v-model="inp.label" :placeholder="$t('ai.designer.display_name')" />
          <ElInput v-model="inp.default" :placeholder="$t('ai.designer.default_value')" />
          <ElButton link type="danger" @click="removeInput(Number(idx))">
            {{ $t('ai.common.delete') }}
          </ElButton>
        </div>
        <ElButton size="small" class="lk-add-btn" @click="addInput">
          {{ $t('ai.designer.add_input_var') }}
        </ElButton>
        <div class="lk-tip">
          {{ $t('ai.designer.input_var_tip_a') }}<code v-pre>{{变量名}}</code>{{ $t('ai.designer.input_var_tip_b') }}
        </div>
      </template>

      <!-- 大模型 -->
      <template v-else-if="nodeForm.type === 'llm'">
        <div class="lk-section-title">{{ $t('ai.designer.model_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.common.model') }}</label>
          <ElSelect
            v-model="nodeForm.config.model_id"
            style="width: 100%"
            :placeholder="$t('ai.designer.by_scene')"
          >
            <ElOption value="0" :label="$t('ai.designer.by_flow_llm')" />
            <ElOption
              v-for="m in props.options.models"
              :key="m.id"
              :value="String(m.id)"
              :label="`${m.name} (${m.model_code || m.id})`"
            />
          </ElSelect>
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.expert_optional') }}</label>
          <ElSelect
            v-model="nodeForm.config.agent_id"
            style="width: 100%"
            :placeholder="$t('ai.designer.no_expert')"
          >
            <ElOption value="0" :label="$t('ai.designer.no_expert')" />
            <ElOption
              v-for="a in props.options.agents"
              :key="a.id"
              :value="String(a.id)"
              :label="a.name"
            />
          </ElSelect>
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.prompt_label') }}</label>
          <ElInput
            v-model="nodeForm.config.prompt"
            type="textarea"
            :rows="7"
            :placeholder="$t('ai.designer.example_prompt')"
            @focus="activeField = 'prompt'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.output_var_key') }}</label>
          <ElInput
            v-model="nodeForm.config.output_key"
            placeholder="llm_output"
          />
        </div>
      </template>

      <!-- 知识检索 -->
      <template v-else-if="nodeForm.type === 'knowledge'">
        <div class="lk-section-title">{{ $t('ai.designer.search_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.query_label') }}</label>
          <ElInput
            v-model="nodeForm.config.query"
            type="textarea"
            :rows="3"
            :placeholder="$t('ai.designer.example_search')"
            @focus="activeField = 'query'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.common.knowledge_base') }}</label>
          <ElSelect
            v-model="nodeForm.config.kb_ids"
            multiple
            filterable
            style="width: 100%"
            :placeholder="$t('ai.designer.select_kbs')"
          >
            <ElOption
              v-for="kb in props.options.kbs"
              :key="kb.id"
              :value="String(kb.id)"
              :label="kb.name"
            />
          </ElSelect>
        </div>
        <div class="lk-field">
          <label>Top K</label>
          <ElInputNumber
            v-model="nodeForm.config.top_k"
            :min="1"
            :max="10"
            controls-position="right"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.output_var_key') }}</label>
          <ElInput
            v-model="nodeForm.config.output_key"
            placeholder="knowledge"
          />
        </div>
      </template>

      <!-- 工具调用 -->
      <template v-else-if="nodeForm.type === 'tool'">
        <div class="lk-section-title">{{ $t('ai.designer.tool_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.common.tool') }}</label>
          <ElSelect
            v-model="nodeForm.config.tool_code"
            filterable
            style="width: 100%"
            :placeholder="$t('ai.designer.select_tools')"
          >
            <ElOption
              v-for="t in props.options.tools"
              :key="t.code"
              :value="t.code"
              :label="`${t.name} (${t.code})`"
            />
          </ElSelect>
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.params_label') }}</label>
          <ElInput
            v-model="nodeForm.config.args"
            type="textarea"
            :rows="5"
            placeholder="{&quot;query&quot;:&quot;{{topic}}&quot;}"
            @focus="activeField = 'args'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.output_var_key') }}</label>
          <ElInput
            v-model="nodeForm.config.output_key"
            placeholder="tool_output"
          />
        </div>
      </template>

      <!-- 条件分支 -->
      <template v-else-if="nodeForm.type === 'condition'">
        <div class="lk-section-title">{{ $t('ai.designer.condition_rules') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.left_value') }}</label>
          <ElInput
            v-model="nodeForm.config.left"
            placeholder="{{llm_output}}"
            @focus="activeField = 'left'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.operator') }}</label>
          <ElSelect
            v-model="nodeForm.config.operator"
            style="width: 100%"
          >
            <ElOption value="eq" :label="$t('ai.designer.op_eq')" />
            <ElOption value="neq" :label="$t('ai.designer.op_neq')" />
            <ElOption value="contains" :label="$t('ai.designer.op_contains')" />
            <ElOption
              value="not_contains"
              :label="$t('ai.designer.op_not_contains')"
            />
            <ElOption value="gt" :label="$t('ai.designer.op_gt')" />
            <ElOption value="lt" :label="$t('ai.designer.op_lt')" />
            <ElOption value="empty" :label="$t('ai.designer.op_empty')" />
            <ElOption value="not_empty" :label="$t('ai.designer.op_not_empty')" />
          </ElSelect>
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.right_value') }}</label>
          <ElInput
            v-model="nodeForm.config.right"
            :placeholder="$t('ai.designer.compare_value_hint')"
            @focus="activeField = 'right'"
          />
        </div>
        <div class="lk-tip">
          {{ $t('ai.designer.branch_tip') }}
        </div>
      </template>

      <!-- 延时等待 -->
      <template v-else-if="nodeForm.type === 'delay'">
        <div class="lk-section-title">{{ $t('ai.designer.wait_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.wait_seconds_label') }}</label>
          <ElInputNumber
            v-model="nodeForm.config.seconds"
            :min="0"
            :max="60"
            controls-position="right"
          />
        </div>
        <div class="lk-tip">
          {{ $t('ai.designer.wait_tip') }}
        </div>
      </template>

      <!-- 变量赋值 -->
      <template v-else-if="nodeForm.type === 'set'">
        <div class="lk-section-title">{{ $t('ai.designer.var_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.var_name_label') }}</label>
          <ElInput
            v-model="nodeForm.config.variable"
            placeholder="my_var"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.var_value_label') }}</label>
          <ElInput
            v-model="nodeForm.config.value"
            type="textarea"
            :rows="3"
            placeholder="{{llm_output}}"
            @focus="activeField = 'value'"
          />
        </div>
        <div class="lk-tip">
          {{ $t('ai.designer.assign_tip_a') }}<code v-pre>{{变量名}}</code>{{ $t('ai.designer.assign_tip_b') }}
        </div>
      </template>

      <!-- 文本模板 -->
      <template v-else-if="nodeForm.type === 'template'">
        <div class="lk-section-title">{{ $t('ai.designer.template_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.template_label') }}</label>
          <ElInput
            v-model="nodeForm.config.template"
            type="textarea"
            :rows="5"
            :placeholder="$t('ai.designer.example_template')"
            @focus="activeField = 'template'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.output_var_key') }}</label>
          <ElInput
            v-model="nodeForm.config.output_key"
            placeholder="template_output"
          />
        </div>
      </template>

      <!-- 人工确认 -->
      <template v-else-if="nodeForm.type === 'confirm'">
        <div class="lk-section-title">{{ $t('ai.designer.confirm_content') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.confirm_title') }}</label>
          <ElInput
            v-model="nodeForm.config.title"
            :placeholder="$t('ai.assistant.confirm_execute')"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.confirm_content_label') }}</label>
          <ElInput
            v-model="nodeForm.config.content"
            type="textarea"
            :rows="4"
            :placeholder="$t('ai.designer.confirm_message')"
            @focus="activeField = 'content'"
          />
        </div>
      </template>

      <!-- HTTP 请求 -->
      <template v-else-if="nodeForm.type === 'http'">
        <div class="lk-section-title">{{ $t('ai.designer.request_config') }}</div>
        <div class="lk-section-row">
          <div class="lk-field lk-field-grow">
            <label>{{ $t('ai.designer.method_label') }}</label>
            <ElSelect
              v-model="nodeForm.config.method"
              style="width: 100%"
            >
              <ElOption value="GET" label="GET" />
              <ElOption value="POST" label="POST" />
              <ElOption value="PUT" label="PUT" />
              <ElOption value="PATCH" label="PATCH" />
              <ElOption value="DELETE" label="DELETE" />
              <ElOption value="HEAD" label="HEAD" />
            </ElSelect>
          </div>
          <div class="lk-field lk-field-sm">
            <label>{{ $t('ai.designer.timeout_label') }}</label>
            <ElInputNumber
              v-model="nodeForm.config.timeout"
              :min="1"
              :max="60"
              controls-position="right"
            />
          </div>
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.url_label') }}</label>
          <ElInput
            v-model="nodeForm.config.url"
            placeholder="https://api.example.com/v1/items?q={{topic}}"
            @focus="activeField = 'url'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.headers_label') }}</label>
          <ElInput
            v-model="nodeForm.config.headers"
            type="textarea"
            :rows="4"
            placeholder="{&quot;Authorization&quot;:&quot;Bearer xxx&quot;,&quot;Content-Type&quot;:&quot;application/json&quot;}"
            @focus="activeField = 'headers'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.body_label') }}</label>
          <ElInput
            v-model="nodeForm.config.body"
            type="textarea"
            :rows="5"
            placeholder="{&quot;title&quot;:&quot;{{topic}}&quot;}"
            @focus="activeField = 'body'"
          />
        </div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.response_key_label') }}</label>
          <ElInput
            v-model="nodeForm.config.output_key"
            placeholder="http_output"
          />
        </div>
        <div class="lk-tip">
          {{ $t('ai.designer.http_tip_a') }}<code v-pre>{{output_key}}__status</code>{{ $t('ai.designer.http_tip_b') }}
        </div>
      </template>

      <!-- 结束 -->
      <template v-else-if="nodeForm.type === 'end'">
        <div class="lk-section-title">{{ $t('ai.designer.output_config') }}</div>
        <div class="lk-field">
          <label>{{ $t('ai.designer.output_vars') }}</label>
          <ElSelect
            v-model="nodeForm.config.outputs"
            multiple
            filterable
            allow-create
            default-first-option
            style="width: 100%"
            :placeholder="$t('ai.designer.select_output_var')"
          >
            <ElOption
              v-for="v in props.availableVars"
              :key="v"
              :value="v"
              :label="varLabel(v)"
            />
          </ElSelect>
        </div>
      </template>

      <div
        v-if="
          props.availableVars.length > 0 &&
          nodeForm.type !== 'start' &&
          nodeForm.type !== 'end'
        "
        class="lk-vars"
      >
        <span class="lk-vars-title">{{ $t('ai.designer.available_vars') }}</span>
        <ElTag
          v-for="v in props.availableVars"
          :key="v"
          size="small"
          class="lk-var-chip"
          @click="insertVar(v)"
        >
          {{ varLabel(v) }}
        </ElTag>
      </div>
    </div>

    <div v-else-if="mode === 'edge'" class="lk-prop">
      <div class="lk-prop-banner">
        <span class="lk-prop-icon edge">⇢</span>
        <div class="lk-prop-banner-info">
          <div class="lk-prop-banner-title">{{ $t('ai.designer.edge_title') }}</div>
          <div class="lk-prop-banner-desc">
            {{ edgeForm.source }} → {{ edgeForm.target }}
          </div>
        </div>
      </div>
      <div v-if="sourceKind === 'condition'" class="lk-field">
        <label>{{ $t('ai.designer.node_branch') }}</label>
        <ElRadioGroup v-model="handleModel">
          <ElRadioButton value="true">{{ $t('ai.designer.true_satisfied') }}</ElRadioButton>
          <ElRadioButton value="false">{{ $t('ai.designer.false_not_satisfied') }}</ElRadioButton>
        </ElRadioGroup>
      </div>
      <div class="lk-field">
        <label>{{ $t('ai.designer.edge_label_optional') }}</label>
        <ElInput v-model="edgeForm.label" :placeholder="$t('ai.designer.display_label')" />
      </div>
    </div>
  </Drawer>
</template>

<style scoped>
.lk-prop {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  padding: 18px 22px 28px;
  overflow-y: auto;
  box-sizing: border-box;
}

.lk-add-btn {
  align-self: flex-start;
}

.lk-prop-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
}

.lk-prop-icon {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  font-size: 17px;
}

.lk-prop-icon.edge {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.lk-prop-banner-info {
  min-width: 0;
  flex: 1;
}

.lk-prop-banner-title {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
}

.lk-prop-banner-desc {
  margin-top: 2px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-section-title {
  margin-top: 2px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 600;
}

.lk-section-row {
  display: flex;
  gap: 10px;
}

.lk-field-grow {
  min-width: 0;
  flex: 1;
}

.lk-field-sm {
  width: 120px;
  flex: none;
}

.lk-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lk-field label {
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 500;
}

.lk-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lk-tip {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.lk-tip code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--el-fill-color-darker);
  color: var(--el-color-primary);
  font-size: 11px;
}

.lk-vars {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.lk-vars-title {
  width: 100%;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-var-chip {
  cursor: pointer;
}
</style>
