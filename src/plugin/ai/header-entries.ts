import type { HeaderEntry } from '#/core/layouts/header-entry/types';

import { markRaw } from 'vue';

import AiHeaderEntry from './components/ai-header-entry.vue';

/**
 * AI助手 后台入口：注册到顶部 Header（header-right-170 slot）。
 * 不再使用右下角悬浮按钮；面板由组件自身在按钮下方弹出。
 */
const entries: HeaderEntry[] = [
  {
    id: 'plugin:ai:assistant',
    renderAs: 'component',
    order: 150,
    permissions: ['ai:assistant:use'],
    component: {
      is: markRaw(AiHeaderEntry),
    },
  },
];

export default entries;
