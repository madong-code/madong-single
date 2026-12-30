import type { FlowNodeKind } from '../types';

import { h, RectNode, RectNodeModel } from '@logicflow/core';

import { $t } from '#/locales';

import { lfTypeOf, NODE_KINDS, NODE_META } from '../types';

function truncate(text: string, max = 16): string {
  const value = String(text || '').replaceAll(/\s+/g, ' ').trim();
  if (!value) return '';
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function nodeSummary(kind: FlowNodeKind, config: Record<string, any>): string {
  switch (kind) {
    case 'condition': {
      return truncate(
        `${config?.left || '?'} ${config?.operator || 'eq'} ${config?.right || '?'}`,
        18,
      );
    }
    case 'confirm': {
      return truncate(String(config?.title || config?.content || ''), 18) || $t('ai.designer.wait_confirm');
    }
    case 'delay': {
      return $t('ai.designer.wait_seconds', { n: Number(config?.seconds ?? 1) });
    }
    case 'end': {
      const count = Array.isArray(config?.outputs) ? config.outputs.length : 0;
      return count > 0 ? $t('ai.designer.output_vars', { count }) : $t('ai.designer.no_output_var');
    }
    case 'http': {
      return config?.url
        ? `${config?.method || 'GET'} ${truncate(String(config.url), 18)}`
        : $t('ai.designer.no_url');
    }
    case 'knowledge': {
      return truncate(String(config?.query || ''), 18) || $t('ai.designer.no_query');
    }
    case 'llm': {
      return truncate(String(config?.prompt || ''), 18) || $t('ai.designer.no_prompt');
    }
    case 'set': {
      return config?.variable
        ? `${config.variable} = ${truncate(String(config?.value ?? ''), 12)}`
        : $t('ai.designer.no_var_name');
    }
    case 'start': {
      const count = Array.isArray(config?.inputs) ? config.inputs.length : 0;
      return count > 0 ? $t('ai.designer.input_vars', { count }) : $t('ai.designer.no_input_vars');
    }
    case 'template': {
      return (
        truncate(String(config?.template || ''), 18) ||
        $t('ai.designer.output_to', { key: config?.output_key || 'template_output' })
      );
    }
    case 'tool': {
      return truncate(String(config?.tool_code || ''), 18) || $t('ai.designer.no_tool');
    }
    default: {
      return '';
    }
  }
}

function makeModel(kind: FlowNodeKind) {
  return class AiNodeModel extends RectNodeModel {
    override getConnectedSourceRules() {
      const rules = super.getConnectedSourceRules();
      if (kind === 'end') {
        rules.push({
          message: $t('ai.designer.end_no_outgoing'),
          validate: () => false,
        });
        return rules;
      }
      rules.push({
        message: $t('ai.designer.no_self_connect'),
        validate: (source: any, target: any) => source.id !== target.id,
      });
      if (kind === 'condition') {
        rules.push({
          message: $t('ai.designer.branch_max_two_edges'),
          validate: (source: any, _target: any, model?: any) => {
            const graphModel = model?.graphModel || (source as any)?.graphModel;
            const edges = graphModel?.edges || [];
            return (
              edges.filter((e: any) => e.sourceNodeId === source.id).length < 2
            );
          },
        });
      } else {
        rules.push({
          message: $t('ai.designer.one_out_edge'),
          validate: (source: any, _target: any, model?: any) => {
            const graphModel = model?.graphModel || (source as any)?.graphModel;
            const edges = graphModel?.edges || [];
            return (
              edges.filter((e: any) => e.sourceNodeId === source.id).length === 0
            );
          },
        });
      }
      return rules;
    }

    override getConnectedTargetRules() {
      const rules = super.getConnectedTargetRules();
      if (kind === 'start') {
        rules.push({
          message: $t('ai.designer.start_no_in'),
          validate: () => false,
        });
      }
      return rules;
    }

    override getNodeStyle() {
      const style = super.getNodeStyle();
      const meta = NODE_META[kind];
      style.fill = meta?.bg || '#f2f3f5';
      style.stroke = meta?.color || '#86909c';
      style.strokeWidth = this.isSelected ? 2.4 : 1.2;
      return style;
    }

    override getTextStyle() {
      const style = super.getTextStyle();
      style.color = 'transparent';
      return style;
    }

    override setAttributes() {
      this.width = kind === 'condition' ? 184 : 204;
      this.height = 68;
      this.radius = 12;
    }
  };
}

function makeView(kind: FlowNodeKind) {
  return class AiNodeView extends RectNode {
    override getShape() {
      const { model } = this.props as any;
      const { x, y, width, height } = model;
      const meta = NODE_META[kind];
      const biz = (model.properties as any)?.biz || {};
      const name = truncate(
        String(biz.name || model.text?.value || meta?.label || kind),
        15,
      );
      const config = (biz.config || {}) as Record<string, any>;
      const summary = truncate(
        `${meta?.label || kind}${nodeSummary(kind, config) ? ` · ${nodeSummary(kind, config)}` : ''}`,
        24,
      );
      const style = model.getNodeStyle();
      const left = x - width / 2;
      const top = y - height / 2;
      const iconX = left + 14;
      const iconY = y - 16;
      return h('g', {}, [
        h('title', {}, `${meta?.label || kind}：${name}\n${summary}`),
        h('rect', {
          ...style,
          x: left,
          y: top,
          width,
          height,
          rx: 12,
          ry: 12,
        }),
        h('rect', {
          x: iconX,
          y: iconY,
          width: 32,
          height: 32,
          rx: 9,
          ry: 9,
          fill: '#fff',
          stroke: meta?.color || '#86909c',
          strokeWidth: 1,
          strokeOpacity: 0.35,
        }),
        h(
          'text',
          {
            x: iconX + 16,
            y: iconY + 22,
            fontSize: 16,
            textAnchor: 'middle',
            fill: meta?.color || '#4e5969',
          },
          meta?.icon || '●',
        ),
        h(
          'text',
          {
            x: left + 56,
            y: y - 4,
            fontSize: 13,
            fontWeight: 600,
            fill: '#1f2329',
          },
          name,
        ),
        h(
          'text',
          {
            x: left + 56,
            y: y + 15,
            fontSize: 11,
            fill: '#86909c',
          },
          summary,
        ),
        h('circle', {
          cx: left + width,
          cy: y,
          r: 4,
          fill: meta?.color || '#86909c',
          stroke: '#fff',
          strokeWidth: 1.5,
        }),
      ]);
    }
  };
}

export function registerAiNodes(lf: any): void {
  for (const kind of NODE_KINDS) {
    lf.register({
      type: lfTypeOf(kind),
      view: makeView(kind),
      model: makeModel(kind),
    });
  }
}
