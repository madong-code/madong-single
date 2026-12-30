<script setup lang="ts">
import type { DesignerOptions, FlowGraph, FlowGraphEdge, FlowGraphNode, FlowNodeKind, TopoIssue } from './types';

import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';

import { ElMessage } from 'element-plus';

import { $t } from '#/locales';

import { registerAiEdge } from './edges/ai-edge';
import { defaultConfig } from './graph-factory';
import { graphToLf, lfToGraph } from './graph-mapper';
import { registerAiNodes } from './nodes/ai-node';
import Palette from './palette.vue';
import ProblemPanel from './problem-panel.vue';
import PropertyDrawer from './property-drawer.vue';
import { kindOfLfType, LF_EDGE_TYPE, lfTypeOf, NODE_META } from './types';

import '@logicflow/core/lib/style/index.css';
import '@logicflow/extension/lib/style/index.css';

defineOptions({ name: 'AiFlowDesigner' });

const props = defineProps<{
  actions?: {
    run?: () => void;
    runs?: () => void;
    save?: () => void;
    togglePublish?: () => void;
    triggers?: () => void;
    validate?: () => void;
  };
  editable: boolean;
  flowStatus?: string;
  graph: FlowGraph;
  issues: TopoIssue[];
  options: DesignerOptions;
  saving?: boolean;
}>();

const emit = defineEmits<{
  changed: [graph: FlowGraph];
}>();

const containerRef = ref<HTMLDivElement>();
const lfRef = shallowRef<any>(null);
const drawerRef = ref<InstanceType<typeof PropertyDrawer> | null>(null);
const problemRef = ref<InstanceType<typeof ProblemPanel> | null>(null);
const ready = ref(false);
let disposed = false;
let resizeObserver: null | ResizeObserver = null;

const contextMenu = reactive<{
  id: string;
  kind: '' | 'edge' | 'node';
  visible: boolean;
  x: number;
  y: number;
}>({ id: '', kind: '', visible: false, x: 0, y: 0 });

function closeContextMenu() {
  if (!contextMenu.visible) return;
  contextMenu.visible = false;
  contextMenu.kind = '';
  contextMenu.id = '';
}

function openContextMenu(kind: 'edge' | 'node', id: string, event?: MouseEvent) {
  if (!props.editable || !id) return;
  event?.preventDefault?.();
  event?.stopPropagation?.();
  const menuWidth = 148;
  const menuHeight = 92;
  const maxX = Math.max(8, window.innerWidth - menuWidth - 8);
  const maxY = Math.max(8, window.innerHeight - menuHeight - 8);
  const clientX = event?.clientX ?? 120;
  const clientY = event?.clientY ?? 120;
  contextMenu.kind = kind;
  contextMenu.id = id;
  contextMenu.x = Math.min(Math.max(8, clientX), maxX);
  contextMenu.y = Math.min(Math.max(8, clientY), maxY);
  contextMenu.visible = true;
}

function contextMenuEdit() {
  const { id, kind } = contextMenu;
  closeContextMenu();
  if (kind === 'node') openNodeDrawer(id);
  else if (kind === 'edge') openEdgeDrawer(id);
}

function contextMenuDelete() {
  const { id, kind } = contextMenu;
  closeContextMenu();
  if (!props.editable) return;
  if (kind === 'node') onDeleteNode(id);
  else if (kind === 'edge') onDeleteEdge(id);
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
}

function deleteSelectedOnCanvas(lf: any): boolean {
  let selection: any;
  try {
    selection = lf.getSelectElements?.(true);
  } catch {
    selection = null;
  }
  const nodes = Array.isArray(selection?.nodes) ? selection.nodes : [];
  const edges = Array.isArray(selection?.edges) ? selection.edges : [];
  if (nodes.length === 0 && edges.length === 0) return false;
  try {
    lf.clearSelectElements?.();
  } catch {
    /* ignore */
  }
  for (const e of edges) {
    try {
      lf.deleteEdge(String(e.id));
    } catch {
      /* ignore */
    }
  }
  for (const n of nodes) {
    try {
      lf.deleteNode(String(n.id));
    } catch {
      /* ignore */
    }
  }
  drawerRef.value?.close?.();
  closeContextMenu();
  notifyChanged();
  return true;
}

function onWindowKeydown(e: KeyboardEvent) {
  if (!props.editable) return;
  if (e.key === 'Escape') {
    closeContextMenu();
    return;
  }
  if (e.key !== 'Delete' && e.key !== 'Backspace') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (isEditableTarget(e.target)) return;
  const lf = lfRef.value;
  if (!lf) return;
  // 画布聚焦时 Backspace 由 LogicFlow 内置快捷键处理，避免重复删除
  if (e.key === 'Backspace') {
    const container = containerRef.value;
    const target = e.target as Node | null;
    if (container && target && (target === container || container.contains(target))) return;
  }
  if (deleteSelectedOnCanvas(lf)) {
    e.preventDefault();
  }
}

function onWindowPointerDown(e: Event) {
  if (!contextMenu.visible) return;
  const el = e.target as HTMLElement | null;
  if (el && typeof el.closest === 'function' && el.closest('.lk-context-menu')) return;
  closeContextMenu();
}

const availableVars = computed<string[]>(() => {
  const vars: string[] = [];
  for (const n of props.graph?.nodes || []) {
    if (n.type === 'start') {
      for (const inp of n.config?.inputs || []) {
        if (inp?.key && !vars.includes(String(inp.key))) vars.push(String(inp.key));
      }
    }
    if (['http', 'knowledge', 'llm', 'template', 'tool'].includes(n.type)) {
      const key = String(n.config?.output_key || '').trim();
      if (key && !vars.includes(key)) vars.push(key);
    }
    if (n.type === 'set') {
      const variable = String(n.config?.variable || '')
        .replaceAll(/[^a-zA-Z0-9_]/g, '')
        .trim();
      if (variable && !vars.includes(variable)) vars.push(variable);
    }
  }
  return vars;
});

function currentGraph(): FlowGraph {
  const lf = lfRef.value;
  if (!lf) return props.graph;
  return lfToGraph(lf);
}

function notifyChanged() {
  if (!lfRef.value) return;
  emit('changed', currentGraph());
}

function openNodeDrawer(nodeId: string) {
  const graph = currentGraph();
  const target = graph.nodes.find((n) => n.id === nodeId);
  if (!target) return;
  drawerRef.value?.openNode(target);
}

function openEdgeDrawer(edgeId: string) {
  const graph = currentGraph();
  const target = graph.edges.find((e) => String(e.id) === edgeId);
  if (!target) return;
  const srcNode = graph.nodes.find((n) => n.id === target.source);
  drawerRef.value?.openEdge(target, srcNode?.type || null);
}

function edgeDisplayHandle(handle: null | string | undefined): string {
  if (handle === 'true') return $t('ai.common.yes');
  if (handle === 'false') return $t('ai.common.no');
  return '';
}

function applyEdgeText(edgeId: string, handle: null | string | undefined, label?: string) {
  const lf = lfRef.value;
  if (!lf) return;
  const text = label || edgeDisplayHandle(handle) || '';
  try {
    lf.updateText?.(edgeId, text);
  } catch {
    /* ignore */
  }
}

function nextConditionHandle(sourceId: string): 'false' | 'true' {
  const graph = currentGraph();
  const used = new Set(graph.edges.filter((e) => e.source === sourceId).map((e) => String(e.sourceHandle || '')));
  if (!used.has('true')) return 'true';
  if (!used.has('false')) return 'false';
  return 'true';
}

function onNodeAdded(data: any) {
  const lf = lfRef.value;
  if (!lf || !data) return;
  const existingBiz = data.properties?.biz;
  if (!existingBiz || !existingBiz.type) {
    const kind = kindOfLfType(data.type) as FlowNodeKind;
    lf.setProperties(data.id, {
      biz: {
        type: kind,
        name: NODE_META[kind]?.label || kind,
        config: defaultConfig(kind),
      },
    });
  }
  notifyChanged();
}

function onEdgeAdded(data: any) {
  const lf = lfRef.value;
  if (!lf || !data) return;
  const sourceGraph = currentGraph();
  const srcNode = sourceGraph.nodes.find((n) => n.id === String(data.sourceNodeId));
  const biz: any = {
    id: String(data.id),
    sourceHandle: null,
    label: '',
  };
  if (srcNode?.type === 'condition') {
    biz.sourceHandle = nextConditionHandle(String(data.sourceNodeId));
  }
  lf.setProperties(data.id, { biz });
  applyEdgeText(String(data.id), biz.sourceHandle, '');
  notifyChanged();
}

function bindEvents(lf: any) {
  lf.on('connection:not-allowed', ({ msg }: any) => {
    ElMessage.warning(msg || $t('ai.designer.edge_not_allowed'));
  });
  lf.on('node:add', ({ data }: any) => onNodeAdded(data));
  lf.on('edge:add', ({ data }: any) => onEdgeAdded(data));
  lf.on('node:delete', () => notifyChanged());
  lf.on('edge:delete', () => notifyChanged());
  lf.on('node:drop', () => notifyChanged());
  lf.on('node:properties-change', () => notifyChanged());
  lf.on('edge:properties-change', () => notifyChanged());
  lf.on('node:click', ({ data }: any) => {
    closeContextMenu();
    if (data?.id) openNodeDrawer(String(data.id));
  });
  lf.on('edge:click', ({ data }: any) => {
    closeContextMenu();
    if (data?.id) openEdgeDrawer(String(data.id));
  });
  lf.on('blank:click', () => {
    closeContextMenu();
    /* 保留抽屉打开状态，由关闭按钮关闭 */
  });
  lf.on('node:contextmenu', ({ data, e }: any) => {
    if (!props.editable || !data?.id) return;
    openContextMenu('node', String(data.id), e);
  });
  lf.on('edge:contextmenu', ({ data, e }: any) => {
    if (!props.editable || !data?.id) return;
    openContextMenu('edge', String(data.id), e);
  });
  lf.on('blank:contextmenu', ({ e }: any) => {
    closeContextMenu();
    e?.preventDefault?.();
  });
}

function onPaletteDrag(kind: FlowNodeKind) {
  const lf = lfRef.value;
  if (!lf || !props.editable) return;
  try {
    lf.dnd.startDrag({
      type: lfTypeOf(kind),
      text: NODE_META[kind]?.label || kind,
      properties: {
        biz: {
          type: kind,
          name: NODE_META[kind]?.label || kind,
          config: defaultConfig(kind),
        },
      },
    });
  } catch {
    ElMessage.warning($t('ai.designer.canvas_not_ready'));
  }
}

function syncControlState() {
  const control = lfRef.value?.extension?.control;
  const toolEl = control?.toolEl as HTMLElement | undefined;
  if (!control || !toolEl) return;
  const items: any[] = Array.isArray(control.controlItems) ? control.controlItems : [];
  const elements = [...toolEl.querySelectorAll('.lf-control-item')] as HTMLElement[];
  const elementOf = (key: string) => {
    const idx = items.findIndex((item) => item?.key === key);
    return idx === -1 ? undefined : elements[idx];
  };
  const setText = (key: string, text: string) => {
    const el = elementOf(key);
    if (!el) return;
    const textEl = el.querySelector('.lf-control-text') as HTMLElement | null;
    if (textEl) textEl.innerText = text;
  };
  const setDisabled = (key: string, disabled: boolean) => {
    const el = elementOf(key);
    if (!el) return;
    el.classList.toggle('disabled', disabled);
  };
  setText('lk-publish', props.flowStatus === 'enabled' ? $t('ai.common.disable') : $t('ai.common.enable'));
  setText('lk-save', props.saving ? $t('ai.common.saving') : $t('ai.common.save'));
  setDisabled('lk-validate', !props.editable);
  setDisabled('lk-save', !props.editable || Boolean(props.saving));
}

watch(
  () => [props.editable, props.saving, props.flowStatus] as const,
  () => syncControlState(),
);

function onApplyNode(node: FlowGraphNode) {
  const lf = lfRef.value;
  if (!lf || !node?.id) return;
  try {
    if (!lf.getNodeModelById?.(node.id)) return;
    lf.setProperties(node.id, {
      biz: {
        type: node.type,
        name: node.name,
        config: node.config || {},
      },
    });
    lf.updateText?.(node.id, node.name);
  } catch {
    return;
  }
  notifyChanged();
}

function onApplyEdge(edge: FlowGraphEdge) {
  const lf = lfRef.value;
  if (!lf || !edge?.id) return;
  try {
    if (!lf.getEdgeModelById?.(edge.id)) return;
    lf.setProperties(edge.id, {
      biz: {
        id: edge.id,
        sourceHandle: edge.sourceHandle || null,
        label: edge.label || '',
      },
    });
  } catch {
    return;
  }
  applyEdgeText(edge.id, edge.sourceHandle || null, edge.label || '');
  notifyChanged();
}

function onDeleteNode(id: string) {
  const lf = lfRef.value;
  if (!lf || !props.editable) return;
  try {
    lf.deleteNode(id);
  } catch {
    /* ignore */
  }
  drawerRef.value?.close?.();
  closeContextMenu();
  notifyChanged();
}

function onDeleteEdge(id: string) {
  const lf = lfRef.value;
  if (!lf || !props.editable) return;
  try {
    lf.deleteEdge(id);
  } catch {
    /* ignore */
  }
  drawerRef.value?.close?.();
  closeContextMenu();
  notifyChanged();
}

function locate(issue: TopoIssue) {
  const lf = lfRef.value;
  if (!lf) return;
  const id = issue.node_id || issue.edge_id;
  if (!id) return;
  try {
    lf.focusOn?.({ id, zoomToFit: false });
  } catch {
    /* ignore */
  }
  try {
    lf.selectElementById?.(id, true);
  } catch {
    /* ignore */
  }
}

async function renderGraph(graph: FlowGraph) {
  const lf = lfRef.value;
  if (!lf) return;
  const data = graphToLf(graph);
  lf.render(data);
  if (props.editable) {
    for (const edge of data.edges) {
      const biz = edge.properties?.biz || {};
      applyEdgeText(edge.id, biz.sourceHandle, biz.label);
    }
  }
  nextTick(() => notifyChanged());
}

async function initCanvas() {
  if (!containerRef.value || lfRef.value) return;
  const [core, ext] = await Promise.all([import('@logicflow/core'), import('@logicflow/extension')]);
  if (disposed || !containerRef.value) return;
  const LogicFlowCtor: any = (core as any).default || core;
  const plugins: any[] = [];
  if ((ext as any).Control) plugins.push((ext as any).Control);
  if (props.editable && (ext as any).SelectionSelect) plugins.push((ext as any).SelectionSelect);

  const lf = new LogicFlowCtor({
    container: containerRef.value,
    grid: { size: 20, visible: true, type: 'dot' },
    keyboard: { enabled: props.editable },
    isSilentMode: !props.editable,
    snapline: true,
    history: true,
    adjustEdge: props.editable,
    edgeType: LF_EDGE_TYPE,
    plugins,
  });
  registerAiNodes(lf);
  registerAiEdge(lf);
  lf.setZoomMiniSize?.(0.1);
  lf.setZoomMaxSize?.(2);

  // 操作项注册进 LogicFlow Control 面板（右上角统一入口）
  if (lf.extension?.control) {
    const control = lf.extension.control;
    control.addItem({
      key: 'lk-validate',
      iconClass: 'lk-ic-validate',
      title: $t('ai.designer.validate_action'),
      text: $t('ai.designer.validate'),
      onClick: () => {
        props.actions?.validate?.();
        problemRef.value?.expand();
      },
    });
    control.addItem({
      key: 'lk-save',
      iconClass: 'lk-ic-save',
      title: $t('ai.designer.save_draft'),
      text: $t('ai.common.save'),
      onClick: () => props.actions?.save?.(),
    });
    control.addItem({
      key: 'lk-triggers',
      iconClass: 'lk-ic-triggers',
      title: $t('ai.designer.trigger_config'),
      text: $t('ai.flow.trigger'),
      onClick: () => props.actions?.triggers?.(),
    });
    control.addItem({
      key: 'lk-runs',
      iconClass: 'lk-ic-runs',
      title: $t('ai.usage.run_records'),
      text: $t('ai.usage.run_records'),
      onClick: () => props.actions?.runs?.(),
    });
    control.addItem({
      key: 'lk-run',
      iconClass: 'lk-ic-run',
      title: $t('ai.flow.run_flow'),
      text: $t('ai.common.run'),
      onClick: () => props.actions?.run?.(),
    });
    if (props.editable) {
      control.addItem({
        key: 'lk-publish',
        iconClass: 'lk-ic-publish',
        title: props.flowStatus === 'enabled' ? $t('ai.flow.disable_flow') : $t('ai.flow.enable_flow'),
        text: props.flowStatus === 'enabled' ? $t('ai.common.disable') : $t('ai.common.enable'),
        onClick: () => props.actions?.togglePublish?.(),
      });
      control.addItem({
        key: 'lk-delete',
        iconClass: 'lk-ic-delete',
        title: $t('ai.designer.delete_selection'),
        text: $t('ai.common.delete'),
        onClick: () => {
          try {
            const sel = lf.getSelectElements?.() || { nodes: [], edges: [] };
            for (const e of sel.edges || []) lf.deleteEdge(e.id);
            for (const n of sel.nodes || []) lf.deleteNode(n.id);
          } catch {
            /* ignore */
          }
        },
      });
    }
    try {
      if (control.domContainer) control.render(null, control.domContainer);
    } catch {
      /* ignore */
    }
  }

  lfRef.value = lf;
  bindEvents(lf);
  syncControlState();
  await renderGraph(props.graph);
  ready.value = true;

  resizeObserver = new ResizeObserver(() => {
    try {
      lf.resize();
    } catch {
      /* ignore */
    }
  });
  resizeObserver.observe(containerRef.value);
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown);
  window.addEventListener('pointerdown', onWindowPointerDown, true);
  void initCanvas();
});

onBeforeUnmount(() => {
  disposed = true;
  window.removeEventListener('keydown', onWindowKeydown);
  window.removeEventListener('pointerdown', onWindowPointerDown, true);
  closeContextMenu();
  resizeObserver?.disconnect();
  try {
    lfRef.value?.destroy?.();
  } catch {
    /* ignore */
  }
  lfRef.value = null;
});

defineExpose({
  getGraph: currentGraph,
  locate,
  focusIssue: (issue: TopoIssue) => locate(issue),
  redirectEdgeForNewHandle: (edgeId: string, srcKind: FlowNodeKind) => {
    if (srcKind === 'condition') {
      applyEdgeText(edgeId, 'true', '');
    }
  },
});
</script>

<template>
  <div class="lk-designer">
    <Palette :editable="editable" @start-drag="onPaletteDrag" />
    <div class="lk-canvas-wrap">
      <div ref="containerRef" class="lk-canvas"></div>
      <div v-if="$slots.meta" class="lk-canvas-meta">
        <slot name="meta"></slot>
      </div>
      <div v-if="!ready" class="lk-canvas-loading">{{ $t('ai.designer.canvas_loading') }}</div>
      <ProblemPanel ref="problemRef" :issues="issues" @locate="locate" />
    </div>
    <PropertyDrawer
      ref="drawerRef"
      :editable="editable"
      :options="options"
      :available-vars="availableVars"
      @apply-node="onApplyNode"
      @apply-edge="onApplyEdge"
    />
    <Teleport to="body">
      <div
        v-if="contextMenu.visible"
        class="lk-context-menu"
        :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
        @click.stop
        @contextmenu.prevent
        @pointerdown.stop
      >
        <button type="button" class="lk-context-item" @click="contextMenuEdit">
          {{ contextMenu.kind === 'node' ? $t('ai.designer.edit_node') : $t('ai.designer.edit_edge') }}
        </button>
        <button type="button" class="lk-context-item danger" @click="contextMenuDelete">
          {{ contextMenu.kind === 'node' ? $t('ai.designer.delete_node') : $t('ai.designer.delete_edge') }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.lk-designer {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  border-radius: 10px;
  overflow: hidden;
}
.lk-canvas-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
}
.lk-canvas {
  width: 100%;
  height: 100%;
}
.lk-canvas-meta {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 560px);
  padding: 4px 10px;
  background: rgb(255 255 255 / 92%);
  border-radius: 8px;
  box-shadow: 0 0 8px rgb(217 217 217 / 70%);
  box-sizing: border-box;
}
:deep(.lf-control) {
  margin-right: 8px;
}
:deep(.lf-control-item) {
  margin: 0 2px;
  padding: 5px 4px;
}
:deep(.lf-control-text) {
  margin-top: 4px;
  font-size: 11px;
}
.lk-canvas-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #86909c;
  font-size: 13px;
  pointer-events: none;
}
.lk-context-menu {
  position: fixed;
  z-index: 4000;
  min-width: 132px;
  padding: 4px;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 12%);
}
.lk-context-item {
  display: block;
  width: 100%;
  padding: 7px 10px;
  font-size: 13px;
  line-height: 1.4;
  color: #1d2129;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}
.lk-context-item:hover {
  background: #f2f3f5;
}
.lk-context-item.danger {
  color: #f53f3f;
}
.lk-context-item.danger:hover {
  background: #ffece8;
}
:deep(.lf-control-item i[class^='lk-ic-']) {
  background-color: currentColor;
  background-image: none;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-position: center;
  -webkit-mask-size: 16px 16px;
  mask-repeat: no-repeat;
  mask-position: center;
  mask-size: 16px 16px;
}
:deep(.lk-ic-validate) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
}
:deep(.lk-ic-save) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z'/%3E%3Cpath d='M17 21v-8H7v8'/%3E%3Cpath d='M7 3v5h8'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z'/%3E%3Cpath d='M17 21v-8H7v8'/%3E%3Cpath d='M7 3v5h8'/%3E%3C/svg%3E");
}
:deep(.lk-ic-triggers) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M13 2 3 14h9l-1 8 10-12h-9l1-8z'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M13 2 3 14h9l-1 8 10-12h-9l1-8z'/%3E%3C/svg%3E");
}
:deep(.lk-ic-runs) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 12a9 9 0 1 0 3-6.7L3 8'/%3E%3Cpath d='M3 3v5h5'/%3E%3Cpath d='M12 7v5l4 2'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 12a9 9 0 1 0 3-6.7L3 8'/%3E%3Cpath d='M3 3v5h5'/%3E%3Cpath d='M12 7v5l4 2'/%3E%3C/svg%3E");
}
:deep(.lk-ic-run) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 4v16l13-8z'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 4v16l13-8z'/%3E%3C/svg%3E");
}
:deep(.lk-ic-publish) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18.36 6.64a9 9 0 1 1-12.73 0'/%3E%3Cpath d='M12 2v10'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18.36 6.64a9 9 0 1 1-12.73 0'/%3E%3Cpath d='M12 2v10'/%3E%3C/svg%3E");
}
:deep(.lk-ic-delete) {
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 6h18'/%3E%3Cpath d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/%3E%3Cpath d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 6h18'/%3E%3Cpath d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6'/%3E%3Cpath d='M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'/%3E%3C/svg%3E");
}
</style>
