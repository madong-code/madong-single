import type { FlowGraph, FlowGraphNode, TopoIssue } from './types';

import { $t } from '#/locales';

import { isFlowNodeKind } from './types';

/** 前端拓扑校验（与后端 06 §5.3 同口径，草稿可保存、启用前必须通过） */
export function validateTopology(graph: FlowGraph): TopoIssue[] {
  const issues: TopoIssue[] = [];
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  if (nodes.length === 0) {
    issues.push({ level: 'error', message: $t('ai.designer.need_start_end') });
    return issues;
  }
  if (nodes.length > 30) {
    issues.push({ level: 'error', message: $t('ai.designer.max_nodes') });
  }

  const map = new Map<string, FlowGraphNode>();
  for (const n of nodes) {
    if (!n.id) {
      issues.push({ level: 'error', message: $t('ai.designer.empty_node_id') });
      continue;
    }
    if (map.has(n.id)) {
      issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.duplicate_node_id', { id: n.id }) });
    }
    map.set(n.id, n);
    if (!isFlowNodeKind(n.type)) {
      issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.unknown_node_type_value', { type: n.type }) });
    }
  }

  const starts = nodes.filter((n) => n.type === 'start');
  const ends = nodes.filter((n) => n.type === 'end');
  if (starts.length !== 1) {
    issues.push({ level: 'error', message: $t('ai.designer.exactly_one_start', { count: starts.length }) });
  }
  if (ends.length !== 1) {
    issues.push({ level: 'error', message: $t('ai.designer.exactly_one_end', { count: ends.length }) });
  }

  const outMap = new Map<string, typeof edges>();
  const inMap = new Map<string, typeof edges>();
  const seenPair = new Set<string>();
  for (const e of edges) {
    if (!map.has(e.source) || !map.has(e.target)) {
      issues.push({ level: 'error', edge_id: e.id, message: $t('ai.designer.edge_missing_target') });
      continue;
    }
    if (e.source === e.target) {
      issues.push({ level: 'error', edge_id: e.id, node_id: e.source, message: $t('ai.designer.no_self_connect') });
    }
    const pairKey = `${e.source}->${e.target}:${e.sourceHandle || ''}`;
    if (seenPair.has(pairKey)) {
      issues.push({ level: 'error', edge_id: e.id, message: $t('ai.designer.duplicate_edge') });
    }
    seenPair.add(pairKey);
    if (!outMap.has(e.source)) outMap.set(e.source, []);
    outMap.get(e.source)!.push(e);
    if (!inMap.has(e.target)) inMap.set(e.target, []);
    inMap.get(e.target)!.push(e);
  }

  const startId = starts[0]?.id;
  const endId = ends[0]?.id;
  if (startId && (inMap.get(startId)?.length || 0) > 0) {
    issues.push({ level: 'error', node_id: startId, message: $t('ai.designer.start_no_in') });
  }
  if (endId && (outMap.get(endId)?.length || 0) > 0) {
    issues.push({ level: 'error', node_id: endId, message: $t('ai.designer.end_no_out') });
  }

  for (const n of nodes) {
    const out = outMap.get(n.id) || [];
    if (n.type === 'condition') {
      const handles = new Set(out.map((e) => String(e.sourceHandle || '')));
      if (!handles.has('true') || !handles.has('false')) {
        issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.branch_needs_both') });
      }
      const dupTrue = out.filter((e) => e.sourceHandle === 'true').length;
      const dupFalse = out.filter((e) => e.sourceHandle === 'false').length;
      if (dupTrue > 1 || dupFalse > 1) {
        issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.branch_single_edge') });
      }
      for (const e of out) {
        if (e.sourceHandle && !['false', 'true'].includes(e.sourceHandle)) {
          issues.push({ level: 'error', edge_id: e.id, node_id: n.id, message: $t('ai.designer.branch_edge_label') });
        }
      }
    } else if (n.type !== 'end' && out.length > 1) {
      issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.one_out_edge') });
    }
  }

  // 可达性 + 成环检测
  if (startId) {
    const reachable = new Set<string>();
    const stack = [startId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (reachable.has(cur)) continue;
      reachable.add(cur);
      for (const e of outMap.get(cur) || []) {
        if (!reachable.has(e.target)) stack.push(e.target);
      }
    }
    for (const n of nodes) {
      if (!reachable.has(n.id)) {
        issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.node_unreachable', { node: n.name || n.id }) });
      }
    }
  }
  if (endId) {
    const canReachEnd = new Set<string>();
    const stack = [endId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (canReachEnd.has(cur)) continue;
      canReachEnd.add(cur);
      for (const e of inMap.get(cur) || []) {
        if (!canReachEnd.has(e.source)) stack.push(e.source);
      }
    }
    for (const n of nodes) {
      if (!canReachEnd.has(n.id)) {
        issues.push({ level: 'error', node_id: n.id, message: $t('ai.designer.node_no_exit', { node: n.name || n.id }) });
      }
    }
  }

  // 三色 DFS 判环
  const color = new Map<string, number>();
  let hasCycle = false;
  const dfs = (id: string): void => {
    color.set(id, 1);
    for (const e of outMap.get(id) || []) {
      const c = color.get(e.target) || 0;
      if (c === 1) {
        hasCycle = true;
        issues.push({ level: 'error', node_id: id, message: $t('ai.designer.cycle_detected') });
      } else if (c === 0) {
        dfs(e.target);
      }
    }
    color.set(id, 2);
  };
  for (const n of nodes) {
    if (!color.get(n.id)) dfs(n.id);
  }
  if (hasCycle && !issues.some((i) => i.message.includes($t('ai.common.cycle')))) {
    issues.push({ level: 'error', message: $t('ai.designer.cycle_short') });
  }

  // 节点配置完整性（warning 级别，草稿可保存）
  const knownVars = new Set<string>();
  for (const n of nodes) {
    if (n.type === 'start') {
      for (const inp of n.config?.inputs || []) {
        if (inp?.key) knownVars.add(String(inp.key));
      }
    }
  }
  for (const n of nodes) {
    if (n.type === 'llm' && !String(n.config?.prompt || '').trim()) {
      issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_prompt', { node: n.name }) });
    }
    if (n.type === 'tool' && !String(n.config?.tool_code || '').trim()) {
      issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_tool', { node: n.name }) });
    }
    if (n.type === 'confirm' && !String(n.config?.content || '').trim()) {
      issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_confirm', { node: n.name }) });
    }
    if (n.type === 'http') {
      const url = String(n.config?.url || '').trim();
      if (!url) {
        issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_url', { node: n.name }) });
      } else if (!/^(https?:\/\/|\{\{)/i.test(url)) {
        issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_bad_url', { node: n.name }) });
      }
    }
    if (n.type === 'set' && !String(n.config?.variable || '').trim()) {
      issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_var', { node: n.name }) });
    }
    if (n.type === 'template' && !String(n.config?.template || '').trim()) {
      issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_template', { node: n.name }) });
    }
    if (['http', 'knowledge', 'llm', 'template', 'tool'].includes(n.type)) {
      const key = String(n.config?.output_key || '').trim();
      if (key) knownVars.add(key);
      else if (n.type !== 'tool') {
        issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_missing_output', { node: n.name }) });
      }
    }
    if (n.type === 'set') {
      const variable = String(n.config?.variable || '').replaceAll(/[^a-zA-Z0-9_]/g, '');
      if (variable) knownVars.add(variable);
    }
  }
  for (const n of nodes) {
    const texts: string[] = [];
    if (n.type === 'llm') texts.push(String(n.config?.prompt || ''));
    if (n.type === 'knowledge') texts.push(String(n.config?.query || ''));
    if (n.type === 'tool') texts.push(String(n.config?.args || ''));
    if (n.type === 'confirm') texts.push(String(n.config?.content || ''));
    if (n.type === 'condition') texts.push(String(n.config?.left || ''), String(n.config?.right || ''));
    if (n.type === 'http') texts.push(String(n.config?.url || ''), String(n.config?.body || ''), typeof n.config?.headers === 'string' ? n.config.headers : '');
    if (n.type === 'set') texts.push(String(n.config?.value || ''));
    if (n.type === 'template') texts.push(String(n.config?.template || ''));
    for (const text of texts) {
      const matches = text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g);
      for (const m of matches) {
        const name = m[1] || '';
        if (name && !knownVars.has(name)) {
          issues.push({ level: 'warning', node_id: n.id, message: $t('ai.designer.node_undefined_var', { node: n.name, name }) });
        }
      }
    }
  }

  return issues;
}
