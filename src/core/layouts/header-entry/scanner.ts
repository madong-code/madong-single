import { headerEntryRegistry } from './registry';
import type { HeaderEntry } from './types';

export function scanHeaderEntries(): void {
  const modules = import.meta.glob<{
    default?: HeaderEntry[];
    entries?: HeaderEntry[];
  }>('../../../plugin/**/header-entries.ts', { eager: true });

  if (Object.keys(modules).length === 0) return;

  let registered = 0;

  for (const [filePath, mod] of Object.entries(modules)) {
    const pluginName = filePath
      .replace(/^[.\/]+plugin\//, '')
      .split('/')[0];
    try {
      const list: HeaderEntry[] | undefined = Array.isArray(mod?.default)
        ? mod.default
        : Array.isArray(mod?.entries)
          ? mod.entries
          : undefined;

      if (!list?.length) continue;

      list.forEach((entry) => {
        const id = entry.id.startsWith('plugin:')
          ? entry.id
          : `plugin:${pluginName}:${entry.id}`;

        headerEntryRegistry.register({ ...entry, id, __plugin: pluginName });
        registered++;
      });
    } catch (err) {
      console.error(
        `[HeaderEntryScanner] scan failed: ${pluginName}`,
        err,
      );
    }
  }

  if (registered > 0) {
    console.warn(
      `[HeaderEntryScanner] registered ${registered} entries from ${Object.keys(modules).length} plugins`,
    );
  }
}
