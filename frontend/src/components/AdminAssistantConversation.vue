<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { ArrowUp, ClipboardList, FolderOpen, MessageSquare, PanelRight, PanelRightClose, RotateCcw, X } from 'lucide-vue-next'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ComposerModelSelect from '@/components/ComposerModelSelect.vue'
import ConversationFileTree from '@/components/ConversationFileTree.vue'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ assistantId: string; name: string; iconOnly?: boolean }>()
const platform = usePlatformStore()
const allowed = computed(() => platform.canDebugOrganizationAssistant(props.assistantId))
const open = ref(false)
const directoryId = ref('')
const input = ref('')
const modelId = ref('')
const transcript = ref<HTMLElement>()
const editor = ref<HTMLTextAreaElement>()
const sidebarId = useId()
const sidebarOpen = ref(false)
const sidebarTab = ref('details')
const sidebarTabs = [
  { id: 'details', label: '运行详情', icon: ClipboardList },
  { id: 'files', label: '文件', icon: FolderOpen },
] as const
const context = computed(() => platform.readOrganizationAssistantDebug(directoryId.value, Array.from(input.value.trim()).length || 1, modelId.value))

function clearSession() {
  platform.endOrganizationAssistantDebug(directoryId.value)
  directoryId.value = ''
  input.value = ''
  modelId.value = ''
}

function closeConversation() {
  open.value = false
  clearSession()
}

function startConversation() {
  if (!open.value) {
    sidebarOpen.value = window.matchMedia('(min-width: 768px)').matches
    sidebarTab.value = 'details'
  }
  clearSession()
  directoryId.value = platform.startOrganizationAssistantDebug(props.assistantId) ?? ''
  open.value = !!directoryId.value
  if (open.value) void nextTick(() => editor.value?.focus())
}

async function send() {
  if (!open.value || !platform.sendOrganizationAssistantDebug(directoryId.value, input.value, modelId.value)) return
  input.value = ''
  await nextTick()
  transcript.value?.scrollTo({ top: transcript.value.scrollHeight })
  editor.value?.focus()
}

function handleEnter(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}

watch([allowed, () => props.assistantId, () => platform.currentUser.id], closeConversation)
onBeforeUnmount(clearSession)
</script>

<template>
  <template v-if="allowed">
    <AssistantCardAction v-if="iconOnly" kind="chat" :name="name" @click="startConversation" />
    <el-button v-else :icon="MessageSquare" @click="startConversation">对话</el-button>
    <el-dialog v-model="open" :title="`临时对话 · ${name}`" width="calc(100vw - 44px)"
      class="admin-assistant-conversation" modal-class="admin-assistant-conversation-overlay" append-to-body
      align-center destroy-on-close :show-close="false" :close-on-click-modal="false" @closed="clearSession" @open-auto-focus="editor?.focus()">
      <template #header="{ close }">
        <button type="button" class="debug-dialog-close" aria-label="关闭临时对话" title="关闭临时对话" @click="close">
          <X :size="18" aria-hidden="true" />
        </button>
      </template>
      <div v-if="context" class="admin-assistant-conversation-content">
        <div class="debug-layout" :class="{ 'has-sidebar': sidebarOpen }">
          <button type="button" class="toolbar-button debug-sidebar-toggle"
            :aria-label="sidebarOpen ? '收起右侧栏' : '展开右侧栏'" :title="sidebarOpen ? '收起右侧栏' : '展开右侧栏'"
            :aria-expanded="sidebarOpen" :aria-controls="sidebarId" @click="sidebarOpen = !sidebarOpen">
            <component :is="sidebarOpen ? PanelRightClose : PanelRight" :size="18" aria-hidden="true" />
          </button>
          <div class="debug-main">
            <div class="conversation-surface">
              <div ref="transcript" class="debug-transcript" :class="{ 'is-empty': !context.messages.length }">
                <div v-if="!context.messages.length && !context.blockers.length" class="debug-empty">输入一条样例消息，查看模拟回复。</div>
                <section v-else class="thread" role="log" aria-label="临时对话消息">
                  <article v-for="message in context.messages" :key="message.id" class="message" :class="'is-' + message.role">
                    <div class="message-body">
                      <p v-if="message.role === 'user'" class="message-text">{{ message.text }}</p>
                      <ConversationMarkdown v-else class="assistant-response" :text="message.text" />
                    </div>
                    <div v-if="message.model" class="message-actions">
                      <span class="message-model" :title="message.model.name">模拟回复 · {{ message.model.name }}</span>
                    </div>
                  </article>
                </section>
              </div>
              <div class="debug-composer-section" aria-label="会话操作">
                <form class="composer" @submit.prevent="send">
                  <textarea ref="editor" v-model="input" rows="1" aria-label="调试消息" placeholder="给助理发消息"
                    @keydown.enter="handleEnter"></textarea>
                  <ul v-if="context.blockers.length" class="debug-blockers" role="status">
                    <li v-for="reason in context.blockers" :key="reason">{{ reason }}</li>
                  </ul>
                  <div class="composer-toolbar">
                    <button type="button" class="composer-mode" @click="startConversation">
                      <RotateCcw :size="15" aria-hidden="true" />重新开始
                    </button>
                    <div class="composer-trailing">
                      <ComposerModelSelect v-model="modelId" class="conversation-model-select" :selection="context.defaultSelection" />
                      <button type="submit" class="send-button" aria-label="发送消息" title="发送消息"
                        :disabled="!input.trim() || !!context.blockers.length">
                        <ArrowUp :size="18" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <aside v-show="sidebarOpen" :id="sidebarId" class="right-sidebar debug-sidebar" aria-label="会话右侧栏">
            <section class="sidebar-pane">
              <header class="sidebar-toolbar">
                <div class="sidebar-tabs" role="group" aria-label="右侧栏标签">
                  <div v-for="tab in sidebarTabs" :key="tab.id" class="sidebar-tab" :class="{ selected: sidebarTab === tab.id }">
                    <button type="button" :aria-pressed="sidebarTab === tab.id" @click="sidebarTab = tab.id">
                      <component :is="tab.icon" :size="14" aria-hidden="true" /><span>{{ tab.label }}</span>
                    </button>
                  </div>
                </div>
              </header>
              <div class="debug-sidebar-body">
                <div v-if="sidebarTab === 'details'" class="debug-run-details">
                  <dl>
                    <dt>助理</dt>
                    <dd>{{ name }}</dd>
                    <dt>运行方式</dt>
                    <dd>已保存配置 · 模拟运行</dd>
                    <dt>临时工作目录</dt>
                    <dd><code>{{ context.directory.path }}</code></dd>
                    <dt>清理时机</dt>
                    <dd>关闭或重新开始时清理目录和对话。</dd>
                  </dl>
                  <p v-if="context.modelNotice">{{ context.modelNotice }}</p>
                  <ul v-if="context.warnings.length">
                    <li v-for="(warning, index) in context.warnings" :key="index">{{ warning }}</li>
                  </ul>
                </div>
                <ConversationFileTree v-else :directory="context.directory" :key="directoryId" />
              </div>
            </section>
          </aside>
        </div>
      </div>
    </el-dialog>
  </template>
</template>

<style scoped src="../conversationSurface.css"></style>
<style scoped src="../conversationSidebar.css"></style>
<style scoped>
:global(.admin-assistant-conversation-overlay) {
  --debug-float-top: 52px;
  --debug-float-bottom: 18px;
  background: rgb(10 14 21 / 69%);
  backdrop-filter: blur(3px) saturate(.8);
}
:global(.admin-assistant-conversation-overlay > .el-overlay-dialog) {
  padding-block: var(--debug-float-top) var(--debug-float-bottom);
}
:global(body:has(.app-shell.admin-mode) .admin-assistant-conversation.el-dialog) {
  display: flex; flex-direction: column; height: calc(100dvh - var(--debug-float-top) - var(--debug-float-bottom));
  padding: 0; overflow: visible; border-color: rgb(255 255 255 / 70%);
  --el-dialog-border-radius: 16px;
  box-shadow: 0 28px 80px rgb(0 0 0 / 48%), 0 6px 22px rgb(0 0 0 / 30%);
}
:global(body:has(.app-shell.admin-mode) .admin-assistant-conversation > .el-dialog__header) {
  position: absolute; inset: auto -6px calc(100% + 7px) auto; margin: 0; padding: 0; border: 0;
}
:global(body:has(.app-shell.admin-mode) .admin-assistant-conversation > .el-dialog__body) {
  display: flex; flex: 1; min-height: 0; padding: 0; color: var(--text); overflow: hidden; border-radius: inherit;
}
.debug-dialog-close {
  display: grid; place-items: center; width: 36px; height: 36px; padding: 0;
  border: 1px solid rgb(255 255 255 / 80%); border-radius: 50%; background: var(--surface); color: var(--text);
  box-shadow: 0 3px 12px rgb(0 0 0 / 24%);
}
.debug-dialog-close:hover { background: var(--surface-muted); }
.admin-assistant-conversation-content { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.debug-layout { position: relative; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); min-height: 0; }
.debug-sidebar-toggle {
  position: absolute; z-index: 1; inset-block-start: 6px; inset-inline-end: 8px;
  width: 32px; height: 30px; background: var(--surface);
}
.has-sidebar .debug-sidebar-toggle { background: transparent; }
.debug-sidebar-toggle:hover { background: var(--soft); }
.debug-layout.has-sidebar { grid-template-columns: minmax(0, 1fr) clamp(270px, 30%, 420px); }
.debug-main { display: flex; min-width: 0; min-height: 0; container-type: inline-size; }
.conversation-surface { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.debug-transcript {
  flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable both-edges;
}
.debug-transcript.is-empty { display: flex; flex-direction: column; }
.debug-layout:not(.has-sidebar) .thread { padding-top: 40px; }
.debug-empty { margin: auto; padding: 20px; text-align: center; color: var(--muted); }
.debug-composer-section { flex: none; padding: 8px var(--composer-gutter) 12px; }
.debug-composer-section .composer-trailing { flex-wrap: nowrap; --composer-model-max: min(224px, 42cqi); }
.debug-blockers { color: var(--el-color-danger); margin: 4px 7px 0; padding-inline-start: 17px; font-size: 13px; }
.debug-sidebar { border-inline-start: 1px solid var(--line); }
.debug-sidebar .sidebar-toolbar { padding-inline-end: 46px; }
.debug-sidebar-body { flex: 1; min-height: 0; overflow: auto; }
.debug-run-details { padding: 13px; color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
.debug-run-details dl { margin: 0; }
.debug-run-details dt { color: var(--text); font-weight: 600; }
.debug-run-details dd { margin: 4px 0 13px; }
.debug-run-details ul { padding-inline-start: 18px; }
@media (max-width: 767px) {
  .debug-layout.has-sidebar { grid-template-columns: minmax(0, 1fr); }
  .debug-layout.has-sidebar .debug-main { display: none; }
  .debug-sidebar { border-inline-start: 0; }
}
@media (max-width: 520px) {
  :global(.admin-assistant-conversation-overlay) { --debug-float-bottom: 8px; }
  :global(body:has(.app-shell.admin-mode) .admin-assistant-conversation.el-dialog) {
    width: calc(100vw - 16px); --el-dialog-border-radius: 12px;
  }
  :global(body:has(.app-shell.admin-mode) .admin-assistant-conversation > .el-dialog__header) { right: 0; }
}
</style>
