<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';

import {
  ElAlert,
  ElButton,
  ElEmpty,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import { useCrud } from '#/adapter/crud';
import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiKnowledgeService } from '../../api/knowledge';
import {
  useKnowledgeBaseSchema,
  useKnowledgeDocSchema,
} from './schemas';

defineOptions({ name: 'AiKnowledge' });

const activeTab = ref('base');
const currentKbId = ref('');
const baseOptions = ref<Array<{ label: string; value: string }>>([]);
const uploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const baseCrudRef: { value: any } = { value: null };
const docsCrudRef: { value: any } = { value: null };

const sourceText: Record<string, string> = {
  upload: $t('ai.common.upload'),
  url: $t('ai.knowledge.link'),
  text: $t('ai.common.text'),
};
const parseText: Record<string, string> = {
  pending: $t('ai.knowledge.parse_pending'),
  parsing: $t('ai.knowledge.parsing'),
  ready: $t('ai.knowledge.ready'),
  failed: $t('ai.knowledge.parse_failed'),
  unsupported: $t('ai.files.unsupported'),
};
const parseTagType = (
  status: string,
): 'danger' | 'info' | 'success' | 'warning' => {
  if (status === 'ready') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'parsing') return 'warning';
  return 'info';
};

async function loadBaseOptions() {
  try {
    const res: any = await AiKnowledgeService.baseList({
      page: 1,
      limit: 100,
    });
    const items = res?.items || [];
    baseOptions.value = items.map((item: any) => ({
      label: String(item.name ?? item.id),
      value: String(item.id),
    }));
    if (
      currentKbId.value &&
      !baseOptions.value.some((item) => item.value === currentKbId.value)
    ) {
      currentKbId.value = '';
    }
  } catch {
    baseOptions.value = [];
  }
}

function refreshDocs() {
  docsCrudRef.value?.refreshData?.();
}

function openDocs(row: any) {
  currentKbId.value = String(row.id);
  activeTab.value = 'docs';
  void nextTick(() => {
    docsCrudRef.value?.query?.({});
  });
}

const baseSchema = useKnowledgeBaseSchema({
  refresh: () => baseCrudRef.value?.refreshData?.(),
  reloadBases: () => {
    void loadBaseOptions();
  },
  openDocs,
});
const [BaseCrud, baseCrudApi] = useCrud(baseSchema);
baseCrudRef.value = baseCrudApi;

// ---------------- 文档分块抽屉 ----------------
const chunks = ref<any[]>([]);
const chunksDoc = ref<any>(null);
const [ChunksDrawer, chunksDrawerApi] = useDialog({
  dialogType: 'drawer',
  width: 600,
  title: $t('ai.knowledge.doc_chunks'),
  closeOnClickModal: false,
  showConfirmButton: false,
  showCancelButton: false,
});

const chunkCharCount = computed(() =>
  chunks.value.reduce(
    (total, item) => total + String(item.content || '').length,
    0,
  ),
);

async function openChunks(row: any) {
  chunksDoc.value = row;
  chunks.value = [];
  void chunksDrawerApi.setState({ title: $t('ai.knowledge.chunk_preview', { title: row.title }) });
  chunksDrawerApi.open();
  try {
    const res: any = await AiKnowledgeService.docChunks({
      doc_id: String(row.id),
      page: 1,
      limit: 100,
    });
    chunks.value = res?.items || [];
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.knowledge.chunk_load_failed'));
  }
}

async function reparseDoc(row: any) {
  try {
    await AiKnowledgeService.docReparse(String(row.id));
    ElMessage.success($t('ai.knowledge.reparse_submitted'));
    refreshDocs();
    setTimeout(refreshDocs, 2500);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.action_failed'));
  }
}

async function removeDoc(row: any) {
  try {
    await AiKnowledgeService.docRemove(String(row.id));
    ElMessage.success($t('ai.common.deleted'));
    refreshDocs();
    void loadBaseOptions();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.delete_failed'));
  }
}

const docsSchema = useKnowledgeDocSchema(
  { currentKbId },
  {
    refresh: refreshDocs,
    openAdd: () => {
      if (!currentKbId.value) {
        ElMessage.warning($t('ai.knowledge.kb_required'));
        return;
      }
      docsCrudRef.value?.openAddDialog?.({ kb_id: currentKbId.value });
    },
    pickUpload: () => {
      if (!currentKbId.value) {
        ElMessage.warning($t('ai.knowledge.kb_required'));
        return;
      }
      fileInputRef.value?.click();
    },
    openChunks,
    reparse: reparseDoc,
    remove: removeDoc,
  },
);
const [DocsCrud, docsCrudApi] = useCrud(docsSchema);
docsCrudRef.value = docsCrudApi;

async function onPickFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !currentKbId.value) return;
  uploading.value = true;
  try {
    const formData = new FormData();
    formData.append('kb_id', currentKbId.value);
    formData.append('file', file);
    await AiKnowledgeService.docUpload(formData);
    ElMessage.success($t('ai.knowledge.uploaded_parsing'));
    refreshDocs();
    void loadBaseOptions();
    setTimeout(refreshDocs, 2500);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.knowledge.upload_failed'));
  } finally {
    uploading.value = false;
  }
}

function onKbChange() {
  refreshDocs();
}

// ---------------- 检索测试 ----------------
const searchQuery = ref('');
const searchKbId = ref('');
const searchResults = ref<any[]>([]);
const searchMode = ref('');
const searching = ref(false);

async function runSearch() {
  if (!searchQuery.value.trim()) {
    ElMessage.warning($t('ai.knowledge.query_placeholder'));
    return;
  }
  searching.value = true;
  try {
    const kbIds = searchKbId.value
      ? [searchKbId.value]
      : baseOptions.value.map((item) => item.value);
    const res: any = await AiKnowledgeService.search({
      kb_ids: kbIds,
      query: searchQuery.value.trim(),
      top_k: 5,
    });
    searchResults.value = res?.items || [];
    searchMode.value = String(res?.mode || '');
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.knowledge.search_failed'));
  } finally {
    searching.value = false;
  }
}

function onTabChange(name: number | string) {
  switch (name) {
  case 'base': {
    baseCrudRef.value?.refreshData?.();
    void loadBaseOptions();
  
  break;
  }
  case 'docs': {
    void loadBaseOptions();
    void nextTick(refreshDocs);
  
  break;
  }
  case 'search': {
    void loadBaseOptions();
    if (!searchKbId.value && currentKbId.value) {
      searchKbId.value = currentKbId.value;
    }
  
  break;
  }
  // No default
  }
}

onMounted(loadBaseOptions);
</script>

<template>
  <Page auto-content-height>
    <ElTabs v-model="activeTab" class="lk-tabs-fill" @tab-change="onTabChange">
      <ElTabPane :label="$t('ai.common.knowledge_base')" name="base">
        <BaseCrud>
          <template #name="{ row }">
            <div class="font-medium">{{ row.name }}</div>
            <div class="lk-desc">{{ row.description || '-' }}</div>
          </template>
          <template #scope="{ row }">
            <ElTag
              size="small"
              :type="row.scope === 'public' ? 'success' : 'info'"
            >
              {{ row.scope === 'public' ? $t('ai.knowledge.public') : $t('ai.knowledge.personal') }}
            </ElTag>
          </template>
          <template #stat="{ row }">
            {{ row.doc_count || 0 }} / {{ row.chunk_count || 0 }}
          </template>
          <template #status="{ row }">
            <ElTag size="small" :type="Number(row.status) ? 'success' : 'info'">
              {{ Number(row.status) ? $t('ai.common.enable') : $t('ai.common.disable') }}
            </ElTag>
          </template>
        </BaseCrud>
      </ElTabPane>

      <ElTabPane :label="$t('ai.knowledge.doc_management')" name="docs">
        <div class="lk-docs-pane">
          <div class="lk-docs-toolbar">
            <span class="lk-docs-label">{{ $t('ai.knowledge.current_kb') }}</span>
            <ElSelect
              v-model="currentKbId"
              class="lk-docs-select"
              :placeholder="$t('ai.knowledge.select_kb')"
              clearable
              @change="onKbChange"
            >
              <ElOption
                v-for="item in baseOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </ElSelect>
            <span v-if="uploading" class="lk-desc">{{ $t('ai.knowledge.uploading') }}</span>
            <input
              ref="fileInputRef"
              type="file"
              class="hidden"
              @change="onPickFile"
            />
          </div>
          <DocsCrud class="lk-docs-crud">
            <template #sourceType="{ row }">
              {{ sourceText[row.source_type] || row.source_type }}
            </template>
            <template #parseStatus="{ row }">
              <ElTag
                size="small"
                :type="parseTagType(String(row.parse_status))"
              >
                {{ parseText[row.parse_status] || row.parse_status }}
              </ElTag>
            </template>
          </DocsCrud>
        </div>
      </ElTabPane>

      <ElTabPane :label="$t('ai.knowledge.search_test')" name="search">
        <div class="lk-search-pane">
          <div class="lk-search-bar">
            <ElSelect
              v-model="searchKbId"
              class="lk-search-select"
              :placeholder="$t('ai.knowledge.all_kb')"
              clearable
            >
              <ElOption
                v-for="item in baseOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </ElSelect>
            <ElInput
              v-model="searchQuery"
              :placeholder="$t('ai.knowledge.search_input_hint')"
              clearable
              @keydown.enter="runSearch"
            />
            <ElButton type="primary" :loading="searching" @click="runSearch">
              {{ $t('ai.knowledge.search_test') }}
            </ElButton>
          </div>

          <div v-if="searchMode" class="lk-search-mode">
            {{ $t('ai.knowledge.search_mode_info', { mode: searchMode, count: searchResults.length }) }}
          </div>

          <ElEmpty
            v-if="searchResults.length === 0"
            :description="$t('ai.knowledge.search_test_hint')"
          />
          <div v-else class="lk-search-results">
            <div
              v-for="item in searchResults"
              :key="item.chunk_id"
              class="lk-search-item"
            >
              <div class="lk-search-item-head">
                <span class="font-medium">{{ item.doc_title }}</span>
                <span>score {{ item.score }}</span>
              </div>
              <div class="lk-search-item-content">{{ item.content }}</div>
            </div>
          </div>
        </div>
      </ElTabPane>
    </ElTabs>

    <ChunksDrawer>
      <div class="lk-chunks">
        <div class="lk-chunks-meta">
          <span>{{ $t('ai.knowledge.chunk_stats', { count: chunks.length, chars: chunkCharCount }) }}</span>
          <ElButton
            v-if="chunksDoc"
            size="small"
            @click="reparseDoc(chunksDoc)"
          >
            {{ $t('ai.knowledge.reparse_action') }}
          </ElButton>
        </div>
        <ElAlert
          v-if="chunks.length === 0"
          type="info"
          :closable="false"
          :title="$t('ai.knowledge.no_chunks')"
        />
        <div v-for="chunk in chunks" :key="chunk.id" class="lk-chunk">
          <div class="lk-chunk-head">
            {{ $t('ai.knowledge.chunk_line', { seq: chunk.seq, chars: chunk.char_len }) }}
          </div>
          <div class="lk-chunk-content">{{ chunk.content }}</div>
        </div>
      </div>
    </ChunksDrawer>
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

.lk-desc {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-docs-pane {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  gap: 10px;
}

.lk-docs-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
}

.lk-docs-label {
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.lk-docs-select {
  width: 260px;
}

.lk-docs-crud {
  height: auto !important;
  min-height: 0;
  flex: 1 1 0;
}

.lk-search-pane {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  box-sizing: border-box;
}

.lk-search-bar {
  display: flex;
  flex: none;
  gap: 8px;
}

.lk-search-select {
  width: 220px;
  flex-shrink: 0;
}

.lk-search-mode {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-search-results {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
}

.lk-search-item {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.lk-search-item-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-search-item-content {
  color: var(--el-text-color-regular);
  font-size: 13px;
  white-space: pre-wrap;
}

.lk-chunks {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lk-chunks-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-chunk {
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.lk-chunk-head {
  margin-bottom: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.lk-chunk-content {
  color: var(--el-text-color-primary);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
