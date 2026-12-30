<script setup lang="ts">
import type {
  AiUsageLogRow,
  AiUsageSummary,
  AiUsageTrendItem,
} from '../../api/governance';

import type { EchartsUIType } from '#/core/plugins/echarts';

import { computed, onMounted, ref, watch } from 'vue';

import {
  ElButton,
  ElDatePicker,
  ElInput,
  ElMessage,
  ElOption,
  ElPagination,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Coins,
  RefreshCw,
  Search,
} from 'lucide-vue-next';

import { useDialog } from '#/components/dialog';
import { Page } from '#/components/page';
import { EchartsUI, useEcharts } from '#/core/plugins/echarts';
import { formatDateTime } from '#/core/shared';
import { $t } from '#/locales';
import { AiModelService } from '#/plugin/ai/api/model';

import { AiUsageService } from '../../api/governance';
import {
  buildDateRange,
  USAGE_CHANNEL_OPTIONS,
  USAGE_GROUP_OPTIONS,
  USAGE_PROCESS_LABELS,
  USAGE_QUICK_RANGES,
  USAGE_SCENE_LABELS,
  USAGE_STATUS_OPTIONS,
} from './schemas';

defineOptions({ name: 'AiUsage' });

type GroupBy = 'channel' | 'day' | 'model' | 'scene';
type MetricKey = 'failed' | 'requests' | 'tokens';

interface DetailFilter {
  channel?: string;
  end_date: string;
  model_id?: string;
  scene?: string;
  start_date: string;
}

const PIE_COLORS = [
  '#4d6bfe',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#0ea5e9',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
];

const METRIC_META: Record<MetricKey, { color: string; label: string; }> = {
  requests: { label: $t('ai.usage.requests'), color: '#4d6bfe' },
  tokens: { label: 'Tokens', color: '#0ea5e9' },
  failed: { label: $t('ai.usage.failed_count'), color: '#ef4444' },
};

const CHANNEL_LABELS: Record<string, string> = Object.fromEntries(
  USAGE_CHANNEL_OPTIONS.map((item) => [item.value, item.label]),
);

const dateRange = ref<[string, string]>(buildDateRange(7));
const quickRange = ref('7d');
const groupBy = ref<GroupBy>('day');
const metric = ref<MetricKey>('requests');
const loading = ref(false);
const trendLoading = ref(false);

const summary = ref<AiUsageSummary>({});
const trend = ref<AiUsageTrendItem[]>([]);
const sceneTrend = ref<AiUsageTrendItem[]>([]);
const health = ref<Record<string, any>>({});
const modelMap = ref<Record<string, string>>({});

const trendChartRef = ref<EchartsUIType>();
const { renderEcharts: renderTrendEcharts } = useEcharts(trendChartRef);
const sceneChartRef = ref<EchartsUIType>();
const { renderEcharts: renderSceneEcharts } = useEcharts(sceneChartRef);

const rangeText = computed(() => `${dateRange.value[0]} ~ ${dateRange.value[1]}`);

function formatNumber(value: unknown): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('zh-CN');
}

function formatTime(value: unknown): string {
  if (value === undefined || value === null || value === '') return '-';
  const text = String(value);
  if (/^\d{10}$/.test(text)) return formatDateTime(Number(text));
  const num = Number(text);
  if (text.length === 13 && Number.isFinite(num)) return formatDateTime(num);
  return formatDateTime(value as number | string);
}

function sceneLabel(key: unknown): string {
  const k = String(key ?? '');
  return USAGE_SCENE_LABELS[k] || k || $t('ai.usage.unknown_scene');
}

function channelLabel(key: unknown): string {
  const k = String(key ?? '');
  return CHANNEL_LABELS[k] || k || $t('ai.usage.unknown_channel');
}

function modelLabel(key: unknown): string {
  const k = String(key ?? '');
  return modelMap.value[k] || k || $t('ai.usage.unknown_model');
}

function trendLabel(key: string): string {
  if (groupBy.value === 'scene') return sceneLabel(key);
  if (groupBy.value === 'channel') return channelLabel(key);
  if (groupBy.value === 'model') return modelLabel(key);
  return key || '-';
}

function metricValue(item: AiUsageTrendItem): number {
  const value = Number((item as Record<string, unknown>)[metric.value] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function metricText(item: AiUsageTrendItem): string {
  return formatNumber(metricValue(item));
}

const totalRequests = computed(() => Number(summary.value.requests || 0));
const totalTokens = computed(() => Number(summary.value.total_tokens || 0));

const successRate = computed(() => {
  if (totalRequests.value <= 0) return 0;
  const success = Number(summary.value.success || 0);
  return Math.round((success / totalRequests.value) * 1000) / 10;
});

const kpiCards = computed(() => {
  const failed = Number(summary.value.failed || 0);
  return [
    {
      key: 'requests',
      label: $t('ai.usage.total_requests'),
      value: formatNumber(summary.value.requests),
      sub: $t('ai.usage.success_fail_summary', { ok: formatNumber(summary.value.success), fail: formatNumber(failed) }),
      icon: Activity,
      color: '#4d6bfe',
      bg: 'rgb(77 107 254 / 12%)',
    },
    {
      key: 'success',
      label: $t('ai.usage.success_rate'),
      value: `${successRate.value}%`,
      sub: $t('ai.usage.success_count', { count: formatNumber(summary.value.success) }),
      icon: CheckCircle2,
      color: '#10b981',
      bg: 'rgb(16 185 129 / 12%)',
    },
    {
      key: 'failed',
      label: $t('ai.usage.failed_calls'),
      value: formatNumber(summary.value.failed),
      sub: failed > 0 ? $t('ai.usage.view_failed_detail') : $t('ai.usage.no_failed_calls'),
      icon: AlertTriangle,
      color: '#ef4444',
      bg: 'rgb(239 68 68 / 12%)',
    },
    {
      key: 'tokens',
      label: $t('ai.usage.total_tokens'),
      value: formatNumber(totalTokens.value),
      sub: $t('ai.usage.tokens_io', { input: formatNumber(summary.value.prompt_tokens), output: formatNumber(summary.value.completion_tokens) }),
      icon: Coins,
      color: '#f59e0b',
      bg: 'rgb(245 158 11 / 12%)',
    },
    {
      key: 'latency',
      label: $t('ai.usage.avg_latency'),
      value: `${formatNumber(summary.value.avg_latency_ms)} ms`,
      sub: $t('ai.usage.today_calls', { count: formatNumber(health.value.today_calls) }),
      icon: Clock3,
      color: '#8b5cf6',
      bg: 'rgb(139 92 246 / 12%)',
    },
  ];
});

const trendMax = computed(() => {
  const max = Math.max(0, ...trend.value.map((item) => metricValue(item)));
  return max > 0 ? max : 1;
});

function barPercent(item: AiUsageTrendItem): number {
  const value = metricValue(item);
  if (value <= 0) return 0;
  return Math.max(2, Math.round((value / trendMax.value) * 100));
}

const processList = computed(() => {
  const processes = (health.value.processes || {}) as Record<string, any>;
  return Object.entries(processes).map(([name, item]) => ({
    name,
    label: USAGE_PROCESS_LABELS[name] || name,
    alive: Boolean(item?.alive),
  }));
});

const healthOk = computed(() => {
  if (processList.value.length === 0) return false;
  return (
    processList.value.every((p) => p.alive) &&
    health.value.llm?.available !== false
  );
});

const queueList = computed(() => {
  const queues = (health.value.queues || {}) as Record<string, any>;
  return [
    { key: 'agent', label: $t('ai.usage.queue_agent'), count: queues.agent },
    { key: 'flow', label: $t('ai.usage.queue_flow'), count: queues.flow },
    { key: 'sandbox', label: $t('ai.usage.queue_sandbox'), count: queues.sandbox },
  ];
});

async function loadModels() {
  try {
    const res: any = await AiModelService.list({ page: 1, limit: 100 });
    const map: Record<string, string> = {};
    for (const item of res?.items || []) {
      const id = String(item?.id ?? '');
      if (!id) continue;
      map[id] = item?.name
        ? `${item.name}${item.model_code ? ` (${item.model_code})` : ''}`
        : String(item?.model_code ?? id);
    }
    modelMap.value = map;
  } catch {
    // 模型列表仅用于展示名称，失败时降级显示 ID
  }
}

async function reloadAll() {
  loading.value = true;
  try {
    const params = {
      start_date: dateRange.value[0],
      end_date: dateRange.value[1],
    };
    const [s, t, st, h] = await Promise.all([
      AiUsageService.summary(params),
      AiUsageService.trend({ ...params, group_by: groupBy.value }),
      AiUsageService.trend({ ...params, group_by: 'scene' }),
      AiUsageService.health(),
    ]);
    summary.value = (s as any) || {};
    trend.value = Array.isArray(t) ? (t as any) : [];
    sceneTrend.value = Array.isArray(st) ? (st as any) : [];
    health.value = (h as any) || {};
  } catch (error: any) {
    ElMessage.error(error?.message || error?.msg || $t('ai.usage.stats_load_failed'));
  } finally {
    loading.value = false;
  }
}

async function loadTrend() {
  trendLoading.value = true;
  trend.value = [];
  try {
    const res: any = await AiUsageService.trend({
      start_date: dateRange.value[0],
      end_date: dateRange.value[1],
      group_by: groupBy.value,
    });
    trend.value = Array.isArray(res) ? res : [];
  } catch (error: any) {
    ElMessage.error(error?.message || error?.msg || $t('ai.usage.trend_load_failed'));
  } finally {
    trendLoading.value = false;
  }
}

function onQuickChange() {
  const item = USAGE_QUICK_RANGES.find((opt) => opt.key === quickRange.value);
  if (!item) return;
  dateRange.value = buildDateRange(item.days);
  void reloadAll();
}

function onDateChange() {
  quickRange.value = '';
  void reloadAll();
}

function refresh() {
  void reloadAll();
}

async function renderTrendChart() {
  const el = trendChartRef.value;
  if (!el) return;
  const items = trend.value;
  const meta = METRIC_META[metric.value] || METRIC_META.requests;
  const labels = items.map((item) => trendLabel(item.key));
  const values = items.map((item) => ({
    value: metricValue(item),
    key: item.key,
  }));
  let option: Record<string, any>;
  option = groupBy.value === 'day' ? {
      animation: false,
      grid: { top: 28, right: 24, bottom: 12, left: 12, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'line' } },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: '#e5e7eb' } },
        axisTick: { show: false },
        axisLabel: { color: '#6b7280', fontSize: 12 },
      },
      yAxis: {
        type: 'value',
        name: meta.label,
        nameTextStyle: { color: '#9ca3af', fontSize: 12, padding: [0, 0, 0, -6] },
        splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
        axisLabel: { color: '#6b7280', fontSize: 12 },
      },
      series: [
        {
          name: meta.label,
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 7,
          showSymbol: items.length <= 20,
          data: values,
          lineStyle: { width: 2.5, color: meta.color },
          itemStyle: { color: meta.color, borderColor: '#fff', borderWidth: 2 },
          areaStyle: { color: meta.color, opacity: 0.1 },
        },
      ],
    } : {
      animation: false,
      grid: { top: 16, right: 40, bottom: 12, left: 12, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
        axisLabel: { color: '#6b7280', fontSize: 12 },
      },
      yAxis: {
        type: 'category',
        data: labels,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#4b5563',
          fontSize: 12,
          width: 150,
          overflow: 'truncate',
        },
      },
      series: [
        {
          name: meta.label,
          type: 'bar',
          barMaxWidth: 22,
          data: values,
          itemStyle: { color: meta.color, borderRadius: [0, 6, 6, 0] },
          label: {
            show: true,
            position: 'right',
            color: '#6b7280',
            fontSize: 12,
          },
        },
      ],
    };
  const chart = await renderTrendEcharts(option as any);
  if (!chart) return;
  chart.off('click');
  chart.on('click', (params: any) => {
    const rawKey = params?.data?.key ?? params?.name;
    if (rawKey === undefined || rawKey === null) return;
    const item = items.find(
      (row) => String(row.key) === String(rawKey) || trendLabel(row.key) === String(rawKey),
    );
    if (item) openTrendDetail(item);
  });
}

async function renderSceneChart() {
  const el = sceneChartRef.value;
  if (!el) return;
  const data = sceneTrend.value.map((item) => ({
    name: sceneLabel(item.key),
    value: Number(item.requests || 0),
    key: item.key,
  }));
  const option: Record<string, any> = {
    animation: false,
    color: PIE_COLORS,
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => $t('ai.usage.pie_tip', { name: p.name, value: formatNumber(p.value), percent: p.percent }),
    },
    legend: {
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 14,
      textStyle: { color: '#6b7280', fontSize: 12 },
    },
    series: [
      {
        type: 'pie',
        radius: ['56%', '78%'],
        center: ['50%', '44%'],
        padAngle: 2,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 6 },
        data,
      },
    ],
  };
  const chart = await renderSceneEcharts(option as any);
  if (!chart) return;
  chart.off('click');
  chart.on('click', (params: any) => {
    const key = params?.data?.key;
    if (key === undefined || key === null) return;
    openSceneDetail(String(key));
  });
}

watch([trend, trendChartRef, metric], () => {
  void renderTrendChart();
});

watch([sceneTrend, sceneChartRef], () => {
  void renderSceneChart();
});

// ---------------- 明细抽屉 ----------------
const detailKeyword = ref('');
const detailStatus = ref('');
const detailRows = ref<AiUsageLogRow[]>([]);
const detailTotal = ref(0);
const detailPage = ref(1);
const detailLimit = ref(20);
const detailLoading = ref(false);
const detailFilter = ref<DetailFilter>({
  start_date: dateRange.value[0],
  end_date: dateRange.value[1],
});

const [DetailDrawer, detailDrawerApi] = useDialog({
  dialogType: 'drawer',
  width: 1020,
  title: $t('ai.usage.call_details'),
  closeOnClickModal: false,
  showConfirmButton: false,
  showCancelButton: false,
});

const detailChips = computed(() => {
  const chips: Array<{ label: string; value: string; }> = [];
  const f = detailFilter.value;
  if (f.scene) chips.push({ label: $t('ai.common.scene'), value: sceneLabel(f.scene) });
  if (f.channel) chips.push({ label: $t('ai.audit.channel'), value: channelLabel(f.channel) });
  if (f.model_id) chips.push({ label: $t('ai.common.model'), value: modelLabel(f.model_id) });
  if (detailStatus.value) {
    chips.push({
      label: $t('ai.common.status'),
      value: detailStatus.value === 'success' ? $t('ai.common.success') : $t('ai.common.failed'),
    });
  }
  chips.push({ label: $t('ai.usage.date'), value: `${f.start_date} ~ ${f.end_date}` });
  return chips;
});

function rowModel(row: AiUsageLogRow): string {
  if (row.model_code) return String(row.model_code);
  if (row.model_id) return modelLabel(row.model_id);
  return '-';
}

async function loadDetail() {
  detailLoading.value = true;
  try {
    const params: Record<string, any> = {
      start_date: detailFilter.value.start_date,
      end_date: detailFilter.value.end_date,
      page: detailPage.value,
      limit: detailLimit.value,
    };
    if (detailFilter.value.scene) params.scene = detailFilter.value.scene;
    if (detailFilter.value.channel) params.channel = detailFilter.value.channel;
    if (detailFilter.value.model_id) {
      params.model_id = detailFilter.value.model_id;
    }
    if (detailStatus.value) params.status = detailStatus.value;
    if (detailKeyword.value.trim()) {
      params.keyword = detailKeyword.value.trim();
    }
    const res: any = await AiUsageService.log(params);
    detailRows.value = res?.items || [];
    detailTotal.value = Number(res?.total || 0);
  } catch (error: any) {
    ElMessage.error(error?.message || error?.msg || $t('ai.usage.detail_load_failed'));
    detailRows.value = [];
    detailTotal.value = 0;
  } finally {
    detailLoading.value = false;
  }
}

function openDetail(filter: Partial<DetailFilter> & { status?: string; }, title: string) {
  detailFilter.value = {
    start_date: dateRange.value[0],
    end_date: dateRange.value[1],
    ...filter,
  };
  detailKeyword.value = '';
  detailStatus.value = filter.status || '';
  detailPage.value = 1;
  void detailDrawerApi.setState({ title });
  detailDrawerApi.open();
  void loadDetail();
}

function openKpiDetail(key: string) {
  if (key === 'success') {
    openDetail({ status: 'success' }, $t('ai.usage.success_details'));
    return;
  }
  if (key === 'failed') {
    openDetail({ status: 'failed' }, $t('ai.usage.failed_details'));
    return;
  }
  if (key === 'tokens') {
    openDetail({}, $t('ai.usage.token_details'));
    return;
  }
  if (key === 'latency') {
    openDetail({}, $t('ai.usage.latency_details'));
    return;
  }
  openDetail({}, $t('ai.usage.all_details'));
}

function openTrendDetail(item: AiUsageTrendItem) {
  if (groupBy.value === 'day') {
    openDetail(
      { start_date: item.key, end_date: item.key },
      $t('ai.usage.detail_of', { name: item.key }),
    );
    return;
  }
  if (groupBy.value === 'scene') {
    openDetail({ scene: item.key }, $t('ai.usage.detail_scene', { name: sceneLabel(item.key) }));
    return;
  }
  if (groupBy.value === 'model') {
    openDetail({ model_id: item.key }, $t('ai.usage.detail_model', { name: modelLabel(item.key) }));
    return;
  }
  openDetail({ channel: item.key }, $t('ai.usage.detail_channel', { name: channelLabel(item.key) }));
}

function openSceneDetail(key: string) {
  openDetail({ scene: key }, $t('ai.usage.detail_scene_key', { name: sceneLabel(key) }));
}

function onDetailSearch() {
  detailPage.value = 1;
  void loadDetail();
}

function onDetailPageChange(page: number) {
  detailPage.value = page;
  void loadDetail();
}

function onDetailSizeChange(size: number) {
  detailLimit.value = size;
  detailPage.value = 1;
  void loadDetail();
}

onMounted(() => {
  void loadModels();
  void reloadAll();
});
</script>

<template>
  <Page auto-content-height>
    <div class="lk-usage">
      <div class="lk-usage-scroll">
        <div class="lk-head">
          <div class="lk-head-main">
            <h1 class="lk-head-title">{{ $t('ai.usage.title') }}</h1>
            <div class="lk-head-sub">
              {{ $t('ai.usage.subtitle') }}
            </div>
          </div>
          <div class="lk-head-actions">
            <ElRadioGroup v-model="quickRange" @change="onQuickChange">
              <ElRadioButton
                v-for="item in USAGE_QUICK_RANGES"
                :key="item.key"
                :value="item.key"
              >
                {{ item.label }}
              </ElRadioButton>
            </ElRadioGroup>
            <ElDatePicker
              v-model="dateRange"
              type="daterange"
              value-format="YYYY-MM-DD"
              :range-separator="$t('ai.common.to')"
              :start-placeholder="$t('ai.usage.start_date')"
              :end-placeholder="$t('ai.usage.end_date')"
              :clearable="false"
              style="width: 250px"
              @change="onDateChange"
            />
            <ElButton :icon="RefreshCw" :loading="loading" @click="refresh">
              {{ $t('ai.common.refresh') }}
            </ElButton>
          </div>
        </div>

        <div class="lk-kpi-grid">
          <button
            v-for="card in kpiCards"
            :key="card.key"
            class="lk-kpi-card"
            type="button"
            @click="openKpiDetail(card.key)"
          >
            <div class="lk-kpi-top">
              <span
                class="lk-kpi-icon"
                :style="{ color: card.color, background: card.bg }"
              >
                <component :is="card.icon" :size="18" />
              </span>
              <span class="lk-kpi-label">{{ card.label }}</span>
              <ArrowUpRight class="lk-kpi-arrow" :size="14" />
            </div>
            <div class="lk-kpi-value">{{ card.value }}</div>
            <div class="lk-kpi-sub">{{ card.sub }}</div>
          </button>
        </div>

        <div class="lk-card lk-chart-card">
          <div class="lk-card-head">
            <div>
              <div class="lk-card-title">{{ $t('ai.usage.trend') }}</div>
              <div class="lk-card-sub">
                {{ $t('ai.usage.trend_tip', { range: rangeText }) }}
              </div>
            </div>
            <div class="lk-card-tools">
              <ElRadioGroup v-model="metric" size="small">
                <ElRadioButton value="requests">{{ $t('ai.usage.requests') }}</ElRadioButton>
                <ElRadioButton value="tokens">Tokens</ElRadioButton>
                <ElRadioButton value="failed">{{ $t('ai.usage.failed_count') }}</ElRadioButton>
              </ElRadioGroup>
              <ElRadioGroup v-model="groupBy" size="small" @change="loadTrend">
                <ElRadioButton
                  v-for="opt in USAGE_GROUP_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </ElRadioButton>
              </ElRadioGroup>
            </div>
          </div>

          <div class="lk-chart-wrap">
            <EchartsUI ref="trendChartRef" height="320px" />
            <div v-if="trend.length === 0" class="lk-chart-empty">
              {{ trendLoading ? $t('ai.common.loading') : $t('ai.common.no_data') }}
            </div>
          </div>

          <div v-if="trend.length > 0" class="lk-dim-list">
            <button
              v-for="item in trend"
              :key="item.key"
              class="lk-dim-item"
              type="button"
              @click="openTrendDetail(item)"
            >
              <span class="lk-dim-name">{{ trendLabel(item.key) }}</span>
              <span class="lk-dim-bar">
                <span
                  class="lk-dim-bar-inner"
                  :style="{
                    width: `${barPercent(item)}%`,
                    background: METRIC_META[metric].color,
                  }"
                ></span>
              </span>
              <span class="lk-dim-val">{{ metricText(item) }}</span>
              <span class="lk-dim-extra">
                {{ $t('ai.usage.req_word') }} {{ formatNumber(item.requests) }} · {{ $t('ai.common.failed') }}
                {{ formatNumber(item.failed) }}
              </span>
            </button>
          </div>
        </div>

        <div class="lk-bottom-grid">
          <div class="lk-card">
            <div class="lk-card-head">
              <div>
                <div class="lk-card-title">{{ $t('ai.usage.scene_distribution') }}</div>
                <div class="lk-card-sub">{{ $t('ai.usage.scene_sub') }}</div>
              </div>
            </div>
            <div class="lk-chart-wrap">
              <EchartsUI ref="sceneChartRef" height="280px" />
              <div v-if="sceneTrend.length === 0" class="lk-chart-empty">
                {{ $t('ai.common.no_data') }}
              </div>
            </div>
          </div>

          <div class="lk-card">
            <div class="lk-card-head">
              <div>
                <div class="lk-card-title">{{ $t('ai.usage.runtime_health') }}</div>
                <div class="lk-card-sub">{{ $t('ai.usage.health_sub') }}</div>
              </div>
              <ElTag
                size="small"
                :type="healthOk ? 'success' : 'warning'"
                effect="light"
              >
                {{ healthOk ? $t('ai.usage.healthy') : $t('ai.usage.alarm') }}
              </ElTag>
            </div>

            <div class="lk-health-grid">
              <div
                v-for="p in processList"
                :key="p.name"
                class="lk-health-item"
                :class="{ ok: p.alive }"
              >
                <span class="lk-health-dot"></span>
                <div class="lk-health-main">
                  <div class="lk-health-name">{{ p.label }}</div>
                  <div class="lk-health-desc">
                    {{ p.alive ? $t('ai.common.online') : $t('ai.common.offline') }}
                  </div>
                </div>
              </div>
              <div
                v-if="processList.length === 0"
                class="lk-health-empty"
              >
                {{ health.error === 'redis_unavailable' ? $t('ai.usage.redis_unavailable') : $t('ai.usage.no_runtime_data') }}
              </div>
            </div>

            <div class="lk-health-meta">
              <span
                v-for="q in queueList"
                :key="q.key"
                class="lk-health-chip"
              >
                {{ q.label }}
                <strong>{{ q.count === null || q.count === undefined ? '-' : q.count }}</strong>
              </span>
              <span class="lk-health-chip">
                Neuron
                <strong :class="health.llm?.available ? 'ok' : 'off'">
                  {{ health.llm?.available ? $t('ai.common.available') : $t('ai.common.unavailable') }}
                </strong>
              </span>
              <span class="lk-health-chip">
                {{ $t('ai.setting.vector_driver') }}
                <strong>{{ health.vector?.driver || 'none' }}</strong>
              </span>
              <span class="lk-health-chip">
                {{ $t('ai.usage.docker_sandbox') }}
                <strong :class="health.sandbox?.available ? 'ok' : 'off'">
                  {{ health.sandbox?.available ? $t('ai.common.available') : $t('ai.common.unavailable') }}
                </strong>
              </span>
              <span class="lk-health-chip">
                {{ $t('ai.usage.today_calls_title') }}
                <strong>{{ formatNumber(health.today_calls) }}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Page>

  <DetailDrawer>
    <div class="lk-detail">
      <div class="lk-detail-top">
        <div class="lk-detail-chips">
          <span
            v-for="chip in detailChips"
            :key="chip.label"
            class="lk-chip"
          >
            <span class="lk-chip-label">{{ chip.label }}</span>
            {{ chip.value }}
          </span>
        </div>
        <div class="lk-detail-tools">
          <ElInput
            v-model="detailKeyword"
            class="lk-detail-search"
            clearable
            :placeholder="$t('ai.usage.search_placeholder')"
            :prefix-icon="Search"
            @keyup.enter="onDetailSearch"
            @clear="onDetailSearch"
          />
          <ElSelect
            v-model="detailStatus"
            class="lk-detail-status"
            clearable
            :placeholder="$t('ai.usage.all_status')"
            @change="onDetailSearch"
          >
            <ElOption
              v-for="opt in USAGE_STATUS_OPTIONS"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
          <ElButton
            type="primary"
            :loading="detailLoading"
            @click="onDetailSearch"
          >
            {{ $t('ai.common.query') }}
          </ElButton>
        </div>
      </div>

      <div class="lk-detail-table">
        <ElTable
          v-loading="detailLoading"
          :data="detailRows"
          height="100%"
          size="small"
          stripe
        >
          <ElTableColumn :label="$t('ai.common.time')" width="165">
            <template #default="scope">
              {{ formatTime(scope.row.created_at) }}
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.audit.channel')" width="78">
            <template #default="scope">
              <ElTag size="small" type="info" effect="plain">
                {{ channelLabel(scope.row.channel) }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.common.scene')" width="110">
            <template #default="scope">
              {{ sceneLabel(scope.row.scene) }}
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.common.model')" min-width="150" show-overflow-tooltip>
            <template #default="scope">
              {{ rowModel(scope.row) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="Tokens" width="160" align="right">
            <template #default="scope">
              <div class="lk-token-cell">
                <span class="lk-token-total">
                  {{ formatNumber(scope.row.total_tokens) }}
                </span>
                <span class="lk-token-sub">
                  {{ $t('ai.usage.in_word') }} {{ formatNumber(scope.row.prompt_tokens) }} / {{ $t('ai.usage.out_word') }}
                  {{ formatNumber(scope.row.completion_tokens) }}
                </span>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.audit.duration')" width="90" align="right">
            <template #default="scope">
              {{ formatNumber(scope.row.latency_ms) }} ms
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.common.status')" width="86">
            <template #default="scope">
              <ElTag
                size="small"
                :type="scope.row.status === 'success' ? 'success' : 'danger'"
              >
                {{ scope.row.status === 'success' ? $t('ai.common.success') : $t('ai.common.failed') }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn :label="$t('ai.common.error_msg')" min-width="150" show-overflow-tooltip>
            <template #default="scope">
              <span :class="{ 'lk-error-text': scope.row.error_msg }">
                {{ scope.row.error_msg || '-' }}
              </span>
            </template>
          </ElTableColumn>
          <template #empty>
            <span class="lk-detail-empty">
              {{ detailLoading ? $t('ai.common.loading') : $t('ai.usage.no_match') }}
            </span>
          </template>
        </ElTable>
      </div>

      <div class="lk-detail-pager">
        <ElPagination
          :current-page="detailPage"
          :page-size="detailLimit"
          :page-sizes="[10, 20, 50, 100]"
          :total="detailTotal"
          background
          layout="total, sizes, prev, pager, next"
          @current-change="onDetailPageChange"
          @size-change="onDetailSizeChange"
        />
      </div>
    </div>
  </DetailDrawer>

</template>

<style scoped>
.lk-usage {
  height: 100%;
  min-height: 0;
}

.lk-usage-scroll {
  display: flex;
  height: 100%;
  flex-direction: column;
  gap: 16px;
  padding: 20px 24px 28px;
  overflow-y: auto;
  box-sizing: border-box;
}

.lk-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lk-head-title {
  margin: 0;
  color: var(--el-text-color-primary);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.3px;
}

.lk-head-sub {
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.lk-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.lk-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
}

.lk-kpi-card {
  display: flex;
  flex-direction: column;
  padding: 16px 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition:
    border-color 0.2s,
    box-shadow 0.2s,
    transform 0.2s;
}

.lk-kpi-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: var(--el-box-shadow-light);
  transform: translateY(-1px);
}

.lk-kpi-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lk-kpi-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
}

.lk-kpi-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.lk-kpi-arrow {
  margin-left: auto;
  color: var(--el-text-color-placeholder);
  opacity: 0;
  transition: opacity 0.2s;
}

.lk-kpi-card:hover .lk-kpi-arrow {
  opacity: 1;
}

.lk-kpi-value {
  margin-top: 12px;
  color: var(--el-text-color-primary);
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.3px;
  line-height: 1.2;
}

.lk-kpi-sub {
  margin-top: 4px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-card {
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
}

.lk-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.lk-card-title {
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 600;
}

.lk-card-sub {
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-card-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.lk-chart-wrap {
  position: relative;
  margin-top: 12px;
}

.lk-chart-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-bg-color);
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.lk-dim-list {
  display: flex;
  max-height: 196px;
  flex-direction: column;
  gap: 2px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
  overflow-y: auto;
}

.lk-dim-item {
  display: grid;
  grid-template-columns: 150px minmax(80px, 1fr) 88px 150px;
  align-items: center;
  gap: 12px;
  padding: 7px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  text-align: left;
  transition: background-color 0.15s;
}

.lk-dim-item:hover {
  background: var(--el-fill-color-light);
}

.lk-dim-name {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-dim-bar {
  height: 6px;
  border-radius: 6px;
  background: var(--el-fill-color);
  overflow: hidden;
}

.lk-dim-bar-inner {
  display: block;
  height: 100%;
  border-radius: 6px;
  transition: width 0.3s;
}

.lk-dim-val {
  color: var(--el-text-color-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.lk-dim-extra {
  overflow: hidden;
  color: var(--el-text-color-secondary);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-bottom-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: 16px;
}

.lk-health-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.lk-health-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
}

.lk-health-dot {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--el-color-danger);
  box-shadow: 0 0 0 3px rgb(239 68 68 / 15%);
}

.lk-health-item.ok .lk-health-dot {
  background: var(--el-color-success);
  box-shadow: 0 0 0 3px rgb(16 185 129 / 15%);
}

.lk-health-name {
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 500;
}

.lk-health-desc {
  margin-top: 1px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.lk-health-empty {
  grid-column: 1 / -1;
  padding: 18px 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}

.lk-health-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.lk-health-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-health-chip strong {
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.lk-health-chip strong.ok {
  color: var(--el-color-success);
}

.lk-health-chip strong.off {
  color: var(--el-color-danger);
}

/* ========== 明细抽屉 ========== */
.lk-detail {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding: 18px 22px 24px;
  box-sizing: border-box;
}

.lk-detail-top {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lk-detail-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lk-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 12px;
}

.lk-chip-label {
  color: var(--el-text-color-secondary);
}

.lk-detail-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.lk-detail-search {
  width: 280px;
}

.lk-detail-status {
  width: 130px;
}

.lk-detail-table {
  min-height: 0;
  flex: 1;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  overflow: hidden;
}

.lk-token-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.35;
}

.lk-token-total {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lk-token-sub {
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.lk-error-text {
  color: var(--el-color-danger);
}

.lk-detail-empty {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-detail-pager {
  display: flex;
  flex: none;
  justify-content: flex-end;
}

@media (max-width: 1100px) {
  .lk-bottom-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .lk-dim-item {
    grid-template-columns: 120px minmax(60px, 1fr) 70px;
  }

  .lk-dim-extra {
    display: none;
  }
}
</style>
