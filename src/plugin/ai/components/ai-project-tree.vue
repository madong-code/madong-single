<script setup lang="ts">
import type { AiProject } from '../api/assistant';

import { computed, onBeforeUnmount, ref } from 'vue';

import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderDown,
  FolderOpen,
  Play,
  Presentation,
  RefreshCw,
  Table2,
} from 'lucide-vue-next';

import { $t } from '#/locales';

export interface AiProjectFile {
  artifact_type?: string;
  ext?: string;
  id: string;
  name: string;
  size?: number;
  version?: number;
}

const props = defineProps<{
  activeName?: string;
  files: AiProjectFile[];
  loading: boolean;
  project: AiProject | null;
}>();

const emit = defineEmits<{
  download: [file: AiProjectFile];
  'downloadProject': [];
  open: [file: AiProjectFile];
  refresh: [];
  runProject: [];
}>();

const PREVIEWABLE_EXTS = new Set([
  'bmp', 'csv', 'gif', 'htm', 'html', 'jpeg', 'jpg', 'json', 'md', 'mov',
  'mp4', 'pdf', 'png', 'svg', 'tsv', 'txt', 'webm', 'webp', 'xls', 'xlsx',
]);
function isPreviewable(file: AiProjectFile): boolean {
  return PREVIEWABLE_EXTS.has(String(file.ext || '').toLowerCase());
}

const collapsedDirs = ref(new Set<string>());
function toggleDir(dir: string) {
  const set = new Set(collapsedDirs.value);
  if (set.has(dir)) set.delete(dir);
  else set.add(dir);
  collapsedDirs.value = set;
}

const treeGroups = computed(() => {
  const root: { dir: string; files: AiProjectFile[] } = { dir: '', files: [] };
  const map = new Map<string, AiProjectFile[]>();
  for (const f of props.files) {
    const name = String(f.name || '');
    if (!name.includes('/')) {
      root.files.push(f);
      continue;
    }
    const dir = name.split('/')[0] || '';
    const arr = map.get(dir) || [];
    arr.push(f);
    map.set(dir, arr);
  }
  const dirs = [...map.entries()]
    .toSorted((a, b) => a[0].localeCompare(b[0]))
    .map(([dir, files]) => ({ dir, files }));
  return { root, dirs };
});

const groups = computed(() =>
  [treeGroups.value.root, ...treeGroups.value.dirs].filter((g) => g.files.length > 0),
);

function fileIcon(file: AiProjectFile) {
  const ext = String(file.ext || '').toLowerCase();
  if (file.artifact_type === 'table' || ['csv', 'tsv', 'xls', 'xlsx'].includes(ext)) return Table2;
  if (['css', 'htm', 'html', 'js', 'json', 'md', 'svg', 'ts', 'xml', 'yml'].includes(ext)) return FileCode2;
  if (['ppt', 'pptx'].includes(ext)) return Presentation;
  if (['xls', 'xlsx'].includes(ext)) return FileSpreadsheet;
  return FileText;
}

function fileColor(file: AiProjectFile): string {
  const ext = String(file.ext || '').toLowerCase();
  if (['bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp'].includes(ext)) return '#8b5cf6';
  if (['csv', 'tsv', 'xls', 'xlsx'].includes(ext)) return '#10b981';
  if (['css', 'htm', 'html', 'js', 'json'].includes(ext)) return '#0ea5e9';
  return '#64748b';
}

const contextMenu = ref<null | { file: AiProjectFile; x: number; y: number; }>(null);
function onFileContext(event: MouseEvent, file: AiProjectFile) {
  contextMenu.value = { x: event.clientX, y: event.clientY, file };
}
function closeContextMenu() {
  contextMenu.value = null;
}
function onMenuOpen() {
  const file = contextMenu.value?.file;
  closeContextMenu();
  if (file) emit('open', file);
}
function onMenuDownload() {
  const file = contextMenu.value?.file;
  closeContextMenu();
  if (file) emit('download', file);
}
function onDocumentClick() {
  closeContextMenu();
}
function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeContextMenu();
}
document.addEventListener('click', onDocumentClick);
document.addEventListener('keydown', onDocumentKeydown);
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick);
  document.removeEventListener('keydown', onDocumentKeydown);
});

function formatSize(size?: number): string {
  const n = Number(size || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
</script>

<template>
  <div class="lk-ptree">
    <div class="lk-ptree-head">
      <span class="lk-ptree-head-icon"><FolderOpen :size="15" /></span>
      <div class="lk-ptree-head-meta">
        <strong :title="project?.name || $t('ai.assistant.project_workspace')">{{ project?.name || $t('ai.assistant.project_workspace') }}</strong>
        <small>{{ $t('ai.workspace.tree_file_count', { count: files.length }) }}</small>
      </div>
      <div class="lk-ptree-head-ops">
        <button type="button" :title="$t('ai.files.refresh_files')" @click="emit('refresh')">
          <RefreshCw :size="13" :class="{ 'lk-spin': loading }" />
        </button>
        <button type="button" :title="$t('ai.files.run_project')" @click="emit('runProject')">
          <Play :size="13" />
        </button>
        <button type="button" class="accent" :title="$t('ai.files.download_zip')" @click="emit('downloadProject')">
          <FolderDown :size="13" />
        </button>
      </div>
    </div>

    <div class="lk-ptree-body">
      <div v-if="loading && files.length === 0" class="lk-ptree-empty">{{ $t('ai.workspace.loading_files') }}</div>
      <div v-else-if="files.length === 0" class="lk-ptree-empty">
        <Folder :size="22" />
        <strong>{{ $t('ai.workspace.no_files') }}</strong>
        <p>{{ $t('ai.workspace.no_files_hint') }}</p>
      </div>
      <template v-else>
        <div v-for="group in groups" :key="group.dir || '__root__'" class="lk-ptree-group">
          <button
            v-if="group.dir"
            type="button"
            class="lk-ptree-dir"
            @click="toggleDir(group.dir)"
          >
            <component
              :is="collapsedDirs.has(group.dir) ? ChevronRight : ChevronDown"
              :size="12"
              class="lk-ptree-dir-arrow"
            />
            <Folder :size="13" class="lk-ptree-dir-icon" />
            <span class="lk-ptree-dir-name">{{ group.dir }}/</span>
            <em>{{ group.files.length }}</em>
          </button>
          <div v-show="!group.dir || !collapsedDirs.has(group.dir)" class="lk-ptree-files">
            <button
              v-for="file in group.files"
              :key="file.id"
              type="button"
              class="lk-ptree-file"
              :class="{ active: activeName === file.name }"
              :title="`${file.name} · ${formatSize(file.size)} · v${file.version || 1}`"
              @click="emit('open', file)"
              @contextmenu.prevent="onFileContext($event, file)"
            >
              <span class="lk-ptree-file-icon" :style="{ color: fileColor(file) }">
                <component :is="fileIcon(file)" :size="14" />
              </span>
              <span class="lk-ptree-file-name">{{ file.name }}</span>
            </button>
          </div>
        </div>
      </template>
    </div>

    <div
      v-if="contextMenu"
      class="lk-ptree-menu"
      :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
      @click.stop
      @contextmenu.prevent
    >
      <div class="lk-ptree-menu-name">{{ contextMenu.file.name }}</div>
      <button type="button" @click="onMenuOpen">{{ $t('ai.workspace.open_edit_preview') }}</button>
      <button v-if="isPreviewable(contextMenu.file)" type="button" @click="onMenuOpen">{{ $t('ai.workspace.preview_file') }}</button>
      <button type="button" @click="onMenuDownload">
        <Download :size="12" /> {{ $t('ai.common.download') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.lk-ptree {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  border-right: 1px solid var(--el-border-color-lighter, #e5e7eb);
  background: var(--el-bg-color-page, #fafafa);
}
.lk-ptree-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter, #e5e7eb);
}
.lk-ptree-head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: rgba(124, 58, 237, 0.1);
  color: #7c3aed;
  flex: none;
}
.lk-ptree-head-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.lk-ptree-head-meta strong {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lk-ptree-head-meta small {
  font-size: 10px;
  color: var(--el-text-color-secondary, #94a3b8);
  white-space: nowrap;
}
.lk-ptree-head-ops {
  display: flex;
  gap: 4px;
}
.lk-ptree-head-ops button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--el-border-color-lighter, #e5e7eb);
  border-radius: 6px;
  background: var(--el-bg-color, #fff);
  color: var(--el-text-color-regular, #475569);
  cursor: pointer;
}
.lk-ptree-head-ops button:hover {
  color: #7c3aed;
  border-color: #c4b5fd;
}
.lk-ptree-head-ops button.accent {
  color: #7c3aed;
}
.lk-ptree-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 6px;
  scrollbar-width: none;
}
.lk-ptree-body::-webkit-scrollbar {
  display: none;
}
.lk-ptree-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 28px 12px;
  text-align: center;
  color: var(--el-text-color-secondary, #94a3b8);
  font-size: 12px;
}
.lk-ptree-empty strong {
  color: var(--el-text-color-primary, #334155);
  font-size: 13px;
}
.lk-ptree-empty p {
  margin: 0;
  line-height: 1.5;
  font-size: 11px;
}
.lk-ptree-group {
  margin-bottom: 4px;
}
.lk-ptree-dir {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 5px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular, #475569);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.lk-ptree-dir:hover {
  background: rgba(124, 58, 237, 0.06);
}
.lk-ptree-dir-arrow {
  color: var(--el-text-color-placeholder, #94a3b8);
}
.lk-ptree-dir-icon {
  color: #f59e0b;
}
.lk-ptree-dir-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lk-ptree-dir em {
  font-style: normal;
  font-size: 10px;
  color: var(--el-text-color-placeholder, #94a3b8);
}
.lk-ptree-files {
  padding-left: 6px;
}
.lk-ptree-file {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular, #475569);
  font-size: 11px;
  cursor: pointer;
  text-align: left;
}
.lk-ptree-file:hover {
  background: rgba(124, 58, 237, 0.07);
}
.lk-ptree-file.active {
  background: rgba(124, 58, 237, 0.12);
  color: #6d28d9;
  font-weight: 600;
}
.lk-ptree-file-icon {
  display: inline-flex;
  flex: none;
}
.lk-ptree-file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lk-ptree-menu {
  position: fixed;
  z-index: 3000;
  min-width: 150px;
  padding: 4px;
  border: 1px solid var(--el-border-color-lighter, #e5e7eb);
  border-radius: 8px;
  background: var(--el-bg-color, #fff);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
}
.lk-ptree-menu-name {
  padding: 5px 8px;
  font-size: 11px;
  color: var(--el-text-color-secondary, #94a3b8);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lk-ptree-menu button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-primary, #334155);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}
.lk-ptree-menu button:hover {
  background: rgba(124, 58, 237, 0.08);
  color: #6d28d9;
}
.lk-spin {
  animation: lk-ptree-spin 0.9s linear infinite;
}
@keyframes lk-ptree-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
