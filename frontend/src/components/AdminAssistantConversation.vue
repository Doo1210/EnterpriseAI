<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { ClipboardList, FolderOpen, MessageSquare, PanelRight, PanelRightClose, Paperclip, X } from 'lucide-vue-next'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ConversationComposer from '@/components/ConversationComposer.vue'
import ConversationFileTree from '@/components/ConversationFileTree.vue'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import { downloadAttachment, type ConversationAttachment } from '@/conversationAttachments'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ assistantId: string; name: string; iconOnly?: boolean }>()
const platform = usePlatformStore()
const allowed = computed(() => platform.canDebugOrganizationAssistant(props.assistantId))
const open = ref(false)
const directoryId = ref('')
const input = ref('')
const modelId = ref('')
const attachments = ref<ConversationAttachment[]>([])
const attachedIds = ref<string[]>([])
const transcript = ref<HTMLElement>()
const editor = ref<InstanceType<typeof ConversationComposer>>()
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
  attachments.value = []
  attachedIds.value = []
}

function closeConversation() {
  open.value = false
  clearSession()
}

function startConversation() {
  if (open.value) return
  sidebarOpen.value = window.matchMedia('(min-width: 768px)').matches
  sidebarTab.value = 'details'
  directoryId.value = platform.startOrganizationAssistantDebug(props.assistantId) ?? ''
  open.value = !!directoryId.value
  if (open.value) void nextTick(() => editor.value?.focus())
}

function referenceFile(id: string) {
  if (!attachedIds.value.includes(id)) attachedIds.value = [...attachedIds.value, id]
  if (window.matchMedia('(max-width: 767px)').matches) sidebarOpen.value = false
  void nextTick(() => editor.value?.focus())
}

async function send() {
  if (!open.value || !platform.sendOrganizationAssistantDebug(directoryId.value, input.value, modelId.value, {
    attachments: attachments.value, references: attachedIds.value,
  })) return
  editor.value?.closeReferences()
  input.value = ''
  attachments.value = []
  attachedIds.value = []
  await nextTick()
  transcript.value?.scrollTo({ top: transcript.value.scrollHeight })
  editor.value?.focus()
}

watch([allowed, () => props.assistantId, () => platform.currentUser.id], closeConversation)
onBeforeUnmount(clearSession)
</script>

<template>
  <template v-if="allowed">
    <AssistantCardAction v-if="iconOnly" kind="chat" label="临时对话" :name="name" @click="startConversation" />
    <el-button v-else :icon="MessageSquare" @click="startConversation">对话</el-button>
    <el-dialog v-model="open" :title="`临时对话 · ${name}`" width="100%"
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
                      <div v-if="message.attachments?.length" class="message-references" aria-label="本轮附件">
                        <button v-for="(file, index) in message.attachments" :key="index" type="button"
                          :title="'下载 ' + file.name" @click="downloadAttachment(file)"><Paperclip :size="14" aria-hidden="true" />{{ file.name }}</button>
                      </div>
                      <p v-if="message.role === 'user' && message.text" class="message-text">{{ message.text }}</p>
                      <ConversationMarkdown v-else-if="message.role !== 'user'" class="assistant-response" :text="message.text" />
                    </div>
                    <div v-if="message.model" class="message-actions">
                      <span class="message-model" :title="message.model.name">模拟回复 · {{ message.model.name }}</span>
                    </div>
                  </article>
                </section>
              </div>
              <div class="debug-composer-section" aria-label="会话操作">
                <ConversationComposer ref="editor" v-model="input" v-model:model-id="modelId" temporary
                  v-model:attachments="attachments" v-model:attached-ids="attachedIds" :session-id="directoryId"
                  :directory="context.directory" :initial="!context.messages.length" permission="read-only"
                  :selection="context.defaultSelection" :blocked="!!context.blockers.length" @send="send">
                  <ul v-if="context.blockers.length" class="debug-blockers" role="status">
                    <li v-for="reason in context.blockers" :key="reason">{{ reason }}</li>
                  </ul>
                </ConversationComposer>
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
                    <dd>关闭临时对话时清除消息、附件和临时工作目录。</dd>
                  </dl>
                  <ul v-if="context.warnings.length">
                    <li v-for="(warning, index) in context.warnings" :key="index">{{ warning }}</li>
                  </ul>
                </div>
                <ConversationFileTree v-else :directory="context.directory" :key="directoryId" @open-file="referenceFile" />
              </div>
            </section>
          </aside>
        </div>
      </div>
    </el-dialog>
  </template>
</template>

<style scoped>
@import '../conversationSurface.css';
@import '../conversationSidebar.css';

:global(.admin-assistant-conversation-overlay) {
  background: rgb(10 14 21 / 69%);
  backdrop-filter: blur(3px) saturate(.8);
}
:global(.admin-assistant-conversation-overlay > .el-overlay-dialog) {
  padding: 52px 36px;
}
:global(body:has(.app-shell.admin-mode) .admin-assistant-conversation.el-dialog) {
  display: flex; flex-direction: column; height: 100%;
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
.debug-sidebar-toggle:hover { background: var(--surface-hover); }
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
  :global(.admin-assistant-conversation-overlay > .el-overlay-dialog) { padding-inline: 16px; }
  :global(body:has(.app-shell.admin-mode) .admin-assistant-conversation.el-dialog) {
    --el-dialog-border-radius: 12px;
  }
  :global(body:has(.app-shell.admin-mode) .admin-assistant-conversation > .el-dialog__header) { right: 0; }
}
</style>
