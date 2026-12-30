import type { FlowGraph, FlowGraphEdge, FlowGraphNode, FlowNodeKind } from './types';

import { $t } from '#/locales';

import { isFlowNodeKind, kindOfLfType, LF_EDGE_TYPE, lfTypeOf, NODE_META } from './types';

/** 后端 graph JSON → LogicFlow 画布数据 */
export function graphToLf(graph: FlowGraph | null | undefined): { edges: any[]; nodes: any[]; } {
  const g = graph || { nodes: [], edges: [] };
  const nodes = (g.nodes || []).map((n, i) => {
    const kind: FlowNodeKind = isFlowNodeKind(n.type) ? n.type : 'llm';
    const name = n.name || NODE_META[kind]?.label || kind;
    return {
      id: String(n.id),
      type: lfTypeOf(kind),
      x: n.position?.x ?? 180 + (i % 4) * 220,
      y: n.position?.y ?? 140 + Math.floor(i / 4) * 130,
      text: name,
      properties: {
        biz: {
          type: kind,
          name,
          config: n.config && typeof n.config === 'object' ? n.config : {},
        },
      },
    };
  });
  const edges = (g.edges || [])
    .filter((e) => e && e.source && e.target)
    .map((e, i) => {
      const id = e.id || `e_${e.source}_${e.target}_${i}`;
      const handle = e.sourceHandle ? String(e.sourceHandle) : null;
      return {
        id,
        type: LF_EDGE_TYPE,
        sourceNodeId: String(e.source),
        targetNodeId: String(e.target),
        text: handle === 'true' ? $t('ai.common.yes') : handle === 'false' ? $t('ai.common.no') : (e.label || ''),
        properties: {
          biz: {
            id,
            sourceHandle: handle,
            label: e.label || '',
          },
        },
      };
    });
  return { nodes, edges };
}

/** LogicFlow 画布数据 → 后端 graph JSON */
export function lfToGraph(lf: any): FlowGraph {
  const data = lf?.getGraphData?.() || { nodes: [], edges: [] };
  const nodes: FlowGraphNode[] = (data.nodes || []).map((n: any) => {
    const biz = n.properties?.biz || {};
    const kind: FlowNodeKind = isFlowNodeKind(String(biz.type || '')) ? biz.type : kindOfLfType(n.type);
    return {
      id: String(n.id),
      type: kind,
      name: String(biz.name ?? n.text ?? NODE_META[kind]?.label ?? kind),
      position: { x: Math.round(Number(n.x || 0)), y: Math.round(Number(n.y || 0)) },
      config: biz.config && typeof biz.config === 'object' ? biz.config : {},
    };
  });
  const edges: FlowGraphEdge[] = (data.edges || [])
    .filter((e: any) => e.sourceNodeId && e.targetNodeId)
    .map((e: any, i: number) => {
      const biz = e.properties?.biz || {};
      const out: FlowGraphEdge = {
        id: String(e.id || `e_${i}`),
        source: String(e.sourceNodeId),
        target: String(e.targetNodeId),
      };
      if (biz.sourceHandle) {
        out.sourceHandle = String(biz.sourceHandle);
      }
      if (biz.label) {
        out.label = String(biz.label);
      }
      return out;
    });
  return { nodes, edges };
}
