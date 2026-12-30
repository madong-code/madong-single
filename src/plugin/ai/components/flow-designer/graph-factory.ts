import type { FlowGraph, FlowGraphNode, FlowNodeKind } from './types';

import { $t } from '#/locales';

import { NODE_META } from './types';

let seq = 0;

export function genNodeId(kind: FlowNodeKind): string {
  seq += 1;
  return `tmp_${kind}_${Date.now().toString(36)}_${seq}`;
}

export function defaultConfig(kind: FlowNodeKind): Record<string, any> {
  switch (kind) {
    case 'condition': {
      return { left: '', operator: 'eq', right: '' };
    }
    case 'confirm': {
      return { title: $t('ai.assistant.confirm_execute'), content: '' };
    }
    case 'delay': {
      return { seconds: 3 };
    }
    case 'end': {
      return { outputs: [] };
    }
    case 'http': {
      return {
        method: 'GET',
        url: '',
        headers: '{}',
        body: '',
        timeout: 15,
        output_key: 'http_output',
      };
    }
    case 'knowledge': {
      return { query: '', kb_ids: [], top_k: 4, output_key: 'knowledge' };
    }
    case 'llm': {
      return {
        model_id: 0,
        agent_id: 0,
        prompt: '',
        output_key: 'llm_output',
      };
    }
    case 'set': {
      return { variable: 'my_var', value: '' };
    }
    case 'start': {
      return { inputs: [] };
    }
    case 'template': {
      return { template: '', output_key: 'template_output' };
    }
    case 'tool': {
      return { tool_code: '', args: '{}', output_key: 'tool_output' };
    }
    default: {
      return {};
    }
  }
}

export function createDefaultNode(
  kind: FlowNodeKind,
  x = 160,
  y = 160,
  id?: string,
): FlowGraphNode {
  return {
    id: id || genNodeId(kind),
    type: kind,
    name: NODE_META[kind]?.label || kind,
    position: { x: Math.round(x), y: Math.round(y) },
    config: defaultConfig(kind),
  };
}

export function createStarterGraph(): FlowGraph {
  const start = createDefaultNode('start', 140, 160, 'n_start');
  const end = createDefaultNode('end', 560, 160, 'n_end');
  return {
    nodes: [start, end],
    edges: [{ source: 'n_start', target: 'n_end' }],
  };
}
