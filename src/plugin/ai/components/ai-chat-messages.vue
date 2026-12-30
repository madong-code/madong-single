<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { ElButton, ElTag } from 'element-plus';
import { ArrowUpRight, Bot, Check, ChevronDown, FileText, Sparkles, Wrench } from 'lucide-vue-next';

import { $t } from '#/locales';

defineOptions({ name: 'AiChatMessages' });

const props = withDefaults(
  defineProps<{
    compact?: boolean;
    messages: any[];
  }>(),
  { compact: false },
);

const emit = defineEmits<{
  decide: [target: any, decision: string];
  preview: [artifact: any];
}>();

const listRef = ref<HTMLElement | null>(null);
let lastMessageIds = new Set<string>();

function scrollToBottom() {
  nextTick(() => {
    const el = listRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

function scrollToTop() {
  nextTick(() => {
    const el = listRef.value;
    if (el) el.scrollTop = 0;
  });
}

watch(
  () =>
    props.messages
      .map(
        (m) =>
          `${m.id}:${String(m.content || '').length}:${m.tool_calls?.length || 0}:${m.status || ''}`,
      )
      .join('|'),
  () => {
    const ids = props.messages.map((m) => String(m.id));
    // 切换会话或首次加载：直接定位到顶部；同一会话追加 / 流式更新：滚到底
    const isNewConversation = !ids.some((id) => lastMessageIds.has(id));
    lastMessageIds = new Set(ids);
    if (isNewConversation && ids.length > 0) {
      scrollToTop();
    } else {
      scrollToBottom();
    }
  },
  { immediate: true },
);

defineExpose({ scrollToBottom, scrollToTop });

/** 工具调用默认折叠成一行摘要，不刷屏；需确认的交互始终单独展示 */
const expandedTools = ref<Record<string, boolean>>({});

function toggleTools(id: string) {
  expandedTools.value[id] = !expandedTools.value[id];
}

function toolNamesPreview(m: any): string {
  const names = (m.tool_calls || []).map((t: any) => String(t.name || t.code || $t('ai.common.tool')));
  const head = names.slice(0, 2).join('、');
  return names.length > 2 ? $t('ai.common.more_items', { head, count: names.length }) : head;
}

function pendingConfirmTools(m: any): any[] {
  return (m.tool_calls || []).filter((t: any) => t.requires_confirm && m.action_pending);
}

const router = useRouter();

function navigateActions(m: any): Array<{ label: string; path: string }> {
  const out: Array<{ label: string; path: string }> = [];
  const seen = new Set<string>();
  for (const t of m.tool_calls || []) {
    const path = String(t.navigate || '');
    if (!path.startsWith('/') || seen.has(path)) continue;
    seen.add(path);
    out.push({ path, label: String(t.navigate_label || '') });
  }
  return out;
}

function goToPage(path: string) {
  window.dispatchEvent(new Event('ai:admin-navigate'));
  void router.push(path);
}

function artifactMeta(artifact: any): string {
  const ext = String(artifact?.ext || artifact?.artifact_type || '').toUpperCase();
  const size = Number(artifact?.size || 0);
  const sizeText = size <= 0
    ? ''
    : size < 1024
      ? `${size} B`
      : size < 1024 * 1024
        ? `${(size / 1024).toFixed(1)} KB`
        : `${(size / 1024 / 1024).toFixed(1)} MB`;
  return [ext, sizeText].filter(Boolean).join(' · ');
}
</script>

<template>
  <div ref="listRef" class="lk-chat-messages" :class="{ compact }">
    <div class="lk-chat-inner">
    <div
      v-for="m in messages"
      :key="m.id"
      class="lk-msg"
      :class="[m.role, { compact }]"
    >
      <template v-if="m.role === 'user'">
        <div class="lk-user-bubble">
          <div v-if="m.attachments?.length" class="lk-msg-attachments">
            <span
              v-for="att in m.attachments"
              :key="att.id || att.name"
              class="lk-msg-attachment"
            >
              <FileText :size="13" />
              <span>{{ att.name }}</span>
            </span>
          </div>
          <div v-if="m.content" class="lk-user-text">{{ m.content }}</div>
        </div>
      </template>

      <template v-else>
        <div class="lk-assistant-avatar">
          <Bot :size="15" />
        </div>
        <div class="lk-assistant-main">
          <div v-if="m.reasoning_content" class="lk-reason">
            <details>
              <summary>{{ $t('ai.assistant.reasoning') }}</summary>
              <div class="lk-reason-body">{{ m.reasoning_content }}</div>
            </details>
          </div>

          <div
            v-if="m.content"
            class="lk-assistant-content"
          >
            {{ m.content }}
          </div>

          <div v-if="m.tool_calls?.length" class="lk-tools">
            <button
              type="button"
              class="lk-tool-summary"
              @click="toggleTools(String(m.id))"
            >
              <Wrench :size="12" />
              <span class="lk-tool-summary-text">
                {{ $t('ai.assistant.executed_tools', { count: m.tool_calls.length, names: toolNamesPreview(m) }) }}
              </span>
              <ChevronDown
                :size="12"
                class="lk-tool-chevron"
                :class="{ open: expandedTools[String(m.id)] }"
              />
            </button>
            <div v-if="expandedTools[String(m.id)]" class="lk-tool-list">
              <div
                v-for="(t, idx) in m.tool_calls"
                :key="`${t.id}-${t.code}-${idx}`"
                class="lk-tool"
              >
                <div class="lk-tool-head">
                  <span class="lk-tool-name">{{ t.name || t.code }}</span>
                  <ElTag
                    size="small"
                    :type="t.requires_confirm ? 'warning' : 'success'"
                    effect="plain"
                  >
                    {{ t.requires_confirm ? $t('ai.designer.need_confirm') : $t('ai.designer.called') }}
                  </ElTag>
                </div>
                <div v-if="t.result_preview" class="lk-tool-result">
                  {{ String(t.result_preview).slice(0, 160) }}
                </div>
              </div>
            </div>
          </div>

          <button
            v-for="nav in navigateActions(m)"
            :key="`nav-${nav.path}`"
            type="button"
            class="lk-nav-action"
            @click="goToPage(nav.path)"
          >
            <ArrowUpRight :size="13" />
            <span>{{ $t('ai.assistant.open_admin_page') }}{{ nav.label ? `：${nav.label}` : '' }}</span>
          </button>

          <div v-if="m.artifacts?.length" class="lk-artifacts">
            <div class="lk-artifacts-title">
              <Sparkles :size="12" /> {{ $t('ai.assistant.generate_artifact') }}
            </div>
            <button
              v-for="(a, i) in m.artifacts"
              :key="`artifact-${a.id || a.file_id || i}`"
              type="button"
              class="lk-artifact"
              @click="emit('preview', a)"
            >
              <FileText :size="14" />
              <span class="lk-artifact-name">{{ a.name }}</span>
              <span v-if="artifactMeta(a)" class="lk-artifact-meta">{{ artifactMeta(a) }}</span>
              <ArrowUpRight :size="13" class="lk-artifact-open" />
            </button>
          </div>

          <div
            v-for="t in pendingConfirmTools(m)"
            :key="`confirm-${t.id}-${t.code}`"
            class="lk-tool lk-tool-confirm"
          >
            <div class="lk-tool-head">
              <span class="lk-tool-name">
                <Wrench :size="12" />
                {{ t.name || t.code }}
              </span>
              <ElTag size="small" type="warning" effect="plain">{{ $t('ai.designer.need_confirm') }}</ElTag>
            </div>
            <div class="lk-tool-actions">
              <ElButton
                size="small"
                type="primary"
                @click="emit('decide', m, 'approve')"
              >
                <Check :size="13" class="mr-1" /> {{ $t('ai.assistant.confirm_execute') }}
              </ElButton>
              <ElButton size="small" @click="emit('decide', m, 'reject')">
                {{ $t('ai.common.cancel') }}
              </ElButton>
            </div>
          </div>

          <div v-if="m.citations?.length" class="lk-citations">
            <div class="lk-citations-title">
              <Sparkles :size="12" /> {{ $t('ai.assistant.citations') }}
            </div>
            <div
              v-for="(c, i) in m.citations"
              :key="i"
              class="lk-citation"
            >
              {{ c.doc_title || c.title || $t('ai.knowledge.knowledge_chunk') }} #{{ c.seq || Number(i) + 1 }}：{{
                String(c.content || '').slice(0, 120)
              }}
            </div>
          </div>

          <div
            v-if="m.status === 'streaming' && !m.content && (m.tool_calls || []).length === 0"
            class="lk-typing"
          >
            <span></span><span></span><span></span>
          </div>

          <div
            v-if="m.status === 'failed' || m.status === 'aborted'"
            class="lk-error"
          >
            {{ m.error_msg || (m.status === 'aborted' ? $t('ai.assistant.stopped') : $t('ai.assistant.generation_failed')) }}
          </div>
        </div>
      </template>
    </div>
    </div>
  </div>
</template>

<style scoped>
.lk-chat-messages {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow-y: auto;
}

/* 与前台 workbench-chat.vue 一致：消息内容居中限宽 860px，滚动条在外缘 */
.lk-chat-inner {
  display: flex;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  flex-direction: column;
  gap: 18px;
  padding: 20px 24px;
  box-sizing: border-box;
}

.lk-msg {
  display: flex;
  width: 100%;
  gap: 10px;
}

.lk-msg.user {
  justify-content: flex-end;
}

.lk-user-bubble {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 14px 14px 4px 14px;
  background: linear-gradient(135deg, #4f6ef7, #6a5cf5);
  color: #fff;
  box-shadow: 0 4px 14px rgb(79 110 247 / 22%);
}

.lk-user-text {
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.lk-msg-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}

.lk-msg-attachment {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  background: rgb(255 255 255 / 18%);
  font-size: 12px;
}

.lk-assistant-avatar {
  display: flex;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.lk-assistant-main {
  display: flex;
  min-width: 0;
  max-width: 86%;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}

.lk-assistant-content {
  color: var(--el-text-color-primary);
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}

.lk-reason {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.lk-reason summary {
  cursor: pointer;
  user-select: none;
}

.lk-reason-body {
  margin-top: 6px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.lk-tool {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  font-size: 12px;
}

.lk-tool-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lk-tool-name {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--el-text-color-regular);
  font-weight: 600;
}

.lk-tools {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lk-tool-summary {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font-family: inherit;
  font-size: 11.5px;
}

.lk-tool-summary:hover {
  color: var(--el-text-color-primary);
}

.lk-tool-summary-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-tool-chevron {
  flex: none;
  transition: transform 0.15s ease;
}

.lk-tool-chevron.open {
  transform: rotate(180deg);
}

.lk-tool-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lk-tool-confirm {
  border-color: var(--el-color-warning-light-5);
  background: var(--el-color-warning-light-9);
}

.lk-nav-action {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: 1px solid var(--el-color-primary-light-5);
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
}

.lk-nav-action:hover {
  border-color: var(--el-color-primary);
}

.lk-artifacts {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lk-artifacts-title {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 600;
}

.lk-artifact {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  text-align: left;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.lk-artifact:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.lk-artifact-name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lk-artifact-meta {
  flex: none;
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}

.lk-artifact-open {
  flex: none;
  color: var(--el-color-primary);
}

.lk-tool-result {
  color: var(--el-text-color-regular);
  line-height: 1.6;
  white-space: pre-wrap;
}

.lk-tool-actions {
  display: flex;
  gap: 8px;
}

.lk-citations {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-left: 3px solid var(--el-color-primary);
  border-radius: 4px;
  background: var(--el-color-primary-light-9);
}

.lk-citations-title {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
}

.lk-citation {
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.6;
}

.lk-error {
  color: var(--el-color-danger);
  font-size: 12px;
}

.lk-typing {
  display: inline-flex;
  gap: 4px;
  padding: 6px 0;
}

.lk-typing span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
  animation: lk-blink 1.2s infinite ease-in-out;
}

.lk-typing span:nth-child(2) {
  animation-delay: 0.2s;
}

.lk-typing span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes lk-blink {
  0%,
  80%,
  100% {
    opacity: 0.25;
  }

  40% {
    opacity: 1;
  }
}

.compact.lk-chat-messages {
  padding: 0;
}

.compact .lk-chat-inner {
  gap: 12px;
  padding: 12px;
}

.compact .lk-assistant-main {
  max-width: calc(100% - 40px);
}

.compact .lk-user-bubble {
  max-width: 88%;
  font-size: 13px;
}
</style>
