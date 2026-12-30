<script setup lang="ts">
import { computed } from 'vue';

import { ArrowLeft, Check, Eye, Lock, Monitor, Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-vue-next';

import { preferences } from '#/core/preferences';
import { $t } from '#/locales';

defineOptions({ name: 'AssistantSettingsModule' });

const props = defineProps<{
  sidebarMode: 'collapsed' | 'expanded' | 'hidden';
}>();

const emit = defineEmits<{
  back: [];
  setSidebarMode: [mode: 'collapsed' | 'expanded' | 'hidden'];
}>();

const themeModeOptions = [
  { key: 'light', label: $t('ai.common.light'), desc: $t('ai.prefs.light_desc'), icon: Sun },
  { key: 'dark', label: $t('ai.common.dark'), desc: $t('ai.prefs.dark_desc'), icon: Moon },
  { key: 'auto', label: $t('ai.common.follow_system'), desc: $t('ai.prefs.system_desc'), icon: Monitor },
];

const sidebarModeOptions = [
  { key: 'expanded', label: $t('ai.common.expand'), desc: $t('ai.prefs.expanded_desc'), icon: PanelLeftOpen },
  { key: 'collapsed', label: $t('ai.prefs.icon_bar'), desc: $t('ai.prefs.collapsed_desc'), icon: PanelLeftClose },
  { key: 'hidden', label: $t('ai.prefs.floating'), desc: $t('ai.prefs.hidden_desc'), icon: Eye },
];

const currentThemeMode = computed(() => {
  const mode = String(preferences.theme?.mode || 'auto');
  return ['auto', 'dark', 'light'].includes(mode) ? mode : 'auto';
});

function setSidebarMode(mode: 'collapsed' | 'expanded' | 'hidden') {
  emit('setSidebarMode', mode);
}
</script>

<template>
  <section class="asm">
    <div class="asm-inner">
      <button type="button" class="asm-back" @click="emit('back')">
        <ArrowLeft :size="15" />
        <span>{{ $t('ai.prefs.back_to_workbench') }}</span>
      </button>
      <div class="asm-head">
        <div>
          <h2>{{ $t('ai.common.settings') }}</h2>
          <p>{{ $t('ai.prefs.locked_hint') }}</p>
        </div>
      </div>

      <div class="asm-section">
        <div class="asm-section-head">
          <span class="asm-section-icon"><Sun :size="17" /></span>
          <div>
            <strong>{{ $t('ai.prefs.theme_mode') }}</strong>
            <em>{{ $t('ai.prefs.theme_locked') }}</em>
          </div>
        </div>
        <div class="asm-mode-grid">
          <button
            v-for="item in themeModeOptions"
            :key="item.key"
            type="button"
            class="asm-mode-card locked"
            :class="{ active: currentThemeMode === item.key }"
            disabled
          >
            <span class="asm-mode-preview" :class="`preview-${item.key}`">
              <i></i>
              <i></i>
              <i></i>
              <span v-if="currentThemeMode === item.key" class="asm-check">
                <Check :size="11" />
              </span>
            </span>
            <span class="asm-mode-meta">
              <span class="asm-mode-label">
                <component :is="item.icon" :size="14" />
                <strong>{{ item.label }}</strong>
                <span class="asm-lock-tag"><Lock :size="10" /> {{ $t('ai.prefs.follow_framework') }}</span>
              </span>
              <em>{{ item.desc }}</em>
            </span>
          </button>
        </div>
      </div>

      <div class="asm-section">
        <div class="asm-section-head">
          <span class="asm-section-icon blue"><PanelLeftOpen :size="17" /></span>
          <div>
            <strong>{{ $t('ai.prefs.sidebar_mode') }}</strong>
            <em>{{ $t('ai.prefs.sidebar_mode_hint') }}</em>
          </div>
        </div>
        <div class="asm-side-grid">
          <button
            v-for="item in sidebarModeOptions"
            :key="item.key"
            type="button"
            class="asm-side-card"
            :class="{ active: props.sidebarMode === item.key }"
            @click="setSidebarMode(item.key as 'collapsed' | 'expanded' | 'hidden')"
          >
            <span class="asm-side-icon"><component :is="item.icon" :size="17" /></span>
            <strong>{{ item.label }}</strong>
            <em>{{ item.desc }}</em>
            <span v-if="props.sidebarMode === item.key" class="asm-check">
              <Check :size="11" />
            </span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.asm {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
}
.asm-inner {
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 18px 24px 40px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.asm-back {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12.5px;
  transition:
    border-color 0.15s ease,
    color 0.15s ease;
}
.asm-back:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.asm-head h2 {
  margin: 0 0 4px;
  color: var(--el-text-color-primary);
  font-size: 20px;
  font-weight: 700;
}
.asm-head p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
}
.asm-section {
  padding: 16px 18px 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
}
.asm-section-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 14px;
}
.asm-section-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.asm-section-icon.blue {
  background: rgb(14 165 233 / 12%);
  color: #0ea5e9;
}
.asm-section-head strong {
  display: block;
  color: var(--el-text-color-primary);
  font-size: 13.5px;
  font-weight: 700;
}
.asm-section-head em {
  display: block;
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
  font-style: normal;
}
.asm-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.asm-mode-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  text-align: left;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.asm-mode-card:hover {
  border-color: var(--el-color-primary-light-5);
}
.asm-mode-card.locked {
  cursor: not-allowed;
}
.asm-mode-card.locked:hover {
  border-color: var(--el-border-color-lighter);
}
.asm-lock-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 10px;
  font-weight: 500;
}
.asm-mode-card.active,
.asm-side-card.active {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px var(--el-color-primary-light-5);
}
.asm-mode-preview {
  position: relative;
  display: flex;
  height: 62px;
  gap: 4px;
  padding: 6px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  box-sizing: border-box;
}
.asm-mode-preview i {
  display: block;
  border-radius: 4px;
  background: var(--el-bg-color);
}
.asm-mode-preview i:nth-child(1) {
  width: 22%;
  background: #e2e8f0;
}
.asm-mode-preview i:nth-child(2) {
  width: 34%;
  background: #c7d2fe;
}
.asm-mode-preview i:nth-child(3) {
  flex: 1;
  background: linear-gradient(135deg, #6366f1, #a5b4fc);
}
.asm-mode-preview.preview-dark {
  background: #1e293b;
}
.asm-mode-preview.preview-dark i:nth-child(1) {
  background: #334155;
}
.asm-mode-preview.preview-dark i:nth-child(2) {
  background: #475569;
}
.asm-mode-preview.preview-dark i:nth-child(3) {
  background: linear-gradient(135deg, #6366f1, #1e293b);
}
.asm-mode-preview.preview-auto {
  background: linear-gradient(135deg, #f8fafc 0 50%, #1e293b 50% 100%);
}
.asm-check {
  position: absolute;
  top: 5px;
  right: 5px;
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--el-color-primary);
  color: #fff;
}
.asm-mode-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.asm-mode-label {
  display: inline-flex;
  width: 100%;
  align-items: center;
  gap: 5px;
  color: var(--el-text-color-primary);
  font-size: 12.5px;
}
.asm-mode-meta em {
  padding-left: 19px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-style: normal;
  line-height: 1.45;
}
.asm-side-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.asm-side-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  text-align: left;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}
.asm-side-card:hover {
  border-color: var(--el-color-primary-light-5);
}
.asm-side-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.asm-side-card strong {
  color: var(--el-text-color-primary);
  font-size: 12.5px;
}
.asm-side-card em {
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-style: normal;
  line-height: 1.45;
}
.asm-side-card .asm-check {
  top: 10px;
  right: 10px;
}
@media (max-width: 900px) {
  .asm-mode-grid,
  .asm-side-grid {
    grid-template-columns: 1fr;
  }
}
</style>
