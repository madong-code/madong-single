<script setup lang="ts">
import type { FlowNodeKind } from './types';

import { computed, ref } from 'vue';

import { ElInput } from 'element-plus';
import {
  BookOpen,
  Clock3,
  FileText,
  Flag,
  GitBranch,
  Globe,
  Play,
  Search,
  Sparkles,
  UserCheck,
  Variable,
  Wrench,
} from 'lucide-vue-next';

import { $t } from '#/locales';

import { NODE_GROUPS, NODE_META } from './types';

defineOptions({ name: 'AiFlowPalette' });

const props = defineProps<{
  editable: boolean;
}>();

const emit = defineEmits<{
  startDrag: [kind: FlowNodeKind];
}>();

const keyword = ref('');

const paletteIcons: Record<FlowNodeKind, any> = {
  start: Play,
  llm: Sparkles,
  knowledge: BookOpen,
  tool: Wrench,
  condition: GitBranch,
  delay: Clock3,
  set: Variable,
  template: FileText,
  confirm: UserCheck,
  http: Globe,
  end: Flag,
};

const filteredGroups = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return NODE_GROUPS.map((group) => {
    const items = group.items
      .map((kind) => ({ kind, ...NODE_META[kind] }))
      .filter((item) => {
        if (!kw) return true;
        return (
          item.label.toLowerCase().includes(kw) ||
          item.desc.toLowerCase().includes(kw) ||
          item.kind.toLowerCase().includes(kw)
        );
      });
    return { ...group, items };
  }).filter((group) => group.items.length > 0);
});

const hasResult = computed(() => filteredGroups.value.length > 0);

const totalCount = computed(() =>
  NODE_GROUPS.reduce((sum, group) => sum + group.items.length, 0),
);

function iconOf(kind: FlowNodeKind) {
  return paletteIcons[kind] || Sparkles;
}

function onMouseDown(e: MouseEvent, kind: FlowNodeKind) {
  if (!props.editable) return;
  e.preventDefault();
  emit('startDrag', kind);
}
</script>

<template>
  <div class="lk-palette">
    <div class="lk-palette-head">
      <span class="lk-palette-title">{{ $t('ai.designer.node_library') }}</span>
      <span class="lk-palette-count">{{ $t('ai.designer.node_count', { count: totalCount }) }}</span>
    </div>

    <div class="lk-palette-search">
      <ElInput
        v-model="keyword"
        size="small"
        :placeholder="$t('ai.designer.search_nodes')"
        clearable
      >
        <template #prefix>
          <Search :size="13" />
        </template>
      </ElInput>
    </div>

    <div class="lk-palette-scroll">
      <template v-for="group in filteredGroups" :key="group.key">
        <div class="lk-group-title">{{ group.label }}</div>
        <div class="lk-group-items">
          <button
            v-for="item in group.items"
            :key="item.kind"
            type="button"
            class="lk-palette-item"
            :class="[{ disabled: !editable }, `kind-${item.kind}`]"
            :title="`${item.label}：${item.desc}`"
            @mousedown="onMouseDown($event, item.kind)"
          >
            <span
              class="lk-palette-icon"
              :style="{ color: item.color, background: item.bg }"
            >
              <component :is="iconOf(item.kind)" :size="16" />
            </span>
            <span class="lk-palette-info">
              <span class="lk-palette-label">{{ item.label }}</span>
              <span class="lk-palette-desc">{{ item.desc }}</span>
            </span>
          </button>
        </div>
      </template>

      <div v-if="!hasResult" class="lk-palette-empty">
        {{ $t('ai.designer.no_matching_nodes') }}
      </div>
    </div>

    <div class="lk-palette-foot">{{ $t('ai.designer.palette_hint') }}</div>
  </div>
</template>

<style scoped>
.lk-palette {
  display: flex;
  width: 244px;
  flex: none;
  flex-direction: column;
  border-right: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.lk-palette-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  padding: 14px 14px 8px;
}

.lk-palette-title {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
}

.lk-palette-count {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.lk-palette-search {
  flex: none;
  padding: 0 12px 10px;
}

.lk-palette-search :deep(.el-input__wrapper) {
  border-radius: 8px;
}

.lk-palette-scroll {
  min-height: 0;
  flex: 1;
  padding: 0 10px 10px;
  overflow-y: auto;
}

.lk-group-title {
  padding: 10px 4px 6px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.5px;
}

.lk-group-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lk-palette-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  cursor: grab;
  text-align: left;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    transform 0.15s ease;
  box-sizing: border-box;
}

.lk-palette-item:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 12px rgb(79 110 247 / 12%);
  transform: translateY(-1px);
}

.lk-palette-item:active {
  cursor: grabbing;
}

.lk-palette-item.disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.lk-palette-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
}

.lk-palette-info {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.lk-palette-label {
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
}

.lk-palette-desc {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-palette-empty {
  padding: 24px 8px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.lk-palette-foot {
  flex: none;
  padding: 8px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  line-height: 1.5;
}
</style>
