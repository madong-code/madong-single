import { requestClient } from '#/api/request';

export interface AiSettingMeta {
  key: string;
  group: string;
  default: string;
  secret: boolean;
  range: [number, number] | null;
  [key: string]: unknown;
}

export interface AiSettingReadResult {
  groups: Record<
    string,
    { configured?: boolean; mask?: string; value: string }
  >;
  values: Record<string, string>;
  [key: string]: unknown;
}

/** 参数设置 */
export const AiSettingService = {
  read: (): Promise<AiSettingReadResult> =>
    requestClient.get('/ai/setting/read') as any,
  save: (values: Record<string, any>) =>
    requestClient.post('/ai/setting/update', { values }),
  meta: (): Promise<AiSettingMeta[]> =>
    requestClient.get('/ai/setting/meta') as any,
  brand: (): Promise<{
    site_logo: string;
    site_name: string;
    workbench_subtitle: string;
  }> => requestClient.get('/ai/setting/brand') as any,
};
