import { computed } from 'vue';

import { $t } from '#/locales';
import { useSiteConfigStore } from '#/store/modules/site-config';

/**
 * 后台 AI 助手品牌名称统一跟随系统「站点设置」的站点名称；
 * 站点名称未配置时回退为「AI助手」。
 */
export const brandDisplayName = computed(() => {
  const configured = String(
    useSiteConfigStore().getCurrentConfig().title || '',
  ).trim();
  return configured || $t('ai.common.brand');
});
