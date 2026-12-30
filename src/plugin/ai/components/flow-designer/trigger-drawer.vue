<script setup lang="ts">
import { reactive, ref } from 'vue';

import { ElButton, ElInput, ElMessage, ElOption, ElSelect, ElSwitch, ElTag } from 'element-plus';

import { useDialog } from '#/components/dialog';
import { $t } from '#/locales';
import { AiFlowService as AiFlowApi } from '#/plugin/ai/api/flow';

defineOptions({ name: 'AiFlowTriggerDrawer' });

const emit = defineEmits<{
  changed: [];
}>();

const [Drawer, drawerApi] = useDialog({
  dialogType: 'drawer',
  width: 540,
  title: $t('ai.designer.trigger_settings'),
  closeOnClickModal: false,
  showConfirmButton: false,
  showCancelButton: false,
});

const flowId = ref('');
const triggers = ref<any[]>([]);
const loading = ref(false);
const form = reactive<any>({
  type: 'schedule',
  cron: '0 9 * * *',
  code: '',
  status: 1,
});

const cronPresets = [
  { label: $t('ai.designer.cron_daily'), value: '0 9 * * *' },
  { label: $t('ai.designer.cron_weekly'), value: '0 9 * * 1' },
  { label: $t('ai.designer.cron_hourly'), value: '0 * * * *' },
  { label: $t('ai.designer.cron_5min'), value: '*/5 * * * *' },
];

async function load() {
  if (!flowId.value) return;
  loading.value = true;
  try {
    const res: any = await AiFlowApi.get(flowId.value);
    triggers.value = res?.triggers || [];
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.designer.trigger_load_failed'));
  } finally {
    loading.value = false;
  }
}

async function open(id: string) {
  flowId.value = id;
  form.type = 'schedule';
  form.cron = '0 9 * * *';
  form.code = '';
  form.status = 1;
  drawerApi.open();
  await load();
}

function triggerText(t: any): string {
  if (t.type === 'schedule') return $t('ai.designer.trigger_cron_desc', { expr: t.config?.cron || '-' });
  if (t.type === 'api') return $t('ai.designer.trigger_contract_desc', { code: t.config?.code || '-' });
  return $t('ai.designer.trigger_manual');
}

async function saveTrigger() {
  try {
    if (form.type === 'schedule' && !form.cron.trim()) {
      ElMessage.warning($t('ai.designer.cron_required'));
      return;
    }
    if (form.type === 'api' && !/^[a-zA-Z][a-zA-Z0-9_-]{2,63}$/.test(form.code.trim())) {
      ElMessage.warning($t('ai.designer.contract_code_hint'));
      return;
    }
    const config = form.type === 'schedule' ? { cron: form.cron.trim() } : form.type === 'api' ? { code: form.code.trim() } : {};
    await AiFlowApi.triggerSave({ flow_id: flowId.value, type: form.type, config_json: JSON.stringify(config), config, status: form.status });
    ElMessage.success($t('ai.designer.trigger_saved'));
    await load();
    emit('changed');
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
  }
}

async function removeTrigger(t: any) {
  try {
    await AiFlowApi.triggerDelete(t.id);
    ElMessage.success($t('ai.common.deleted'));
    await load();
    emit('changed');
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.delete_failed'));
  }
}

defineExpose({ open });
</script>

<template>
  <Drawer>
    <div class="lk-triggers" v-loading="loading">
      <div class="lk-trigger-list">
        <div v-if="triggers.length === 0" class="lk-empty">{{ $t('ai.designer.no_triggers') }}</div>
        <div v-for="t in triggers" :key="t.id" class="lk-trigger-item">
          <div class="lk-trigger-main">
            <ElTag size="small" :type="t.type === 'schedule' ? 'primary' : t.type === 'api' ? 'success' : 'info'">{{ triggerText(t) }}</ElTag>
            <span class="lk-trigger-meta">
              {{ $t('ai.common.status') }}：{{ Number(t.status) === 1 ? $t('ai.common.enable') : $t('ai.common.disable') }}
              <template v-if="t.next_run_at"> · {{ $t('ai.designer.next_run') }}：{{ t.next_run_at }}</template>
            </span>
          </div>
          <ElButton link size="small" type="danger" @click="removeTrigger(t)">{{ $t('ai.common.delete') }}</ElButton>
        </div>
      </div>

      <div class="lk-trigger-form">
        <h4>{{ $t('ai.designer.add_trigger') }}</h4>
        <div class="lk-field">
          <label>{{ $t('ai.designer.trigger_type') }}</label>
          <ElSelect v-model="form.type" style="width: 100%">
            <ElOption value="schedule" :label="$t('ai.designer.trigger_cron')" />
            <ElOption value="api" :label="$t('ai.designer.trigger_contract')" />
            <ElOption value="manual" :label="$t('ai.common.manual')" />
          </ElSelect>
        </div>
        <template v-if="form.type === 'schedule'">
          <div class="lk-field">
            <label>{{ $t('ai.designer.cron_preset') }}</label>
            <ElSelect v-model="form.cron" allow-create filterable default-first-option style="width: 100%">
              <ElOption v-for="p in cronPresets" :key="p.value" :value="p.value" :label="`${p.label}（${p.value}）`" />
            </ElSelect>
          </div>
          <div class="lk-field">
            <label>{{ $t('ai.designer.cron_label') }}</label>
            <ElInput v-model="form.cron" placeholder="0 9 * * *" />
          </div>
        </template>
        <div v-if="form.type === 'api'" class="lk-field">
          <label>{{ $t('ai.designer.contract_code_label') }}</label>
          <ElInput v-model="form.code" placeholder="daily-brief" />
          <span class="lk-hint">{{ $t('ai.designer.contract_hint') }}</span>
        </div>
        <div class="lk-field inline">
          <label>{{ $t('ai.common.enable') }}</label>
          <ElSwitch v-model="form.status" :active-value="1" :inactive-value="0" />
        </div>
        <ElButton type="primary" @click="saveTrigger">{{ $t('ai.designer.save_trigger') }}</ElButton>
      </div>
    </div>
  </Drawer>
</template>

<style scoped>
.lk-triggers {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.lk-trigger-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lk-empty {
  color: #86909c;
  font-size: 12px;
  padding: 8px 0;
}
.lk-trigger-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 8px 10px;
}
.lk-trigger-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.lk-trigger-meta {
  font-size: 12px;
  color: #86909c;
}
.lk-trigger-form {
  border-top: 1px dashed #e5e6eb;
  padding-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lk-trigger-form h4 {
  margin: 0;
  font-size: 14px;
}
.lk-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lk-field.inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.lk-field label {
  font-size: 12px;
  color: #4e5969;
}
.lk-hint {
  font-size: 12px;
  color: #86909c;
}
</style>
