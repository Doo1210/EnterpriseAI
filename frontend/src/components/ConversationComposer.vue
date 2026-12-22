<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { ArrowUp, Check, ChevronDown, Database, FileText, FolderOpen, Paperclip, Plus, Shield, ShieldAlert, ShieldCheck, Square, X } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import ComposerModelSelect from '@/components/ComposerModelSelect.vue'
import { usePlatformStore } from '@/stores/platform'
import { workspaceDirectoryLocation, type ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import { attachmentIssue, prepareAttachments, type ConversationAttachment } from '@/conversationAttachments'
import { conversationPermissions, type ConversationPermission } from '@/conversationPermission'

const props = defineProps<{
  sessionId: string
  directory?: ResolvedWorkspaceDirectory
  initial: boolean
  temporary?: boolean
  automationMode?: boolean
  pending?: boolean
  busyAction?: string
  blocked?: boolean
  permission: ConversationPermission
  selection?: ReturnType<ReturnType<typeof usePlatformStore>['modelSelectionStatus']>
  contextLabel?: string
  contextFileId?: string
}>()
const emit = defineEmits<{
  send: []
  stop: []
  removeContext: []
  permission: [value: ConversationPermission]
}>()
const draft = defineModel<string>({ required: true })
const modelId = defineModel<string>('modelId', { required: true })
const attachments = defineModel<ConversationAttachment[]>('attachments', { required: true })
const attachedIds = defineModel<string[]>('attachedIds', { required: true })
const platform = usePlatformStore()
const WorkspaceTransferDialog = defineAsyncComponent(() => import('./WorkspaceTransferDialog.vue'))
const copying = ref(false)
const copyAllowed = computed(() => !props.temporary && !props.pending && !props.blocked && props.directory?.canWrite
  && props.permission !== 'read-only')
watch([() => props.sessionId, () => props.directory?.spaceId, () => props.directory?.folderId, copyAllowed], () => { copying.value = false })
function addCopies(ids: string[]) {
  if (!copyAllowed.value || !props.directory) return
  // The parent passes the refreshed directory on the next render. Read the just-committed files now.
  const current = new Set(platform.resolveConversationDirectory(props.directory)?.files.map(file => file.id))
  attachedIds.value = [...new Set([...attachedIds.value, ...ids.filter(id => current.has(id))])]
}
const commandMenuId = useId()
const permissionIcons = { 'read-only': ShieldCheck, 'directory-write': Shield, 'full-access': ShieldAlert }
const attachmentPicker = ref<HTMLInputElement>()
const reading = ref(0)
const canSend = computed(() => (!props.pending || (props.busyAction && !attachedIds.value.length && !attachments.value.length))
  && !props.blocked && !reading.value
  && (!!draft.value.trim() || (!props.automationMode && attachments.value.length > 0)))
const modelPicker = ref<InstanceType<typeof ComposerModelSelect>>()
const permissionButton = ref<HTMLButtonElement>()
const permissionMenuOpen = ref(false)
const composer = ref<HTMLTextAreaElement>()
const composerSurface = ref<HTMLFormElement>()
const referenceButton = ref<HTMLButtonElement>()
const referencePanel = ref<HTMLElement>()
const referenceMenuOpen = ref(false)
const mention = ref<{ start: number; end: number; query: string }>()
const menuIndex = ref(0)
const slashCommand = ref<{ start: number; end: number; query: string }>()

const directoryFiles = computed(() => props.directory?.files ?? [])
const attachedFiles = computed(() => directoryFiles.value.filter(file => attachedIds.value.includes(file.id)))
const matchingReferences = computed(() => directoryFiles.value.filter(file =>
  file.name.toLocaleLowerCase().includes(mention.value?.query ?? '')))

onMounted(() => document.addEventListener('pointerdown', dismissReferencesOnPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', dismissReferencesOnPointer))

function focus() {
  composer.value?.focus()
}

defineExpose({ focus, closeReferences, editor: composer })

function closeReferences() {
  referenceMenuOpen.value = false
  mention.value = undefined
  slashCommand.value = undefined
  menuIndex.value = 0
}

function toggleReferenceMenu(event: MouseEvent) {
  if (referenceMenuOpen.value) {
    closeReferences()
    return
  }
  referenceMenuOpen.value = true
  if (!event.detail) void nextTick(() => referencePanel.value?.querySelector<HTMLButtonElement>('button')?.focus())
}

function dismissReferencesOnPointer(event: PointerEvent) {
  if (referenceMenuOpen.value && event.target instanceof Node && event.target !== composer.value
    && !referenceButton.value?.contains(event.target) && !referencePanel.value?.contains(event.target)) closeReferences()
}

function updateMention(event: Event) {
  if ('isComposing' in event && event.isComposing) return
  const input = composer.value
  if (!input) return
  const end = input.selectionStart
  const slash = /(?:^|\s)(\/([a-z-]*))$/i.exec(input.value.slice(0, end))
  if (slash) {
    mention.value = undefined
    slashCommand.value = { start: end - slash[1]!.length, end, query: slash[2]!.toLowerCase() }
    menuIndex.value = 0
    referenceMenuOpen.value = true
    return
  }
  const match = /(?:^|\s)(@([^@\s]*))$/u.exec(input.value.slice(0, end))
  if (!match) {
    if (mention.value || slashCommand.value) closeReferences()
    return
  }
  slashCommand.value = undefined
  mention.value = { start: end - match[1].length, end, query: match[2].toLocaleLowerCase() }
  menuIndex.value = 0
  referenceMenuOpen.value = true
}

const commands = [
  { id: 'files', group: '添加', icon: Paperclip, label: '本机文件', description: '从本机添加文件', action: () => attachmentPicker.value?.click() },
  { id: 'workspace', alias: 'copy', group: '添加', icon: FolderOpen, label: '工作空间文件', description: '从工作空间添加文件', action: () => { copying.value = true } },
  { id: 'permission', group: '指令', icon: Shield, label: '权限', description: props.temporary ? '查看临时会话权限' : '查看或切换会话权限', action: () => permissionButton.value?.click() },
  { id: 'model', group: '指令', icon: Database, label: '模型', description: '选择下一轮使用的模型', action: () => modelPicker.value?.open() },
]
const matchingCommands = computed(() => {
  const query = slashCommand.value?.query ?? ''
  return commands.filter(item => (item.id.startsWith(query) || item.alias?.startsWith(query))
    && (item.id !== 'workspace' || copyAllowed.value)
    && (!props.automationMode || item.id !== 'permission'))
})
const commandGroups = computed(() => ['添加', '指令'].map(label => ({ label, commands: matchingCommands.value.filter(item => item.group === label) }))
  .filter(group => group.commands.length))

function runComposerCommand(action: () => void) {
  const range = slashCommand.value
  if (range) draft.value = draft.value.slice(0, range.start) + draft.value.slice(range.end)
  closeReferences()
  action()
}

async function addAttachments(files: File[]) {
  if (!files.length || props.pending) return
  const owner = platform.currentUser.id
  const target = props.sessionId
  const active = () => composer.value && owner === platform.currentUser.id && target === props.sessionId && !props.pending
  reading.value++
  try {
    const picked = await prepareAttachments(files, attachments.value)
    if (!active()) return
    const next = [...attachments.value, ...picked]
    const issue = attachmentIssue(next)
    if (issue) throw new Error(issue)
    attachments.value = next
    void nextTick(focus)
  } catch (error) {
    if (active()) ElMessage.warning(error instanceof Error && !(error instanceof DOMException)
      ? error.message : '附件读取失败，请重新选择。')
  } finally {
    reading.value--
  }
}

function pickAttachments(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void addAttachments(files)
}

function dropAttachments(event: DragEvent) {
  const files = Array.from(event.dataTransfer?.files ?? [])
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  if (Array.from(event.dataTransfer.items).some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
    ElMessage.warning('请拖入文件，浏览器暂不支持直接添加文件夹。')
    return
  }
  void addAttachments(files)
}

function allowAttachmentDrop(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}

function pasteAttachments(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  void addAttachments(files)
}

function chooseReference(id: string) {
  const range = mention.value
  if (!range) return
  if (props.contextFileId !== id && !attachedIds.value.includes(id)) attachedIds.value = [...attachedIds.value, id]
  draft.value = draft.value.slice(0, range.start) + draft.value.slice(range.end)
  closeReferences()
  void nextTick(() => {
    composer.value?.focus()
    composer.value?.setSelectionRange(range.start, range.start)
  })
}

function navigateComposerMenu(event: KeyboardEvent, direction: number) {
  if (event.isComposing || !referenceMenuOpen.value) return
  const count = slashCommand.value ? matchingCommands.value.length : mention.value ? matchingReferences.value.length : 0
  if (!count) return
  event.preventDefault()
  menuIndex.value = (menuIndex.value + direction + count) % count
  void nextTick(() => referencePanel.value?.querySelector('.keyboard-current')?.scrollIntoView({ block: 'nearest' }))
}

function handleEscape(event: KeyboardEvent) {
  if (!referenceMenuOpen.value || event.defaultPrevented || event.isComposing || event.repeat) return
  event.stopPropagation()
  closeReferences()
  if (event.target instanceof Node && referencePanel.value?.contains(event.target)) referenceButton.value?.focus()
}

function handleEnter(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  if (mention.value && referenceMenuOpen.value) {
    const file = matchingReferences.value[menuIndex.value]
    if (file) chooseReference(file.id)
    return
  }
  if (slashCommand.value && referenceMenuOpen.value) {
    const command = matchingCommands.value[menuIndex.value]
    if (command) runComposerCommand(command.action)
    return
  }
  if (canSend.value) emit('send')
}
</script>

<template>
  <form ref="composerSurface" class="composer" :class="{ 'is-initial': initial }"
    @submit.prevent="canSend && emit('send')" @keydown.esc="handleEscape" @dragover="allowAttachmentDrop" @drop="dropAttachments">
    <input ref="attachmentPicker" type="file" hidden multiple :disabled="pending" @change="pickAttachments" />
    <div v-if="contextLabel || attachedFiles.length || attachments.length || reading" class="attachments">
      <button v-if="contextLabel" class="file-chip" type="button" aria-label="移除引用上下文" @click="emit('removeContext')">
        <Paperclip :size="14" aria-hidden="true" />{{ contextLabel }}<X :size="13" aria-hidden="true" />
      </button>
      <button v-for="file in attachedFiles" :key="file.id" type="button" class="file-chip"
        :aria-label="'移除引用 ' + file.name" @click="attachedIds = attachedIds.filter(id => id !== file.id)">
        <FileText :size="14" aria-hidden="true" />{{ file.name }}<X :size="13" aria-hidden="true" />
      </button>
      <button v-for="(file, index) in attachments" :key="file.name + index" class="file-chip" type="button"
        :aria-label="'移除附件 ' + file.name" :title="file.name" @click="attachments = attachments.filter((_, i) => i !== index)">
        <Paperclip :size="14" aria-hidden="true" />{{ file.name }}<X :size="13" aria-hidden="true" />
      </button>
      <span v-if="reading" class="file-chip" role="status">正在添加文件…</span>
    </div>
    <textarea ref="composer" v-model="draft" rows="1" :aria-label="temporary ? '调试消息' : '工作内容'"
      :placeholder="automationMode ? '输入执行时间和任务内容…' : '给助理发消息，输入 / 调用指令，@ 引用当前工作目录的文件'"
      @input="updateMention" @compositionend="updateMention" @keydown.enter="handleEnter"
      @keydown.down="navigateComposerMenu($event, 1)" @keydown.up="navigateComposerMenu($event, -1)" @paste="pasteAttachments"></textarea>
    <slot />
    <el-popover :visible="referenceMenuOpen" :virtual-ref="composerSurface" virtual-triggering
      placement="top-start" width="calc(100cqi + 18px)" :show-arrow="false" :teleported="false"
      popper-class="conversation-command-popper">
      <div :id="commandMenuId" ref="referencePanel" class="attach-list"
        :aria-label="mention ? '引用文件' : '添加与指令'">
        <template v-if="!mention">
          <div v-for="group in commandGroups" :key="group.label" class="command-group">
            <strong>{{ group.label }}</strong>
            <button v-for="command in group.commands" :key="command.id" type="button" class="attach-item composer-command"
              :class="{ 'keyboard-current': slashCommand && command === matchingCommands[menuIndex] }"
              @click="runComposerCommand(command.action)">
              <component :is="command.icon" :size="15" aria-hidden="true" />
              <span>{{ command.label }}</span><code>/{{ command.id }}</code><small>{{ command.description }}</small>
            </button>
          </div>
          <p v-if="!matchingCommands.length">没有匹配的指令</p>
        </template>
        <template v-else>
          <strong v-if="matchingReferences.length">{{ directory?.label }}</strong>
          <button v-for="(file, index) in matchingReferences" :key="file.id" class="attach-item"
            :class="{ 'keyboard-current': index === menuIndex }" type="button"
            :aria-pressed="attachedIds.includes(file.id)" @click="chooseReference(file.id)">
            <component :is="attachedIds.includes(file.id) ? Check : FileText" :size="15" aria-hidden="true" />
            <span>{{ file.name }}</span>
          </button>
          <p v-if="directory && !directoryFiles.length" class="muted">暂无文件。<RouterLink v-if="!temporary" :to="workspaceDirectoryLocation(directory)">打开工作目录</RouterLink></p>
          <p v-else-if="!matchingReferences.length" class="muted">没有匹配的文件</p>
        </template>
      </div>
    </el-popover>
    <div class="composer-toolbar">
      <div class="composer-tools">
        <button ref="referenceButton" class="attach-button" type="button" aria-label="添加文件或指令" :aria-expanded="referenceMenuOpen"
          :aria-controls="commandMenuId" title="添加文件或指令"
          @click="toggleReferenceMenu">
          <Plus :size="16" aria-hidden="true" />
        </button>
        <el-dropdown v-if="!automationMode" trigger="click" placement="top-start" :show-arrow="false"
          popper-class="conversation-permission-popper" @command="emit('permission', $event)" @visible-change="permissionMenuOpen = $event">
          <button ref="permissionButton" type="button" class="composer-mode composer-permission" aria-label="会话权限"
            :title="temporary ? '临时对话仅可查看' : conversationPermissions[permission]" :aria-expanded="permissionMenuOpen" :disabled="pending">
            <component :is="permissionIcons[permission]" :size="15" aria-hidden="true" />
            <span>{{ conversationPermissions[permission] }}</span><ChevronDown class="composer-chevron" :size="12" aria-hidden="true" />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-for="(label, value) in conversationPermissions" :key="value" :command="value"
                :disabled="temporary ? value !== 'read-only' : value === 'full-access' && platform.currentUser.role !== 'admin'">
                <component :is="permissionIcons[value]" :size="14" aria-hidden="true" />{{ label }}
                <Check v-if="value === permission" :size="14" class="permission-check" aria-label="当前档位" />
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
      <div class="composer-trailing">
        <ComposerModelSelect ref="modelPicker" v-model="modelId" :selection="selection" class="conversation-model-select" dropdown
          :disabled="pending || (blocked && !temporary)" />
        <button v-if="pending" type="button" class="send-button" aria-label="停止处理"
          @click="emit('stop')"><Square :size="15" aria-hidden="true" /></button>
        <button v-if="!pending || (busyAction && draft.trim())" type="submit" class="send-button"
          :aria-label="busyAction || '发送消息'" :title="busyAction" :aria-busy="!!reading"
          :disabled="!canSend">
          <ArrowUp :size="18" aria-hidden="true" />
        </button>
      </div>
    </div>
  </form>
  <WorkspaceTransferDialog v-if="copying && directory && copyAllowed"
    :chat="{ id: sessionId, root: { spaceId: directory.spaceId, folderId: directory.folderId }, readOnly: !copyAllowed }"
    @copied="addCopies" @close="copying = false; focus()" />
</template>

<style scoped>
.composer {
  position: relative; container-type: inline-size; width: min(100%, var(--composer-width)); margin-inline: auto;
  padding: 8px 8px 6px; border: 1px solid var(--line-strong); border-radius: 18px; background: var(--surface);
}
.composer:focus-within { border-color: var(--accent); }
.attachments { max-height: min(22dvh, 160px); overflow-y: auto; }
.composer textarea {
  display: block; field-sizing: content; width: 100%; min-height: 38px; max-height: min(34dvh, 336px); padding: 5px 7px;
  border: 0; outline: none; resize: none; background: transparent; color: var(--text); font: inherit; font-size: 14px; line-height: 24px;
}
.composer.is-initial textarea { min-height: 57px; }
.composer textarea::placeholder { color: var(--muted); }
.composer-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 9px; }
.composer-trailing { display: flex; align-items: center; gap: 8px; min-width: 0; margin-inline-start: auto; }
.composer-trailing .conversation-model-select { border: 0; background: transparent; }
.composer-trailing .conversation-model-select:not(.is-disabled):hover { color: var(--accent); }
.send-button { display: grid; flex: none; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: var(--action-fill); color: var(--action-ink); }
.send-button:enabled:hover { background: var(--action-hover); }
.send-button:disabled { background: color-mix(in srgb, var(--action-fill) 38%, var(--surface)); color: color-mix(in srgb, var(--action-ink) 62%, var(--surface)); }
.composer-tools { display: flex; flex: none; align-items: center; gap: 8px; }
.composer-permission { display: inline-flex; align-items: center; gap: 5px; min-height: 29px; padding: 3px 7px;
  border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font-size: 13px; white-space: nowrap; }
.composer-permission:is(:enabled:hover, [aria-expanded='true']) { background: var(--surface-muted); color: var(--text); }
.composer-chevron { color: var(--muted); }
.composer-permission[aria-expanded='true'] .composer-chevron { rotate: 180deg; }
.permission-check { margin-inline-start: auto; color: var(--accent); }
:global(.conversation-permission-popper .el-dropdown-menu__item) { gap: 7px; }
.attach-button { display: grid; flex: none; place-items: center; border: 0; border-radius: 50%; }
.attach-button { width: 30px; height: 30px; background: var(--surface-muted); color: var(--text); }
.attach-button:is(:hover, [aria-expanded='true']) { background: var(--surface-hover); }
.attach-list { max-height: min(40dvh, 340px); overflow: auto; }
.composer :deep(.conversation-command-popper.el-popover) {
  padding: 5px; max-width: calc(100vw - 24px); border-radius: 13px; box-shadow: var(--el-box-shadow-light);
}
.attach-list strong { display: block; margin: 8px 3px 4px; color: var(--muted); font-size: 12px; font-weight: 600; }
.attach-list p { margin: 8px 3px; font-size: 12px; }
.attach-list a { color: var(--accent); }
.attach-item {
  width: 100%; display: flex; align-items: center; gap: 7px; padding: 8px 7px;
  border: 0; border-radius: 6px; background: transparent; color: var(--text); text-align: start; font-size: 13px;
}
.attach-item svg { flex: none; }
.attach-item span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.attach-item:is(:hover, :focus-visible, .keyboard-current, [aria-pressed='true']) { background: var(--soft); color: var(--accent); }

.composer-command small, .composer-command code { color: var(--muted); font: inherit; font-size: 12px; }
.composer-command small { min-width: 0; margin-inline-start: auto; text-align: end; }

@container (max-width: 360px) {
  .composer-permission span { display: none; }
  .composer-command small { display: none; }
}
@media (pointer: coarse) { .composer textarea { font-size: 16px; } }
</style>
