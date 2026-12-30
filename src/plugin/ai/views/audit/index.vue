<script setup lang="ts">
import { ref } from 'vue';

import {
  ElButton,
  ElInputNumber,
  ElMessage,
  ElTag,
} from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiAuditService } from '../../api/governance';
import { useAuditSchema } from './schemas';

defineOptions({ name: 'AiAudit' });

const purgeDays = ref(30);
const purging = ref(false);

const [PurgeDialog, purgeDialogApi] = useDialog({
  width: 440,
  title: $t('ai.audit.purge_title'),
  closeOnClickModal: false,
  showConfirmButton: false,
  showCancelButton: false,
  fullscreenButton: false,
});

function openPurgeDialog() {
  purgeDays.value = 30;
  purgeDialogApi.open();
}

const schema = useAuditSchema({ onPurge: openPurgeDialog });
const [AuditCrud, crudApi] = useCrud(schema);

async function confirmPurge() {
  const days = Number(purgeDays.value || 0);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    ElMessage.warning($t('ai.audit.purge_days_hint'));
    return;
  }
  purging.value = true;
  try {
    const res: any = await AiAuditService.purge(days);
    ElMessage.success(
      $t('ai.audit.purged', { count: Number(res?.deleted ?? 0), days }),
    );
    purgeDialogApi.close();
    crudApi.refreshData();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.audit.purge_failed'));
  } finally {
    purging.value = false;
  }
}

/** 行点击查看详情：跳过按钮/勾选框/工具栏等交互元素 */
function onTableClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  if (
    target.closest(
      'button, a, input, .m-table-action, .vxe-cell--checkbox, .vxe-checkbox, .vxe-toolbar, .vxe-pager',
    )
  ) {
    return;
  }
  const tr = target.closest('tr.vxe-body--row') as HTMLElement | null;
  const rowid = tr?.getAttribute('rowid');
  if (!rowid) return;
  const grid = crudApi.getGridInstance();
  if (!grid) return;
  const fullData = grid.getTableData?.()?.fullData || [];
  const row =
    fullData.find((item: any) => grid.getRowid?.(item) === rowid) ||
    grid.getRowById?.(rowid);
  if (row) crudApi.openViewDialog(row);
}
</script>

<template>
  <Page auto-content-height>
    <AuditCrud @click="onTableClick">
      <template #resultStatus="{ row }">
        <ElTag
          :type="row.result_status === 'success' ? 'success' : 'danger'"
          size="small"
        >
          {{ row.result_status === 'success' ? $t('ai.common.success') : $t('ai.common.failed') }}
        </ElTag>
      </template>
    </AuditCrud>

    <PurgeDialog>
      <div class="purge-body">
        <div class="purge-tip">
          {{ $t('ai.audit.purge_tip') }}
        </div>
        <div class="purge-row">
          <span>{{ $t('ai.audit.clean') }}</span>
          <ElInputNumber
            v-model="purgeDays"
            :min="1"
            :max="3650"
            :step="1"
            :precision="0"
            controls-position="right"
          />
          <span>{{ $t('ai.audit.days_suffix') }}</span>
        </div>
      </div>
      <template #footer>
        <ElButton @click="purgeDialogApi.close()">{{ $t('ai.common.cancel') }}</ElButton>
        <ElButton type="danger" :loading="purging" @click="confirmPurge">
          {{ $t('ai.audit.confirm_purge') }}
        </ElButton>
      </template>
    </PurgeDialog>
  </Page>
</template>

<style scoped>
.purge-body {
  padding: 20px;
}

.purge-tip {
  margin-bottom: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.purge-row {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-regular);
  font-size: 13px;
}
</style>
