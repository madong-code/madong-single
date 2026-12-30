<script setup lang="ts">
/**
 * AI助手 后台 AI 助手入口（注册到后台顶部 Header）
 * 由 plugin/ai/header-entries.ts 以 component 模式注册，不再使用右下角悬浮按钮。
 * 点击入口打开右侧 Quick Action 抽屉：一句话描述 → 填入快捷命令 → 执行；
 * 执行后展示会话消息，可跳转完整助手页面。
 * 受后台「顶部入口」设置与 ai:assistant:use 权限控制。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { ElButton, ElInput, ElOption, ElSelect } from 'element-plus';
import {
  ArrowUpRight,
  FileText,
  Lightbulb,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-vue-next';

import { useDialog } from '#/components/dialog';
import { useAccess } from '#/core/access';
import { VbenIconButton } from '#/core/ui/primitives';
import { $t } from '#/locales';

import { AiAssistantService, type AiAssistantTool } from '../api/assistant';
import { useAiChat } from '../composables/useAiChat';
import AiChatMessages from './ai-chat-messages.vue';

defineOptions({ name: 'AiHeaderEntry' });

const router = useRouter();
const { hasAccessByCodes } = useAccess();

const {
  applySuggestion,
  attachments,
  commands,
  connected,
  currentId,
  decide,
  domain,
  domains,
  input,
  messages,
  newConv,
  removeAttachment,
  scrollToBottom,
  send,
  sending,
  stop,
  suggestions,
  tools,
  uploadFiles,
  uploading,
  useCommand,
  init,
} = useAiChat({ autoInit: false });

const ready = ref(false);
const started = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
type QuickPanel = '' | 'commands' | 'skills' | 'tools';
const activePanel = ref<QuickPanel>('');
const toolKeyword = ref('');

const toolList = computed<AiAssistantTool[]>(() => tools.value || []);

const toolGroups = computed(() => {
  const kw = toolKeyword.value.trim().toLowerCase();
  const match = (t: AiAssistantTool) =>
    !kw ||
    [t.name, t.code, t.description, t.plugin || ''].some((v) =>
      String(v || '').toLowerCase().includes(kw),
    );
  const groups = [
    { key: 'mcp', label: $t('ai.tool.mcp_section'), items: [] as AiAssistantTool[] },
    { key: 'plugin', label: $t('ai.tool.plugin_tools'), items: [] as AiAssistantTool[] },
    { key: 'builtin', label: $t('ai.tool.builtin'), items: [] as AiAssistantTool[] },
  ];
  for (const t of toolList.value) {
    if (!match(t)) continue;
    const group = groups.find((g) => g.key === t.source) || groups[2]!;
    group.items.push(t);
  }
  return groups.filter((g) => g.items.length > 0);
});

function focusInput() {
  const el = document.querySelector(
    '.lk-assistant-drawer textarea',
  ) as HTMLTextAreaElement | null;
  el?.focus();
}

function togglePanel(name: QuickPanel) {
  activePanel.value = activePanel.value === name ? '' : name;
  if (activePanel.value === 'tools') toolKeyword.value = '';
}

function onToolClick(t: AiAssistantTool) {
  input.value = $t('ai.assistant.use_tool', { name: t.name, code: t.code });
  requestAnimationFrame(focusInput);
}

function onRegisterCommandClick(cmd: { code: string; description?: string; name: string }) {
  useCommand(cmd);
  requestAnimationFrame(focusInput);
}

function onCommandPick(cmd: { code: string; description?: string; name: string }) {
  onRegisterCommandClick(cmd);
  activePanel.value = '';
}

function onSkillPick(item: { label: string; prompt: string }) {
  onCommandClick(item);
  activePanel.value = '';
}

const [AssistantDrawer, assistantDrawerApi] = useDialog({
  dialogType: 'drawer',
  title: $t('ai.common.brand'),
  width: '40%',
  closeOnClickModal: true,
  showConfirmButton: false,
  showCancelButton: false,
  fullscreenButton: false,
  customClass: 'lk-assistant-drawer',
});

function openDrawer() {
  if (!started.value) {
    started.value = true;
    void init().then(() => scrollToBottom());
  }
  assistantDrawerApi.open();
}

function openFull() {
  assistantDrawerApi.close();
  void router.push('/ai/assistant');
}

function onPreviewArtifact(artifact: any) {
  const name = String(artifact?.name || '');
  if (!name) return;
  const conv = String(currentId.value || '');
  assistantDrawerApi.close();
  void router.push({
    path: '/ai/assistant',
    query: { ...(conv ? { conversation: conv } : {}), preview: name },
  });
}

function execute() {
  if (sending.value || uploading.value) return;
  void send();
}

function onCommandClick(item: { label: string; prompt: string }) {
  applySuggestion(item);
  requestAnimationFrame(focusInput);
}

function pickFile() {
  fileInputRef.value?.click();
}

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const files = target.files;
  if (files && files.length > 0) void uploadFiles(files);
  target.value = '';
}

function onNavigateCloseDrawer() {
  assistantDrawerApi.close();
}

onMounted(async () => {
  window.addEventListener('ai:admin-navigate', onNavigateCloseDrawer);
  if (!hasAccessByCodes(['ai:assistant:use'])) return;
  try {
    const res = await AiAssistantService.bootstrap();
    if (res?.float_enabled === false) return;
    ready.value = true;
  } catch {
    ready.value = false;
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('ai:admin-navigate', onNavigateCloseDrawer);
  assistantDrawerApi.close();
});
</script>

<template>
  <div v-if="ready" class="lk-header-entry">
    <VbenIconButton
      :title="$t('ai.common.brand')"
      class="lk-header-entry-btn"
      @click="openDrawer"
    >
      <Sparkles class="size-4" />
    </VbenIconButton>

    <AssistantDrawer>
      <div class="lk-quick">
        <template v-if="messages.length === 0">
          <div class="lk-quick-kicker">QUICK ACTION</div>
          <h3 class="lk-quick-title">{{ $t('ai.assistant.hero_question') }}</h3>
          <p class="lk-quick-desc">
            {{ $t('ai.assistant.hero_hint') }}
          </p>
        </template>

        <div v-else class="lk-quick-messages">
          <div class="lk-quick-messages-head">
            <span>{{ $t('ai.assistant.conversations') }}</span>
            <button type="button" :title="$t('ai.assistant.new_chat')" @click="newConv">
              <Plus :size="14" />
              {{ $t('ai.assistant.new_chat') }}
            </button>
          </div>
          <AiChatMessages
            :messages="messages"
            compact
            @decide="decide"
            @preview="onPreviewArtifact"
          />
        </div>

        <div class="lk-quick-shortcuts">
          <button
            type="button"
            class="lk-quick-tools-btn lk-quick-shortcut-btn"
            :class="{ active: activePanel === 'commands' }"
            :title="$t('ai.assistant.view_commands')"
            @click="togglePanel('commands')"
          >
            <Zap :size="14" />
            <span>{{ $t('ai.assistant.quick_commands') }}</span>
            <span v-if="commands.length > 0" class="lk-quick-tools-count">
              {{ commands.length }}
            </span>
          </button>
          <button
            type="button"
            class="lk-quick-tools-btn lk-quick-shortcut-btn"
            :class="{ active: activePanel === 'skills' }"
            :title="$t('ai.assistant.view_skills')"
            @click="togglePanel('skills')"
          >
            <Lightbulb :size="14" />
            <span>{{ $t('ai.assistant.recommended_skills') }}</span>
            <span v-if="suggestions.length > 0" class="lk-quick-tools-count">
              {{ suggestions.length }}
            </span>
          </button>
        </div>

        <div v-if="activePanel === 'commands'" class="lk-quick-tools-panel lk-quick-panel">
          <div class="lk-quick-panel-head">
            <span>{{ $t('ai.assistant.quick_commands') }}</span>
            <span class="lk-quick-panel-tip">{{ $t('ai.assistant.commands_tip') }}</span>
          </div>
          <div class="lk-quick-panel-list">
            <button
              v-for="c in commands"
              :key="c.code"
              type="button"
              class="lk-quick-pick-row"
              :title="c.description || c.name"
              @click="onCommandPick(c)"
            >
              <span class="lk-quick-pick-line">
                <span class="lk-quick-pick-main">
                  <code class="lk-quick-cmd-code">
                    /{{ String(c.code).split('.').pop() }}
                  </code>
                  <span class="lk-quick-pick-name">{{ c.name }}</span>
                </span>
                <ArrowUpRight :size="15" />
              </span>
              <span v-if="c.description" class="lk-quick-pick-desc">
                {{ c.description }}
              </span>
            </button>
            <div v-if="commands.length === 0" class="lk-quick-tools-empty">
              {{ $t('ai.assistant.no_commands') }}
            </div>
          </div>
        </div>

        <div v-if="activePanel === 'skills'" class="lk-quick-tools-panel lk-quick-panel">
          <div class="lk-quick-panel-head">
            <span>{{ $t('ai.assistant.recommended_skills') }}</span>
            <span class="lk-quick-panel-tip">{{ $t('ai.assistant.click_to_fill') }}</span>
          </div>
          <div class="lk-quick-panel-list">
            <button
              v-for="item in suggestions"
              :key="item.key"
              type="button"
              class="lk-quick-pick-row"
              :title="item.prompt"
              @click="onSkillPick(item)"
            >
              <span class="lk-quick-pick-line">
                <span class="lk-quick-pick-name">{{ item.label }}</span>
                <ArrowUpRight :size="15" />
              </span>
            </button>
            <div v-if="suggestions.length === 0" class="lk-quick-tools-empty">
              {{ $t('ai.assistant.no_skills') }}
            </div>
          </div>
        </div>

        <div class="lk-quick-composer">
          <ElInput
            v-model="input"
            type="textarea"
            :rows="3"
            resize="none"
            class="lk-quick-input"
            :placeholder="$t('ai.assistant.command_hint')"
            @keydown.ctrl.enter.exact.prevent="execute"
          />

          <div v-if="attachments.length > 0" class="lk-quick-attachments">
            <span
              v-for="att in attachments"
              :key="att.id"
              class="lk-quick-attachment"
            >
              <Loader2 v-if="att.uploading" :size="12" class="lk-spin" />
              <FileText v-else :size="12" />
              <span class="lk-quick-attachment-name">{{ att.name }}</span>
              <button
                type="button"
                :title="$t('ai.common.remove')"
                @click="removeAttachment(att.id)"
              >
                <X :size="11" />
              </button>
            </span>
          </div>

          <div class="lk-quick-tools">
            <div class="lk-quick-tools-left">
              <input
                ref="fileInputRef"
                type="file"
                multiple
                class="lk-quick-file"
                @change="onFileChange"
              />
              <button
                type="button"
                class="lk-quick-tool-btn"
                :title="$t('ai.assistant.add_attachment')"
                :disabled="uploading || sending"
                @click="pickFile"
              >
                <Paperclip :size="15" />
              </button>
              <Sparkles :size="13" class="lk-quick-domain-icon" />
              <ElSelect v-model="domain" size="small" class="lk-quick-domain">
                <ElOption
                  v-for="d in domains"
                  :key="d.key"
                  :label="d.label"
                  :value="d.key"
                />
                <ElOption
                  v-if="domains.length === 0"
                  :label="$t('ai.assistant.system_default')"
                  value="general"
                />
              </ElSelect>
              <button
                type="button"
                class="lk-quick-tools-btn"
                :class="{ active: activePanel === 'tools' }"
                :title="$t('ai.assistant.view_tools')"
                @click="togglePanel('tools')"
              >
                <Wrench :size="14" />
                <span>{{ $t('ai.common.tool') }}</span>
                <span v-if="toolList.length > 0" class="lk-quick-tools-count">
                  {{ toolList.length }}
                </span>
              </button>
            </div>
            <div class="lk-quick-conn" :class="{ online: connected }">
              {{ connected ? $t('ai.assistant.connected') : $t('ai.assistant.connecting') }}
            </div>
          </div>

          <div v-if="activePanel === 'tools'" class="lk-quick-tools-panel">
            <div class="lk-quick-tools-search">
              <Search :size="13" />
              <input
                v-model="toolKeyword"
                type="text"
                :placeholder="$t('ai.assistant.tool_search_placeholder')"
              />
            </div>
            <div class="lk-quick-tools-list">
              <template v-for="g in toolGroups" :key="g.key">
                <div class="lk-quick-tools-group">{{ g.label }}</div>
                <button
                  v-for="t in g.items"
                  :key="t.code"
                  type="button"
                  class="lk-quick-tool-row"
                  :title="t.description || t.name"
                  @click="onToolClick(t)"
                >
                  <span class="lk-quick-tool-line">
                    <span class="lk-quick-tool-name">{{ t.name }}</span>
                    <span v-if="t.plugin" class="lk-quick-tool-badge">{{ t.plugin }}</span>
                    <span v-if="t.requires_confirm" class="lk-quick-tool-badge warn">
                      {{ $t('ai.designer.need_confirm') }}
                    </span>
                  </span>
                  <code class="lk-quick-tool-code">{{ t.code }}</code>
                  <span v-if="t.description" class="lk-quick-tool-desc">
                    {{ t.description }}
                  </span>
                </button>
              </template>
              <div v-if="toolGroups.length === 0" class="lk-quick-tools-empty">
                {{ toolKeyword ? $t('ai.assistant.no_tool_match') : $t('ai.assistant.no_tools') }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="lk-quick-footer">
          <span class="lk-quick-shortcut">{{ $t('ai.assistant.ctrl_enter_execute') }}</span>
          <button type="button" class="lk-quick-open" @click="openFull">
            {{ $t('ai.assistant.open_full') }}
          </button>
          <ElButton
            v-if="!sending"
            type="primary"
            class="lk-quick-exec"
            :disabled="(!input.trim() && attachments.length === 0) || uploading"
            @click="execute"
          >
            <Sparkles class="lk-quick-exec-icon" :size="14" />
            {{ $t('ai.assistant.execute_command') }}
          </ElButton>
          <ElButton v-else type="danger" class="lk-quick-exec" @click="stop">
            {{ $t('ai.assistant.stop') }}
          </ElButton>
        </div>
      </template>
    </AssistantDrawer>
  </div>
</template>

<style scoped>
.lk-header-entry {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.lk-quick {
  display: flex;
  height: 100%;
  flex-direction: column;
  gap: 14px;
  padding: 22px 24px;
  overflow-y: auto;
  box-sizing: border-box;
}

.lk-quick-kicker {
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.lk-quick-title {
  margin: -6px 0 0;
  color: var(--el-text-color-primary);
  font-size: 24px;
  font-weight: 700;
}

.lk-quick-desc {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.lk-quick-composer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: auto;
}

.lk-quick-shortcuts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.lk-quick-shortcuts .lk-quick-shortcut-btn {
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-extra-light);
}

.lk-quick-shortcuts .lk-quick-shortcut-btn:hover,
.lk-quick-shortcuts .lk-quick-shortcut-btn.active {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.lk-quick-input :deep(.el-textarea__inner) {
  min-height: 88px !important;
  padding: 12px 14px;
  border-radius: 12px;
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
  font-size: 13px;
  line-height: 1.6;
  resize: none;
}

.lk-quick-input :deep(.el-textarea__inner:focus) {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.lk-quick-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lk-quick-attachment {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font-size: 11px;
}

.lk-quick-attachment-name {
  overflow: hidden;
  max-width: 160px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-attachment button {
  display: inline-flex;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.lk-quick-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 8px;
}

.lk-quick-tools-left {
  display: inline-flex;
  flex: 1;
  flex-wrap: wrap;
  min-width: 0;
  align-items: center;
  gap: 4px 6px;
}

.lk-quick-file {
  display: none;
}

.lk-quick-tool-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

.lk-quick-tool-btn:hover:not(:disabled) {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.lk-quick-domain-icon {
  color: var(--el-text-color-secondary);
}

.lk-quick-domain {
  width: 100px;
}

.lk-quick-domain :deep(.el-select__wrapper) {
  min-height: 28px;
  padding: 0 4px 0 2px;
  background: transparent;
  box-shadow: none;
}

.lk-quick-tools-btn {
  display: inline-flex;
  flex-shrink: 0;
  height: 28px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
  white-space: nowrap;
}

.lk-quick-tools-btn:hover,
.lk-quick-tools-btn.active {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}

.lk-quick-tools-count {
  padding: 0 5px;
  border-radius: 8px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 16px;
}

.lk-quick-tools-panel {
  padding: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-fill-color-blank);
}

.lk-quick-tools-search {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  color: var(--el-text-color-placeholder);
}

.lk-quick-tools-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--el-text-color-primary);
  font-family: inherit;
  font-size: 12px;
}

.lk-quick-tools-list {
  max-height: 220px;
  overflow-y: auto;
}

.lk-quick-tools-group {
  padding: 6px 4px 2px;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}

.lk-quick-tool-row {
  display: block;
  width: 100%;
  padding: 6px 4px;
  border: none;
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}

.lk-quick-tool-row:hover {
  background: var(--el-fill-color-light);
}

.lk-quick-tool-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.lk-quick-tool-name {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-tool-badge {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  background: rgb(99 102 241 / 12%);
  color: var(--el-color-primary);
  font-size: 10px;
  line-height: 16px;
}

.lk-quick-tool-badge.warn {
  background: rgb(245 158 11 / 15%);
  color: var(--el-color-warning);
}

.lk-quick-tool-code {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-tool-desc {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-tools-empty {
  padding: 12px 4px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.lk-quick-cmd-main {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.lk-quick-cmd-code {
  flex: none;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 16px;
}

.lk-quick-skill-head {
  margin-top: 8px;
}

.lk-quick-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 6px 6px;
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 600;
}

.lk-quick-panel-tip {
  color: var(--el-text-color-placeholder);
  font-weight: 400;
}

.lk-quick-panel-list {
  max-height: 240px;
  overflow-y: auto;
}

.lk-quick-pick-row {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 7px 6px;
  border: none;
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}

.lk-quick-pick-row:hover {
  background: var(--el-fill-color-light);
}

.lk-quick-pick-line {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lk-quick-pick-main {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.lk-quick-pick-name {
  overflow: hidden;
  color: var(--el-text-color-primary);
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-pick-line svg {
  flex: none;
  color: var(--el-text-color-placeholder);
}

.lk-quick-pick-desc {
  width: 100%;
  overflow: hidden;
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-quick-conn {
  flex-shrink: 0;
  margin-left: auto;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  white-space: nowrap;
}

.lk-quick-conn.online {
  color: var(--el-color-success);
}

.lk-quick-cmd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 600;
}

.lk-quick-cmd-tip {
  color: var(--el-text-color-placeholder);
  font-weight: 400;
}

.lk-quick-cmds {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--el-border-color-lighter);
}

.lk-quick-cmds button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 2px;
  border: none;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 13px;
  text-align: left;
}

.lk-quick-cmds button:hover {
  color: var(--el-color-primary);
}

.lk-quick-cmds button:hover svg {
  transform: translate(2px, -2px);
}

.lk-quick-cmds button svg {
  flex: none;
  color: var(--el-text-color-placeholder);
  transition: transform 0.15s ease;
}

.lk-quick-messages {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}

.lk-quick-messages-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 600;
}

.lk-quick-messages-head button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 12px;
}

.lk-quick-footer {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lk-quick-shortcut {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.lk-quick-open {
  margin-left: auto;
  padding: 6px 4px;
  border: none;
  background: transparent;
  color: var(--el-text-color-regular);
  cursor: pointer;
  font-size: 13px;
}

.lk-quick-open:hover {
  color: var(--el-color-primary);
}

.lk-quick-exec {
  min-width: 104px;
  border-radius: 9px;
}

.lk-quick-exec-icon {
  margin-right: 4px;
}

.lk-spin {
  animation: lk-quick-rotate 1s linear infinite;
}

@keyframes lk-quick-rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>

<style>
.lk-assistant-drawer .el-drawer__header {
  padding: 16px 24px !important;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.lk-assistant-drawer .el-drawer__title::before {
  content: '✦';
  margin-right: 8px;
  color: #6a5cf5;
  font-size: 16px;
}

.lk-assistant-drawer .el-drawer__footer {
  padding: 14px 24px !important;
  justify-content: space-between !important;
}
</style>
