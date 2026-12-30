<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';

import { ElButton, ElMessage, ElTag } from 'element-plus';

import { useDialog } from '#/components/dialog';
import { $t } from '#/locales';
import { AiFlowService as AiFlowApi } from '#/plugin/ai/api/flow';

defineOptions({ name: 'AiFlowRunDrawer' });

const [Drawer, drawerApi] = useDialog({
  dialogType: 'drawer',
  width: 760,
  title: $t('ai.usage.run_records'),
  closeOnClickModal: false,
  showConfirmButton: false,
  showCancelButton: false,
});

const flowId = ref('');
const runs = ref<any[]>([]);
const detail = ref<any>(null);
const loading = ref(false);
let timer: any = null;

function statusType(status: string): 'danger' | 'info' | 'primary' | 'success' | 'warning' {
  switch (status) {
    case 'failed': {
      return 'danger';
    }
    case 'queued':
    case 'running': {
      return 'primary';
    }
    case 'success': {
      return 'success';
    }
    case 'waiting': {
      return 'warning';
    }
    default: {
      return 'info';
    }
  }
}

function stopPoll() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

async function loadRuns() {
  if (!flowId.value) return;
  try {
    const res: any = await AiFlowApi.runs({ flow_id: flowId.value, page: 1, limit: 30 });
    runs.value = res?.items || [];
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.designer.runs_load_failed'));
  }
}

async function loadDetail(runId: string) {
  try {
    detail.value = await AiFlowApi.runDetail(runId);
    const st = detail.value?.run?.status;
    if (['queued', 'running', 'waiting'].includes(st)) {
      if (!timer) {
        timer = setInterval(() => {
          if (detail.value?.run?.id) {
            void loadDetail(String(detail.value.run.id)).then(loadRuns);
          }
        }, 2500);
      }
    } else {
      stopPoll();
      void loadRuns();
    }
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.designer.run_detail_failed'));
  }
}

async function open(id: string) {
  flowId.value = id;
  detail.value = null;
  stopPoll();
  drawerApi.open();
  loading.value = true;
  await loadRuns();
  loading.value = false;
}

async function cancelRun(runId: string) {
  try {
    await AiFlowApi.runCancel(runId);
    ElMessage.success($t('ai.tasks.canceled'));
    await loadDetail(runId);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tasks.cancel_failed'));
  }
}

async function retryRun(run: any) {
  try {
    const res: any = await AiFlowApi.runRetry(String(run.id));
    ElMessage.success($t('ai.designer.run_created', { id: res?.run_id || '' }));
    await loadRuns();
    if (res?.run_id) await loadDetail(String(res.run_id));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.designer.retry_failed'));
  }
}

async function confirmRun(runId: string, decision: string) {
  try {
    await AiFlowApi.runConfirm(runId, decision);
    ElMessage.success(decision === 'approve' ? $t('ai.designer.confirmed') : $t('ai.designer.rejected'));
    await loadDetail(runId);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.action_failed'));
  }
}

function waitingLog(): any {
  const logs = detail.value?.logs || [];
  for (let i = logs.length - 1; i >= 0; i -= 1) {
    if (logs[i].status === 'waiting') return logs[i];
  }
  return null;
}

function pretty(v: any): string {
  if (v === null || v === undefined || v === '') return '';
  try {
    return JSON.stringify(typeof v === 'string' ? JSON.parse(v) : v, null, 2);
  } catch {
    return String(v);
  }
}

function close() {
  stopPoll();
  drawerApi.close();
}

onBeforeUnmount(() => stopPoll());

defineExpose({ open });
</script>

<template>
  <Drawer>
    <div class="lk-runs" v-loading="loading">
      <div class="lk-runs-head">
        <span class="lk-runs-title">{{ $t('ai.designer.run_instances') }}</span>
        <div class="lk-runs-actions">
          <ElButton size="small" @click="loadRuns">{{ $t('ai.common.refresh') }}</ElButton>
          <ElButton size="small" @click="close">{{ $t('ai.common.close') }}</ElButton>
        </div>
      </div>
      <div class="lk-runs-list">
        <div v-if="runs.length === 0" class="lk-empty">{{ $t('ai.designer.no_runs') }}</div>
        <div
          v-for="r in runs"
          :key="r.id"
          class="lk-run-row"
          :class="{ active: String(detail?.run?.id) === String(r.id) }"
          @click="loadDetail(String(r.id))"
        >
          <span class="lk-run-id">#{{ r.id }}</span>
          <ElTag size="small" :type="statusType(String(r.status))">{{ r.status }}</ElTag>
          <span class="lk-run-meta">{{ r.trigger_type }} · {{ r.duration_ms || 0 }}ms</span>
        </div>
      </div>

      <div v-if="detail?.run" class="lk-run-detail">
        <div class="lk-detail-row">
          <span>{{ $t('ai.designer.run_no', { id: detail.run.id }) }}</span>
          <ElTag size="small" :type="statusType(String(detail.run.status))">{{ detail.run.status }}</ElTag>
          <ElButton v-if="['queued', 'running', 'waiting'].includes(detail.run.status)" size="small" @click="cancelRun(String(detail.run.id))">{{ $t('ai.common.cancel') }}</ElButton>
          <ElButton size="small" @click="retryRun(detail.run)">{{ $t('ai.common.retry') }}</ElButton>
        </div>
        <div v-if="detail.run.error_msg" class="lk-error">{{ $t('ai.designer.fail_reason_value', { reason: detail.run.error_msg }) }}</div>

        <div v-if="waitingLog()" class="lk-waiting">
          <div class="lk-waiting-title">
            {{ waitingLog().output?.wait_type === 'sandbox' ? $t('ai.designer.waiting_code') : $t('ai.designer.waiting_confirm') }}
          </div>
          <template v-if="waitingLog().output?.wait_type === 'confirm'">
            <div class="lk-waiting-content">{{ waitingLog().output?.content || waitingLog().output?.title || $t('ai.designer.confirm_continue') }}</div>
            <div class="lk-waiting-actions">
              <ElButton type="primary" size="small" @click="confirmRun(String(detail.run.id), 'approve')">{{ $t('ai.designer.approve_continue') }}</ElButton>
              <ElButton type="danger" size="small" @click="confirmRun(String(detail.run.id), 'reject')">{{ $t('ai.common.reject') }}</ElButton>
            </div>
          </template>
          <template v-else>
            <div class="lk-waiting-content">{{ $t('ai.designer.job_no', { id: waitingLog().output?.job_id || '-' }) }}</div>
          </template>
        </div>

        <div class="lk-logs">
          <div v-for="log in detail.logs || []" :key="log.id" class="lk-log-item">
            <div class="lk-log-head">
              <span class="lk-log-seq">{{ log.seq }}</span>
              <span class="lk-log-name">{{ log.node_name || log.node_id }}</span>
              <ElTag size="small" :type="statusType(String(log.status))">{{ log.status }}</ElTag>
              <span class="lk-log-meta">{{ log.node_type }} · {{ log.latency_ms || 0 }}ms<template v-if="Number(log.tokens) > 0"> · {{ log.tokens }} tokens</template></span>
            </div>
            <div v-if="log.input_json" class="lk-log-json">
              <div class="lk-json-label">{{ $t('ai.common.input') }}</div>
              <pre>{{ pretty(log.input) }}</pre>
            </div>
            <div v-if="log.output_json" class="lk-log-json">
              <div class="lk-json-label">{{ $t('ai.common.output') }}</div>
              <pre>{{ pretty(log.output) }}</pre>
            </div>
            <div v-if="log.error_msg" class="lk-error">{{ log.error_msg }}</div>
          </div>
        </div>
      </div>
    </div>
  </Drawer>
</template>

<style scoped>
.lk-runs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lk-runs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.lk-runs-title {
  font-size: 14px;
  font-weight: 600;
}
.lk-runs-actions {
  display: flex;
  gap: 6px;
}
.lk-runs-list {
  max-height: 210px;
  overflow-y: auto;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
}
.lk-empty {
  padding: 16px;
  text-align: center;
  color: #86909c;
  font-size: 12px;
}
.lk-run-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  cursor: pointer;
  border-bottom: 1px solid #f2f3f5;
  font-size: 12px;
}
.lk-run-row:last-child {
  border-bottom: none;
}
.lk-run-row:hover,
.lk-run-row.active {
  background: #f2f3f5;
}
.lk-run-id {
  font-family: monospace;
  color: #4e5969;
}
.lk-run-meta {
  color: #86909c;
  margin-left: auto;
}
.lk-run-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lk-detail-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
}
.lk-waiting {
  background: #fffbe8;
  border: 1px solid #ffe58f;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lk-waiting-title {
  font-size: 13px;
  font-weight: 600;
  color: #ad6800;
}
.lk-waiting-content {
  font-size: 13px;
  color: #4e5969;
  white-space: pre-wrap;
}
.lk-waiting-actions {
  display: flex;
  gap: 8px;
}
.lk-logs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lk-log-item {
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lk-log-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.lk-log-seq {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #eef0ff;
  color: #6366f1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  flex-shrink: 0;
}
.lk-log-name {
  font-weight: 600;
  color: #1f2329;
}
.lk-log-meta {
  color: #86909c;
  margin-left: auto;
}
.lk-log-json pre {
  margin: 4px 0 0;
  padding: 8px;
  background: #f7f8fa;
  border-radius: 6px;
  font-size: 11px;
  max-height: 160px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
.lk-json-label {
  font-size: 11px;
  color: #86909c;
}
.lk-error {
  color: #cb2634;
  font-size: 12px;
}
</style>
