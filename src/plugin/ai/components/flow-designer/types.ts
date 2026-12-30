import { $t } from '#/locales';
export type FlowNodeKind =
  | 'condition'
  | 'confirm'
  | 'delay'
  | 'end'
  | 'http'
  | 'knowledge'
  | 'llm'
  | 'set'
  | 'start'
  | 'template'
  | 'tool';

export interface FlowGraphPosition {
  x: number;
  y: number;
}

export interface FlowGraphNode {
  id: string;
  type: FlowNodeKind;
  name: string;
  position?: FlowGraphPosition;
  config: Record<string, any>;
}

export interface FlowGraphEdge {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: null | string;
  label?: string;
}

export interface FlowGraph {
  nodes: FlowGraphNode[];
  edges: FlowGraphEdge[];
}

export interface TopoIssue {
  level: 'error' | 'warning';
  node_id?: string;
  edge_id?: string;
  message: string;
}

export interface DesignerOptions {
  models: Array<{ id: string; model_code?: string; name: string; }>;
  agents: Array<{ id: string; name: string }>;
  tools: Array<{ code: string; name: string; risk_level?: number }>;
  kbs: Array<{ id: string; name: string }>;
}

export const LF_EDGE_TYPE = 'lk:edge';

export const NODE_KINDS: FlowNodeKind[] = [
  'start',
  'llm',
  'knowledge',
  'tool',
  'condition',
  'delay',
  'set',
  'template',
  'confirm',
  'http',
  'end',
];

export const NODE_META: Record<
  FlowNodeKind,
  { bg: string; color: string; desc: string; icon: string; label: string; }
> = {
  start: {
    label: $t('ai.common.start'),
    icon: '▶',
    color: '#00b42a',
    bg: '#e8ffea',
    desc: $t('ai.designer.node_start_desc'),
  },
  llm: {
    label: $t('ai.designer.node_llm'),
    icon: '✦',
    color: '#6366f1',
    bg: '#eef0ff',
    desc: $t('ai.designer.node_llm_desc'),
  },
  knowledge: {
    label: $t('ai.designer.node_kb'),
    icon: '📚',
    color: '#14c9c9',
    bg: '#e8fffb',
    desc: $t('ai.designer.node_kb_desc'),
  },
  tool: {
    label: $t('ai.usage.tool_calls'),
    icon: '🔧',
    color: '#f7ba1e',
    bg: '#fffbe8',
    desc: $t('ai.designer.node_tool_desc'),
  },
  condition: {
    label: $t('ai.designer.node_branch'),
    icon: '◆',
    color: '#ff7d00',
    bg: '#fff7e8',
    desc: $t('ai.designer.node_branch_desc'),
  },
  delay: {
    label: $t('ai.designer.node_wait'),
    icon: '⏱',
    color: '#722ed1',
    bg: '#f5e8ff',
    desc: $t('ai.designer.node_wait_desc'),
  },
  set: {
    label: $t('ai.designer.node_assign'),
    icon: '✎',
    color: '#0fc6c2',
    bg: '#e8fffb',
    desc: $t('ai.designer.node_assign_desc'),
  },
  template: {
    label: $t('ai.designer.node_template'),
    icon: '≡',
    color: '#3491fa',
    bg: '#e8f3ff',
    desc: $t('ai.designer.node_template_desc'),
  },
  confirm: {
    label: $t('ai.designer.node_confirm'),
    icon: '✋',
    color: '#f53f3f',
    bg: '#ffece8',
    desc: $t('ai.designer.node_confirm_desc'),
  },
  http: {
    label: $t('ai.designer.node_http'),
    icon: '🌐',
    color: '#165dff',
    bg: '#e8f3ff',
    desc: $t('ai.designer.node_http_desc'),
  },
  end: {
    label: $t('ai.common.end'),
    icon: '■',
    color: '#4e5969',
    bg: '#f2f3f5',
    desc: $t('ai.designer.node_end_desc'),
  },
};

export const NODE_GROUPS: Array<{
  items: FlowNodeKind[];
  key: string;
  label: string;
}> = [
  { key: 'basic', label: $t('ai.designer.group_basic'), items: ['start', 'end'] },
  { key: 'ai', label: $t('ai.designer.group_ai'), items: ['llm', 'knowledge', 'tool'] },
  {
    key: 'logic',
    label: $t('ai.designer.group_control'),
    items: ['condition', 'delay', 'set', 'template', 'confirm'],
  },
  { key: 'integration', label: $t('ai.designer.group_external'), items: ['http'] },
];

export function lfTypeOf(kind: FlowNodeKind): string {
  return `lk:${kind}`;
}

export function kindOfLfType(type: string): FlowNodeKind {
  const k = String(type || '').replace(/^lk:/, '');
  return (NODE_KINDS as string[]).includes(k) ? (k as FlowNodeKind) : 'llm';
}

export function isFlowNodeKind(value: string): value is FlowNodeKind {
  return (NODE_KINDS as string[]).includes(value);
}
