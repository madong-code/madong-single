<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { ElMessage } from 'element-plus';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  PenLine,
  Play,
  Plus,
  RotateCw,
  Square,
  Video,
  X,
} from 'lucide-vue-next';
import { marked } from 'marked';

import { useDialog } from '#/components/dialog';
import { $t } from '#/locales';

import { AiAssistantService, withAdminAuthToken } from '../api/assistant';

defineOptions({ name: 'AssistantFilePanel' });

const props = defineProps<{
  conversationId?: string;
  fullscreen?: boolean;
  initialFileName?: string;
  projectId?: string;
  refreshKey?: number;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'toggleFullscreen'): void;
}>();

interface PanelFileRow {
  artifact_type?: string;
  id: string;
  kind: string;
  mime?: string;
  name: string;
  parse_status?: string;
  size: number;
  updated_at?: number | string;
  version?: number;
  ext: string;
}

interface PreviewData {
  artifact_type?: string;
  content: string;
  ext: string;
  id: string;
  kind: string;
  mime?: string;
  name: string;
  parse_status?: string;
  preview_type: string;
  size: number;
  table?: null | { headers?: string[]; rows?: unknown[][] };
  truncated?: boolean;
  url: string;
  version: number;
}

interface BrowserTab {
  address: string;
  history: string[];
  historyIndex: number;
  id: string;
  reloadKey: number;
  title: string;
  url: string;
}

interface VersionRow {
  change_note: string;
  created_at: number;
  file_id: string;
  id: string;
  sha256: string;
  size: number;
  source: string;
  version: number;
}

const [VersionDialog, versionDialogApi] = useDialog({
  closeOnClickModal: false,
  showCancelButton: false,
  showConfirmButton: false,
  title: $t('ai.files.version_history'),
  width: 480,
});

const files = ref<PanelFileRow[]>([]);
const activeId = ref('');
const preview = ref<null | PreviewData>(null);
const loading = ref(false);
const previewLoading = ref(false);
const saving = ref(false);
const editMode = ref(false);
const editContent = ref('');
const runHtml = ref('');
const runEntry = ref('');
const running = ref(false);
const runLoading = ref(false);
const errorMessage = ref('');
const closedTabIds = ref<string[]>([]);
const knownFileIds = ref<string[]>([]);
let loadedConversationId = '';

const CLOSED_TABS_STORAGE_KEY = 'ai-admin-preview-closed-tabs';

function currentScopeKey(): string {
  const pid = String(props.projectId || '');
  return pid ? `project:${pid}` : `conversation:${String(props.conversationId || '')}`;
}

function readClosedTabs(scopeKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(CLOSED_TABS_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : null;
    const ids = map && typeof map === 'object' ? (map as Record<string, unknown>)[scopeKey] : null;
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

function saveClosedTabs(scopeKey: string, ids: string[]) {
  if (!scopeKey) return;
  try {
    const raw = window.localStorage.getItem(CLOSED_TABS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const map: Record<string, string[]> = parsed && typeof parsed === 'object' ? parsed : {};
    if (ids.length > 0) map[scopeKey] = ids;
    else delete map[scopeKey];
    window.localStorage.setItem(CLOSED_TABS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 忽略存储异常（隐私模式/配额满）
  }
}

function updateClosedTabs(ids: string[]) {
  closedTabIds.value = ids;
  saveClosedTabs(loadedConversationId, ids);
}

function matchFileName(fileName: string, target: string): boolean {
  const name = String(fileName || '');
  return name === target || (name.split('/').pop() || name) === target;
}

const browserTabs = ref<BrowserTab[]>([]);
const startInputRef = ref<HTMLInputElement | null>(null);
let browserTabSeq = 0;

const versionItems = ref<VersionRow[]>([]);
const versionsCurrent = ref(0);
const versionsLoading = ref(false);
const versionsFile = ref<null | PanelFileRow>(null);

const BINARY_EXTS = new Set([
  'bmp', 'docx', 'gif', 'jpeg', 'jpg', 'mov', 'mp3', 'mp4', 'pdf', 'png',
  'wav', 'webm', 'webp', 'xls', 'xlsx',
]);

const BLOCKED_URL_SCHEME = /^(javascript|data|file|vbscript|blob|about|chrome|edge|mailto|tel):/i;

const activeBrowser = computed(() => browserTabs.value.find((t) => t.id === activeId.value) || null);
const activeKind = computed<'browser' | 'file'>(() => (activeBrowser.value ? 'browser' : 'file'));
const activeFile = computed(() => files.value.find((f) => f.id === activeId.value) || null);
const editable = computed(() => {
  const p = preview.value;
  if (!p || p.kind !== 'artifact') return false;
  return !BINARY_EXTS.has((p.ext || '').toLowerCase());
});

const visibleTabs = computed(() => [
  ...files.value
    .filter((f) => !closedTabIds.value.includes(f.id))
    .map((f) => ({ icon: fileIcon(f), id: f.id, name: f.name.split('/').pop() || f.name })),
  ...browserTabs.value.map((t) => ({ icon: Globe, id: t.id, name: t.title })),
]);

const browserCanBack = computed(() => !!activeBrowser.value && activeBrowser.value.historyIndex > 0);
const browserCanForward = computed(() => !!activeBrowser.value && activeBrowser.value.historyIndex < activeBrowser.value.history.length - 1);
const browserUrl = computed(() => activeBrowser.value?.url || '');
const browserAddress = computed({
  get: () => activeBrowser.value?.address || '',
  set: (value: string) => {
    if (activeBrowser.value) activeBrowser.value.address = value;
  },
});

const markdownHtml = computed(() => {
  const p = preview.value;
  if (!p || p.preview_type !== 'markdown') return '';
  let body: string;
  try {
    body = marked.parse(p.content || '', { gfm: true, breaks: true }) as string;
  } catch {
    body = `<pre>${p.content || ''}</pre>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    body{margin:0;padding:18px 22px;color:#1f2937;font:14px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
    h1,h2,h3,h4{margin:18px 0 8px;line-height:1.3;} p{margin:8px 0;}
    pre{overflow:auto;padding:12px;border-radius:8px;background:#f3f4f6;font:12px/1.6 ui-monospace,monospace;}
    code{font-family:ui-monospace,monospace;} table{border-collapse:collapse;width:100%;}
    th,td{border:1px solid #e5e7eb;padding:6px 10px;text-align:left;} blockquote{margin:8px 0;padding:2px 12px;border-left:3px solid #6366f1;color:#6b7280;}
    a{color:#4f46e5;} img{max-width:100%;}
    </style></head><body>${body}</body></html>`;
});

const htmlSrcDoc = computed(() => (preview.value?.preview_type === 'html' ? preview.value.content : ''));
const mediaUrl = computed(() => withAdminAuthToken(preview.value?.url || ''));
const pdfUrl = computed(() => (mediaUrl.value ? `${mediaUrl.value}#view=FitH` : ''));

const title = computed(() => preview.value?.name || activeFile.value?.name || $t('ai.files.preview'));

function extLabel(ext?: string): string {
  const e = String(ext || '').toLowerCase();
  const map: Record<string, string> = {
    bmp: $t('ai.common.image'), doc: 'Word', docx: 'Word', gif: $t('ai.common.image'), html: 'HTML', htm: 'HTML',
    jpeg: $t('ai.common.image'), jpg: $t('ai.common.image'), json: 'JSON', md: 'Markdown', pdf: 'PDF', png: $t('ai.common.image'),
    pptx: 'PPT', tsv: 'TSV', txt: $t('ai.common.text'), webp: $t('ai.common.image'), xls: 'Excel', xlsx: 'Excel',
    csv: 'CSV',
  };
  return map[e] || (e ? e.toUpperCase() : $t('ai.common.files'));
}

function formatSize(size: number): string {
  const n = Number(size || 0);
  if (n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function statusLabel(): string {
  const p = preview.value;
  if (!p) return '';
  if (p.kind === 'artifact') return $t('ai.common.ai_artifacts');
  switch (p.parse_status) {
    case 'failed': {
      return $t('ai.knowledge.parse_failed');
    }
    case 'pending': {
      return $t('ai.knowledge.parsing');
    }
    case 'ready': {
      return $t('ai.knowledge.parsed');
    }
    case 'unsupported': {
      return $t('ai.files.unsupported');
    }
    default: {
      return p.parse_status || '-';
    }
  }
}

function fileIcon(file: PanelFileRow) {
  const ext = (file.ext || '').toLowerCase();
  if (['bmp', 'gif', 'jpeg', 'jpg', 'png', 'webp'].includes(ext)) return ImageIcon;
  if (['avi', 'm4v', 'mkv', 'mov', 'mp4', 'webm'].includes(ext)) return Video;
  if (['csv', 'tsv', 'xls', 'xlsx'].includes(ext)) return FileSpreadsheet;
  if (['css', 'htm', 'html', 'js', 'json', 'php', 'py', 'sql', 'ts', 'vue'].includes(ext)) return FileCode2;
  return FileText;
}

async function loadFiles() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const conversationId = props.conversationId || '';
    const projectId = props.projectId || '';
    const scopeKey = projectId ? `project:${projectId}` : `conversation:${conversationId}`;
    if (scopeKey !== loadedConversationId) {
      loadedConversationId = scopeKey;
      closedTabIds.value = readClosedTabs(scopeKey);
      knownFileIds.value = [];
    }
    const res: any = await AiAssistantService.files({
      conversation_id: projectId ? undefined : conversationId || undefined,
      project_id: projectId || undefined,
      limit: 100,
      page: 1,
    });
    const items: PanelFileRow[] = Array.isArray(res?.items) ? res.items : [];
    files.value = items;
    // 只自动打开新产生的文件：已手动关闭的标签（含持久化恢复的）不会因列表刷新而复活
    const incoming = items.filter(
      (f) => !knownFileIds.value.includes(f.id) && !closedTabIds.value.includes(f.id),
    );
    knownFileIds.value = items.map((f) => f.id);
    const targetName = String(props.initialFileName || '');
    const named = targetName
      ? items.find((f) => matchFileName(f.name, targetName))
      : null;
    if (named) {
      running.value = false;
      updateClosedTabs(closedTabIds.value.filter((id) => id !== named.id));
      activeId.value = named.id;
    } else if (incoming.length > 0) {
      running.value = false;
      const incomingIds = new Set(incoming.map((f) => f.id));
      updateClosedTabs(closedTabIds.value.filter((id) => !incomingIds.has(id)));
      activeId.value = incoming[incoming.length - 1]!.id;
    }
    if (activeKind.value === 'file' && activeId.value && visibleTabs.value.some((t) => t.id === activeId.value)) {
      await loadPreview();
    } else if (activeKind.value === 'file' && !browserTabs.value.some((t) => t.id === activeId.value)) {
      preview.value = null;
    }
  } catch (error: any) {
    errorMessage.value = error?.message || $t('ai.files.load_failed');
    files.value = [];
    preview.value = null;
  } finally {
    loading.value = false;
  }
}

async function loadPreview() {
  if (!activeId.value || activeKind.value !== 'file') return;
  previewLoading.value = true;
  errorMessage.value = '';
  try {
    const res: any = await AiAssistantService.filePreview(activeId.value);
    preview.value = res || null;
    editContent.value = String(res?.content || '');
    editMode.value = false;
  } catch (error: any) {
    errorMessage.value = error?.message || $t('ai.files.preview_failed');
    preview.value = null;
  } finally {
    previewLoading.value = false;
  }
}

const RUN_IMAGE_EXTS = new Set(['bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp']);

/** 相对资源路径归一化（支持 ./、../ 与入口文件所在子目录） */
function normalizeRunPath(raw: string, entryName: string): string {
  if (/^(https?:)?\/\//i.test(raw) || /^(data|blob|javascript):/i.test(raw)) return '';
  const entryDir = entryName.includes('/') ? entryName.slice(0, entryName.lastIndexOf('/') + 1) : '';
  const path = (raw.split(/[?#]/)[0] || '').replaceAll('\\', '/').replace(/^\.\//, '');
  const combined = path.startsWith('/') ? path.slice(1) : entryDir + path;
  const parts: string[] = [];
  for (const seg of combined.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

/** 把项目内多文件静态站点组装为单页可运行 HTML（内联 CSS/JS，图片用带鉴权 URL），供 iframe 直接运行 */
async function runProject() {
  const pid = props.projectId;
  if (!pid) return;
  if (running.value) {
    running.value = false;
    return;
  }
  runLoading.value = true;
  try {
    const res: any = await AiAssistantService.files({ project_id: pid, limit: 100, page: 1 });
    const items: PanelFileRow[] = Array.isArray(res?.items) ? res.items : [];
    const entry = items.find((f) => f.name === 'index.html')
      || items.find((f) => (f.ext || '').toLowerCase() === 'html');
    if (!entry) {
      ElMessage.warning($t('ai.files.no_index_html'));
      return;
    }
    const textFiles = items.filter((f) => !BINARY_EXTS.has((f.ext || '').toLowerCase()));
    const previews = await Promise.all(
      textFiles.map(async (f) => {
        try {
          const p: any = await AiAssistantService.filePreview(f.id);
          return { content: String(p?.content || ''), name: f.name.replaceAll('\\', '/') };
        } catch {
          return null;
        }
      }),
    );
    const contentMap = new Map<string, string>();
    for (const item of previews) {
      if (item) contentMap.set(item.name, item.content);
    }
    const imageMap = new Map<string, string>();
    for (const f of items) {
      if (RUN_IMAGE_EXTS.has((f.ext || '').toLowerCase())) {
        imageMap.set(f.name.replaceAll('\\', '/'), withAdminAuthToken(AiAssistantService.fileDownloadUrl(f.id, true)));
      }
    }
    let html = contentMap.get(entry.name.replaceAll('\\', '/')) || '';
    html = html.replaceAll(
      /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi,
      (tag, href: string) => {
        const key = normalizeRunPath(href, entry.name);
        const css = key ? contentMap.get(key) : undefined;
        return css === undefined ? tag : `<style data-run-src="${key}">\n${css}\n</style>`;
      },
    );
    html = html.replaceAll(
      /<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
      (tag, _a: string, src: string, _b: string) => {
        const key = normalizeRunPath(src, entry.name);
        const js = key ? contentMap.get(key) : undefined;
        return js === undefined
          ? tag
          : `<script data-run-src="${key}">\n${js.replaceAll(/<\/script>/gi, String.raw`<\/script>`)}\n<\/script>`;
      },
    );
    html = html.replaceAll(
      /<img\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>/gi,
      (tag, before: string, src: string, after: string) => {
        const key = normalizeRunPath(src, entry.name);
        const url = key ? imageMap.get(key) : undefined;
        return url ? `<img${before} src="${url}"${after}>` : tag;
      },
    );
    runHtml.value = html;
    runEntry.value = entry.name;
    running.value = true;
    editMode.value = false;
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.files.run_failed'));
  } finally {
    runLoading.value = false;
  }
}

async function selectTab(id: string) {
  if (id === activeId.value) return;
  running.value = false;
  activeId.value = id;
  if (browserTabs.value.some((t) => t.id === id)) {
    preview.value = null;
  } else {
    await loadPreview();
  }
}

function resetTabs() {
  activeId.value = '';
  preview.value = null;
  editMode.value = false;
  running.value = false;
}

/** 收起面板：保留标签与当前活动项（照搬前台 hidePreview） */
function closeSelf() {
  emit('close');
}

/** 照搬前台 reopenPreview：无可见标签时新建空白浏览器标签，并修复错位 activeId */
function ensureBlankTab() {
  const tabs = visibleTabs.value;
  if (tabs.length === 0) {
    newBrowserTab();
    return;
  }
  if (!tabs.some((t) => t.id === activeId.value)) {
    const first = tabs[0]!;
    activeId.value = first.id;
    preview.value = null;
    editMode.value = false;
    if (browserTabs.value.some((t) => t.id === first.id)) {
      void nextTick(() => startInputRef.value?.focus());
    } else {
      void loadPreview();
    }
  }
}

defineExpose({ ensureBlankTab, runProject });

function closeTab(id: string) {
  if (browserTabs.value.some((t) => t.id === id)) {
    browserTabs.value = browserTabs.value.filter((t) => t.id !== id);
  } else if (!closedTabIds.value.includes(id)) {
    updateClosedTabs([...closedTabIds.value, id]);
  }
  if (activeId.value === id) {
    const next = visibleTabs.value[0];
    activeId.value = next?.id || '';
    if (next && !browserTabs.value.some((t) => t.id === next.id)) {
      void loadPreview();
    } else {
      preview.value = null;
    }
  }
  // 照搬前台 closePreviewTab：标签全部移除后自动关闭右侧面板
  if (visibleTabs.value.length === 0) {
    resetTabs();
    emit('close');
  }
}

function normalizeBrowserInput(raw: string): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text)) return text;
  if (/^\/\//.test(text)) return `https:${text}`;
  if (BLOCKED_URL_SCHEME.test(text)) return '';
  if (/^(localhost|127\.0\.0\.1|(\d{1,3}\.){3}\d{1,3})(:\d+)?([/?#]|$)/i.test(text)) {
    return `http://${text}`;
  }
  if (/\s/.test(text) || !/\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(text)) {
    return `https://www.baidu.com/s?wd=${encodeURIComponent(text)}`;
  }
  return `https://${text}`;
}

function browserTitleFromUrl(url: string): string {
  if (!url) return $t('ai.files.new_tab');
  try {
    return new URL(url).hostname.replace(/^www\./i, '') || url;
  } catch {
    return url;
  }
}

function applyBrowserUrl(tab: BrowserTab, url: string, pushHistory: boolean) {
  if (pushHistory) {
    const next = tab.history.slice(0, tab.historyIndex + 1);
    next.push(url);
    tab.history = next;
    tab.historyIndex = next.length - 1;
  }
  tab.url = url;
  tab.address = url;
  tab.title = browserTitleFromUrl(url);
  tab.reloadKey += 1;
}

function newBrowserTab() {
  browserTabSeq += 1;
  const tab: BrowserTab = {
    address: '', history: [], historyIndex: -1,
    id: `browser:${Date.now()}-${browserTabSeq}`,
    reloadKey: 0, title: $t('ai.files.new_tab'), url: '',
  };
  browserTabs.value.push(tab);
  activeId.value = tab.id;
  preview.value = null;
  void nextTick(() => startInputRef.value?.focus());
}

function onBrowserGo() {
  const tab = activeBrowser.value;
  if (!tab) return;
  const url = normalizeBrowserInput(tab.address || '');
  if (!url) {
    ElMessage.warning($t('ai.files.url_http_only'));
    return;
  }
  applyBrowserUrl(tab, url, true);
}

function onBrowserBack() {
  const tab = activeBrowser.value;
  if (!tab || tab.historyIndex <= 0) return;
  tab.historyIndex -= 1;
  applyBrowserUrl(tab, tab.history[tab.historyIndex] || '', false);
}

function onBrowserForward() {
  const tab = activeBrowser.value;
  if (!tab || tab.historyIndex >= tab.history.length - 1) return;
  tab.historyIndex += 1;
  applyBrowserUrl(tab, tab.history[tab.historyIndex] || '', false);
}

function onBrowserReload() {
  const tab = activeBrowser.value;
  if (tab?.url) tab.reloadKey += 1;
}

function onBrowserExternal() {
  const tab = activeBrowser.value;
  if (tab?.url) window.open(withAdminAuthToken(tab.url), '_blank', 'noopener,noreferrer');
}

async function copyContent() {
  const text = preview.value?.content || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success($t('ai.files.content_copied'));
  } catch {
    ElMessage.warning($t('ai.common.copy_failed'));
  }
}

function toggleEdit() {
  if (!editable.value || !preview.value) return;
  editMode.value = !editMode.value;
  if (editMode.value) editContent.value = String(preview.value.content || '');
}

async function saveEdit() {
  if (!activeId.value || saving.value) return;
  saving.value = true;
  try {
    const res: any = await AiAssistantService.fileUpdate(activeId.value, editContent.value);
    if (preview.value) {
      preview.value = {
        ...preview.value,
        content: String(res?.content ?? editContent.value),
        size: Number(res?.size ?? preview.value.size),
        version: Number(res?.version ?? preview.value.version + 1),
      };
    }
    editMode.value = false;
    ElMessage.success($t('ai.files.saved_new_version'));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
  } finally {
    saving.value = false;
  }
}

function downloadActive() {
  if (!activeId.value) return;
  const a = document.createElement('a');
  a.href = AiAssistantService.fileDownloadUrl(activeId.value);
  a.download = activeFile.value?.name || 'file';
  document.body.append(a);
  a.click();
  a.remove();
}

async function openVersions() {
  const file = activeFile.value;
  if (!file) return;
  versionsFile.value = file;
  versionsLoading.value = true;
  versionDialogApi.open();
  try {
    const res: any = await AiAssistantService.fileVersions(file.id);
    versionItems.value = Array.isArray(res?.items) ? res.items : [];
    versionsCurrent.value = Number(res?.current_version || 0);
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.files.versions_load_failed'));
    versionItems.value = [];
  } finally {
    versionsLoading.value = false;
  }
}

async function previewVersion(version: VersionRow) {
  const file = versionsFile.value;
  if (!file) return;
  try {
    const res: any = await AiAssistantService.fileVersionPreview(file.id, version.id);
    if (!res) return;
    const normalized: PreviewData = {
      artifact_type: res.artifact_type || file.artifact_type,
      content: String(res.content || ''),
      ext: res.ext || file.ext,
      id: file.id,
      kind: file.kind,
      mime: res.mime || file.mime,
      name: res.name || file.name,
      parse_status: file.parse_status,
      preview_type: res.preview_type || 'text',
      size: Number(res.size || 0),
      table: res.table || null,
      truncated: !!res.truncated,
      url: `/adminapi/ai/file/download/${file.id}?inline=1`,
      version: Number(res.version || version.version),
    };
    preview.value = normalized;
    editMode.value = false;
    versionDialogApi.close();
    ElMessage.info($t('ai.files.previewing_version', { version: normalized.version }));
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.files.version_preview_failed'));
  }
}

async function rollbackVersion(version: VersionRow) {
  const file = versionsFile.value;
  if (!file) return;
  try {
    await AiAssistantService.fileVersionRollback(file.id, version.id);
    ElMessage.success($t('ai.files.rolled_back'));
    versionDialogApi.close();
    await loadFiles();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.files.rollback_failed'));
  }
}

function formatVersionTime(ts: number): string {
  if (!ts) return '-';
  const d = new Date(ts > 1e12 ? ts : ts * 1000);
  return Number.isNaN(d.getTime()) ? '-' : new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d);
}

let reloadTimer: null | ReturnType<typeof setTimeout> = null;
watch(
  () => [props.conversationId, props.projectId, props.initialFileName, props.refreshKey],
  () => {
    // 显式打开（点击产物/项目文件）：立即恢复被关闭标签并预览，再异步刷新列表兜底
    const targetName = String(props.initialFileName || '');
    if (targetName && loadedConversationId === currentScopeKey()) {
      const hit = files.value.find((f) => matchFileName(f.name, targetName));
      if (hit) {
        running.value = false;
        if (closedTabIds.value.includes(hit.id)) {
          updateClosedTabs(closedTabIds.value.filter((id) => id !== hit.id));
        }
        activeId.value = hit.id;
        editMode.value = false;
        void loadPreview();
      }
    }
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => void loadFiles(), 250);
  },
);

onMounted(() => void loadFiles());
</script>

<template>
  <aside class="afp-panel" :class="{ fullscreen: props.fullscreen, 'afp-pdf-mode': preview?.preview_type === 'pdf' }">
    <div class="afp-tabs">
      <div
        v-for="tab in visibleTabs"
        :key="tab.id"
        class="afp-tab"
        :class="{ active: tab.id === activeId, 'afp-tab-browser': tab.id.startsWith('browser:') }"
        :title="tab.name"
        @click="selectTab(tab.id)"
      >
        <component :is="tab.icon" :size="12" class="afp-tab-icon" />
        <span class="afp-tab-name">{{ tab.name }}</span>
        <button
          type="button"
          class="afp-tab-close"
          :title="$t('ai.files.close_tab')"
          @click.stop="closeTab(tab.id)"
        >
          <X :size="11" />
        </button>
      </div>
      <button type="button" class="afp-tab-add" :title="$t('ai.files.new_browser_tab')" @click="newBrowserTab">
        <Plus :size="14" />
      </button>
    </div>

    <header v-if="activeKind === 'browser'" class="afp-bar">
      <div class="afp-browser-nav">
        <button type="button" class="afp-nav-btn" :disabled="!browserCanBack" :title="$t('ai.files.back')" @click="onBrowserBack">
          <ArrowLeft :size="15" />
        </button>
        <button type="button" class="afp-nav-btn" :disabled="!browserCanForward" :title="$t('ai.files.forward')" @click="onBrowserForward">
          <ArrowRight :size="15" />
        </button>
      </div>
      <form class="afp-browser-address" @submit.prevent="onBrowserGo">
        <Globe :size="14" class="afp-browser-address-icon" />
        <input
          v-model="browserAddress"
          type="text"
          :placeholder="$t('ai.files.address_placeholder')"
          spellcheck="false"
          @focus="($event.target as HTMLInputElement).select()"
        />
      </form>
      <div class="afp-actions">
        <button type="button" class="afp-tool-icon" :disabled="!browserUrl" :title="$t('ai.common.refresh')" @click="onBrowserReload">
          <RotateCw :size="15" />
        </button>
        <button type="button" class="afp-tool-icon" :disabled="!browserUrl" :title="$t('ai.files.open_external')" @click="onBrowserExternal">
          <ExternalLink :size="15" />
        </button>
        <button type="button" class="afp-tool-icon" :title="props.fullscreen ? $t('ai.assistant.exit_fullscreen') : $t('ai.assistant.fullscreen_preview')" @click="emit('toggleFullscreen')">
          <Minimize2 v-if="props.fullscreen" :size="15" />
          <Maximize2 v-else :size="15" />
        </button>
        <button type="button" class="afp-tool-icon close" :title="$t('ai.assistant.collapse_preview')" @click="closeSelf">
          <X :size="16" />
        </button>
      </div>
    </header>

    <header v-else class="afp-bar">
      <div class="afp-bar-main" :title="title">
        <span class="afp-file-icon"><FileText :size="13" /></span>
        <div class="afp-meta">
          <span class="accent">{{ extLabel(preview?.ext || activeFile?.ext || '') }}</span>
          <span class="afp-dot"></span>
          <span>{{ formatSize(preview?.size || activeFile?.size || 0) }}</span>
          <span class="afp-dot"></span>
          <span>{{ statusLabel() }}</span>
          <template v-if="preview?.truncated">
            <span class="afp-dot"></span>
            <span class="warning">{{ $t('ai.files.content_too_long') }}</span>
          </template>
        </div>
      </div>
      <div class="afp-actions">
        <button
          v-if="preview?.kind === 'artifact'"
          type="button"
          class="afp-tool-icon"
          :title="$t('ai.files.view_versions')"
          @click="openVersions"
        >
          <History :size="16" />
        </button>
        <button v-if="preview?.content" type="button" class="afp-tool-icon" :title="$t('ai.files.copy_content')" @click="copyContent">
          <Copy :size="16" />
        </button>
        <button
          v-if="editable"
          type="button"
          class="afp-tool-icon"
          :class="{ active: editMode }"
          :title="editMode ? $t('ai.assistant.back_to_preview') : $t('ai.assistant.online_edit')"
          @click="toggleEdit"
        >
          <PenLine v-if="!editMode" :size="16" />
          <FileText v-else :size="16" />
        </button>
        <button
          v-if="props.projectId"
          type="button"
          class="afp-tool-icon"
          :class="{ active: running }"
          :title="running ? $t('ai.assistant.exit_running') : $t('ai.files.run_project')"
          :disabled="runLoading"
          @click="runProject"
        >
          <Loader2 v-if="runLoading" :size="16" class="spinning" />
          <Square v-else-if="running" :size="15" />
          <Play v-else :size="16" />
        </button>
        <button type="button" class="afp-tool-icon" :title="$t('ai.files.download_original')" @click="downloadActive">
          <Download :size="16" />
        </button>
        <button type="button" class="afp-tool-icon" :title="props.fullscreen ? $t('ai.assistant.exit_fullscreen') : $t('ai.assistant.fullscreen_preview')" @click="emit('toggleFullscreen')">
          <Minimize2 v-if="props.fullscreen" :size="16" />
          <Maximize2 v-else :size="16" />
        </button>
        <button type="button" class="afp-tool-icon close" :title="$t('ai.assistant.collapse_preview')" @click="closeSelf">
          <X :size="16" />
        </button>
      </div>
    </header>

    <div class="afp-stage" :class="{ 'afp-embed-body': preview?.preview_type === 'pdf' }">
      <template v-if="activeKind === 'browser'">
        <iframe
          v-if="browserUrl"
          :key="activeBrowser?.reloadKey"
          class="afp-frame"
          :src="browserUrl"
          :title="$t('ai.files.browse')"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerpolicy="no-referrer"
        ></iframe>
        <div v-else class="afp-browser-empty">
          <span class="afp-browser-empty-icon"><Globe :size="30" /></span>
          <div class="afp-browser-empty-title">{{ $t('ai.files.address_placeholder') }}</div>
          <form class="afp-browser-start-form" @submit.prevent="onBrowserGo">
            <Globe :size="16" class="afp-browser-start-icon" />
            <input
              ref="startInputRef"
              :value="browserAddress"
              type="text"
              :placeholder="$t('ai.files.url_or_search')"
              spellcheck="false"
              @input="browserAddress = ($event.target as HTMLInputElement).value"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <button
              type="submit"
              class="afp-browser-start-go"
              :disabled="!browserAddress"
              :title="$t('ai.files.go')"
            >
              <ArrowRight :size="16" />
            </button>
          </form>
          <div class="afp-browser-empty-desc">{{ $t('ai.files.browser_empty_desc') }}</div>
        </div>
      </template>

      <template v-else>
        <template v-if="running">
          <div class="afp-run-bar">
            <span><Play :size="12" /> {{ $t('ai.files.running') }} · {{ runEntry }}</span>
            <button type="button" @click="running = false">{{ $t('ai.assistant.exit_running') }}</button>
          </div>
          <iframe
            class="afp-frame"
            :srcdoc="runHtml"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
            :title="$t('ai.files.project_run_preview')"
          ></iframe>
        </template>
        <template v-else>
        <div v-if="previewLoading" class="afp-state">
          <RotateCw :size="18" class="spinning" />
          <span>{{ $t('ai.files.loading_preview') }}</span>
        </div>
        <div v-else-if="errorMessage" class="afp-state error">
          <X :size="18" />
          <span>{{ errorMessage }}</span>
        </div>
        <div v-else-if="!preview" class="afp-state">
          <FileText :size="22" />
          <span>{{ $t('ai.files.no_preview_file') }}</span>
          <small>{{ $t('ai.files.preview_hint') }}</small>
        </div>

        <template v-else-if="editMode">
          <textarea v-model="editContent" class="afp-editor" spellcheck="false"></textarea>
          <div class="afp-editor-foot">
            <span>{{ $t('ai.files.char_count', { count: editContent.length }) }}</span>
            <button type="button" class="afp-save" :disabled="saving" @click="saveEdit">
              {{ saving ? $t('ai.common.saving_ellipsis') : $t('ai.files.save_new_version') }}
            </button>
          </div>
        </template>

        <template v-else>
          <iframe
            v-if="preview.preview_type === 'html'"
            class="afp-frame"
            :srcdoc="htmlSrcDoc"
            sandbox="allow-scripts allow-forms allow-popups"
            :title="$t('ai.files.html_preview')"
          ></iframe>
          <iframe
            v-else-if="preview.preview_type === 'markdown'"
            class="afp-frame"
            :srcdoc="markdownHtml"
            sandbox=""
            :title="$t('ai.files.markdown_preview')"
          ></iframe>
          <iframe
            v-else-if="preview.preview_type === 'pdf'"
            class="afp-frame dark"
            :src="pdfUrl"
            :title="$t('ai.files.pdf_preview')"
          ></iframe>
          <img v-else-if="preview.preview_type === 'image'" class="afp-image" :src="mediaUrl" :alt="preview.name" />
          <video v-else-if="preview.preview_type === 'video'" class="afp-video" :src="mediaUrl" controls></video>
          <div v-else-if="preview.preview_type === 'table' && preview.table" class="afp-table-wrap">
            <table class="afp-table">
              <thead>
                <tr>
                  <th v-for="(h, i) in preview.table.headers || []" :key="`${h}-${i}`">{{ h }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, ri) in preview.table.rows || []" :key="ri">
                  <td v-for="(cell, ci) in row" :key="ci">{{ cell }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <pre v-else class="afp-text">{{ preview.content || $t('ai.files.empty_file') }}</pre>
        </template>
        </template>
      </template>
    </div>

    <VersionDialog>
      <div v-if="versionsLoading" class="afp-versions-state">{{ $t('ai.common.loading') }}</div>
      <div v-else-if="versionItems.length === 0" class="afp-versions-state">{{ $t('ai.files.no_versions') }}</div>
      <div v-else class="afp-versions-list">
        <div class="afp-versions-current">{{ $t('ai.files.current_version', { version: versionsCurrent }) }}</div>
        <div v-for="v in versionItems" :key="v.id" class="afp-version-item">
          <span class="afp-version-no">v{{ v.version }}</span>
          <span class="afp-version-meta">
            {{ formatVersionTime(v.created_at) }} · {{ v.source === 'rollback' ? $t('ai.files.rollback_snapshot') : $t('ai.files.create_snapshot') }} · {{ formatSize(v.size) }}
          </span>
          <span class="afp-version-ops">
            <button type="button" :title="$t('ai.files.preview_version')" @click="previewVersion(v)">{{ $t('ai.files.preview_action') }}</button>
            <button type="button" :title="$t('ai.files.rollback_to')" @click="rollbackVersion(v)">{{ $t('ai.files.rollback_action') }}</button>
          </span>
        </div>
      </div>
    </VersionDialog>
  </aside>
</template>

<style scoped>
.afp-panel {
  position: relative;
  z-index: 5;
  display: flex;
  width: 480px;
  min-width: 360px;
  max-width: none;
  height: 100%;
  min-height: 0;
  flex: none;
  flex-direction: column;
  border-left: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  box-shadow: -10px 0 28px rgb(15 23 42 / 5%);
  box-sizing: border-box;
  overflow: hidden;
}

.afp-panel.fullscreen {
  position: absolute;
  z-index: 50;
  inset: 0;
  width: 100% !important;
  min-width: 0;
  max-width: none;
  border-left: none;
  box-shadow: none;
  background: var(--el-bg-color);
}

.afp-tabs {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 8px 10px 6px;
  background: var(--el-fill-color-lighter);
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.afp-tabs::-webkit-scrollbar {
  display: none;
}

.afp-tab {
  display: inline-flex;
  max-width: 196px;
  height: 34px;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 0 6px 0 10px;
  border: 1px solid transparent;
  border-radius: 10px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12.5px;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s;
}

.afp-tab:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.afp-tab.active {
  border-color: var(--el-border-color);
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font-weight: 600;
  box-shadow: 0 1px 4px rgb(15 23 42 / 8%);
}

.afp-tab-icon {
  flex: none;
  color: #3b82f6;
}

.afp-tab-browser .afp-tab-icon {
  color: var(--el-color-primary);
}

.afp-tab-name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.afp-tab-close {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--el-text-color-placeholder);
  cursor: pointer;
  opacity: 0.6;
  transition: background-color 0.15s, opacity 0.15s, color 0.15s;
}

.afp-tab:hover .afp-tab-close,
.afp-tab.active .afp-tab-close {
  opacity: 1;
}

.afp-tab-close:hover {
  background: rgb(239 68 68 / 12%);
  color: #dc2626;
}

.afp-tab-add {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, box-shadow 0.15s;
}

.afp-tab-add:hover {
  background: var(--el-bg-color);
  color: var(--el-color-primary);
  box-shadow: 0 1px 3px rgb(15 23 42 / 6%);
}

.afp-bar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
  padding: 2px 8px 6px 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  box-sizing: border-box;
}

.afp-bar-main {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 7px;
}

.afp-file-icon {
  display: inline-flex;
  width: 22px;
  height: 22px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: linear-gradient(135deg, rgb(59 130 246 / 16%), rgb(99 102 241 / 12%));
  color: #3b82f6;
}

.afp-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  white-space: nowrap;
}

.afp-dot {
  width: 2px;
  height: 2px;
  flex: none;
  border-radius: 50%;
  background: var(--el-text-color-placeholder);
  opacity: 0.6;
}

.afp-meta .accent {
  color: var(--el-color-primary);
}

.afp-meta .warning {
  color: #b45309;
}

.afp-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.afp-tool-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--el-text-color-placeholder);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.afp-tool-icon:hover,
.afp-tool-icon.active {
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
}

.afp-tool-icon.active {
  color: var(--el-color-primary);
}

.afp-tool-icon:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.afp-tool-icon:disabled:hover {
  background: transparent;
  color: var(--el-text-color-placeholder);
}

.afp-tool-icon.close:hover {
  background: rgb(239 68 68 / 10%);
  color: #dc2626;
}

.afp-browser-nav {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background: var(--el-bg-color);
}

.afp-nav-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

.afp-nav-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.afp-browser-address {
  display: flex;
  min-width: 0;
  height: 34px;
  flex: 1;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background: var(--el-bg-color);
}

.afp-browser-address:focus-within {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 3px rgb(99 102 241 / 10%);
}

.afp-browser-address-icon {
  flex: none;
  color: var(--el-text-color-placeholder);
}

.afp-browser-address input {
  min-width: 0;
  flex: 1;
  border: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 12.5px;
  outline: none;
}

.afp-stage {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
}

.afp-stage.afp-embed-body {
  background: #1f2023;
}

.afp-run-bar {
  display: flex;
  height: 30px;
  min-height: 30px;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.afp-run-bar span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.afp-run-bar button {
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 11px;
  cursor: pointer;
}

.afp-state {
  display: flex;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.afp-state.error {
  color: var(--el-color-danger);
}

.afp-state small {
  font-size: 11px;
}

.afp-browser-empty {
  display: flex;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 48px 24px 72px;
  background: radial-gradient(ellipse 80% 46% at 50% 8%, rgb(99 102 241 / 7%), transparent 70%);
  color: var(--el-text-color-secondary);
  text-align: center;
  box-sizing: border-box;
}

.afp-browser-empty-icon {
  display: inline-flex;
  width: 64px;
  height: 64px;
  margin-bottom: 4px;
  align-items: center;
  justify-content: center;
  border-radius: 20px;
  background: linear-gradient(135deg, rgb(99 102 241 / 15%), rgb(59 130 246 / 10%));
  color: var(--el-color-primary);
  box-shadow: 0 8px 24px rgb(99 102 241 / 12%);
}

.afp-browser-empty-title {
  color: var(--el-text-color-primary);
  font-size: 17px;
  font-weight: 650;
  letter-spacing: -0.2px;
}

.afp-browser-start-form {
  display: flex;
  width: min(420px, 100%);
  height: 48px;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding: 0 8px 0 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 16px;
  background: var(--el-bg-color);
  box-shadow: 0 8px 28px rgb(15 23 42 / 6%);
  box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.afp-browser-start-form:focus-within {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 3px rgb(99 102 241 / 10%), 0 8px 28px rgb(15 23 42 / 6%);
}

.afp-browser-start-icon {
  flex: none;
  color: var(--el-text-color-placeholder);
}

.afp-browser-start-form input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 13.5px;
}

.afp-browser-start-form input::placeholder {
  color: var(--el-text-color-placeholder);
}

.afp-browser-start-go {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 11px;
  background: var(--el-color-primary);
  color: #fff;
  cursor: pointer;
}

.afp-browser-start-go:hover:not(:disabled) {
  filter: brightness(1.06);
}

.afp-browser-start-go:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.afp-browser-empty-desc {
  max-width: 340px;
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.afp-frame,
.afp-image,
.afp-video {
  width: 100%;
  height: 100%;
  min-height: 0;
  flex: 1;
  border: none;
  background: var(--el-bg-color);
}

.afp-frame.dark {
  background: #1f2937;
}

.afp-image,
.afp-video {
  object-fit: contain;
}

.afp-text {
  min-height: 0;
  flex: 1;
  margin: 0;
  padding: 12px;
  overflow: auto;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font: 12px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: pre-wrap;
  word-break: break-word;
}

.afp-table-wrap {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 8px;
}

.afp-table {
  width: 100%;
  border-collapse: collapse;
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.afp-table th,
.afp-table td {
  border: 1px solid var(--el-border-color-lighter);
  padding: 5px 7px;
  text-align: left;
  white-space: nowrap;
}

.afp-table th {
  position: sticky;
  top: 0;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.afp-editor {
  width: 100%;
  min-height: 0;
  flex: 1;
  border: none;
  outline: none;
  padding: 12px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font: 12px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  resize: none;
  box-sizing: border-box;
}

.afp-editor-foot {
  display: flex;
  height: 42px;
  min-height: 42px;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}

.afp-save {
  height: 26px;
  padding: 0 12px;
  border: none;
  border-radius: 6px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 11px;
  cursor: pointer;
}

.afp-save:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.afp-versions-state {
  padding: 32px 0;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.afp-versions-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.afp-versions-current {
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 600;
}

.afp-version-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.afp-version-no {
  flex: none;
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
}

.afp-version-meta {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.afp-version-ops {
  display: flex;
  flex: none;
  gap: 4px;
}

.afp-version-ops button {
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 11px;
  cursor: pointer;
}

.afp-version-ops button:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

.spinning {
  animation: afp-spin 1s linear infinite;
}

@keyframes afp-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1023px) {
  .afp-panel {
    position: absolute;
    z-index: 20;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(380px, 86vw);
    max-width: none;
    box-shadow: -8px 0 24px rgb(0 0 0 / 8%);
  }

  .afp-panel.fullscreen {
    inset: 0;
    width: 100% !important;
    z-index: 50;
  }
}
</style>
