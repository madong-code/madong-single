import AntDesignIcons from './ant-design.json';

import { addCollection } from '#/core/design/icons';

/**
 * 离线图标集合（子集化）
 *
 * 原方案：@iconify/json 全量导入 ant-design (680KB)、lucide (544KB)、carbon (1.2MB)、
 * ic (4.3MB)、logos (7.2MB)、ri (1.1MB) → build 后 load-offline chunk 膨胀到 15MB。
 *
 * 优化后：
 *   1. ant-design：从全量 830 图标 → 业务实际使用的 34 个（20KB）
 *   2. lucide/carbon/ic/logos/ri：业务零使用，从离线包移除
 *
 * 运行时 Icon 组件渲染逻辑：
 *   - 离线包中已注册的图标 → 直接用 addCollection 缓存的 svg path 渲染（零网络）
 *   - 未注册的 → 自动 fetch https://api.iconify.design/{prefix}/{name}.svg 动态加载
 *
 * icon-picker 列表来自 api.iconify.design CDN，本身就是在线逻辑，不受离线包影响。
 */
addCollection(AntDesignIcons);
