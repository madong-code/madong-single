<script setup lang="ts">
import type { TopoIssue } from './types';

import { computed, ref } from 'vue';

import { $t } from '#/locales';

defineOptions({ name: 'AiFlowProblemPanel' });

const props = defineProps<{
  issues: TopoIssue[];
}>();

const emit = defineEmits<{
  locate: [issue: TopoIssue];
}>();

const expanded = ref(true);
const errorCount = computed(() => props.issues.filter((i) => i.level === 'error').length);
const warningCount = computed(() => props.issues.filter((i) => i.level === 'warning').length);

defineExpose({
  expand: () => {
    expanded.value = true;
  },
});
</script>

<template>
  <div class="lk-problems" :class="{ collapsed: !expanded }">
    <div class="lk-problems-head" @click="expanded = !expanded">
      <span class="lk-problems-title">
        {{ $t('ai.designer.problem_summary', { errors: errorCount, warnings: warningCount }) }}
      </span>
      <span class="lk-problems-toggle">{{ expanded ? '▾' : '▸' }}</span>
    </div>
    <div v-if="expanded" class="lk-problems-body">
      <div v-if="issues.length === 0" class="lk-problem-empty">{{ $t('ai.designer.no_problems') }}</div>
      <div
        v-for="(issue, idx) in issues"
        :key="idx"
        class="lk-problem-item"
        :class="issue.level"
        @click="emit('locate', issue)"
      >
        <span class="lk-problem-dot"></span>
        <span class="lk-problem-msg">{{ issue.message }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lk-problems {
  position: absolute;
  right: 16px;
  bottom: 16px;
  width: 320px;
  max-height: 260px;
  background: rgb(255 255 255 / 96%);
  border: 1px solid #e5e6eb;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 10%);
  z-index: 20;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.lk-problems.collapsed {
  width: 260px;
}
.lk-problems-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  cursor: pointer;
  background: #f7f8fa;
  font-size: 12px;
  font-weight: 600;
  color: #1f2329;
}
.lk-problems-body {
  overflow-y: auto;
  max-height: 200px;
  padding: 6px;
}
.lk-problem-empty {
  padding: 10px;
  font-size: 12px;
  color: #00b42a;
  text-align: center;
}
.lk-problem-item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  line-height: 1.5;
}
.lk-problem-item:hover {
  background: #f2f3f5;
}
.lk-problem-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-top: 5px;
  flex-shrink: 0;
  background: #86909c;
}
.lk-problem-item.error .lk-problem-dot {
  background: #f53f3f;
}
.lk-problem-item.error .lk-problem-msg {
  color: #cb2634;
}
.lk-problem-item.warning .lk-problem-dot {
  background: #ff7d00;
}
.lk-problem-item.warning .lk-problem-msg {
  color: #b25e00;
}
</style>
