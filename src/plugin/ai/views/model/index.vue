<script setup lang="ts">
import { onMounted, ref } from 'vue';

import {
  ElButton,
  ElCard,
  ElMessage,
  ElOption,
  ElSelect,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import {
  AiModelService,
  AiProviderService,
  AiSceneService,
} from '../../api/model';
import {
  MODEL_SCENE_LABELS,
  useModelSchema,
  useProviderSchema,
} from './schemas';

defineOptions({ name: 'AiModel' });

const activeTab = ref('model');
const modelCrudRef: { value: any } = { value: null };
const providerCrudRef: { value: any } = { value: null };

const scenes = ref<Array<{ model_id: string; scene: string; }>>([]);
const models = ref<any[]>([]);
const sceneLoading = ref(false);
const sceneSaving = ref(false);

async function pollTest(requestId: string) {
  if (!requestId) return;
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    try {
      const res: any = await AiModelService.testResult(requestId);
      if (res?.status === 'done') {
        ElMessage.success(
          $t('ai.model.test_ok', { reply: res.reply || 'OK', ms: res.latency_ms || res.latency || 0 }),
        );
        return;
      }
      if (res?.status === 'failed') {
        ElMessage.error($t('ai.model.test_fail', { error: res.error || $t('ai.common.unknown_error') }));
        return;
      }
    } catch {
      // 轮询失败继续重试
    }
  }
  ElMessage.warning($t('ai.model.test_timeout'));
}

async function testProvider(row: any) {
  try {
    const res: any = await AiProviderService.test({ id: String(row.id) });
    ElMessage.info($t('ai.model.test_submitted'));
    await pollTest(String(res?.request_id || ''));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tool.test_failed'));
  }
}

async function toggleModel(row: any) {
  try {
    const action = Number(row.status) === 1 ? 'disable' : 'enable';
    await AiModelService.toggle(String(row.id), action);
    ElMessage.success(action === 'disable' ? $t('ai.common.disabled') : $t('ai.common.enabled'));
    modelCrudRef.value?.refreshData?.();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.action_failed'));
  }
}

async function testModel(row: any) {
  try {
    const res: any = await AiModelService.test({ id: String(row.id) });
    ElMessage.info($t('ai.model.test_submitted'));
    await pollTest(String(res?.request_id || ''));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.tool.test_failed'));
  }
}

const providerSchema = useProviderSchema({
  refresh: () => providerCrudRef.value?.refreshData?.(),
  test: testProvider,
});
const modelSchema = useModelSchema({
  refresh: () => modelCrudRef.value?.refreshData?.(),
  test: testModel,
  toggle: toggleModel,
});

const [ProviderCrud, providerCrudApi] = useCrud(providerSchema);
const [ModelCrud, modelCrudApi] = useCrud(modelSchema);
providerCrudRef.value = providerCrudApi;
modelCrudRef.value = modelCrudApi;

function capsText(row: any): string[] {
  const caps = row?.capabilities || {};
  const out: string[] = [];
  if (Number(caps.tools)) out.push($t('ai.common.tool'));
  if (Number(caps.json)) out.push('JSON');
  if (Number(caps.vision)) out.push($t('ai.model.vision_short'));
  if (Number(caps.reasoning)) out.push($t('ai.model.reasoning'));
  if (Number(caps.embedding)) out.push($t('ai.model.vector'));
  return out;
}

function sceneModelOptions(scene: string) {
  return models.value.filter((m) => {
    const isEmbedding = Number(m?.capabilities?.embedding ?? 0) === 1;
    return scene === 'embed' ? isEmbedding : !isEmbedding;
  });
}

async function loadSceneData() {
  sceneLoading.value = true;
  try {
    const [sceneRes, modelRes] = await Promise.all([
      AiSceneService.list(),
      AiModelService.list({ page: 1, limit: 100 }),
    ]);
    scenes.value = (sceneRes?.items || []).map((item: any) => ({
      scene: String(item.scene),
      model_id: String(item.model_id ?? '0') || '0',
    }));
    models.value = modelRes?.items || [];
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.model.scene_load_failed'));
  } finally {
    sceneLoading.value = false;
  }
}

async function saveScenes() {
  sceneSaving.value = true;
  try {
    await AiSceneService.save(
      scenes.value.map((item) => ({
        scene: item.scene,
        model_id: String(item.model_id || '0'),
      })),
    );
    ElMessage.success($t('ai.model.scene_saved'));
    await loadSceneData();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
  } finally {
    sceneSaving.value = false;
  }
}

function onTabChange(name: number | string) {
  if (name === 'scene') void loadSceneData();
  if (name === 'model') modelCrudRef.value?.refreshData?.();
  if (name === 'provider') providerCrudRef.value?.refreshData?.();
}

onMounted(loadSceneData);
</script>

<template>
  <Page auto-content-height>
    <ElTabs v-model="activeTab" class="lk-tabs-fill" @tab-change="onTabChange">
      <ElTabPane :label="$t('ai.model.list_title')" name="model">
        <ModelCrud>
          <template #name="{ row }">
            <div class="flex items-center gap-1">
              <span class="font-medium">{{ row.name }}</span>
              <ElTag
                v-if="Number(row.is_default) === 1"
                size="small"
                type="primary"
              >
                {{ $t('ai.common.default') }}
              </ElTag>
            </div>
          </template>
          <template #capabilities="{ row }">
            <ElTag
              v-for="cap in capsText(row)"
              :key="cap"
              size="small"
              class="mr-1"
            >
              {{ cap }}
            </ElTag>
            <span v-if="capsText(row).length === 0">-</span>
          </template>
          <template #allowWeb="{ row }">
            {{ Number(row.allow_web) ? $t('ai.common.yes') : $t('ai.common.no') }}
          </template>
          <template #status="{ row }">
            <ElTag size="small" :type="Number(row.status) ? 'success' : 'info'">
              {{ Number(row.status) ? $t('ai.common.enable') : $t('ai.common.disable') }}
            </ElTag>
          </template>
        </ModelCrud>
      </ElTabPane>

      <ElTabPane :label="$t('ai.model.endpoints')" name="provider">
        <ProviderCrud>
          <template #status="{ row }">
            <ElTag size="small" :type="Number(row.status) ? 'success' : 'info'">
              {{ Number(row.status) ? $t('ai.common.enable') : $t('ai.common.disable') }}
            </ElTag>
          </template>
        </ProviderCrud>
      </ElTabPane>

      <ElTabPane :label="$t('ai.model.scene_defaults')" name="scene">
        <ElCard shadow="never" class="lk-scene-card" v-loading="sceneLoading">
          <template #header>
            <div class="flex items-center justify-between">
              <div>
                <span class="font-semibold">{{ $t('ai.model.scene_defaults') }}</span>
                <span class="lk-hint ml-2">
                  {{ $t('ai.model.unbound_fallback_hint') }}
                </span>
              </div>
              <ElButton type="primary" :loading="sceneSaving" @click="saveScenes">
                {{ $t('ai.model.save_scene_bindings') }}
              </ElButton>
            </div>
          </template>
          <div class="lk-scene-grid">
            <div v-for="item in scenes" :key="item.scene" class="lk-scene-item">
              <div class="lk-scene-label">
                {{ MODEL_SCENE_LABELS[item.scene] || item.scene }}
                <code>{{ item.scene }}</code>
              </div>
              <ElSelect
                v-model="item.model_id"
                class="w-full"
                :placeholder="$t('ai.model.unbound_default')"
              >
                <ElOption value="0" :label="$t('ai.model.unbound')" />
                <ElOption
                  v-for="m in sceneModelOptions(item.scene)"
                  :key="m.id"
                  :value="String(m.id)"
                  :label="`${m.name} (${m.model_code})`"
                />
              </ElSelect>
            </div>
          </div>
        </ElCard>
      </ElTabPane>
    </ElTabs>
  </Page>

</template>

<style scoped>
.lk-tabs-fill {
  display: flex;
  height: 100%;
  flex-direction: column;
}

.lk-tabs-fill :deep(.el-tabs__header) {
  flex: none;
}

.lk-tabs-fill :deep(.el-tabs__content) {
  min-height: 0;
  flex: 1 1 auto;
}

.lk-tabs-fill :deep(.el-tab-pane) {
  height: 100%;
  overflow: auto;
}

.lk-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}

.lk-scene-card {
  border-radius: 10px;
}

.lk-scene-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 14px 24px;
}

.lk-scene-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.lk-scene-label {
  width: 170px;
  flex-shrink: 0;
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.lk-scene-label code {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}
</style>
