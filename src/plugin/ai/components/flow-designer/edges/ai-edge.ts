import { PolylineEdge, PolylineEdgeModel } from '@logicflow/core';

import { LF_EDGE_TYPE } from '../types';

const HANDLE_COLOR: Record<string, string> = {
  true: '#00b42a',
  false: '#f53f3f',
};

export class AiEdgeModel extends PolylineEdgeModel {
  override getEdgeStyle() {
    const style = super.getEdgeStyle();
    const biz = (this.properties as any)?.biz || {};
    const handle = String(biz.sourceHandle || '');
    style.stroke = HANDLE_COLOR[handle] || '#86909c';
    style.strokeWidth = 1.6;
    if (handle) {
      style.strokeDasharray = handle === 'false' ? '6,4' : '';
    }
    return style;
  }

  override getTextStyle() {
    const style = super.getTextStyle();
    const biz = (this.properties as any)?.biz || {};
    style.fontSize = 11;
    style.fill = HANDLE_COLOR[String(biz.sourceHandle || '')] || '#4e5969';
    return style;
  }

  override setAttributes() {
    this.offset = 22;
  }
}

export class AiEdgeView extends PolylineEdge {}

export function registerAiEdge(lf: any): void {
  lf.register({ type: LF_EDGE_TYPE, view: AiEdgeView, model: AiEdgeModel });
}
