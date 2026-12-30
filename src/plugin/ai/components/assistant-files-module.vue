<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { ElMessage, ElPagination } from 'element-plus';
import {
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-vue-next';

import { $t } from '#/locales';

import { AiAssistantService } from '../api/assistant';

defineOptions({ name: 'AssistantFilesModule' });

const emit = defineEmits<{
  preview: [file: any];
}>();

const loading = ref(false);
const files = ref<any[]>([]);
const total = ref(0);
const kind = ref('');
const keyword = ref('');
const page = ref(1);
const limit = 12;
const errorText = ref('');

const tabs = [
  { label: $t('ai.common.all'), value: '' },
  { label: $t('ai.files.my_uploads'), value: 'upload' },
  { label: $t('ai.common.ai_artifacts'), value: 'artifact' },
];

function fileExt(file: any): string {
  return String(file?.ext || file?.name?.split('.').pop() || '').toLowerCase();
}

function fileIcon(file: any) {
  const ext = fileExt(file);
  if (['bmp', 'gif', 'jpeg', 'jpg', 'png', 'webp'].includes(ext)) return ImageIcon;
  if (['csv', 'tsv', 'xls', 'xlsx'].includes(ext)) return FileSpreadsheet;
  if (['css', 'htm', 'html', 'js', 'json', 'md', 'php', 'py', 'sql', 'ts', 'txt'].includes(ext)) {
    return FileCode2;
  }
  return FileText;
}

function formatSize(size: unknown): string {
  const n = Number(size || 0);
  if (n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function formatTime(value: unknown): string {
  const n = Number(value || 0);
  if (!n) return '';
  const date = new Date(n > 1e12 ? n : n * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function kindLabel(file: any): string {
  if (file?.kind === 'artifact') return $t('ai.common.ai_artifacts');
  return $t('ai.files.upload_file');
}

async function loadFiles() {
  loading.value = true;
  errorText.value = '';
  try {
    const res: any = await AiAssistantService.files({
      page: page.value,
      limit,
      kind: kind.value || undefined,
      keyword: keyword.value.trim() || undefined,
    });
    files.value = Array.isArray(res?.items) ? res.items : [];
    total.value = Number(res?.total || 0);
  } catch (error: any) {
    files.value = [];
    total.value = 0;
    errorText.value = error?.message || $t('ai.files.load_failed');
  } finally {
    loading.value = false;
  }
}

function switchKind(next: string) {
  if (kind.value === next) return;
  kind.value = next;
  page.value = 1;
  void loadFiles();
}

function onSearch() {
  page.value = 1;
  void loadFiles();
}

function clearSearch() {
  keyword.value = '';
  page.value = 1;
  void loadFiles();
}

function onPageChange(next: number) {
  page.value = next;
  void loadFiles();
}

function openPreview(file: any) {
  emit('preview', file);
}

function downloadFile(file: any) {
  if (!file?.id) {
    ElMessage.warning($t('ai.files.file_id_missing'));
    return;
  }
  window.open(AiAssistantService.fileDownloadUrl(String(file.id)), '_blank');
}

onMounted(() => void loadFiles());
</script>

<template>
  <section class="afm">
    <div class="afm-inner">
      <div class="afm-head">
        <div>
          <h2>{{ $t('ai.assistant.my_files') }}</h2>
          <p>{{ $t('ai.files.module_desc') }}</p>
        </div>
        <button type="button" class="afm-btn" :disabled="loading" @click="loadFiles">
          <RefreshCw :size="14" :class="{ 'afm-spin': loading }" />
          {{ $t('ai.common.refresh') }}
        </button>
      </div>

      <div class="afm-toolbar">
        <div class="afm-tabs">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            :class="{ active: kind === tab.value }"
            @click="switchKind(tab.value)"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="afm-search">
          <Search :size="14" />
          <input
            v-model="keyword"
            type="text"
            :placeholder="$t('ai.files.search_name')"
            @keydown.enter.prevent="onSearch"
          />
          <button v-if="keyword" type="button" class="afm-clear" @click="clearSearch">{{ $t('ai.common.clear') }}</button>
          <button type="button" class="afm-search-btn" @click="onSearch">{{ $t('ai.common.search') }}</button>
        </div>
      </div>

      <div v-if="loading && files.length === 0" class="afm-empty">
        <Loader2 :size="20" class="afm-spin" />
        <span>{{ $t('ai.common.loading') }}</span>
      </div>
      <div v-else-if="errorText" class="afm-empty error">
        <span>{{ errorText }}</span>
        <button type="button" class="afm-btn" @click="loadFiles">{{ $t('ai.common.retry') }}</button>
      </div>
      <div v-else-if="files.length === 0" class="afm-empty">
        <FileText :size="26" />
        <strong>{{ $t('ai.files.no_files') }}</strong>
        <span>{{ $t('ai.files.no_files_hint') }}</span>
      </div>
      <div v-else class="afm-grid">
        <article v-for="file in files" :key="file.id" class="afm-card">
          <div class="afm-card-icon" :class="`kind-${file.kind || 'upload'}`">
            <component :is="fileIcon(file)" :size="18" />
          </div>
          <div class="afm-card-main">
            <div class="afm-card-name" :title="file.name">{{ file.name }}</div>
            <div class="afm-card-meta">
              <span>{{ kindLabel(file) }}</span>
              <span v-if="file.ext">{{ String(file.ext).toUpperCase() }}</span>
              <span>{{ formatSize(file.size) }}</span>
              <span v-if="file.version && file.version > 1">v{{ file.version }}</span>
              <span>{{ formatTime(file.updated_at || file.created_at) }}</span>
            </div>
          </div>
          <div class="afm-card-actions">
            <button type="button" :title="$t('ai.files.online_preview')" @click="openPreview(file)">
              <Eye :size="15" />
            </button>
            <button type="button" :title="$t('ai.common.download')" @click="downloadFile(file)">
              <Download :size="15" />
            </button>
          </div>
        </article>
      </div>

      <div v-if="total > limit" class="afm-pager">
        <ElPagination
          :current-page="page"
          :page-size="limit"
          :total="total"
          background
          layout="total, prev, pager, next"
          @current-change="onPageChange"
        />
      </div>
      <div v-if="files.length > 0" class="afm-count">{{ $t('ai.files.total_files', { count: total }) }}</div>
    </div>
  </section>
</template>

<style scoped>
.afm {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}
.afm-inner {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 18px 24px 40px;
  box-sizing: border-box;
}
.afm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.afm-head h2 {
  margin: 0 0 4px;
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-weight: 700;
}
.afm-head p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
}
.afm-btn {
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
.afm-btn:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.afm-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.afm-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
}
.afm-tabs button {
  height: 28px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
}
.afm-tabs button.active {
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  box-shadow: 0 1px 3px rgb(0 0 0 / 8%);
}
.afm-search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 6px 0 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
}
.afm-search input {
  width: 170px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 12.5px;
}
.afm-clear {
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font-size: 11.5px;
}
.afm-search-btn {
  height: 24px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: var(--el-color-primary);
  color: #fff;
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
}
.afm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
}
.afm-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.afm-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 14px rgb(79 110 247 / 8%);
}
.afm-card-icon {
  display: inline-flex;
  width: 38px;
  height: 38px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.afm-card-icon.kind-artifact {
  background: rgb(16 185 129 / 12%);
  color: #10b981;
}
.afm-card-main {
  min-width: 0;
  flex: 1;
}
.afm-card-name {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.afm-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}
.afm-card-actions {
  display: inline-flex;
  flex: none;
  gap: 2px;
}
.afm-card-actions button {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.afm-card-actions button:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.afm-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 56px 16px;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
  text-align: center;
}
.afm-empty strong {
  color: var(--el-text-color-regular);
  font-size: 14px;
}
.afm-empty.error {
  color: var(--el-color-danger);
}
.afm-pager {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
.afm-count {
  margin-top: 10px;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  text-align: center;
}
.afm-spin {
  animation: afm-spin 1s linear infinite;
}
@keyframes afm-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
