import type {
  AiAssistantBootstrap,
  AiAssistantDomain,
  AiChatAttachment,
} from '../api/assistant';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { ElMessage, ElMessageBox } from 'element-plus';

import { $t } from '#/locales';

import { AiAssistantService } from '../api/assistant';
import { AiToolService } from '../api/tool';
import { useAiWs } from './useAiWs';

export interface ChatAttachmentItem extends AiChatAttachment {
  uploading?: boolean;
}

const MAX_ATTACHMENTS = 6;

export function useAiChat(options: { autoInit?: boolean } = {}) {
  const router = useRouter();
  const ws = useAiWs();
  const wsStatus = ws.status;

  const bootstrap = ref<Partial<AiAssistantBootstrap>>({});
  const domains = ref<AiAssistantDomain[]>([]);
  const domain = ref('general');
  const deepThink = ref(false);
  const projectId = ref('');
  const models = ref<AiAssistantBootstrap['models']>([]);
  const agents = ref<AiAssistantBootstrap['agents']>([]);
  const commands = ref<AiAssistantBootstrap['commands']>([]);
  const tools = ref<AiAssistantBootstrap['tools']>([]);
  const agentId = ref('0');
  const modelId = ref('0');

  const conversations = ref<any[]>([]);
  const currentId = ref('');
  const messages = ref<any[]>([]);
  const lastArtifact = ref<any>(null);
  const input = ref('');
  const sending = ref(false);
  const uploadingCount = ref(0);
  const attachments = ref<ChatAttachmentItem[]>([]);

  let offFrame: (() => void) | null = null;
  let initialized = false;

  const connected = computed(() => wsStatus.value === 'open');
  const currentDomain = computed(
    () => domains.value.find((item) => item.key === domain.value) || null,
  );
  const suggestions = computed(
    () =>
      currentDomain.value?.suggestions || [
        {
          key: 'help',
          label: $t('ai.agent.start_chat'),
          prompt: $t('ai.agent.greeting_message'),
        },
      ],
  );
  const uploading = computed(() => uploadingCount.value > 0);

  function scrollToBottom(selector = '.lk-chat-messages') {
    requestAnimationFrame(() => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  function scrollToTop(selector = '.lk-chat-messages') {
    requestAnimationFrame(() => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (el) el.scrollTop = 0;
    });
  }

  function newConv() {
    currentId.value = '';
    messages.value = [];
    attachments.value = [];
  }

  async function loadConversations() {
    try {
      const res: any = await AiAssistantService.conversations({
        page: 1,
        limit: 50,
      });
      conversations.value = res?.items || [];
    } catch {
      conversations.value = [];
    }
  }

  async function openConv(id: string) {
    currentId.value = id;
    attachments.value = [];
    try {
      const res: any = await AiAssistantService.messages({
        conversation_id: id,
      });
      messages.value = (res?.items || []).map((item: any) => ({
        ...item,
        tool_calls: Array.isArray(item.tool_calls)
          ? item.tool_calls
          : [],
      }));
      // 打开历史会话默认定位到顶部，直接看到会话开头；发送/流式仍自动滚到底
      scrollToTop();
    } catch (error: any) {
      // 会话已失效时清空选中态，避免后续发送一直携带不存在的 conversation_id
      currentId.value = '';
      messages.value = [];
      ElMessage.error(error?.message || $t('ai.assistant.messages_load_failed'));
    }
  }

  async function renameConv(item: any) {
    try {
      const { value } = await ElMessageBox.prompt($t('ai.assistant.rename_placeholder'), $t('ai.assistant.rename_conversation'), {
        inputValue: item.title || '',
        inputPattern: /\S+/,
        inputErrorMessage: $t('ai.assistant.title_required'),
      });
      await AiAssistantService.rename({
        conversation_id: item.id,
        title: String(value || '').trim(),
      });
      await loadConversations();
    } catch {
      // 用户取消
    }
  }

  async function removeConv(item: any) {
    try {
      await ElMessageBox.confirm($t('ai.assistant.delete_confirm'), $t('ai.assistant.delete_conversation'), {
        type: 'warning',
      });
    } catch {
      return;
    }
    try {
      await AiAssistantService.remove(String(item.id));
      if (String(currentId.value) === String(item.id)) newConv();
      ElMessage.success($t('ai.common.deleted'));
      await loadConversations();
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.common.delete_failed'));
    }
  }

  async function removeConversations(ids: string[]): Promise<boolean> {
    const list = ids.map(String).filter(Boolean);
    if (list.length === 0) return false;
    try {
      await ElMessageBox.confirm(
        $t('ai.assistant.batch_delete_confirm', { count: list.length }),
        $t('ai.assistant.batch_delete'),
        { type: 'warning' },
      );
    } catch {
      return false;
    }
    try {
      await AiAssistantService.batchRemove(list);
      if (list.includes(String(currentId.value))) newConv();
      ElMessage.success($t('ai.assistant.deleted_convs', { count: list.length }));
      await loadConversations();
      return true;
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.common.delete_failed'));
      return false;
    }
  }

  async function togglePinConv(item: any) {
    try {
      await AiAssistantService.pin({ conversation_id: item.id });
      await loadConversations();
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.common.action_failed'));
    }
  }

  function onFrame(frame: any) {
    if (frame.e === 'stream' && frame.d) {
      const d = frame.d;
      if (d.type === 'start') {
        if (!messages.value.some((m) => m.id === d.assistant_message_id)) {
          messages.value.push({
            id: d.assistant_message_id,
            role: 'assistant',
            content: '',
            reasoning_content: '',
            status: 'streaming',
            tool_calls: [],
          });
        }
        scrollToBottom();
        return;
      }
      const target = messages.value.findLast((m) => m.role === 'assistant');
      if (!target) return;
      switch (d.type) {
        case 'action_required': {
          target.action_token = d.token;
          target.action_pending = true;
          break;
        }
        case 'artifact': {
          const artifact = {
            id: String(d.file_id || d.id || ''),
            file_id: String(d.file_id || d.id || ''),
            name: String(d.name || ''),
            artifact_type: String(d.artifact_type || ''),
            ext: String(d.ext || ''),
            size: Number(d.size || 0),
          };
          if (artifact.id && artifact.name) {
            const list = Array.isArray(target.artifacts) ? target.artifacts : [];
            if (!list.some((a: any) => String(a?.id || a?.file_id || '') === artifact.id)) {
              target.artifacts = [...list, artifact];
            }
            lastArtifact.value = { ...artifact, nonce: Date.now() };
          }
          break;
        }
        case 'citations': {
          target.citations = d.items || [];
          break;
        }
        case 'content': {
          target.content += d.delta || '';
          break;
        }
        case 'reasoning': {
          target.reasoning_content =
            (target.reasoning_content || '') + (d.delta || '');
          break;
        }
        case 'tool_call': {
          target.tool_calls = target.tool_calls || [];
          const exists = target.tool_calls.find(
            (t: any) => t.id === d.id && t.code === d.code,
          );
          if (exists) {
            Object.assign(exists, d);
          } else {
            target.tool_calls.push({
              ...d,
              status: d.requires_confirm ? 'pending' : 'running',
            });
          }
          break;
        }
        case 'tool_result': {
          const t = (target.tool_calls || []).find(
            (x: any) => x.id === d.id,
          );
          if (t) {
            t.result_preview = d.preview;
            if (d.navigate) {
              t.navigate = d.navigate;
              t.navigate_label = d.navigate_label || '';
            }
          }
          break;
        }
        default: {
          break;
        }
      }
      scrollToBottom();
    } else if (frame.e === 'completed') {
      const d = frame.d || {};
      const target = messages.value.findLast((m) => m.role === 'assistant');
      if (target) {
        target.status = d.status === 'success' ? 'completed' : d.status || 'failed';
        target.action_pending = d.action_pending || target.action_pending;
        target.action_token = d.action_token || target.action_token;
        if (d.error && !target.error_msg) target.error_msg = d.error;
      }
      sending.value = false;
      scrollToBottom();
    }
  }

  async function runLocalCommand(content: string): Promise<boolean> {
    const m = content.match(/^\/([a-zA-Z0-9_.-]+)\s*([\s\S]*)$/);
    if (!m) return false;
    const raw = m[1];
    const rest = (m[2] || '').trim();
    const cmd = commands.value.find(
      (c) =>
        c.code === raw ||
        String(c.code).split('.').pop() === raw ||
        c.name === raw,
    );
    if (!cmd) return false;
    let args: any = {};
    const alias = String(cmd.code).split('.').pop();
    if (alias === 'page') args = { path: rest };
    else if (alias === 'menus') args = { keyword: rest };
    try {
      const res: any = await AiToolService.executeCommand({
        command: cmd.code,
        args,
      });
      if (res?.kind === 'navigate' && res?.path) {
        messages.value.push({
          id: `local-${Date.now()}`,
          role: 'assistant',
          content: res.text || $t('ai.assistant.opened_path', { path: res.path }),
          status: 'completed',
          tool_calls: [],
        });
        window.dispatchEvent(new Event('ai:admin-navigate'));
        await router.push(String(res.path));
      } else {
        messages.value.push({
          id: `local-${Date.now()}`,
          role: 'assistant',
          content: res?.text || $t('ai.assistant.command_executed'),
          status: 'completed',
          tool_calls: [],
        });
      }
      scrollToBottom();
      return true;
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.assistant.command_failed'));
      return true;
    }
  }

  async function send() {
    const content = input.value.trim();
    if (!content && attachments.value.length === 0) return;
    const readyAttachments = attachments.value.filter(
      (item) => item.id && !item.uploading,
    );
    if (uploading.value) {
      ElMessage.warning($t('ai.assistant.uploading_wait'));
      return;
    }
    if (content.startsWith('/')) {
      const rest = content.replace(/^\/[a-zA-Z0-9_.-]+\s*/, '');
      const alias = content.slice(1).split(/\s+/)[0];
      if (commands.value.some((c) => String(c.code).split('.').pop() === alias)) {
        input.value = '';
        messages.value.push({
          id: `local-u-${Date.now()}`,
          role: 'user',
          content,
          status: 'completed',
        });
        await runLocalCommand(`/${alias} ${rest}`);
        return;
      }
    }
    if (!connected.value) {
      ElMessage.warning($t('ai.assistant.ws_reconnecting'));
      return;
    }
    sending.value = true;
    const attachmentSnapshot = readyAttachments.map((item) => ({
      id: item.id,
      name: item.name,
      ext: item.ext || '',
      size: item.size || 0,
      parse_status: item.parse_status || 'ready',
    }));
    const payload: any = {
      content,
      conversation_id: currentId.value || undefined,
      agent_id:
        agentId.value && agentId.value !== '0' ? agentId.value : undefined,
      model_id:
        modelId.value && modelId.value !== '0' ? modelId.value : undefined,
      domain: domain.value,
      deep_think: deepThink.value,
      project_id: projectId.value || undefined,
      attachments: attachmentSnapshot,
    };
    input.value = '';
    attachments.value = [];
    try {
      const res: any = await AiAssistantService.send(payload);
      currentId.value = res.conversation_id;
      messages.value.push(
        {
          id: res.user_message_id,
          role: 'user',
          content,
          attachments: attachmentSnapshot,
          status: 'completed',
        },
        {
          id: res.assistant_message_id,
          role: 'assistant',
          content: '',
          status: 'streaming',
          tool_calls: [],
        },
      );
      ws.trackStream(res.stream_id);
      scrollToBottom();
      void loadConversations();
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.assistant.send_failed'));
      sending.value = false;
      // 发送失败恢复输入内容与附件
      if (!input.value) input.value = content;
      if (attachments.value.length === 0) {
        attachments.value = readyAttachments;
      }
    }
  }

  async function stop() {
    try {
      await AiAssistantService.stop({
        conversation_id: currentId.value,
      });
    } catch {
      // ignore
    }
  }

  async function decide(target: any, decision: string) {
    if (!target.action_token) return;
    try {
      await AiAssistantService.decide({
        token: target.action_token,
        decision,
      });
      const res: any = await AiAssistantService.continueChat({
        conversation_id: currentId.value,
        action_token: target.action_token,
        domain: domain.value,
      });
      ws.trackStream(res.stream_id);
      target.action_pending = false;
      messages.value.push({
        id: res.assistant_message_id,
        role: 'assistant',
        content: '',
        status: 'streaming',
        tool_calls: [],
      });
      scrollToBottom();
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.common.action_failed'));
    }
  }

  async function uploadFiles(files: File[] | FileList) {
    const list = [...files];
    for (const file of list) {
      if (attachments.value.length >= MAX_ATTACHMENTS) {
        ElMessage.warning($t('ai.assistant.max_attachments', { count: MAX_ATTACHMENTS }));
        break;
      }
      uploadingCount.value += 1;
      const localId = `uploading-${Date.now()}-${Math.random()}`;
      attachments.value.push({
        id: localId,
        name: file.name,
        ext: file.name.split('.').pop() || '',
        size: file.size,
        uploading: true,
      });
      try {
        const res: any = await AiAssistantService.uploadAttachment(file);
        const target = attachments.value.find((item) => item.id === localId);
        if (target) {
          target.id = String(res?.id || '');
          target.name = String(res?.name || file.name);
          target.ext = String(res?.ext || target.ext || '');
          target.size = Number(res?.size || file.size);
          target.parse_status = String(res?.parse_status || 'ready');
          target.uploading = false;
        }
      } catch (error: any) {
        attachments.value = attachments.value.filter(
          (item) => item.id !== localId,
        );
        ElMessage.error(error?.message || $t('ai.assistant.upload_failed_file', { name: file.name }));
      } finally {
        uploadingCount.value = Math.max(0, uploadingCount.value - 1);
      }
    }
  }

  function removeAttachment(id: string) {
    attachments.value = attachments.value.filter((item) => item.id !== id);
  }

  function clearAttachments() {
    attachments.value = [];
  }

  function applySuggestion(item: { label: string; prompt: string }) {
    input.value = item.prompt;
  }

  function useCommand(cmd: { code: string }) {
    const alias = String(cmd.code).split('.').pop();
    input.value = alias === 'page' ? '/page ' : `/${alias} `;
  }

  const LAST_CONVERSATION_KEY = 'ai-admin-assistant-conversation';

  watch(currentId, (id) => {
    try {
      if (id) sessionStorage.setItem(LAST_CONVERSATION_KEY, String(id));
      else sessionStorage.removeItem(LAST_CONVERSATION_KEY);
    } catch {
      // ignore
    }
  });

  /** 从后台页面返回助手时恢复上次会话 */
  async function restoreLastConversation() {
    try {
      const id = sessionStorage.getItem(LAST_CONVERSATION_KEY);
      if (!id) return;
      await loadConversations();
      if (conversations.value.some((item: any) => String(item.id) === String(id))) {
        await openConv(id);
      } else {
        sessionStorage.removeItem(LAST_CONVERSATION_KEY);
      }
    } catch {
      // ignore
    }
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    try {
      const res = await AiAssistantService.bootstrap();
      bootstrap.value = res || {};
      agents.value = res?.agents || [];
      models.value = res?.models || [];
      commands.value = res?.commands || [];
      tools.value = res?.tools || [];
      domains.value = res?.domains || [];
      if (res?.ws_url) ws.setWsUrl(res.ws_url);
      const defaultDomain = res?.default_domain || 'general';
      if (domains.value.some((item) => item.key === defaultDomain)) {
        domain.value = defaultDomain;
      } else if (domains.value.length > 0) {
        domain.value = domains.value[0]!.key;
      }
      if (res?.default_agent_id && res.default_agent_id !== '0') {
        agentId.value = String(res.default_agent_id);
      }
    } catch (error: any) {
      ElMessage.error(error?.message || $t('ai.assistant.init_failed'));
    }
    offFrame = ws.onFrame(onFrame);
    ws.connect();
    void loadConversations();
  }

  function destroy() {
    offFrame?.();
    offFrame = null;
    ws.close();
  }

  // 供组件在 setup 内自动初始化与销毁
  onMounted(() => {
    if (options.autoInit !== false) void init();
  });
  onUnmounted(() => {
    destroy();
  });

  return {
    agentId,
    agents,
    applySuggestion,
    attachments,
    bootstrap,
    clearAttachments,
    commands,
    connected,
    conversations,
    currentDomain,
    currentId,
    decide,
    deepThink,
    destroy,
    domain,
    domains,
    init,
    input,
    lastArtifact,
    loadConversations,
    messages,
    modelId,
    models,
    newConv,
    openConv,
    projectId,
    removeAttachment,
    removeConv,
    removeConversations,
    renameConv,
    restoreLastConversation,
    scrollToBottom,
    scrollToTop,
    send,
    sending,
    stop,
    suggestions,
    togglePinConv,
    tools,
    uploadFiles,
    uploading,
    useCommand,
    wsStatus,
  };
}
