<script setup lang="ts">
import type { AiSettingMeta } from '../../api/setting';

import { computed, onMounted, reactive, ref } from 'vue';

import {
  ElButton,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElOption,
  ElSelect,
  ElSwitch,
  ElTabPane,
  ElTabs,
} from 'element-plus';

import Avatar from '#/components/form/components/avatar/index.vue';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiSettingService } from '../../api/setting';
import {
  isNumericSetting,
  resolveSettingField,
  SETTING_GROUP_ORDER,
  SETTING_GROUP_TITLES,
} from './schemas';

defineOptions({ name: 'AiSetting' });

const loading = ref(false);
const saving = ref(false);
const activeGroup = ref('');
const meta = ref<AiSettingMeta[]>([]);
const values = reactive<Record<string, any>>({});
const secretState = reactive<
  Record<string, { configured: boolean; mask: string }>
>({});

const grouped = computed(() => {
  const groups: Array<{
    fields: Array<{ field: ReturnType<typeof resolveSettingField>; meta: AiSettingMeta; }>;
    key: string;
    title: string;
  }> = [];
  const byGroup = new Map<string, AiSettingMeta[]>();
  for (const item of meta.value) {
    const key = String(item.group || 'general');
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key)!.push(item);
  }
  const ordered = [...SETTING_GROUP_ORDER, ...byGroup.keys()];
  const seen = new Set<string>();
  for (const groupKey of ordered) {
    if (seen.has(groupKey)) continue;
    seen.add(groupKey);
    const list = byGroup.get(groupKey) || [];
    if (list.length === 0) continue;
    groups.push({
      key: groupKey,
      title: SETTING_GROUP_TITLES[groupKey] || groupKey,
      fields: list.map((item) => ({
        meta: item,
        field: resolveSettingField(item),
      })),
    });
  }
  return groups;
});

async function load() {
  loading.value = true;
  try {
    const [metaList, readRes] = await Promise.all([
      AiSettingService.meta(),
      AiSettingService.read(),
    ]);
    meta.value = Array.isArray(metaList) ? metaList : [];
    if (!grouped.value.some((group) => group.key === activeGroup.value)) {
      activeGroup.value = grouped.value[0]?.key || '';
    }
    const rawValues = readRes?.values || {};
    const rawGroups = (readRes?.groups || {}) as Record<string, any>;
    for (const item of meta.value) {
      const key = item.key;
      const field = resolveSettingField(item);
      let value: any = rawValues[key] ?? item.default ?? '';
      if (isNumericSetting(item)) {
        value = value === '' || value === null || value === undefined ? 0 : Number(value);
      } else if (field.type === 'switch') {
        value = String(value ?? '0') === '1' ? '1' : '0';
      } else {
        value = String(value ?? '');
      }
      values[key] = value;
      if (item.secret) {
        const info = rawGroups[key];
        secretState[key] = {
          configured: Boolean(info?.configured),
          mask: String(info?.mask || ''),
        };
      } else {
        delete secretState[key];
      }
    }
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.setting.load_failed'));
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  try {
    const payload: Record<string, any> = {};
    for (const item of meta.value) {
      const key = item.key;
      const field = resolveSettingField(item);
      const value = values[key];
      if (field.type === 'password') {
        if (typeof value === 'string' && value.trim() !== '') {
          payload[key] = value.trim();
        }
        continue;
      }
      payload[key] = value === undefined || value === null ? '' : value;
    }
    await AiSettingService.save(payload);
    await load();
    ElMessage.success($t('ai.common.saved'));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <Page class="bg-card" content-class="p-4 md:p-6">
    <div class="min-w-0" v-loading="loading">
      <ElTabs v-model="activeGroup" class="config-tabs">
        <ElTabPane
          v-for="group in grouped"
          :key="group.key"
          :name="group.key"
          :label="group.title"
        >
          <ElForm label-width="130px" class="lk-setting-form">
            <ElFormItem
              v-for="{ meta: item, field } in group.fields"
              :key="item.key"
              :label="field.label"
              :class="
                field.type === 'textarea' || field.type === 'switch'
                  ? 'lk-col-full'
                  : 'lk-col-half'
              "
            >
              <template v-if="field.type === 'avatar'">
                <Avatar
                  v-model="values[item.key]"
                  shape="square"
                  v-bind="{ accept: 'image/png,image/jpeg,image/svg+xml' }"
                />
              </template>
              <template v-else-if="field.type === 'switch'">
                <ElSwitch
                  v-model="values[item.key]"
                  active-value="1"
                  inactive-value="0"
                />
              </template>
              <template v-else-if="field.type === 'number'">
                <ElInputNumber
                  v-model="values[item.key]"
                  class="lk-control"
                  controls-position="right"
                  :min="item.range ? item.range[0] : undefined"
                  :max="item.range ? item.range[1] : undefined"
                  :step="item.key === 'vector_score_min' ? 0.05 : 1"
                  :precision="item.key === 'vector_score_min' ? 2 : undefined"
                />
              </template>
              <template v-else-if="field.type === 'select'">
                <ElSelect v-model="values[item.key]" class="lk-control">
                  <ElOption
                    v-for="opt in field.options || []"
                    :key="opt.value"
                    :label="opt.label"
                    :value="opt.value"
                  />
                </ElSelect>
              </template>
              <template v-else-if="field.type === 'password'">
                <ElInput
                  v-model="values[item.key]"
                  class="lk-control"
                  type="password"
                  show-password
                  :placeholder="
                    secretState[item.key]?.configured
                      ? $t('ai.setting.secret_masked', { mask: secretState[item.key]?.mask })
                      : field.placeholder || $t('ai.setting.not_configured')
                  "
                />
              </template>
              <template v-else-if="field.type === 'textarea'">
                <ElInput
                  v-model="values[item.key]"
                  class="lk-control"
                  type="textarea"
                  :rows="3"
                />
              </template>
              <template v-else>
                <ElInput
                  v-model="values[item.key]"
                  class="lk-control"
                  :placeholder="field.placeholder || ''"
                />
              </template>

              <div v-if="field.help" class="lk-field-help">
                {{ field.help }}
              </div>
            </ElFormItem>
          </ElForm>
        </ElTabPane>
      </ElTabs>

      <div
        class="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-4"
      >
        <ElButton type="primary" :loading="saving" @click="save">
          {{ $t('ai.setting.save_settings') }}
        </ElButton>
      </div>
    </div>
  </Page>
</template>

<style scoped>
.config-tabs {
  --el-tabs-header-height: 40px;
}

.config-tabs :deep(.el-tabs__header) {
  margin-bottom: 20px;
}

.config-tabs :deep(.el-tabs__nav-wrap) {
  overflow-x: auto;
}

.config-tabs :deep(.el-tabs__nav-wrap::after) {
  background-color: var(--el-border-color-lighter);
}

.config-tabs :deep(.el-tabs__item) {
  color: var(--el-text-color-secondary);
  font-size: 14px;
  font-weight: 400;
}

.config-tabs :deep(.el-tabs__item:hover),
.config-tabs :deep(.el-tabs__item.is-active) {
  color: var(--el-color-primary);
}

.config-tabs :deep(.el-tabs__item.is-active) {
  font-weight: 500;
}

.lk-setting-form {
  display: grid;
  column-gap: 24px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.lk-setting-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.lk-col-half {
  grid-column: span 2;
  width: 50%;
}

.lk-col-full {
  grid-column: span 2;
  width: 100%;
}

.lk-control {
  width: 100%;
}

.lk-field-help {
  width: 100%;
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
</style>
