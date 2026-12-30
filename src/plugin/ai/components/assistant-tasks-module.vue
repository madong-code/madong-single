<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { ElMessage, ElMessageBox, ElOption, ElSelect } from 'element-plus';
import {
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-vue-next';

import { $t } from '#/locales';

import { AiAssistantService } from '../api/assistant';

defineOptions({ name: 'AssistantTasksModule' });

const props = defineProps<{
  agents?: Array<{ id: string; name: string }>;
}>();

const emit = defineEmits<{
  openConv: [id: string];
}>();

const loading = ref(false);
const creating = ref(false);
const tasks = ref<any[]>([]);
const total = ref(0);
const goal = ref('');
const taskType = ref('general');
const agentId = ref('');
let pollTimer: null | ReturnType<typeof setInterval> = null;

const taskTypes = [
  { label: $t('ai.tasks.general'), value: 'general' },
  { label: $t('ai.tasks.research'), value: 'research' },
  { label: $t('ai.tasks.writing'), value: 'writing' },
  { label: $t('ai.tasks.data_analysis'), value: 'data' },
];

const activeCount = computed(
  () => tasks.value.filter((t) => isActive(t.status)).length,
);

function isActive(status?: string): boolean {
  return ['planning', 'queued', 'running'].includes(String(status || ''));
}

function statusText(status?: string): string {
  const map: Record<string, string> = {
    queued: $t('ai.tasks.queued'),
    planning: $t('ai.tasks.planning'),
    running: $t('ai.tasks.running'),
    succeeded: $t('ai.tasks.completed'),
    failed: $t('ai.common.failed'),
    cancelled: $t('ai.tasks.canceled'),
  };
  return map[String(status || '')] || String(status || $t('ai.common.unknown'));
}

function statusClass(status?: string): string {
  if (status === 'succeeded') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'cancelled') return 'muted';
  return 'active';
}

function taskTypeLabel(type?: string): string {
  return taskTypes.find((t) => t.value === (type || 'general'))?.label || $t('ai.tasks.general');
}

function progressPct(task: any): number {
  const totalSteps = Math.max(1, Number(task?.step_total || 0));
  return Math.min(100, Math.round((Number(task?.step_done || 0) / totalSteps) * 100));
}

function formatTime(value: unknown): string {
  const n = Number(value || 0);
  if (!n) return '';
  const date = new Date(n > 1e12 ? n : n * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function loadTasks(silent = false) {
  if (!silent) loading.value = true;
  try {
    const res: any = await AiAssistantService.tasks({ page: 1, limit: 30 });
    tasks.value = Array.isArray(res?.items) ? res.items : [];
    total.value = Number(res?.total || 0);
  } catch (error: any) {
    if (!silent) ElMessage.error(error?.message || $t('ai.tasks.list_load_failed'));
    if (silent) return;
    tasks.value = [];
    total.value = 0;
  } finally {
    if (!silent) loading.value = false;
  }
  syncPolling();
}

function syncPolling() {
  const need = activeCount.value > 0;
  if (need && !pollTimer) {
    pollTimer = setInterval(() => void loadTasks(true), 3000);
  } else if (!need && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function createTask() {
  const text = goal.value.trim();
  if (text.length < 10) {
    ElMessage.warning($t('ai.tasks.goal_min'));
    return;
  }
  creating.value = true;
  try {
    await AiAssistantService.taskCreate({
      goal: text,
      task_type: taskType.value,
      agent_id: agentId.value || undefined,
    });
    goal.value = '';
    ElMessage.success($t('ai.tasks.submitted'));
    await loadTasks();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tasks.create_failed'));
  } finally {
    creating.value = false;
  }
}

async function cancelTask(task: any) {
  try {
    await AiAssistantService.taskCancel(String(task.id));
    ElMessage.success($t('ai.tasks.task_canceled'));
    await loadTasks();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tasks.cancel_failed'));
  }
}

async function removeTask(task: any) {
  try {
    await ElMessageBox.confirm($t('ai.tasks.delete_confirm'), $t('ai.tasks.delete_task'), {
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await AiAssistantService.taskDelete(String(task.id));
    ElMessage.success($t('ai.common.deleted'));
    await loadTasks();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.delete_failed'));
  }
}

function openTask(task: any) {
  if (task?.conversation_id) {
    emit('openConv', String(task.conversation_id));
  } else {
    ElMessage.info($t('ai.tasks.no_conversation'));
  }
}

onMounted(() => void loadTasks());
onBeforeUnmount(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});
</script>

<template>
  <section class="atm">
    <div class="atm-inner">
      <div class="atm-head">
        <div>
          <h2>{{ $t('ai.assistant.task_center') }}</h2>
          <p>{{ $t('ai.tasks.module_desc') }}</p>
        </div>
        <button type="button" class="atm-btn" :disabled="loading" @click="loadTasks()">
          <RefreshCw :size="14" :class="{ 'atm-spin': loading }" />
          {{ $t('ai.common.refresh') }}
        </button>
      </div>

      <div class="atm-create">
        <div class="atm-create-head">
          <span class="atm-create-icon"><ListChecks :size="16" /></span>
          <div>
            <strong>{{ $t('ai.tasks.create_task') }}</strong>
            <span>{{ $t('ai.tasks.create_hint') }}</span>
          </div>
        </div>
        <textarea
          v-model="goal"
          class="atm-textarea"
          rows="3"
          :placeholder="$t('ai.tasks.goal_placeholder')"
          @keydown.ctrl.enter.prevent="createTask"
        ></textarea>
        <div class="atm-create-bar">
          <ElSelect v-model="taskType" size="small" class="atm-select">
            <ElOption v-for="t in taskTypes" :key="t.value" :label="t.label" :value="t.value" />
          </ElSelect>
          <ElSelect v-model="agentId" size="small" class="atm-select" :placeholder="$t('ai.common.default_expert')">
            <ElOption :label="$t('ai.common.default_expert')" value="" />
            <ElOption
              v-for="a in props.agents || []"
              :key="a.id"
              :label="a.name"
              :value="String(a.id)"
            />
          </ElSelect>
          <span class="atm-hint">{{ $t('ai.tasks.ctrl_enter_submit') }}</span>
          <button
            type="button"
            class="atm-btn primary"
            :disabled="creating || goal.trim().length < 10"
            @click="createTask"
          >
            <Play :size="13" />
            {{ creating ? $t('ai.common.submitting') : $t('ai.tasks.start') }}
          </button>
        </div>
      </div>

      <div class="atm-list-head">
        <span>{{ $t('ai.tasks.task_list') }}</span>
        <em>{{ total }}</em>
      </div>

      <div v-if="loading && tasks.length === 0" class="atm-empty">
        <Loader2 :size="20" class="atm-spin" />
        <span>{{ $t('ai.common.loading') }}</span>
      </div>
      <div v-else-if="tasks.length === 0" class="atm-empty">
        <ListChecks :size="26" />
        <strong>{{ $t('ai.tasks.no_tasks') }}</strong>
        <span>{{ $t('ai.tasks.no_tasks_hint') }}</span>
      </div>
      <div v-else class="atm-grid">
        <article
          v-for="task in tasks"
          :key="task.id"
          class="atm-card"
          role="button"
          tabindex="0"
          @click="openTask(task)"
          @keydown.enter.prevent="openTask(task)"
        >
          <div class="atm-card-top">
            <span class="atm-status" :class="statusClass(task.status)">
              <Loader2 v-if="isActive(task.status)" :size="10" class="atm-spin" />
              {{ statusText(task.status) }}
            </span>
            <span class="atm-card-actions" @click.stop>
              <button
                v-if="isActive(task.status)"
                type="button"
                :title="$t('ai.tasks.cancel')"
                @click="cancelTask(task)"
              >
                <XCircle :size="14" />
              </button>
              <button
                v-else
                type="button"
                :title="$t('ai.tasks.delete_task')"
                class="danger"
                @click="removeTask(task)"
              >
                <Trash2 :size="14" />
              </button>
            </span>
          </div>
          <div class="atm-card-title" :title="task.title">{{ task.title || $t('ai.tasks.unnamed') }}</div>
          <div v-if="task.goal && task.goal !== task.title" class="atm-card-goal">{{ task.goal }}</div>
          <div v-if="Number(task.step_total || 0) > 0" class="atm-progress">
            <div class="atm-progress-bar">
              <span :style="{ width: `${progressPct(task)}%` }"></span>
            </div>
            <em>{{ $t('ai.tasks.steps_done', { done: task.step_done || 0, total: task.step_total || 0 }) }}</em>
          </div>
          <div v-else-if="task.error_msg" class="atm-card-error">{{ task.error_msg }}</div>
          <div class="atm-card-meta">
            <span>{{ taskTypeLabel(task.task_type) }}</span>
            <time>{{ formatTime(task.created_at) }}</time>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.atm {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}
.atm-inner {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 18px 24px 40px;
  box-sizing: border-box;
}
.atm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.atm-head h2 {
  margin: 0 0 4px;
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-weight: 700;
}
.atm-head p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
}
.atm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
}
.atm-btn:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.atm-btn.primary {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
  color: #fff;
}
.atm-btn.primary:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.atm-create {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 18px;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
}
.atm-create-head {
  display: flex;
  align-items: center;
  gap: 9px;
}
.atm-create-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.atm-create-head strong {
  display: block;
  color: var(--el-text-color-primary);
  font-size: 13px;
}
.atm-create-head span {
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}
.atm-textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  outline: none;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  box-sizing: border-box;
}
.atm-textarea:focus {
  border-color: var(--el-color-primary);
}
.atm-create-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.atm-select {
  width: 128px;
}
.atm-hint {
  flex: 1;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}
.atm-list-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
  font-weight: 600;
}
.atm-list-head em {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  font-size: 11px;
  font-style: normal;
}
.atm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
}
.atm-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.atm-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 14px rgb(79 110 247 / 8%);
}
.atm-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.atm-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.atm-status.active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.atm-status.success {
  background: rgb(16 185 129 / 12%);
  color: #10b981;
}
.atm-status.danger {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}
.atm-status.muted {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}
.atm-card-actions {
  display: inline-flex;
  gap: 2px;
}
.atm-card-actions button {
  display: inline-flex;
  width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.atm-card-actions button:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.atm-card-actions button.danger:hover {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
}
.atm-card-title {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atm-card-goal {
  display: -webkit-box;
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.atm-card-error {
  color: var(--el-color-danger);
  font-size: 11.5px;
}
.atm-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}
.atm-progress-bar {
  height: 5px;
  flex: 1;
  overflow: hidden;
  border-radius: 999px;
  background: var(--el-fill-color-light);
}
.atm-progress-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6366f1, #8b5cf6);
  transition: width 0.2s ease;
}
.atm-progress em {
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-style: normal;
}
.atm-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}
.atm-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 56px 16px;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
  text-align: center;
}
.atm-empty strong {
  color: var(--el-text-color-regular);
  font-size: 14px;
}
.atm-spin {
  animation: atm-spin 1s linear infinite;
}
@keyframes atm-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
