import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import ElementPlus from 'unplugin-element-plus/vite';

import { loadEnv } from 'vite';

import { defineConfig } from './build/vite';
import { madongHeaderEntriesPlugin } from './build/vite/plugins/header-entries';
import { viteVisualFormElementPlusPlugin } from './build/vite/plugins/visual-form';

const DEV_WATCH_PAUSE_FILE =
  process.env.MADONG_DEV_WATCH_PAUSE_FILE ||
  fileURLToPath(
    new URL('node_modules/.cache/madong/dev-watch-paused', import.meta.url),
  );

const WATCH_PAUSE_TTL_MS = 3 * 60 * 1000;

/** 哨兵有效才暂停；进程异常退出留下的过期哨兵会被清理，避免长期不监听 */
function isWatchPaused(): boolean {
  if (!existsSync(DEV_WATCH_PAUSE_FILE)) return false;
  let fresh = false;
  try {
    fresh = Date.now() - statSync(DEV_WATCH_PAUSE_FILE).mtimeMs < 10_000;
    const raw = readFileSync(DEV_WATCH_PAUSE_FILE, 'utf8').trim();
    if (raw.startsWith('{')) {
      const info = JSON.parse(raw) as { expires_at?: number };
      if (
        typeof info.expires_at === 'number' &&
        info.expires_at * 1000 > Date.now()
      )
        return true;
    } else if (/^\d+$/.test(raw)) {
      if (
        Date.now() - statSync(DEV_WATCH_PAUSE_FILE).mtimeMs <
        WATCH_PAUSE_TTL_MS
      )
        return true;
    } else if (fresh) {
      return true;
    }
  } catch {
    if (fresh) return true;
  }
  try {
    unlinkSync(DEV_WATCH_PAUSE_FILE);
  } catch {
    // 清理失败下次事件仍会重试
  }
  return false;
}

const ELEMENT_PLUS_COMPONENTS_DIR = fileURLToPath(
  new URL('node_modules/element-plus/es/components', import.meta.url),
);
// 预构建全部 Element Plus 组件样式：避免点击新菜单发现新依赖时 Vite 触发整页 reload
const ELEMENT_PLUS_STYLE_DEPS = existsSync(ELEMENT_PLUS_COMPONENTS_DIR)
  ? readdirSync(ELEMENT_PLUS_COMPONENTS_DIR, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          existsSync(
            join(ELEMENT_PLUS_COMPONENTS_DIR, entry.name, 'style/css.mjs'),
          ),
      )
      .map((entry) => `element-plus/es/components/${entry.name}/style/css`)
  : [];
const VISUAL_FORM_UMD_PATH = fileURLToPath(
  new URL('lib/visual-form/designer.umd.js', import.meta.url),
);

export default defineConfig(async (config) => {
  // VITE_NITRO_MOCK=true 时接口代理到本地 Nitro mock（5320），否则代理到真实后端（8500）
  const env = loadEnv(config.mode ?? 'development', process.cwd());
  const useMock = (env.VITE_NITRO_MOCK ?? 'true') !== 'false';
  const apiProxy = useMock
    ? {
        // mock 服务路径自带 /adminapi 前缀，无需 rewrite
        '/adminapi': {
          changeOrigin: true,
          target: 'http://localhost:5320',
          ws: true,
          timeout: 0,
          proxyTimeout: 0,
        },
        // 支付插件用户端接口（如 mock 支付页 /api/pay/mock/paid，测试支付弹窗 iframe 内嵌使用）
        '/api': {
          changeOrigin: true,
          target: 'http://localhost:5320',
        },
        '/upload': {
          changeOrigin: true,
          target: 'http://localhost:5320',
        },
      }
    : {
        '/adminapi': {
          changeOrigin: true,
          rewrite: (path: string) => path.replace(/^\/adminapi/, ''),
          target: 'http://127.0.0.1:8500/adminapi',
          ws: true,
          // 无超时限制，支持大文件下载
          timeout: 0,
          proxyTimeout: 0,
        },
        // 后端 api 分组本身就是 /api 前缀，无需 rewrite
        '/api': {
          changeOrigin: true,
          target: 'http://127.0.0.1:8500',
        },
        '/upload': {
          changeOrigin: true,
          target: 'http://127.0.0.1:8500',
        },
      };

  return {
    application: {},
    vite: {
      plugins: [
        madongHeaderEntriesPlugin(process.cwd()),
        {
          name: 'madong-dev-watch-pause',
          configureServer(server) {
            const watcher = server.watcher as any;
            if (!watcher || watcher.__madongWatchPausePatched) return;
            const emit = watcher.emit.bind(watcher);
            watcher.emit = function (event: string, ...args: any[]) {
              if (isWatchPaused()) return false;
              return emit(event, ...args);
            };
            watcher.__madongWatchPausePatched = true;
          },
        },
        viteVisualFormElementPlusPlugin({
          umdPath: VISUAL_FORM_UMD_PATH,
        }),
        ElementPlus({
          format: 'esm',
        }),
        {
          name: 'strip-sourcemap-url',
          enforce: 'post',
          transform(code, id) {
            if (
              id.endsWith('.js') ||
              id.endsWith('.cjs') ||
              id.endsWith('.css')
            ) {
              return code.replace(/\/\/# sourceMappingURL=\S+\s*$/gm, '');
            }
            return null;
          },
        },
      ],
      optimizeDeps: {
        include: ELEMENT_PLUS_STYLE_DEPS,
      },
      resolve: {
        alias: {
          '#': fileURLToPath(new URL('src', import.meta.url)),
          '#lib': fileURLToPath(new URL('lib', import.meta.url)),
        },
      },
      server: {
        proxy: apiProxy,
        watch: {
          ignored: [
            '**/.dbg/**',
            '**/tooling/mock/.nitro/**',
            // 插件模板目录由后端在线安装/卸载动态增删（Windows 下 watcher 句柄
            // 会阻塞目录重命名/删除并留下 delete-pending 幽灵目录），排除监听；
            // 插件页面变更后手动刷新浏览器即可
            '**/src/plugin/**',
          ],
        },
      },
    },
  };
});
