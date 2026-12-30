<script setup lang="ts">
import { ref } from 'vue';

import { ElMessage, ElTag } from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiToolService } from '../../api/tool';
import { useToolSchema } from './schemas';

defineOptions({ name: 'AiTool' });

const crudApiRef: { value: any } = { value: null };

const testingCode = ref('');
const testResult = ref<null | Record<string, any>>(null);

const [TestDialog, testDialogApi] = useDialog({
  width: 560,
  title: $t('ai.tool.test'),
  closeOnClickModal: false,
  showCancelButton: false,
});

const kindText: Record<string, string> = { command: $t('ai.common.command'), tool: $t('ai.common.tool') };
const riskText: Record<string, string> = {
  0: $t('ai.tool.risk_l0'),
  1: $t('ai.tool.risk_l1'),
  2: $t('ai.tool.risk_l2'),
  3: $t('ai.tool.risk_l3'),
};

function riskType(level: number): 'danger' | 'success' | 'warning' {
  if (level >= 2) return 'danger';
  if (level === 1) return 'warning';
  return 'success';
}

async function pollTest(requestId: string) {
  if (!requestId) return;
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    try {
      const res: any = await AiToolService.testResult(requestId);
      if (res?.status && res.status !== 'pending') {
        testResult.value = res;
        return;
      }
      testResult.value = res || { status: 'pending' };
    } catch {
      // 继续轮询
    }
  }
  testResult.value = { status: 'timeout', error: $t('ai.tool.test_timeout') };
}

async function openTest(row: any) {
  testingCode.value = String(row.code);
  testResult.value = { status: 'running' };
  void testDialogApi.setState({ title: $t('ai.tool.test_title', { name: row.name || row.code }) });
  testDialogApi.open();
  try {
    const res: any = await AiToolService.test({
      code: String(row.code),
      args: {},
    });
    await pollTest(String(res?.request_id || ''));
  } catch (error: any) {
    testResult.value = { status: 'failed', error: error?.message || $t('ai.tool.test_failed') };
  }
}

async function toggle(row: any) {
  try {
    await AiToolService.update({
      code: row.code,
      status: Number(row.status) ? 0 : 1,
    });
    ElMessage.success(Number(row.status) ? $t('ai.common.disabled') : $t('ai.common.enabled'));
    crudApiRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tool.update_failed'));
  }
}

const schema = useToolSchema({
  refresh: () => crudApiRef.value?.refreshData?.(),
  openTest,
  toggle,
});
const [ToolCrud, crudApi] = useCrud(schema);
crudApiRef.value = crudApi;
</script>

<template>
  <Page auto-content-height>
    <ToolCrud>
      <template #kind="{ row }">
        {{ kindText[row.kind] || row.kind }}
      </template>
      <template #risk="{ row }">
        <ElTag size="small" :type="riskType(Number(row.risk_level))">
          {{ riskText[String(row.risk_level)] || row.risk_level }}
        </ElTag>
      </template>
      <template #surfaces="{ row }">
        <ElTag
          v-for="sf in row.surfaces || []"
          :key="sf"
          size="small"
          class="mr-1"
        >
          {{ sf }}
        </ElTag>
        <span v-if="(row.surfaces || []).length === 0">-</span>
      </template>
      <template #status="{ row }">
        <ElTag size="small" :type="Number(row.status) ? 'success' : 'info'">
          {{ Number(row.status) ? $t('ai.common.enable') : $t('ai.common.disable') }}
        </ElTag>
      </template>
    </ToolCrud>

    <TestDialog>
      <div class="lk-test">
        <div class="lk-test-code">
          {{ $t('ai.tool.testing_prefix') }}<code>{{ testingCode }}</code>
        </div>
        <div
          v-if="
            testResult?.status === 'running' ||
            testResult?.status === 'pending'
          "
          class="lk-test-pending"
        >
          {{ $t('ai.tool.testing_running') }}
        </div>
        <template v-else>
          <div
            class="lk-test-status"
            :class="testResult?.status === 'done' ? 'ok' : 'err'"
          >
            {{ $t('ai.common.status') }}：{{ testResult?.status === 'done' ? $t('ai.common.success') : testResult?.status || $t('ai.common.unknown') }}
            <span v-if="testResult?.error"> · {{ testResult.error }}</span>
          </div>
          <div v-if="testResult?.output" class="lk-test-output">
            <div class="lk-test-label">{{ $t('ai.common.output') }}</div>
            <pre>{{
              typeof testResult.output === 'string'
                ? testResult.output
                : JSON.stringify(testResult.output, null, 2)
            }}</pre>
          </div>
        </template>
      </div>
    </TestDialog>
  </Page>

</template>

<style scoped>
.lk-test {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lk-test-code {
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.lk-test-pending {
  padding: 10px 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.lk-test-status {
  font-size: 13px;
  font-weight: 600;
}

.lk-test-status.ok {
  color: var(--el-color-success);
}

.lk-test-status.err {
  color: var(--el-color-danger);
}

.lk-test-label {
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-test-output pre {
  max-height: 300px;
  margin: 0;
  padding: 10px;
  overflow: auto;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
