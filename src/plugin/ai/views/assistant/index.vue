<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { ElInput, ElMessage, ElOption, ElPagination, ElSelect } from 'element-plus';
import {
  ArrowUp,
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  FolderGit2,
  FolderOpen,
  Fullscreen,
  Grid2x2,
  LayoutGrid,
  List,
  ListChecks,
  Loader2,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PenLine,
  PenTool,
  Plus,
  Search,
  Settings,
  Share2,
  Shrink,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-vue-next';

import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { $t } from '#/locales';

import { AiAssistantService, type AiAssistantTool, type AiProject } from '../../api/assistant';
import AiChatMessages from '../../components/ai-chat-messages.vue';
import AiProjectTree, { type AiProjectFile } from '../../components/ai-project-tree.vue';
import AssistantFilePanel from '../../components/assistant-file-panel.vue';
import AssistantFilesModule from '../../components/assistant-files-module.vue';
import AssistantSettingsModule from '../../components/assistant-settings-module.vue';
import AssistantTasksModule from '../../components/assistant-tasks-module.vue';
import { useAiChat } from '../../composables/useAiChat';

defineOptions({ name: 'AiAssistant' });

const route = useRoute();

const {
  agentId,
  agents,
  applySuggestion,
  attachments,
  bootstrap,
  commands,
  connected,
  conversations,
  currentId,
  decide,
  domain,
  input,
  lastArtifact,
  messages,
  modelId,
  models,
  newConv,
  openConv,
  projectId,
  removeAttachment,
  removeConv,
  renameConv,
  restoreLastConversation,
  send,
  sending,
  stop,
  suggestions,
  togglePinConv,
  tools,
  uploadFiles,
  uploading,
  useCommand,
} = useAiChat();

/** 侧栏三态（照搬前台工作台）：expanded 完整 / collapsed 图标栏 / hidden 悬浮胶囊 */
type SidebarMode = 'collapsed' | 'expanded' | 'hidden';
type SidebarBaseMode = 'collapsed' | 'hidden';
const SIDEBAR_RUNTIME_KEY = 'ai-admin-assistant-sidebar';
const SIDEBAR_BASE_KEY = 'ai-admin-assistant-sidebar-base';

function loadSidebarMode(): SidebarMode {
  try {
    const raw = localStorage.getItem(SIDEBAR_RUNTIME_KEY);
    if (raw === 'expanded' || raw === 'collapsed' || raw === 'hidden') return raw;
  } catch {
    // ignore
  }
  return 'hidden';
}

function loadSidebarBase(): SidebarBaseMode {
  try {
    const raw = localStorage.getItem(SIDEBAR_BASE_KEY);
    if (raw === 'collapsed' || raw === 'hidden') return raw;
  } catch {
    // ignore
  }
  return 'hidden';
}

const sidebarMode = ref<SidebarMode>(loadSidebarMode());
const sidebarBase = ref<SidebarBaseMode>(loadSidebarBase());
// expanded 不写持久层，收起时回到展开前的基态：从悬浮展开回悬浮，从图标栏展开回图标栏
const sidebarCollapseTarget = computed<SidebarBaseMode>(() => sidebarBase.value);

function setSidebarMode(mode: SidebarMode) {
  sidebarMode.value = mode;
  try {
    localStorage.setItem(SIDEBAR_RUNTIME_KEY, mode);
  } catch {
    // ignore
  }
  if (mode !== 'expanded') {
    sidebarBase.value = mode;
    try {
      localStorage.setItem(SIDEBAR_BASE_KEY, mode);
    } catch {
      // ignore
    }
  }
}

const activeModule = ref<'chat' | 'files' | 'settings' | 'tasks'>('chat');
const panelVisible = ref(false);
const panelRef = ref<InstanceType<typeof AssistantFilePanel> | null>(null);
const panelFullscreen = ref(false);
const previewFileName = ref('');
const pageFullscreen = ref(false);
let prevBodyOverflow = '';

function setPageFullscreen(next: boolean) {
  if (pageFullscreen.value === next) return;
  pageFullscreen.value = next;
  if (typeof document !== 'undefined') {
    if (next) {
      prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = prevBodyOverflow;
    }
  }
  projectPickerOpen.value = false;
  moreSkillsOpen.value = false;
  fsModeMenuOpen.value = false;
  window.dispatchEvent(new Event('resize'));
}

function togglePageFullscreen() {
  setPageFullscreen(!pageFullscreen.value);
}

/** 全屏预览悬浮助手三态：bar 输入框 / bubble 悬浮标 / window 可拖拽窗口 */
type FsAssistantMode = 'bar' | 'bubble' | 'window';
const FS_MODE_KEY = 'ai-admin-fs-assistant-mode';
const FS_POS_KEY = 'ai-admin-fs-assistant-pos';
const fsModeOptions: Array<{ label: string; mode: FsAssistantMode }> = [
  { label: $t('ai.agent.mode_composer'), mode: 'bar' },
  { label: $t('ai.agent.mode_floating'), mode: 'bubble' },
  { label: $t('ai.agent.mode_window'), mode: 'window' },
];
function readFsAssistantMode(): FsAssistantMode {
  try {
    const v = localStorage.getItem(FS_MODE_KEY);
    if (v === 'bar' || v === 'bubble' || v === 'window') return v;
  } catch {
    // ignore
  }
  return 'bar';
}
const fsAssistantMode = ref<FsAssistantMode>(readFsAssistantMode());
const fsAssistantRef = ref<HTMLElement | null>(null);
const fsModeMenuOpen = ref(false);
const fsModeAnchor = ref<HTMLElement | null>(null);
const fsWindowPos = ref<null | { left: number; top: number }>(null);
const fsDragging = ref(false);

function fsWindowSize() {
  const host = fsAssistantRef.value;
  const w = host?.offsetWidth || window.innerWidth;
  const h = host?.offsetHeight || window.innerHeight;
  return {
    width: Math.min(460, Math.max(280, w - 32)),
    height: Math.min(560, Math.max(280, window.innerHeight * 0.7), Math.max(280, h - 32)),
    hostW: w,
    hostH: h,
  };
}
function clampFsPos(left: number, top: number) {
  const { width, height, hostW, hostH } = fsWindowSize();
  return {
    left: Math.max(8, Math.min(left, Math.max(8, hostW - width - 8))),
    top: Math.max(8, Math.min(top, Math.max(8, hostH - height - 8))),
  };
}
function defaultFsPos() {
  const { width, height, hostW, hostH } = fsWindowSize();
  return clampFsPos(hostW - width - 24, hostH - height - 24);
}
function setFsAssistantMode(mode: FsAssistantMode) {
  fsAssistantMode.value = mode;
  fsModeMenuOpen.value = false;
  if (mode === 'window' && !fsWindowPos.value) {
    try {
      const saved = JSON.parse(localStorage.getItem(FS_POS_KEY) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        fsWindowPos.value = clampFsPos(saved.left, saved.top);
      }
    } catch {
      // ignore
    }
    if (!fsWindowPos.value) fsWindowPos.value = defaultFsPos();
  }
}
watch(fsAssistantMode, (mode) => {
  try {
    localStorage.setItem(FS_MODE_KEY, mode);
  } catch {
    // ignore
  }
});
const fsModeMenuStyle = computed((): Record<string, string> => {
  const anchor = fsModeAnchor.value;
  if (!anchor || typeof window === 'undefined') return {};
  const r = anchor.getBoundingClientRect();
  const width = 168;
  const down = window.innerHeight - r.bottom - 16 >= 120 || window.innerHeight - r.bottom >= r.top;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
  return down
    ? { top: `${r.bottom + 8}px`, left: `${left}px` }
    : { top: `${Math.max(8, r.top - 8)}px`, left: `${left}px`, transform: 'translateY(-100%)' };
});
function toggleFsModeMenu(event: MouseEvent) {
  fsModeAnchor.value = event.currentTarget as HTMLElement;
  fsModeMenuOpen.value = !fsModeMenuOpen.value;
}
function onFsWindowDragStart(event: PointerEvent) {
  if ((event.target as HTMLElement).closest('button')) return;
  if (!fsWindowPos.value) fsWindowPos.value = defaultFsPos();
  event.preventDefault();
  fsDragging.value = true;
  const startX = event.clientX;
  const startY = event.clientY;
  const startPos = { ...fsWindowPos.value };
  const onMove = (e: PointerEvent) => {
    fsWindowPos.value = clampFsPos(
      startPos.left + e.clientX - startX,
      startPos.top + e.clientY - startY,
    );
  };
  const onUp = () => {
    fsDragging.value = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    try {
      if (fsWindowPos.value) localStorage.setItem(FS_POS_KEY, JSON.stringify(fsWindowPos.value));
    } catch {
      // ignore
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}
const PANEL_WIDTH_KEY = 'ai-admin-assistant-panel-width';
const panelWidth = ref(480);
let resizingPanel = false;
const searchOpen = ref(false);
const historyTab = ref<'project' | 'recent'>('recent');
const projects = ref<AiProject[]>([]);
const projectMode = ref(false);
const projectFiles = ref<AiProjectFile[]>([]);
const projectFilesLoading = ref(false);
const panelRefreshKey = ref(0);
const pmCategory = ref('all');
const pmKeyword = ref('');
const pmSort = ref<'name' | 'recent'>('recent');
const pmViewMode = ref<'grid' | 'list'>('grid');
const pmPage = ref(1);
const PM_PAGE_SIZE = 24;
const nameDialogValue = ref('');
const nameDialogDescription = ref('');
const nameDialogCategory = ref('project');
const nameDialogMode = ref<'create-project' | 'rename-project'>('create-project');
const nameDialogTargetId = ref('');

const [ProjectManagerDialog, projectManagerDialogApi] = useDialog({
  closeOnClickModal: false,
  customClass: 'lk-pm-dialog',
  fullscreenButton: false,
  showCancelButton: false,
  showConfirmButton: false,
  title: '',
  width: 'min(1080px, 92vw)',
});
const [NameDialog, nameDialogApi] = useDialog({
  closeOnClickModal: false,
  showCancelButton: false,
  showConfirmButton: false,
  title: $t('ai.common.name'),
  width: 440,
});
const keyword = ref('');
const inputRef = ref<any>(null);
const projectPickerOpen = ref(false);
const moreSkillsOpen = ref(false);
const toolsOpen = ref(false);
const toolKeyword = ref('');
const composerZoneRef = ref<HTMLElement | null>(null);
const skillsAnchorRef = ref<HTMLElement | null>(null);
const projectAnchorRef = ref<HTMLElement | null>(null);
const toolsAnchorRef = ref<HTMLElement | null>(null);
const skillsPopoverStyle = ref<Record<string, string>>({});
const projectPopoverStyle = ref<Record<string, string>>({});
const toolsPopoverStyle = ref<Record<string, string>>({});

/** 浮层贴紧触发按钮：按预估高度优先向下，空间不足向上贴底，避免悬空脱离按钮 */
function popoverStyleFor(anchor: HTMLElement | null, preferredHeight = 320, width = 280, maxPopupHeight = 320): Record<string, string> {
  if (!anchor || typeof window === 'undefined') return {};
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 16;
  const above = r.top - 16;
  const down = below >= Math.min(preferredHeight, 180) || below >= above;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 12));
  if (down) {
    return {
      top: `${r.bottom + 8}px`,
      left: `${left}px`,
      maxHeight: `${Math.max(120, Math.min(maxPopupHeight, below))}px`,
    };
  }
  return {
    top: `${Math.max(8, r.top - 8)}px`,
    left: `${left}px`,
    maxHeight: `${Math.max(120, Math.min(maxPopupHeight, above))}px`,
    transform: 'translateY(-100%)',
  };
}

function maxPanelWidth() {
  if (typeof window === 'undefined') return 760;
  // 后台左侧还有系统菜单，给内容列保留更大的最小宽度
  return Math.min(920, Math.max(360, window.innerWidth - 420));
}

function clampPanelWidth(width: number) {
  const min = 360;
  const max = Math.max(min, maxPanelWidth());
  return Math.min(max, Math.max(min, Math.round(width)));
}

function loadPanelWidth() {
  try {
    panelWidth.value = clampPanelWidth(Number(localStorage.getItem(PANEL_WIDTH_KEY)) || 480);
  } catch {
    panelWidth.value = 480;
  }
}

const panelStyle = computed(() => (
  panelFullscreen.value ? undefined : { width: `${panelWidth.value}px` }
));

function resetPanelWidth() {
  panelWidth.value = clampPanelWidth(480);
  try {
    localStorage.setItem(PANEL_WIDTH_KEY, String(panelWidth.value));
  } catch {
    // ignore
  }
}

function onResizeMove(event: MouseEvent) {
  if (!resizingPanel || typeof window === 'undefined') return;
  panelWidth.value = clampPanelWidth(window.innerWidth - event.clientX);
}

function onResizeEnd() {
  if (!resizingPanel) return;
  resizingPanel = false;
  if (typeof document !== 'undefined') {
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('mousemove', onResizeMove);
    window.removeEventListener('mouseup', onResizeEnd);
  }
  try {
    localStorage.setItem(PANEL_WIDTH_KEY, String(panelWidth.value));
  } catch {
    // ignore
  }
}

function onResizeStart(event: MouseEvent) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (panelFullscreen.value) return;
  resizingPanel = true;
  event.preventDefault();
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  window.addEventListener('mousemove', onResizeMove);
  window.addEventListener('mouseup', onResizeEnd);
}

function onWindowResize() {
  panelWidth.value = clampPanelWidth(panelWidth.value);
  if (fsWindowPos.value) {
    fsWindowPos.value = clampFsPos(fsWindowPos.value.left, fsWindowPos.value.top);
  }
}

function closePanel() {
  panelVisible.value = false;
  panelFullscreen.value = false;
  fsModeMenuOpen.value = false;
}

function onToggleFullscreen() {
  panelFullscreen.value = !panelFullscreen.value;
  if (!panelFullscreen.value) fsModeMenuOpen.value = false;
}

function togglePanel() {
  if (panelVisible.value) {
    closePanel();
    return;
  }
  panelVisible.value = true;
  // 照搬前台 reopenPreview：标签全部关闭后再次展开，显示空白浏览器页（中间搜索框）
  void nextTick(() => panelRef.value?.ensureBlankTab?.());
}

function onSidebarKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'b') {
    event.preventDefault();
    togglePanel();
    return;
  }
  if (event.key === 'Escape') {
    if (pageFullscreen.value) {
      setPageFullscreen(false);
      return;
    }
    if (panelFullscreen.value) {
      panelFullscreen.value = false;
      fsModeMenuOpen.value = false;
      return;
    }
    if (panelVisible.value) {
      closePanel();
      return;
    }
  }
  if (event.key === '/' && !(event.target as HTMLElement)?.closest?.('input, textarea')) {
    event.preventDefault();
    openSidebarAndSearch();
  }
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target as Node | null;
  if (!target) return;
  if ((projectPickerOpen.value || moreSkillsOpen.value || toolsOpen.value) && composerZoneRef.value && !composerZoneRef.value.contains(target)) {
    projectPickerOpen.value = false;
    moreSkillsOpen.value = false;
    toolsOpen.value = false;
    toolKeyword.value = '';
  }
  if (fsModeMenuOpen.value && !(target as HTMLElement).closest?.('.lk-fs-mode-menu, .lk-fs-mode-trigger')) {
    fsModeMenuOpen.value = false;
  }
}

async function applyRoutePreview() {
  const preview = String(route.query.preview || '');
  if (!preview) return;
  const conv = String(route.query.conversation || '');
  if (conv) {
    try {
      sessionStorage.setItem('ai-admin-assistant-conversation', conv);
    } catch {
      // ignore
    }
    await openConv(conv);
  }
  onPreviewArtifact({ name: preview });
}

onMounted(() => {
  loadPanelWidth();
  void loadProjects();
  if (route.query.preview) {
    void applyRoutePreview();
  } else {
    void restoreLastConversation();
  }
  // 首屏搜索快捷键：展开侧栏并聚焦搜索框（照搬前台 openSidebarAndSearch）
  window.addEventListener('keydown', onSidebarKeydown);
  window.addEventListener('resize', onWindowResize);
  document.addEventListener('click', onDocumentClick);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onSidebarKeydown);
  window.removeEventListener('resize', onWindowResize);
  document.removeEventListener('click', onDocumentClick);
  if (resizingPanel) onResizeEnd();
  if (pageFullscreen.value && typeof document !== 'undefined') {
    document.body.style.overflow = prevBodyOverflow;
  }
});

const toolList = computed<AiAssistantTool[]>(() => tools.value || []);

function onMoreSkillsClick() {
  moreSkillsOpen.value = !moreSkillsOpen.value;
  projectPickerOpen.value = false;
  toolsOpen.value = false;
  if (moreSkillsOpen.value) skillsPopoverStyle.value = popoverStyleFor(skillsAnchorRef.value, 320, 320, 480);
}

const toolGroups = computed(() => {
  const kw = toolKeyword.value.trim().toLowerCase();
  const match = (t: AiAssistantTool) =>
    !kw ||
    [t.name, t.code, t.description, t.plugin || ''].some((v) =>
      String(v || '').toLowerCase().includes(kw),
    );
  const groups = [
    { key: 'mcp', label: $t('ai.tool.mcp_section'), items: [] as AiAssistantTool[] },
    { key: 'plugin', label: $t('ai.tool.plugin_tools'), items: [] as AiAssistantTool[] },
    { key: 'builtin', label: $t('ai.tool.builtin'), items: [] as AiAssistantTool[] },
  ];
  for (const t of toolList.value) {
    if (!match(t)) continue;
    const group = groups.find((g) => g.key === t.source) || groups[2]!;
    group.items.push(t);
  }
  return groups.filter((g) => g.items.length > 0);
});

function onToolsClick() {
  toolsOpen.value = !toolsOpen.value;
  moreSkillsOpen.value = false;
  projectPickerOpen.value = false;
  if (toolsOpen.value) {
    toolKeyword.value = '';
    toolsPopoverStyle.value = popoverStyleFor(toolsAnchorRef.value, 360, 340, 460);
  }
}

function onToolSelect(t: AiAssistantTool) {
  input.value = $t('ai.assistant.use_tool', { name: t.name, code: t.code });
  toolsOpen.value = false;
  requestAnimationFrame(() => inputRef.value?.focus?.());
}

function onSkillSelect(item: { label: string; prompt: string }) {
  applySuggestion(item);
  moreSkillsOpen.value = false;
  inputRef.value?.focus?.();
}

function onCommandSelect(cmd: { code: string }) {
  onCommandClick(cmd);
  moreSkillsOpen.value = false;
  inputRef.value?.focus?.();
}

function onAgentSelect(id: string) {
  onAgentClick(id);
  moreSkillsOpen.value = false;
  inputRef.value?.focus?.();
}

/** 底部免责提示来自后端 bootstrap，不写死 */
const disclaimer = computed(() => String(bootstrap.value?.disclaimer || $t('ai.agent.ai_disclaimer')));

const selectedProject = computed(() =>
  projects.value.find((p) => String(p.id) === String(projectId.value)) || null,
);

function selectProject(id: string) {
  activeModule.value = 'chat';
  projectId.value = id;
  projectPickerOpen.value = false;
  moreSkillsOpen.value = false;
  projectMode.value = !!id;
  if (id) {
    domain.value = 'project';
    panelVisible.value = true;
    previewFileName.value = '';
    void loadProjectFiles();
  } else {
    previewFileName.value = '';
  }
}

async function loadProjectFiles() {
  const pid = projectId.value;
  if (!pid) {
    projectFiles.value = [];
    return;
  }
  projectFilesLoading.value = true;
  try {
    const res: any = await AiAssistantService.files({ project_id: pid, limit: 100, page: 1 });
    projectFiles.value = Array.isArray(res?.items) ? res.items : [];
  } catch {
    projectFiles.value = [];
  } finally {
    projectFilesLoading.value = false;
  }
}

function onProjectFileOpen(file: AiProjectFile) {
  previewFileName.value = file.name;
  panelRefreshKey.value += 1;
  panelVisible.value = true;
  panelFullscreen.value = false;
}

function downloadProjectZip() {
  const pid = String(projectId.value || '');
  if (pid) window.open(AiAssistantService.projectDownloadUrl(pid), '_blank');
}

function downloadProjectFile(file: AiProjectFile) {
  window.open(AiAssistantService.fileDownloadUrl(file.id), '_blank');
}

function onRunProject() {
  panelVisible.value = true;
  panelFullscreen.value = false;
  void nextTick(() => void panelRef.value?.runProject());
}

function onNewConv() {
  activeModule.value = 'chat';
  projectMode.value = false;
  newConv();
}

function onOpenConv(id: string) {
  activeModule.value = 'chat';
  projectMode.value = false;
  void openConv(id);
}

function openFilesModule() {
  activeModule.value = 'files';
  projectMode.value = false;
}

function openTasksModule() {
  activeModule.value = 'tasks';
  projectMode.value = false;
  panelVisible.value = false;
  panelFullscreen.value = false;
}

function openSettingsModule() {
  activeModule.value = 'settings';
  projectMode.value = false;
  panelVisible.value = false;
  panelFullscreen.value = false;
}

function onTaskOpenConv(id: string) {
  activeModule.value = 'chat';
  projectMode.value = false;
  void openConv(id);
}

watch(projectId, (id) => {
  if (!id) {
    projectMode.value = false;
    projectFiles.value = [];
  }
});

watch(sending, (now, prev) => {
  if (prev && !now && projectMode.value) {
    void loadProjectFiles();
    panelRefreshKey.value += 1;
  }
});

function toggleProjectPicker() {
  projectPickerOpen.value = !projectPickerOpen.value;
  moreSkillsOpen.value = false;
  toolsOpen.value = false;
  if (projectPickerOpen.value) {
    projectPopoverStyle.value = popoverStyleFor(projectAnchorRef.value, 60 + (projects.value.length + 1) * 36);
  }
}


const filteredConversations = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return conversations.value;
  return conversations.value.filter((item) =>
    String(item.title || '')
      .toLowerCase()
      .includes(kw),
  );
});

/** 打开产物预览：定位到对应产物并展开右侧面板 */
function onPreviewArtifact(artifact: any) {
  const name = String(artifact?.name || '');
  if (!name) return;
  previewFileName.value = name;
  panelRefreshKey.value += 1;
  panelFullscreen.value = false;
  panelVisible.value = true;
}

// 新一轮对话产生新产物时自动展开右侧面板并预览
watch(lastArtifact, (artifact) => {
  if (artifact?.name) onPreviewArtifact(artifact);
});

function openSidebarAndSearch() {
  setSidebarMode('expanded');
  historyTab.value = 'recent';
  searchOpen.value = true;
  const focusInput = (attempt = 0) => {
    const input = document.querySelector<HTMLInputElement>('.lk-history-search input');
    if (input) {
      input.focus();
      return;
    }
    if (attempt < 10) {
      setTimeout(() => focusInput(attempt + 1), 30);
    }
  };
  setTimeout(() => focusInput(), 0);
}

function formatConvTime(value?: number) {
  const num = Number(value || 0);
  if (!num) return '';
  const date = new Date(num > 1e12 ? num : num * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate();
  if (sameDay) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function onAgentClick(id: string) {
  agentId.value = agentId.value === id ? '0' : id;
  inputRef.value?.focus?.();
}


function onEnter() {
  if (sending.value || uploading.value) return;
  void send();
}

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const files = target.files;
  if (files && files.length > 0) {
    void uploadFiles(files);
  }
  target.value = '';
}

function onCommandClick(cmd: { code: string }) {
  useCommand(cmd);
  inputRef.value?.focus?.();
}

function formatSize(size?: number) {
  const value = Number(size || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

/** 仅当前管理员自己创建的项目；空间归属由后端自动写入默认空间，前端不暴露 */
async function loadProjects() {
  try {
    const res: any = await AiAssistantService.projects();
    projects.value = Array.isArray(res?.items) ? res.items : [];
  } catch {
    projects.value = [];
  }
}

function openProjectManager() {
  projectManagerDialogApi.open();
  void loadProjects();
}

const PM_CATEGORIES = [
  { icon: LayoutGrid, key: 'all', label: $t('ai.common.all') },
  { icon: FolderGit2, key: 'project', label: $t('ai.common.project') },
  { icon: FolderOpen, key: 'workspace', label: $t('ai.common.workspace') },
  { icon: Share2, key: 'shared', label: $t('ai.common.shared') },
  { icon: Code2, key: 'app', label: $t('ai.common.app') },
  { icon: Bot, key: 'agent', label: $t('ai.common.agent') },
  { icon: Sparkles, key: 'skill', label: $t('ai.common.skill') },
  { icon: Mic, key: 'recording', label: $t('ai.common.record') },
  { icon: Palette, key: 'canvas', label: $t('ai.common.canvas') },
  { icon: PenTool, key: 'research', label: $t('ai.common.research') },
];

function categoryLabel(key: string): string {
  return PM_CATEGORIES.find((c) => c.key === key)?.label || key;
}

function countOf(key: string): number {
  if (key === 'all') return projects.value.length;
  return projects.value.filter((p) => String(p.category || 'project') === key).length;
}

/** 空分类隐藏（保留 all / project 始终可达），照搬前台 */
const visiblePmCategories = computed(() =>
  PM_CATEGORIES.filter((c) => c.key === 'all' || c.key === 'project' || countOf(c.key) > 0),
);

const filteredManagerProjects = computed(() => {
  const kw = pmKeyword.value.trim().toLowerCase();
  return projects.value
    .filter((p) => pmCategory.value === 'all' || String(p.category || 'project') === pmCategory.value)
    .filter((p) => !kw || String(p.name || '').toLowerCase().includes(kw)
      || String(p.description || '').toLowerCase().includes(kw))
    .toSorted((a, b) => pmSort.value === 'name'
      ? String(a.name || '').localeCompare(String(b.name || ''))
      : Number(b.last_active_at || b.created_at || 0) - Number(a.last_active_at || a.created_at || 0));
});

const pagedManagerProjects = computed(() =>
  filteredManagerProjects.value.slice((pmPage.value - 1) * PM_PAGE_SIZE, pmPage.value * PM_PAGE_SIZE),
);

watch([pmKeyword, pmCategory, pmSort], () => { pmPage.value = 1; });

function formatRelativeTime(value?: number) {
  const num = Number(value || 0);
  if (!num) return '';
  const sec = num > 1e12
    ? Math.floor((Date.now() - num) / 1000)
    : Math.floor(Date.now() / 1000 - num);
  if (sec < 60) return $t('ai.common.just_now');
  if (sec < 3600) return $t('ai.assistant.minutes_ago', { n: Math.floor(sec / 60) });
  if (sec < 86_400) return $t('ai.assistant.hours_ago', { n: Math.floor(sec / 3600) });
  if (sec < 2_592_000) return $t('ai.assistant.days_ago', { n: Math.floor(sec / 86_400) });
  return formatConvTime(num);
}

function openNameDialog(mode: 'create-project' | 'rename-project', target?: Partial<AiProject>) {
  nameDialogMode.value = mode;
  nameDialogTargetId.value = String(target?.id || '');
  nameDialogValue.value = String(target?.name || '');
  nameDialogDescription.value = String(target?.description || '');
  nameDialogCategory.value = mode === 'create-project'
    ? (pmCategory.value === 'all' ? 'project' : pmCategory.value)
    : String(target?.category || 'project');
  nameDialogApi.setState({ title: mode === 'create-project' ? $t('ai.workspace.new_project') : $t('ai.workspace.rename_project') });
  nameDialogApi.open();
}

async function submitNameDialog() {
  const name = nameDialogValue.value.trim();
  if (!name) {
    ElMessage.warning($t('ai.workspace.name_placeholder'));
    return;
  }
  try {
    const data = {
      category: nameDialogCategory.value,
      description: nameDialogDescription.value,
      name,
    };
    await (nameDialogMode.value === 'create-project'
      ? AiAssistantService.projectCreate(data)
      : AiAssistantService.projectUpdate({ ...data, id: nameDialogTargetId.value }));
    nameDialogApi.close();
    await loadProjects();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.common.save_failed'));
  }
}

async function removeProject(project: AiProject) {
  try {
    await AiAssistantService.projectDelete(String(project.id));
    if (projectId.value === String(project.id)) projectId.value = '';
    await loadProjects();
  } catch (error: any) {
    ElMessage.error(error?.message || $t('ai.workspace.delete_failed'));
  }
}

function onProjectCardClick(id: string) {
  selectProject(id);
  historyTab.value = 'project';
  projectManagerDialogApi.close();
}
</script>

<template>
  <Page auto-content-height class="lk-assistant-page" content-class="lk-assistant-content">
    <div class="lk-shell" :class="{ 'page-fullscreen': pageFullscreen }">
      <!-- 左侧栏：照搬前台工作台三态（expanded / collapsed / hidden） -->
      <aside
        v-if="sidebarMode !== 'hidden'"
        class="lk-sidebar"
        :class="{ collapsed: sidebarMode === 'collapsed' }"
      >
        <div class="lk-sidebar-head" :class="{ 'is-collapsed': sidebarMode === 'collapsed' }">
          <template v-if="sidebarMode !== 'collapsed'">
            <button
              type="button"
              class="lk-brand"
              :title="$t('ai.common.back_home')"
              @click="onNewConv"
            >
              <span class="lk-brand-mark"><Sparkles :size="17" /></span>
              <span class="lk-brand-text">
                <strong>{{ $t('ai.common.brand') }}</strong>
              </span>
            </button>
            <button
              type="button"
              class="lk-collapse-btn"
              :title="sidebarCollapseTarget === 'hidden' ? $t('ai.assistant.collapse_to_floating') : $t('ai.assistant.collapse_to_icon')"
              @click="setSidebarMode(sidebarCollapseTarget)"
            >
              <PanelLeftClose :size="16" />
            </button>
          </template>
          <button
            v-else
            type="button"
            class="lk-collapsed-logo"
            :title="$t('ai.assistant.expand_sidebar')"
            @click="setSidebarMode('expanded')"
          >
            <span class="lk-collapsed-logo-mark"><Sparkles :size="17" /></span>
            <span class="lk-collapsed-logo-expand"><PanelLeftOpen :size="17" /></span>
          </button>
        </div>

        <div class="lk-sidebar-scroll">
          <div class="lk-nav-wrap">
            <nav class="lk-nav">
              <button
                type="button"
                class="lk-nav-item"
                :class="{ active: activeModule === 'chat' && !currentId }"
                :title="sidebarMode === 'collapsed' ? $t('ai.assistant.new_conversation') : undefined"
                @click="onNewConv"
              >
                <SquarePen :size="16" />
                <span v-if="sidebarMode !== 'collapsed'">{{ $t('ai.assistant.new_conversation') }}</span>
              </button>
              <button
                type="button"
                class="lk-nav-item"
                :class="{ active: activeModule === 'files' }"
                :title="sidebarMode === 'collapsed' ? $t('ai.assistant.my_files') : undefined"
                @click="openFilesModule"
              >
                <FolderOpen :size="16" />
                <span v-if="sidebarMode !== 'collapsed'">{{ $t('ai.assistant.my_files') }}</span>
              </button>
              <button
                type="button"
                class="lk-nav-item"
                :class="{ active: activeModule === 'tasks' }"
                :title="sidebarMode === 'collapsed' ? $t('ai.assistant.task_center') : undefined"
                @click="openTasksModule"
              >
                <ListChecks :size="16" />
                <span v-if="sidebarMode !== 'collapsed'">{{ $t('ai.assistant.task_center') }}</span>
              </button>
            </nav>
          </div>

          <div v-if="sidebarMode !== 'collapsed'" class="lk-history">
            <div class="lk-history-tabs">
              <div class="lk-history-segment">
                <button
                  type="button"
                  :class="{ active: historyTab === 'recent' }"
                  @click="historyTab = 'recent'"
                >
                  {{ $t('ai.common.recent') }}
                </button>
                <button
                  type="button"
                  :class="{ active: historyTab === 'project' }"
                  @click="historyTab = 'project'"
                >
                  {{ $t('ai.common.project') }}
                </button>
              </div>
              <button
                type="button"
                class="lk-history-cal"
                :title="$t('ai.workspace.project_manager')"
                @click="openProjectManager"
              >
                <LayoutGrid :size="15" />
              </button>
            </div>

            <div class="lk-history-toolbar">
              <span>{{ historyTab === 'project' ? $t('ai.workspace.my_projects') : $t('ai.workspace.sorted_by_recent') }}</span>
              <div class="lk-history-tools">
                <button
                  v-if="historyTab === 'recent'"
                  type="button"
                  :title="$t('ai.assistant.search_conversations')"
                  :class="{ active: searchOpen }"
                  @click="searchOpen = !searchOpen"
                >
                  <Search :size="14" />
                </button>

                <button
                  type="button"
                  :title="historyTab === 'project' ? $t('ai.workspace.new_project') : $t('ai.assistant.new_conversation')"
                  @click="historyTab === 'project' ? openNameDialog('create-project') : newConv()"
                >
                  <Plus :size="14" />
                </button>
              </div>
            </div>

            <div v-if="historyTab === 'recent' && searchOpen" class="lk-history-search">
              <input
                :value="keyword"
                type="text"
                :placeholder="$t('ai.assistant.search_conv_title')"
                @input="keyword = ($event.target as HTMLInputElement).value"
              />
            </div>

            <div class="lk-history-list">
              <template v-if="historyTab === 'recent'">
                <div v-if="filteredConversations.length === 0" class="lk-history-empty">
                  {{ $t('ai.assistant.no_conversations') }}
                </div>
                <div
                  v-for="item in filteredConversations"
                  :key="item.id"
                  class="lk-conv-item"
                  :class="{ active: String(item.id) === String(currentId) }"
                  @click="onOpenConv(String(item.id))"
                >
                  <SquarePen :size="13" class="lk-conv-icon" />
                  <span class="lk-conv-title" :title="item.title">{{ item.title || $t('ai.assistant.new_chat') }}</span>
                  <time class="lk-conv-time">{{ formatConvTime(item.last_message_at || item.created_at) }}</time>
                  <span class="lk-conv-ops" @click.stop>
                    <button type="button" :title="$t('ai.assistant.pin')" @click="togglePinConv(item)">
                      <Sparkles :size="12" />
                    </button>
                    <button type="button" :title="$t('ai.common.rename')" @click="renameConv(item)">
                      <PenLine :size="12" />
                    </button>
                    <button type="button" :title="$t('ai.common.delete')" @click="removeConv(item)">
                      <Trash2 :size="12" />
                    </button>
                  </span>
                </div>
              </template>
              <template v-else>
                <div v-if="projects.length === 0" class="lk-history-empty">{{ $t('ai.workspace.no_projects') }}</div>
                <div
                  v-for="p in projects"
                  :key="p.id"
                  class="lk-conv-item lk-project-item"
                  :class="{ active: String(projectId) === String(p.id) }"
                  @click="selectProject(String(p.id))"
                >
                  <FolderOpen :size="13" class="lk-conv-icon" />
                  <span class="lk-conv-title" :title="p.name">{{ p.name }}</span>
                  <span class="lk-conv-ops" @click.stop>
                    <button type="button" :title="$t('ai.common.rename')" @click="openNameDialog('rename-project', p)">
                      <PenLine :size="12" />
                    </button>
                    <button type="button" :title="$t('ai.common.delete')" @click="removeProject(p)">
                      <Trash2 :size="12" />
                    </button>
                  </span>
                </div>
              </template>
            </div>
          </div>
        </div>
        <div class="lk-sidebar-foot" :class="{ collapsed: sidebarMode === 'collapsed' }">
          <div class="lk-user-wrap">
            <button
              type="button"
              class="lk-user lk-settings-trigger"
              :class="{ active: activeModule === 'settings' }"
              :title="sidebarMode === 'collapsed' ? $t('ai.common.settings') : undefined"
              @click="openSettingsModule"
            >
              <span class="lk-user-avatar"><Settings :size="17" /></span>
              <div v-if="sidebarMode !== 'collapsed'" class="lk-user-info">
                <strong>{{ $t('ai.common.settings') }}</strong>
                <em>{{ $t('ai.assistant.follow_framework_hint') }}</em>
              </div>
            </button>
          </div>
          <button
            type="button"
            class="lk-icon-btn lk-foot-fullscreen"
            :title="pageFullscreen ? $t('ai.assistant.exit_fullscreen') : $t('ai.assistant.fullscreen')"
            :class="{ active: pageFullscreen }"
            @click="togglePageFullscreen"
          >
            <Shrink v-if="pageFullscreen" :size="16" />
            <Fullscreen v-else :size="16" />
          </button>
        </div>
      </aside>

      <!-- 右侧 main：内容 + 面板 -->
      <main class="lk-main">
        <div class="lk-body" :style="{ '--lk-panel-offset': panelVisible && !panelFullscreen ? `${panelWidth}px` : '0px' }">
          <!-- 内容列 -->
          <div class="lk-content-col">
            <!-- 与前台工作台一致：透明窄条，只放悬浮导航与面板开关 -->
            <header class="lk-topbar">
              <div class="lk-topbar-left">
                <div v-if="sidebarMode === 'hidden'" class="lk-float-nav">
                  <button type="button" class="lk-float-brand" :title="$t('ai.common.back_home')" @click="onNewConv">
                    <span class="lk-float-brand-mark">
                      <Sparkles :size="16" />
                    </span>
                    <strong>{{ $t('ai.common.brand') }}</strong>
                  </button>
                  <button type="button" class="lk-float-btn" :title="$t('ai.assistant.search_conversations')" @click="openSidebarAndSearch">
                    <Search :size="16" />
                  </button>
                  <button type="button" class="lk-float-btn" :title="$t('ai.assistant.new_conversation')" @click="onNewConv">
                    <SquarePen :size="16" />
                  </button>
                  <button
                    type="button"
                    class="lk-float-btn"
                    :title="$t('ai.common.settings')"
                    :class="{ active: activeModule === 'settings' }"
                    @click="openSettingsModule"
                  >
                    <Settings :size="16" />
                  </button>
                  <button
                    type="button"
                    class="lk-float-btn"
                    :title="pageFullscreen ? $t('ai.assistant.exit_fullscreen') : $t('ai.assistant.fullscreen')"
                    :class="{ active: pageFullscreen }"
                    @click="togglePageFullscreen"
                  >
                    <Shrink v-if="pageFullscreen" :size="16" />
                    <Fullscreen v-else :size="16" />
                  </button>
                  <button type="button" class="lk-float-btn" :title="$t('ai.assistant.expand_sidebar')" @click="setSidebarMode('expanded')">
                    <PanelLeftOpen :size="16" />
                  </button>
                </div>
              </div>
              <div class="lk-topbar-right">
                <button
                  type="button"
                  class="lk-icon-btn"
                  :title="panelVisible ? $t('ai.assistant.collapse_panel') : $t('ai.assistant.expand_panel')"
                  :class="{ active: panelVisible }"
                  @click="togglePanel"
                >
                  <PanelRight :size="16" />
                </button>
              </div>
            </header>

            <div v-if="activeModule === 'chat'" class="lk-stage" :class="{ 'is-empty': messages.length === 0, 'is-project': projectMode }">
              <AiProjectTree
                v-if="projectMode"
                class="lk-stage-tree"
                :files="projectFiles"
                :loading="projectFilesLoading"
                :project="selectedProject"
                :active-name="previewFileName"
                @open="onProjectFileOpen"
                @download="downloadProjectFile"
                @download-project="downloadProjectZip"
                @refresh="loadProjectFiles"
                @run-project="onRunProject"
              />
              <div class="lk-stage-main">
              <div v-if="projectMode && messages.length === 0" class="lk-project-home">
                <h1 class="lk-hero-title">{{ selectedProject?.name || $t('ai.assistant.project_workspace') }}</h1>
                <p>{{ $t('ai.assistant.project_empty_hint') }}</p>
              </div>
              <div v-else-if="messages.length === 0" class="lk-home-view">
                <h1 class="lk-hero-title">{{ $t('ai.assistant.hero_title') }}</h1>
              </div>
              <div v-else class="lk-chat-wrap">
                <AiChatMessages :messages="messages" @decide="decide" @preview="onPreviewArtifact" />
              </div>

              <div
                ref="composerZoneRef"
                class="lk-composer-zone"
                :class="{ empty: messages.length === 0 }"
              >
                <div class="lk-composer-card">
                  <div v-if="attachments.length > 0" class="lk-attach-list">
                    <div
                      v-for="att in attachments"
                      :key="att.id"
                      class="lk-attach-chip"
                    >
                      <Loader2
                        v-if="att.uploading"
                        :size="13"
                        class="lk-spin"
                      />
                      <FileText v-else :size="13" />
                      <span class="lk-attach-name">{{ att.name }}</span>
                      <span class="lk-attach-size">{{ formatSize(att.size) }}</span>
                      <button
                        type="button"
                        class="lk-attach-remove"
                        :title="$t('ai.common.remove_attachment')"
                        @click="removeAttachment(att.id)"
                      >
                        <X :size="12" />
                      </button>
                    </div>
                  </div>

                  <ElInput
                    ref="inputRef"
                    v-model="input"
                    type="textarea"
                    :rows="3"
                    resize="none"
                    class="lk-textarea"
                    :placeholder="$t('ai.assistant.composer_hint')"
                    @keydown.enter.exact.prevent="onEnter"
                  />

                  <div class="lk-composer-bar">
                    <div class="lk-composer-tools">
                      <label class="lk-icon-btn" :title="$t('ai.assistant.add_attachment')">
                        <Plus :size="18" />
                        <input
                          type="file"
                          multiple
                          class="lk-file-input"
                          @change="onFileChange"
                        />
                      </label>
                      <span class="lk-tool-sep"></span>
                      <div ref="skillsAnchorRef" class="lk-popover-anchor">
                        <button
                          type="button"
                          class="lk-foot-btn"
                          :class="{ active: moreSkillsOpen }"
                          :title="$t('ai.assistant.skills_commands')"
                          @click="onMoreSkillsClick"
                        >
                          <Zap :size="14" />
                          <span>{{ $t('ai.assistant.quick_answer') }}</span>
                          <ChevronDown :size="12" />
                        </button>
                        <div v-if="moreSkillsOpen" :style="skillsPopoverStyle" class="lk-popover lk-skills-popover">
                          <div class="lk-popover-title">{{ $t('ai.assistant.quick_answer_title') }}</div>
                          <template v-if="suggestions.length > 0">
                            <div class="lk-popover-group-label">{{ $t('ai.assistant.recommended_skills') }}</div>
                            <button
                              v-for="s in suggestions"
                              :key="s.key"
                              type="button"
                              class="lk-popover-row"
                              @click="onSkillSelect(s)"
                            >
                              {{ s.label }}
                            </button>
                          </template>
                          <template v-if="commands.length > 0">
                            <div class="lk-popover-group-label">{{ $t('ai.assistant.quick_commands_hint') }}</div>
                            <button
                              v-for="c in commands"
                              :key="c.code"
                              type="button"
                              class="lk-popover-row lk-command-row"
                              :title="c.description || c.name"
                              @click="onCommandSelect(c)"
                            >
                              <code class="lk-command-alias">/{{ String(c.code).split('.').pop() }}</code>
                              <span class="lk-command-name">{{ c.name }}</span>
                              <small v-if="c.description" class="lk-command-desc">{{ c.description }}</small>
                            </button>
                          </template>
                          <template v-if="agents.length > 0">
                            <div class="lk-popover-group-label">{{ $t('ai.common.expert') }}</div>
                            <button
                              v-for="a in agents"
                              :key="a.id"
                              type="button"
                              class="lk-popover-row"
                              :class="{ active: String(agentId) === String(a.id) }"
                              @click="onAgentSelect(String(a.id))"
                            >
                              {{ a.name }}
                            </button>
                          </template>
                        </div>
                      </div>
                      <div ref="projectAnchorRef" class="lk-popover-anchor">
                        <button
                          type="button"
                          class="lk-foot-btn"
                          :class="{ active: !!selectedProject || projectPickerOpen }"
                          @click="toggleProjectPicker"
                        >
                          <FolderOpen :size="14" />
                          <span>{{ selectedProject?.name || $t('ai.assistant.select_project') }}</span>
                          <ChevronDown :size="12" />
                        </button>
                        <div v-if="projectPickerOpen" :style="projectPopoverStyle" class="lk-popover lk-project-picker">
                          <div class="lk-popover-title">{{ $t('ai.assistant.select_project') }}</div>
                          <button
                            type="button"
                            class="lk-popover-row"
                            :class="{ active: !projectId }"
                            @click="selectProject('')"
                          >
                            {{ $t('ai.assistant.no_project_bind') }}
                          </button>
                          <button
                            v-for="p in projects"
                            :key="p.id"
                            type="button"
                            class="lk-popover-row"
                            :class="{ active: String(projectId) === String(p.id) }"
                            @click="selectProject(String(p.id))"
                          >
                            <FolderOpen :size="13" />
                            <span>{{ p.name }}</span>
                          </button>
                          <div v-if="projects.length === 0" class="lk-popover-empty">{{ $t('ai.assistant.no_projects_create') }}</div>
                        </div>
                      </div>
                      <div ref="toolsAnchorRef" class="lk-popover-anchor">
                        <button
                          type="button"
                          class="lk-foot-btn"
                          :class="{ active: toolsOpen }"
                          :title="$t('ai.assistant.view_tools')"
                          @click="onToolsClick"
                        >
                          <Wrench :size="14" />
                          <span>{{ $t('ai.common.tool') }}</span>
                          <span v-if="toolList.length > 0" class="lk-foot-count">{{ toolList.length }}</span>
                          <ChevronDown :size="12" />
                        </button>
                        <div v-if="toolsOpen" :style="toolsPopoverStyle" class="lk-popover lk-tools-popover">
                          <div class="lk-popover-title">
                            {{ $t('ai.assistant.integrated_tools') }}
                            <span class="lk-tools-total">{{ toolList.length }}</span>
                          </div>
                          <div class="lk-tools-search">
                            <Search :size="13" />
                            <input v-model="toolKeyword" type="text" :placeholder="$t('ai.assistant.tool_search_placeholder')" />
                          </div>
                          <template v-if="toolGroups.length > 0">
                            <template v-for="g in toolGroups" :key="g.key">
                              <div class="lk-popover-group-label">{{ g.label }}</div>
                              <button
                                v-for="t in g.items"
                                :key="t.code"
                                type="button"
                                class="lk-tool-row"
                                :title="t.description || t.name"
                                @click="onToolSelect(t)"
                              >
                                <div class="lk-tool-line">
                                  <span class="lk-tool-name">{{ t.name }}</span>
                                  <span v-if="t.plugin" class="lk-tool-badge">{{ t.plugin }}</span>
                                  <span v-if="t.requires_confirm" class="lk-tool-badge warn">{{ $t('ai.designer.need_confirm') }}</span>
                                </div>
                                <code class="lk-tool-code">{{ t.code }}</code>
                                <p v-if="t.description" class="lk-tool-desc">{{ t.description }}</p>
                              </button>
                            </template>
                          </template>
                          <div v-else class="lk-popover-empty">
                            {{ toolKeyword ? $t('ai.assistant.no_tool_match') : $t('ai.assistant.no_tools') }}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div class="lk-send-wrap">
                      <div class="lk-pill lk-model-pill">
                        <ElSelect v-model="modelId" size="small" class="lk-pill-select">
                          <ElOption value="0" :label="$t('ai.assistant.system_default')" />
                          <ElOption
                            v-for="m in models"
                            :key="m.id"
                            :label="m.name"
                            :value="String(m.id)"
                          />
                        </ElSelect>
                      </div>
                      <button
                        v-if="!sending"
                        type="button"
                        class="lk-send-btn"
                        :title="$t('ai.assistant.send_enter')"
                        :disabled="(!input.trim() && attachments.length === 0) || uploading || !connected"
                        @click="send"
                      >
                        <ArrowUp :size="18" />
                      </button>
                      <button
                        v-else
                        type="button"
                        class="lk-send-btn stop"
                        :title="$t('ai.assistant.stop_generating')"
                        @click="stop"
                      >
                        <Square :size="15" />
                      </button>
                    </div>
                  </div>
                </div>
                <div v-if="disclaimer" class="lk-disclaimer">{{ disclaimer }}</div>
              </div>
              </div>
            </div>
            <AssistantFilesModule
              v-if="activeModule === 'files'"
              @preview="onPreviewArtifact"
            />
            <AssistantTasksModule
              v-else-if="activeModule === 'tasks'"
              :agents="agents"
              @open-conv="onTaskOpenConv"
            />
            <AssistantSettingsModule
              v-else-if="activeModule === 'settings'"
              :sidebar-mode="sidebarMode"
              @back="activeModule = 'chat'"
              @set-sidebar-mode="setSidebarMode"
            />
          </div>
          <!-- 右侧面板：多功能文件预览 / 在线编辑（照搬前台拖拽调宽 + 全屏） -->
          <div
            v-if="panelVisible && !panelFullscreen"
            class="lk-resize-handle"
            :title="$t('ai.assistant.resize_hint')"
            @mousedown="onResizeStart"
            @dblclick="resetPanelWidth"
          ></div>
          <AssistantFilePanel
            ref="panelRef"
            v-show="panelVisible"
            :style="panelStyle"
            :conversation-id="activeModule === 'chat' ? currentId : ''"
            :project-id="projectMode ? String(projectId) : undefined"
            :initial-file-name="previewFileName"
            :refresh-key="panelRefreshKey"
            :fullscreen="panelFullscreen"
            @close="closePanel"
            @toggle-fullscreen="onToggleFullscreen"
          />

          <!-- 全屏预览时的悬浮助手：输入框 / 悬浮标 / 可拖拽窗口三种模式 -->
          <div
            v-if="panelFullscreen && panelVisible"
            ref="fsAssistantRef"
            class="lk-fs-assistant"
            :class="[`mode-${fsAssistantMode}`, { dragging: fsDragging }]"
          >
            <!-- 输入框模式 -->
            <div v-if="fsAssistantMode === 'bar'" class="lk-fs-bar">
              <button
                type="button"
                class="lk-fs-icon lk-fs-mode-trigger"
                :title="$t('ai.assistant.switch_mode')"
                @click="toggleFsModeMenu"
              >
                <MoreHorizontal :size="16" />
              </button>
              <button type="button" class="lk-fs-icon" :title="$t('ai.assistant.open_window')" @click="setFsAssistantMode('window')">
                <ChevronUp :size="16" />
              </button>
              <ElInput
                v-model="input"
                type="textarea"
                :rows="1"
                resize="none"
                class="lk-fs-textarea"
                :placeholder="$t('ai.assistant.ask_placeholder')"
                @keydown.enter.exact.prevent="onEnter"
              />
              <button
                v-if="!sending"
                type="button"
                class="lk-fs-send"
                :title="$t('ai.assistant.send_enter')"
                :disabled="!input.trim() || uploading || !connected"
                @click="send"
              >
                <ArrowUp :size="16" />
              </button>
              <button v-else type="button" class="lk-fs-send stop" :title="$t('ai.assistant.stop_generating')" @click="stop">
                <Square :size="14" />
              </button>
            </div>

            <!-- 悬浮标模式 -->
            <div v-else-if="fsAssistantMode === 'bubble'" class="lk-fs-bubble-wrap">
              <button
                type="button"
                class="lk-fs-bubble"
                :title="$t('ai.assistant.open_entry')"
                @click="setFsAssistantMode('window')"
              >
                <MessageCircle :size="22" />
              </button>
              <button
                type="button"
                class="lk-fs-bubble-mode lk-fs-mode-trigger"
                :title="$t('ai.assistant.switch_mode')"
                @click="toggleFsModeMenu"
              >
                <MoreHorizontal :size="13" />
              </button>
            </div>

            <!-- 窗口模式（标题栏可拖拽移动） -->
            <div
              v-else
              class="lk-fs-chat"
              :style="fsWindowPos ? { left: `${fsWindowPos.left}px`, top: `${fsWindowPos.top}px` } : undefined"
            >
              <div class="lk-fs-head" @pointerdown="onFsWindowDragStart">
                <span class="lk-fs-title"><Sparkles :size="14" /> {{ $t('ai.common.brand') }}</span>
                <div class="lk-fs-head-actions">
                  <button
                    type="button"
                    class="lk-fs-icon lk-fs-mode-trigger"
                    :title="$t('ai.assistant.switch_mode')"
                    @click="toggleFsModeMenu"
                  >
                    <MoreHorizontal :size="16" />
                  </button>
                  <button type="button" class="lk-fs-icon" :title="$t('ai.assistant.collapse_to_composer')" @click="setFsAssistantMode('bar')">
                    <ChevronDown :size="16" />
                  </button>
                </div>
              </div>
              <div class="lk-fs-msgs">
                <AiChatMessages :messages="messages" @decide="decide" @preview="onPreviewArtifact" />
              </div>
              <div class="lk-fs-composer">
                <ElInput
                  v-model="input"
                  type="textarea"
                  :rows="2"
                  resize="none"
                  class="lk-fs-textarea"
                  :placeholder="$t('ai.assistant.composer_placeholder')"
                  @keydown.enter.exact.prevent="onEnter"
                />
                <button
                  v-if="!sending"
                  type="button"
                  class="lk-fs-send"
                  :title="$t('ai.assistant.send_enter')"
                  :disabled="!input.trim() || uploading || !connected"
                  @click="send"
                >
                  <ArrowUp :size="16" />
                </button>
                <button v-else type="button" class="lk-fs-send stop" :title="$t('ai.assistant.stop_generating')" @click="stop">
                  <Square :size="14" />
                </button>
              </div>
            </div>

            <!-- 三模式切换菜单 -->
            <div v-if="fsModeMenuOpen" class="lk-fs-mode-menu" :style="fsModeMenuStyle">
              <button
                v-for="item in fsModeOptions"
                :key="item.mode"
                type="button"
                class="lk-fs-mode-item"
                :class="{ active: fsAssistantMode === item.mode }"
                @click="setFsAssistantMode(item.mode)"
              >
                <span>{{ item.label }}</span>
                <Check v-if="fsAssistantMode === item.mode" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>

    <ProjectManagerDialog>
      <div class="lk-pm">
        <header class="lk-pm-head">
          <div class="lk-pm-title">
            <FolderGit2 :size="18" />
            <h2>{{ $t('ai.workspace.project_manager') }}</h2>
            <span class="lk-pm-count">{{ $t('ai.workspace.total_projects', { count: projects.length }) }}</span>
          </div>
          <button type="button" class="lk-pm-primary" @click="openNameDialog('create-project')">
            <Plus :size="14" />
            {{ $t('ai.workspace.new_project') }}
          </button>
        </header>

        <section class="lk-pm-main">
          <div class="lk-pm-toolbar">
            <div class="lk-pm-search">
              <Search :size="14" />
              <input v-model="pmKeyword" type="text" :placeholder="$t('ai.workspace.search_projects')" />
            </div>
            <select v-model="pmCategory" class="lk-pm-select">
              <option v-for="c in visiblePmCategories" :key="c.key" :value="c.key">{{ c.label }}</option>
            </select>
            <select v-model="pmSort" class="lk-pm-select">
              <option value="recent">{{ $t('ai.workspace.sort_recent') }}</option>
              <option value="name">{{ $t('ai.workspace.sort_name') }}</option>
            </select>
            <div class="lk-pm-view-switch">
              <button type="button" :class="{ active: pmViewMode === 'grid' }" :title="$t('ai.workspace.grid_view')" @click="pmViewMode = 'grid'">
                <Grid2x2 :size="14" />
              </button>
              <button type="button" :class="{ active: pmViewMode === 'list' }" :title="$t('ai.workspace.list_view')" @click="pmViewMode = 'list'">
                <List :size="14" />
              </button>
            </div>
          </div>

          <div v-if="filteredManagerProjects.length === 0" class="lk-pm-state">
            <Box :size="30" />
            <strong>{{ $t('ai.workspace.no_projects') }}</strong>
            <p>{{ $t('ai.workspace.no_projects_hint') }}</p>
            <button type="button" class="lk-pm-primary" @click="openNameDialog('create-project')">
              <Plus :size="14" />
              {{ $t('ai.workspace.new_project') }}
            </button>
          </div>

          <div v-else class="lk-pm-items" :class="pmViewMode">
            <article
              v-for="p in pagedManagerProjects"
              :key="p.id"
              class="lk-pm-card"
              :title="$t('ai.workspace.open_project')"
              @click="onProjectCardClick(String(p.id))"
            >
              <div class="lk-pm-card-top">
                <span class="lk-pm-card-icon"><FolderGit2 :size="17" /></span>
                <span class="lk-pm-card-badge">{{ categoryLabel(String(p.category || 'project')) }}</span>
                <span class="lk-pm-card-ops" @click.stop>
                  <button type="button" :title="$t('ai.common.rename')" @click="openNameDialog('rename-project', p)">
                    <PenTool :size="12" />
                  </button>
                  <button type="button" :title="$t('ai.common.delete')" @click="removeProject(p)">
                    <Trash2 :size="12" />
                  </button>
                </span>
              </div>
              <h3 :title="p.name">{{ p.name }}</h3>
              <p class="lk-pm-desc">{{ p.description || '—' }}</p>
              <div class="lk-pm-meta">
                <span>{{ $t('ai.workspace.file_count', { count: p.file_count || 0 }) }}</span>
                <span>{{ $t('ai.workspace.conv_count', { count: p.conversation_count || 0 }) }}</span>
                <time>{{ formatRelativeTime(p.last_active_at || p.created_at) }}</time>
              </div>
            </article>
          </div>

          <div v-if="filteredManagerProjects.length > PM_PAGE_SIZE" class="lk-pm-pager">
            <ElPagination
              :current-page="pmPage"
              :page-size="PM_PAGE_SIZE"
              :total="filteredManagerProjects.length"
              background
              layout="total, prev, pager, next"
              @current-change="pmPage = $event"
            />
          </div>
        </section>
      </div>
    </ProjectManagerDialog>

    <NameDialog>
      <div class="lk-nd">
        <ElInput
          v-model="nameDialogValue"
          :placeholder="$t('ai.workspace.name_placeholder')"
          @keydown.enter.prevent="submitNameDialog"
        />
        <ElInput
          v-if="nameDialogMode === 'create-project' || nameDialogMode === 'rename-project'"
          v-model="nameDialogDescription"
          :placeholder="$t('ai.workspace.project_desc_hint')"
        />
        <ElSelect v-model="nameDialogCategory" :placeholder="$t('ai.common.category')">
          <ElOption v-for="c in PM_CATEGORIES.filter((x) => x.key !== 'all')" :key="c.key" :label="c.label" :value="c.key" />
        </ElSelect>
      </div>
      <template #footer>
        <button type="button" class="lk-nd-btn" @click="nameDialogApi.close()">{{ $t('ai.common.cancel') }}</button>
        <button type="button" class="lk-nd-btn primary" @click="submitNameDialog">{{ $t('ai.common.confirm') }}</button>
      </template>
    </NameDialog>
  </Page>
</template>

<style scoped>
.lk-shell {
  position: relative;
  display: flex;
  height: 100%;
  min-height: 0;
  gap: 0;
  padding: 10px;
  background: hsl(var(--background));
  box-sizing: border-box;
}
.lk-shell.page-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1500;
  width: 100vw;
  height: 100vh;
  background: hsl(var(--background));
}

/* ---------- 左侧栏：三态（照搬前台工作台，扁平布局） ---------- */
.lk-sidebar {
  display: flex;
  width: 240px;
  flex: none;
  flex-direction: column;
  gap: 8px;
  padding: 12px 10px;
  border-right: 1px solid var(--el-border-color-lighter);
  background: transparent;
  box-sizing: border-box;
  transition: width 0.2s;
}
.lk-sidebar.collapsed {
  width: 60px;
  padding: 12px 6px;
}
.lk-sidebar-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.lk-sidebar-head.is-collapsed {
  justify-content: center;
}
.lk-collapsed-logo {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: none;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
}
.lk-collapsed-logo-mark,
.lk-collapsed-logo-expand {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  transition: opacity 0.16s;
}
.lk-collapsed-logo-mark {
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff;
  box-shadow: 0 4px 12px rgb(99 102 241 / 30%);
}
.lk-collapsed-logo-expand {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  opacity: 0;
}
.lk-collapsed-logo:hover .lk-collapsed-logo-mark {
  opacity: 0;
}
.lk-collapsed-logo:hover .lk-collapsed-logo-expand {
  opacity: 1;
}
.lk-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.lk-brand-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
  display: block;
}

.lk-brand-mark {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff;
  box-shadow: 0 4px 12px rgb(99 102 241 / 30%);
}
.lk-brand-mark:has(.lk-brand-img) {
  background: transparent;
  box-shadow: none;
}
.lk-brand-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}
.lk-brand-text strong {
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 700;
}
.lk-brand-text em {
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-style: normal;
}
.lk-collapse-btn {
  display: inline-flex;
  width: 26px;
  height: 26px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-collapse-btn:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.lk-sidebar-scroll {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
}
/* 上半动态菜单与下半历史区各占约 50%，各自独立滚动 */
.lk-nav-wrap {
  flex: 1 1 50%;
  min-height: 0;
  overflow: hidden;
}
.lk-sidebar.collapsed .lk-nav-wrap {
  overflow-y: auto;
  scrollbar-width: none;
}
.lk-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lk-nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 8px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 13px;
  text-align: left;
  transition: background-color 0.15s, color 0.15s;
}
.lk-nav-item:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.lk-nav-item.active {
  background: rgb(99 102 241 / 10%);
  color: var(--el-color-primary);
  font-weight: 600;
}
.lk-sidebar.collapsed .lk-nav-item {
  justify-content: center;
  padding: 0;
}
.lk-history {
  display: flex;
  flex: 1 1 50%;
  min-height: 0;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.lk-history-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.lk-history-segment {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
}
.lk-history-segment button {
  min-width: 58px;
  height: 26px;
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: background-color 0.15s, color 0.15s;
}
.lk-history-segment button.active {
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  box-shadow: 0 1px 3px rgb(0 0 0 / 8%);
}
.lk-history-cal {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-history-cal:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
}

.lk-project-item {
  background: rgb(99 102 241 / 5%);
}
.lk-project-item:hover {
  background: rgb(99 102 241 / 10%);
}
.lk-project-item.active {
  background: rgb(99 102 241 / 15%);
}

.lk-history-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 4px 0;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}
.lk-history-tools {
  display: inline-flex;
  gap: 2px;
}
.lk-history-tools button {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-history-tools button:hover,
.lk-history-tools button.active {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.lk-history-search input {
  width: 100%;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  outline: none;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  font-size: 12px;
  box-sizing: border-box;
}
.lk-history-search input:focus {
  border-color: var(--el-color-primary);
}
.lk-history-list {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  scrollbar-width: none;
}
.lk-history-list::-webkit-scrollbar {
  display: none;
}
.lk-history-empty {
  padding: 18px 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}
.lk-conv-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 8px;
  border-radius: 8px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12px;
  transition: background-color 0.15s;
}
.lk-conv-item:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}
.lk-conv-item.active {
  background: rgb(99 102 241 / 10%);
  color: var(--el-color-primary);
  font-weight: 500;
}
.lk-conv-icon {
  flex: none;
  opacity: 0.7;
}
.lk-conv-title {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lk-conv-time {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 10px;
  white-space: nowrap;
  transition: opacity 0.12s;
}
/* hover 不抖动：time 只淡出保留占位，ops 绝对定位浮层淡入 */
.lk-conv-item:hover .lk-conv-time,
.lk-conv-item.active .lk-conv-time {
  opacity: 0;
}
.lk-conv-ops {
  position: absolute;
  right: 8px;
  top: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%);
  transition: opacity 0.12s;
}
.lk-conv-item:hover .lk-conv-ops,
.lk-conv-ops:focus-within {
  opacity: 1;
  pointer-events: auto;
}
.lk-conv-ops button {
  display: inline-flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-conv-ops button:hover {
  background: var(--el-fill-color);
  color: var(--el-color-primary);
}
.lk-sidebar-foot {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}
.lk-sidebar-foot.collapsed {
  flex-direction: column;
}
.lk-sidebar-foot .lk-user-wrap {
  flex: 1;
  min-width: 0;
}
.lk-foot-fullscreen {
  flex: none;
}
.lk-user-wrap {
  position: relative;
}
.lk-user {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 8px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--el-text-color-primary);
  cursor: pointer;
  text-align: left;
}
.lk-user:hover {
  background: var(--el-fill-color-light);
}
.lk-user-avatar {
  display: inline-flex;
  width: 16px;
  height: 16px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 0;
  background: transparent;
  color: var(--el-text-color-regular);
}
.lk-user-info {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  line-height: 1.2;
}
.lk-user-info strong {
  font-size: 12px;
  font-weight: 600;
}
.lk-user-info em {
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-style: normal;
}
.lk-user-more {
  flex: none;
  color: var(--el-text-color-secondary);
  transition: transform 0.15s;
}
.lk-user-more.open {
  transform: rotate(180deg);
}
.lk-sidebar.collapsed .lk-user {
  justify-content: center;
  padding: 0;
}
.lk-user-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 90;
  min-width: 160px;
  padding: 5px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  box-shadow: 0 12px 28px rgb(0 0 0 / 14%);
}
.lk-user-menu button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12px;
  text-align: left;
}
.lk-user-menu button:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.lk-menu-pop-enter-active,
.lk-menu-pop-leave-active {
  transition: opacity 0.15s, transform 0.15s;
}
.lk-menu-pop-enter-from,
.lk-menu-pop-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

/* 悬浮胶囊导航（hidden 态，照搬前台 lk-float-nav） */
.lk-float-nav {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 5px 3px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 11px;
  background: var(--el-bg-color);
  box-shadow: 0 2px 10px rgb(0 0 0 / 6%);
}
.lk-float-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px 0 0;
  border: none;
  background: transparent;
  color: var(--el-text-color-primary);
  cursor: pointer;
}
.lk-float-brand strong {
  font-size: 13px;
  font-weight: 700;
}
.lk-float-brand-mark {
  display: inline-flex;
  width: 26px;
  height: 26px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  color: #fff;
}
.lk-float-brand-mark:has(.lk-brand-img) {
  background: transparent;
}
.lk-float-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}
.lk-float-btn:hover,
.lk-float-btn.active {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

/* ---------- 右侧 main ---------- */
.lk-main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  background: transparent;
}

.lk-topbar {
  position: relative;
  z-index: 30;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 46px;
  padding: 0 16px;
  background: transparent;
  box-sizing: border-box;
  pointer-events: none;
}

.lk-topbar-left,
.lk-topbar-right {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
}

.lk-icon-btn {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

.lk-icon-btn:hover,
.lk-icon-btn.active {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.lk-body {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
}

.lk-resize-handle {
  position: relative;
  z-index: 6;
  width: 6px;
  flex: none;
  margin: 0 -3px;
  cursor: col-resize;
  background: transparent;
  transition: background-color 0.15s;
}

.lk-resize-handle:hover,
.lk-resize-handle:active {
  background: rgb(99 102 241 / 28%);
}

/* ---------- 内容列 ---------- */
.lk-content-col {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.lk-stage {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.lk-stage.is-empty {
  align-items: stretch;
  justify-content: flex-end;
  gap: 16px;
  overflow-y: auto;
  padding: 24px 24px 32px;
}

/* 项目工作区：左目录树 + 中会话 + 右侧多功能编辑预览面板 */
.lk-stage.is-project {
  flex-direction: row;
  gap: 0;
  overflow: hidden;
  padding: 0;
}
.lk-stage-tree {
  width: 224px;
  flex: none;
  min-height: 0;
}
.lk-stage-main {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}
.lk-stage.is-empty .lk-stage-main {
  justify-content: flex-end;
}
.lk-stage.is-project.is-empty .lk-stage-main {
  align-items: stretch;
  justify-content: flex-end;
  overflow-y: auto;
  padding: 24px 24px 32px;
}
.lk-project-home {
  width: 100%;
  max-width: 860px;
  margin: 0 auto 22px;
  text-align: center;
}
.lk-project-home .lk-hero-title {
  margin-bottom: 8px;
}
.lk-project-home p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.lk-welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

.lk-welcome h1 {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.lk-welcome-sub {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* ---------- 首页内容区（WorkBuddy 风格：动态 chips + 简洁输入） ---------- */
.lk-home-view {
  width: 100%;
  max-width: 880px;
  margin: 0 auto 22px;
  text-align: center;
}

.lk-hero-title {
  margin: 0 0 18px;
  color: var(--el-text-color-primary);
  font-size: clamp(24px, 2.6vw, 30px);
  font-weight: 600;
  letter-spacing: -0.4px;
  line-height: 1.3;
}

.lk-chat-wrap {
  min-height: 0;
  flex: 1;
}

.lk-composer-zone {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 8px;
  padding: 0 24px 16px;
}

.lk-composer-zone.empty {
  width: 100%;
  max-width: 880px;
  align-items: stretch;
  margin: 0 auto;
  padding: 0;
}

.lk-composer-card {
  position: relative;
  display: flex;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 20px;
  background: var(--el-bg-color);
  box-shadow: 0 4px 20px rgb(31 35 41 / 5%);
  box-sizing: border-box;
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.lk-composer-card:focus-within {
  border-color: #6a7bf5;
  box-shadow: 0 8px 28px rgb(79 110 247 / 14%);
}

.lk-composer-zone.empty .lk-composer-card {
  max-width: 880px;
}

.lk-textarea :deep(.el-textarea__inner) {
  padding: 0;
  border: none;
  background: transparent;
  box-shadow: none;
  color: var(--el-text-color-primary);
  font-size: 14px;
  line-height: 1.65;
  resize: none;
}

.lk-attach-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lk-attach-chip {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.lk-attach-name {
  overflow: hidden;
  max-width: 180px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-attach-size {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.lk-attach-remove {
  display: inline-flex;
  width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.lk-attach-remove:hover {
  background: var(--el-fill-color-darker);
  color: var(--el-color-danger);
}

.lk-composer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 10px;
}

.lk-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--el-text-color-regular);
}

.lk-pill-select {
  width: 112px;
}

.lk-pill-select :deep(.el-select__wrapper) {
  padding: 0 4px;
  border-radius: 8px;
  background: transparent;
  box-shadow: none;
}

.lk-pill-select :deep(.el-select__wrapper:hover) {
  background: var(--el-fill-color-light);
}

.lk-send-wrap {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}

.lk-file-input {
  display: none;
}

.lk-icon-btn {
  cursor: pointer;
}

.lk-send-btn {
  display: inline-flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: linear-gradient(135deg, #4f6ef7, #6a5cf5);
  color: #fff;
  cursor: pointer;
  box-shadow: 0 4px 12px rgb(79 110 247 / 28%);
}

.lk-send-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}

.lk-send-btn:disabled {
  background: var(--el-fill-color-darker);
  box-shadow: none;
  cursor: not-allowed;
}

.lk-send-btn.stop {
  background: var(--el-color-danger);
}

.lk-composer-tools {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 4px;
}

.lk-tool-sep {
  width: 1px;
  height: 18px;
  flex: none;
  margin: 0 4px;
  background: var(--el-border-color-lighter);
}

.lk-foot-btn {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12.5px;
  white-space: nowrap;
  transition: all 0.15s;
}

.lk-foot-btn:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.lk-foot-btn.active {
  background: rgb(99 102 241 / 10%);
  color: var(--el-color-primary);
}

.lk-disclaimer {
  margin-top: 8px;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  text-align: center;
}

.lk-popover-anchor {
  position: relative;
  display: inline-flex;
}

.lk-popover {
  position: fixed;
  z-index: 40;
  top: 0;
  left: 0;
  width: 280px;
  max-height: 260px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  background: var(--el-bg-color-overlay);
  box-shadow: 0 12px 32px rgb(15 23 42 / 14%);
}

.lk-skills-popover {
  width: 320px;
}

.lk-popover-title {
  padding: 6px 8px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 600;
}

.lk-popover-group {
  margin-top: 4px;
}

.lk-popover-group-label {
  padding: 6px 8px 3px;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}

.lk-popover-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
  text-align: left;
}

.lk-popover-row:hover {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.lk-popover-row.active {
  background: rgb(99 102 241 / 10%);
  color: var(--el-color-primary);
}

.lk-popover-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-command-row {
  flex-wrap: wrap;
  row-gap: 2px;
}

.lk-command-row .lk-command-alias {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 16px;
}

.lk-command-row .lk-command-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-command-row .lk-command-desc {
  flex-basis: 100%;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-popover-empty {
  padding: 14px 8px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.lk-foot-count {
  padding: 0 5px;
  border-radius: 8px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 16px;
}

.lk-tools-popover {
  width: 340px;
}

.lk-tools-total {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 8px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 400;
}

.lk-tools-search {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 4px 4px;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  color: var(--el-text-color-placeholder);
}

.lk-tools-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 12px;
}

.lk-tool-row {
  display: block;
  width: 100%;
  padding: 7px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}

.lk-tool-row:hover {
  background: var(--el-fill-color-light);
}

.lk-tool-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.lk-tool-name {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-tool-badge {
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 5px;
  background: rgb(99 102 241 / 12%);
  color: var(--el-color-primary);
  font-size: 10px;
  line-height: 16px;
}

.lk-tool-badge.warn {
  background: rgb(245 158 11 / 15%);
  color: var(--el-color-warning);
}

.lk-tool-code {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-tool-desc {
  margin: 2px 0 0;
  overflow: hidden;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* ---------- 全屏预览时的悬浮助手 ---------- */
.lk-fs-assistant {
  position: absolute;
  z-index: 60;
  inset: 0;
  pointer-events: none;
}

.lk-fs-bar {
  position: absolute;
  bottom: 20px;
  left: 50%;
  display: flex;
  width: min(680px, calc(100% - 40px));
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 4px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
  box-shadow: 0 12px 36px rgb(15 23 42 / 18%);
  transform: translateX(-50%);
  pointer-events: auto;
}

.lk-fs-bubble-wrap {
  position: absolute;
  top: 50%;
  right: 24px;
  transform: translateY(-50%);
  pointer-events: auto;
}

.lk-fs-bubble {
  display: inline-flex;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 50%;
  background: var(--el-bg-color);
  box-shadow: 0 8px 28px rgb(15 23 42 / 22%);
  color: var(--el-color-primary);
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.lk-fs-bubble:hover {
  box-shadow: 0 12px 34px rgb(15 23 42 / 26%);
  transform: translateY(-2px);
}

.lk-fs-bubble-mode {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 50%;
  background: var(--el-bg-color);
  box-shadow: 0 4px 12px rgb(15 23 42 / 16%);
  color: var(--el-text-color-secondary);
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.lk-fs-bubble-wrap:hover .lk-fs-bubble-mode,
.lk-fs-bubble-mode:focus-visible {
  opacity: 1;
}

.lk-fs-mode-menu {
  position: fixed;
  z-index: 70;
  width: 168px;
  padding: 4px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  box-shadow: 0 12px 32px rgb(15 23 42 / 20%);
  pointer-events: auto;
}

.lk-fs-mode-item {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-primary);
  font-size: 12px;
  cursor: pointer;
}

.lk-fs-mode-item:hover {
  background: var(--el-fill-color-light);
}

.lk-fs-mode-item.active {
  color: var(--el-color-primary);
  font-weight: 600;
}

.lk-fs-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.lk-fs-icon:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.lk-fs-textarea {
  min-width: 0;
  flex: 1;
}

.lk-fs-textarea :deep(.el-textarea__inner) {
  padding: 6px 4px;
  border: none;
  background: transparent;
  box-shadow: none;
  color: var(--el-text-color-primary);
  font-size: 13px;
  line-height: 1.5;
  resize: none;
}

.lk-fs-send {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 9px;
  background: var(--el-color-primary);
  color: #fff;
  cursor: pointer;
}

.lk-fs-send:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.lk-fs-send.stop {
  background: var(--el-color-danger);
}

.lk-fs-chat {
  position: absolute;
  display: flex;
  width: min(460px, calc(100% - 32px));
  height: min(560px, 70vh);
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background: var(--el-bg-color);
  box-shadow: 0 16px 48px rgb(15 23 42 / 22%);
  overflow: hidden;
  pointer-events: auto;
}

.lk-fs-assistant.dragging .lk-fs-chat {
  box-shadow: 0 22px 60px rgb(15 23 42 / 30%);
}

.lk-fs-head {
  display: flex;
  height: 42px;
  min-height: 42px;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 0 14px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: grab;
  user-select: none;
}

.lk-fs-assistant.dragging .lk-fs-head {
  cursor: grabbing;
}

.lk-fs-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.lk-fs-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 600;
}

.lk-fs-title svg {
  color: var(--el-color-primary);
}

.lk-fs-msgs {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}

.lk-fs-composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 10px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.lk-spin {
  animation: lk-rotate 1s linear infinite;
}

@keyframes lk-rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

:global(.lk-pm-dialog) {
  border-radius: 14px;
  overflow: hidden;
  margin-top: 6vh;
}
:global(.lk-pm-dialog .el-dialog__header) {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 3;
  margin-right: 0;
  padding: 14px 20px 6px;
}
:global(.lk-pm-dialog .el-dialog__body) {
  height: 74vh;
  padding: 0;
  overflow: hidden;
}
.lk-pm {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  padding: 20px 24px;
  box-sizing: border-box;
  gap: 16px;
}
.lk-pm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-right: 48px;
}
.lk-pm-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-primary);
}
.lk-pm-title h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}
.lk-pm-count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.lk-pm-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: #6366f1;
  color: #fff;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
}
.lk-pm-primary:hover { filter: brightness(1.08); }
.lk-pm-main { display: flex; min-width: 0; min-height: 0; flex: 1; flex-direction: column; gap: 14px; }
.lk-pm-pager { display: flex; justify-content: flex-end; padding-top: 4px; }
.lk-pm-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.lk-pm-search {
  display: flex;
  min-width: 200px;
  flex: 1;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
}
.lk-pm-search input {
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
}
.lk-pm-select {
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.lk-pm-view-switch { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--el-fill-color-light); }
.lk-pm-view-switch button {
  display: inline-flex;
  width: 28px;
  height: 26px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-pm-view-switch button.active { background: var(--el-bg-color); color: #6366f1; }
.lk-pm-state {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.lk-pm-state strong { color: var(--el-text-color-regular); font-size: 15px; }
.lk-pm-state p { margin: 0 0 8px; font-size: 12px; }
.lk-pm-items { overflow-y: auto; min-height: 0; flex: 1; }
.lk-pm-items.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; align-content: start; }
.lk-pm-items.list { display: flex; flex-direction: column; gap: 8px; }
.lk-pm-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
}
.lk-pm-card:hover { border-color: rgb(99 102 241 / 45%); box-shadow: 0 6px 18px rgb(15 23 42 / 8%); transform: translateY(-1px); }
.lk-pm-card h3 { margin: 0; overflow: hidden; color: var(--el-text-color-primary); font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.lk-pm-desc { margin: 0; overflow: hidden; color: var(--el-text-color-secondary); font-size: 11.5px; text-overflow: ellipsis; white-space: nowrap; }
.lk-pm-card-top { display: flex; align-items: center; gap: 8px; }
.lk-pm-card-icon { display: inline-flex; color: #6366f1; }
.lk-pm-card-badge {
  padding: 2px 7px;
  border-radius: 6px;
  background: rgb(99 102 241 / 10%);
  color: #6366f1;
  font-size: 10px;
}
.lk-pm-card-ops { display: none; margin-left: auto; gap: 2px; }
.lk-pm-card:hover .lk-pm-card-ops { display: inline-flex; }
.lk-pm-card-ops button {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
.lk-pm-card-ops button:hover { background: var(--el-fill-color-light); color: #6366f1; }
.lk-pm-meta { display: flex; align-items: center; gap: 10px; color: var(--el-text-color-secondary); font-size: 10.5px; }
.lk-pm-meta time { margin-left: auto; }
.lk-pm-items.list .lk-pm-card { flex-direction: row; align-items: center; }
.lk-pm-items.list .lk-pm-card h3 { width: 180px; flex: none; }
.lk-pm-items.list .lk-pm-desc { flex: 1; }
.lk-pm-items.list .lk-pm-meta { flex: none; }
@media (max-width: 1024px) {
  .lk-pm-items.grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .lk-pm-items.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 960px) {
  .lk-pm { padding: 14px; }
}
.lk-nd {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lk-nd-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 7px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12px;
}
.lk-nd-btn:hover {
  border-color: #6366f1;
  color: #6366f1;
}
.lk-nd-btn.primary {
  border-color: #6366f1;
  background: #6366f1;
  color: #fff;
}
.lk-nd-btn.primary:hover {
  color: #fff;
  opacity: 0.9;
}
@media (max-width: 1023px) {
  .lk-main {
    position: relative;
  }

  /* 窄屏面板为绝对定位抽屉，仅此时需要让按钮避开抽屉；宽屏内容列已自动让出宽度 */
  .lk-topbar-right {
    margin-right: var(--lk-panel-offset, 0px);
  }

  .lk-resize-handle {
    display: none;
  }

  .lk-hero-title {
    font-size: 24px;
  }

  .lk-mode-text em {
    display: none;
  }
}
</style>

<style>
.lk-assistant-content {
  padding: 0 !important;
}
</style>
