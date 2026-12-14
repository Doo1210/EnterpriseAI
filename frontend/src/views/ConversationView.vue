<script setup lang="ts">
import { useConversationUi, conversationActivity } from '@/stores/conversationUi'
import { demoStorage } from '@/demoStorage'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, ArrowDown, ArrowUp, Bot, Check, ChevronDown, Clock, Copy, Database, FileText, FolderOpen, LoaderCircle, PanelRight, Paperclip, Plus, Shield, ShieldAlert, ShieldCheck, Square, X } from 'lucide-vue-next'
import { ElMessage, ElMessageBox, ElTooltip } from 'element-plus'
import { usePlatformStore, type Assistant, type Message } from '@/stores/platform'
import { ET_DESIGN_WORKBENCH_ID } from '@/stores/sample'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { etWorkspaceId } from '@/stores/sharedWorkspaces'
import { workspaceDirectoryKey, workspaceDirectoryLocation, type WorkspaceDirectory } from '@/workspaceDirectory'
import { automationSummary } from '@/automationSchedule'
import { automationChatExample, isAutomationRequest, parseAutomationRequest } from '@/automationChatRequest'
import ComposerModelSelect from '@/components/ComposerModelSelect.vue'
import ConversationArtifactDialog from '@/components/ConversationArtifactDialog.vue'
import ConversationDirectorySelect from '@/components/ConversationDirectorySelect.vue'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import ConversationRightSidebar from '@/components/ConversationRightSidebar.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import { readSidebarLayout, resetSidebarFiles, sidebarGuide, type SidebarLayout } from '@/components/conversationSidebarLayout'
import { conversationAttachmentLimit, conversationAttachmentName, conversationPermissions, defaultConversationPermission,
  type ConversationAttachment, type ConversationPermission } from '@/conversationPermission'

const props = withDefaults(defineProps<{ embeddedId?: string; visible?: boolean }>(), { visible: true })
const ui = useConversationUi()
const platform = usePlatformStore()
const automations = usePersonalAutomationsStore()
const route = useRoute()
const router = useRouter()
const selectedAssistant = ref('')
const assistantScopes = [{ value: 'mine', label: '我的' }, { value: 'shared', label: '共享' }] as const
const assistantScope = ref<(typeof assistantScopes)[number]['value']>('mine')
const draftModelId = ref('')
const draftPermission = ref<ConversationPermission>(defaultConversationPermission)
const permissionIcons = { 'read-only': ShieldCheck, 'directory-write': Shield, 'full-access': ShieldAlert }
const attachments = ref<ConversationAttachment[]>([])
const attachmentPicker = ref<HTMLInputElement>()
const modelPicker = ref<InstanceType<typeof ComposerModelSelect>>()
const permissionButton = ref<HTMLButtonElement>()
const permissionMenuOpen = ref(false)
const selectedDirectory = ref<WorkspaceDirectory | undefined>({})
const draft = ref('')
const attachedIds = ref<string[]>([])
const artifactId = ref('')
const artifactOpen = ref(false)
const composer = ref<HTMLTextAreaElement>()
const composerSurface = ref<HTMLFormElement>()
const referenceButton = ref<HTMLButtonElement>()
const referencePanel = ref<HTMLElement>()
const scrollport = ref<HTMLElement>()
const followingTail = ref(true)
const referenceMenuOpen = ref(false)
const referenceFilter = ref('')
const mention = ref<{ start: number; end: number }>()
const menuIndex = ref(0)
const slashCommand = ref<{ start: number; end: number; query: string }>()
const sidebarToggle = ref<HTMLButtonElement>()
const rightSidebar = ref<InstanceType<typeof ConversationRightSidebar>>()
const sidebarLayout = ref<SidebarLayout>({ ...sidebarGuide, open: false })
const sidebarExpanded = computed(() => !!sidebarLayout.value.expanded)
const sidebarBreakpoint = window.matchMedia('(max-width: 767px)')
const narrowScreen = ref(sidebarBreakpoint.matches)
const sidebarOverlay = computed(() => sidebarLayout.value.open && (sidebarExpanded.value || narrowScreen.value))
const sidebarWidth = computed(() => sidebarLayout.value.width ? sidebarLayout.value.width + 'px' : '45vw')

const requestedConversation = computed(() => props.embeddedId ?? (typeof route.params.id === 'string' ? route.params.id : ''))
const conversation = computed(() => platform.personalConversations.find((item) => item.id === requestedConversation.value))
const pendingId = computed(() => conversation.value && conversationActivity(conversation.value).running ? conversation.value.id : '')
const commandMenuId = props.embeddedId ? 'conversation-command-menu-' + props.embeddedId : 'conversation-command-menu'
const requestedSource = computed(() => !requestedConversation.value && typeof route.query.from === 'string' ? route.query.from : '')
const recoverySource = computed(() => platform.personalConversations.find(item => item.id === requestedSource.value))
const permission = computed(() => platform.effectiveConversationPermission(conversation.value?.permission ?? draftPermission.value))
const canSaveArtifact = computed(() => !!conversation.value && platform.canSaveConversationArtifact(conversation.value))
const rounds = computed(() => {
  const result: { id: string; request?: Message; replies: Message[] }[] = []
  for (const message of conversation.value?.messages ?? []) {
    if (message.role === 'user') result.push({ id: message.id, request: message, replies: [] })
    else {
      if (!result.length) result.push({ id: message.id, replies: [] })
      result[result.length - 1]!.replies.push(message)
    }
  }
  return result
})
const composerModelId = computed({
  get: () => conversation.value ? conversation.value.modelId ?? '' : draftModelId.value,
  set: (id: string) => {
    if (conversation.value) platform.setConversationModel(conversation.value.id, id)
    else draftModelId.value = id
  },
})
const etDrawingLaunchId = computed(() => !requestedConversation.value && typeof route.query.etDrawing === 'string' ? route.query.etDrawing : undefined)
const drawingDraft = computed(() => etDrawingLaunchId.value ? platform.getEtDrawingLaunch(etDrawingLaunchId.value) : undefined)
const boundDrawing = computed(() => conversation.value?.etDrawing)
const drawingWorkbenchLocation = computed(() => ({ name: 'workbench', params: { id: ET_DESIGN_WORKBENCH_ID }, query: {
  review: boundDrawing.value?.reviewVersion ? etWorkspaceId : undefined,
  version: boundDrawing.value?.reviewVersion,
} }))
const automationMode = computed(() => !requestedConversation.value && route.query.automation === '1')
const automationTaskIds = computed(() => new Set(automations.tasks.map(task => task.id)))
const associatedAutomations = computed(() => conversation.value && !conversation.value.archived
  ? automations.tasks.filter(task => task.status === 'active' && task.sessionId === conversation.value!.id) : [])
const artifact = computed(() => conversation.value?.messages.find(message => message.id === artifactId.value && message.role === 'assistant' && message.artifactName))
const sidebarSession = computed(() => conversation.value?.id ?? 'new')
const activeAssistant = computed(() => platform.visibleAssistants.find(item =>
  item.id === platform.resolveAssistantId(conversation.value?.assistantId ?? selectedAssistant.value)))
const runtime = computed(() => conversation.value ? platform.conversationRuntime(conversation.value.id, composerModelId.value,
  Math.max(1, Array.from(draft.value.trim()).length)) : undefined)
const historyBindingIssues = computed(() => runtime.value?.bindingIssues)
const modelIssue = computed(() => runtime.value?.modelReason
  ?? platform.modelSelectionStatus(composerModelId.value, Math.max(1, Array.from(draft.value.trim()).length)).reason)
const unavailableBindingDetails = computed(() => runtime.value?.warnings ?? (activeAssistant.value
  ? platform.assistantResourceBindings(activeAssistant.value.id).filter(binding => binding.type !== '模型' && binding.status !== '可用')
    .map(binding => `${binding.resource?.name ?? binding.type ?? '资源'}：${binding.reason || binding.resource?.unavailableReason || binding.status}`) : []))
const unavailableBindings = computed(() => unavailableBindingDetails.value.length)
const assistantOptions = computed(() => assistantScope.value === 'mine' ? platform.myAssistants : [
  ...platform.sharedAssistants.filter(assistant => assistant.scope === 'organization'),
  ...platform.sharedAssistants.filter(assistant => assistant.scope !== 'organization'),
])

const activeDirectory = computed(() => {
  if (conversation.value) return platform.resolveConversationDirectory(conversation.value.directory)
  if (selectedDirectory.value) return platform.resolveConversationDirectory(selectedDirectory.value)
})
const directoryFiles = computed(() => activeDirectory.value?.files ?? [])
const workspaceLocation = computed(() => workspaceDirectoryLocation(activeDirectory.value ?? {}))
const assistantDisplay = computed(() => activeAssistant.value?.name ?? conversation.value?.assistantLabel ?? conversation.value?.assistantConfiguration?.assistantName)
const directoryDisplay = computed(() => activeDirectory.value ?? conversation.value?.directoryLabel)
const draftBindingIssues = computed(() => {
  if (requestedConversation.value) return []
  return [
    selectedAssistant.value ? platform.conversationAssistantIssue(selectedAssistant.value) : '',
    selectedDirectory.value && !activeDirectory.value
      ? platform.conversationDirectoryIssue(selectedDirectory.value) || '当前工作目录不可用，请重新选择。' : '',
    etDrawingLaunchId.value && !drawingDraft.value ? '图纸引用已失效，请移除引用或从工作台重新发起会话。' : '',
  ].filter(Boolean)
})
const bindingIssue = computed(() => {
  if (requestedConversation.value && !conversation.value) return '会话不存在或不属于当前账号，请新建会话。'
  if (conversation.value) return runtime.value?.bindingIssue ?? '当前会话不可用，历史消息仍可查看。'
  return draftBindingIssues.value.join(' ') || (!selectedAssistant.value || !selectedDirectory.value ? '请选择助理和工作目录。' : '')
})
const canCompose = computed(() => !conversation.value?.archived && !bindingIssue.value)
const contextFile = computed(() => {
  if (props.embeddedId) return
  const space = typeof route.query.space === 'string' ? route.query.space : undefined
  if (activeDirectory.value?.spaceId === space) return directoryFiles.value.find(file => file.id === route.query.context)
})
const businessContext = computed(() => {
  if (props.embeddedId) return
  const workbench = platform.openableWorkbenches.find(item => item.id === route.query.workbench)
  const record = workbench?.records.find(item => item.id === route.query.record)
  return workbench && record ? { workbench, record } : undefined
})
const contextLabel = computed(() => drawingDraft.value
  ? `${drawingDraft.value.drawingName} · ${drawingDraft.value.scope}` : contextFile.value?.name ?? businessContext.value?.record.title)
const attachedFiles = computed(() => directoryFiles.value.filter(file => attachedIds.value.includes(file.id)))
const matchingReferences = computed(() => directoryFiles.value.filter(file =>
  file.name.toLocaleLowerCase().includes(referenceFilter.value.trim().toLocaleLowerCase())))

const examples = [
  { title: '整理会议纪要', text: '帮我把会议记录整理成纪要，列出决议、待办和负责人。' },
  { title: '分析一组数据', text: '帮我分析业务数据，找出变化最明显的指标并说明可能的原因。' },
  { title: '起草工作汇报', text: '帮我起草一份周报，按本周成果、风险和下周计划组织。' },
]
const automationExamples = [{ title: automationChatExample, text: automationChatExample }]
const automationStartFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
const messageTimeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function assistantLabel(assistant: Assistant) {
  if (assistant.scope === 'organization') return `${assistant.name} · 企业组织授权`
  if (assistant.userId === platform.currentUser.id) return assistant.name
  const owner = platform.users.find(user => user.id === assistant.userId)
  return `${assistant.name} · ${owner?.name ?? '成员'} 授权`
}

function onAssistantPickerVisibility(open: boolean) {
  if (open) assistantScope.value = platform.sharedAssistants.some(assistant => assistant.id === selectedAssistant.value) ? 'shared' : 'mine'
}

function sidebarStorageKey(id: string) {
  return 'ai-worker-conversation-sidebar:' + platform.currentUser.id + ':' + id
}

function updateScreenSize(event: MediaQueryListEvent) {
  narrowScreen.value = event.matches
}

onMounted(() => {
  sidebarBreakpoint.addEventListener('change', updateScreenSize)
  document.addEventListener('pointerdown', dismissReferencesOnPointer)
})
onBeforeUnmount(() => {
  sidebarBreakpoint.removeEventListener('change', updateScreenSize)
  document.removeEventListener('pointerdown', dismissReferencesOnPointer)
})

watch([() => sidebarLayout.value.open, sidebarOverlay], ([open, overlay], [wasOpen, wasOverlay]) => {
  if (open && (!wasOpen || (overlay && !wasOverlay))) {
    void nextTick(() => rightSidebar.value?.focusTab())
  }
})

watch([sidebarSession, () => platform.currentUser.id], ([id]) => {
  sidebarLayout.value = { ...sidebarGuide, open: false }
  const key = sidebarStorageKey(id)
  if (props.embeddedId) return
  const saved = readSidebarLayout(JSON.parse(demoStorage.get(key) ?? 'null'))
  if (saved) sidebarLayout.value = saved
}, { immediate: true })

function storeSidebarLayout(id: string, layout: SidebarLayout) {
  demoStorage.set(sidebarStorageKey(id), JSON.stringify(layout))
}

function updateSidebarLayout(layout: SidebarLayout) {
  const closed = sidebarLayout.value.open && !layout.open
  sidebarLayout.value = layout
  storeSidebarLayout(sidebarSession.value, layout)
  if (closed) {
    void nextTick(() => sidebarToggle.value?.focus({ preventScroll: true }))
  }
}

function toggleSidebar() {
  updateSidebarLayout({ ...sidebarLayout.value, open: !sidebarLayout.value.open })
}

function toggleSidebarExpanded() {
  if (narrowScreen.value) toggleSidebar()
  else updateSidebarLayout({ ...sidebarLayout.value, expanded: !sidebarExpanded.value })
}

function addSidebarReference(id: string) {
  if (!canCompose.value || !directoryFiles.value.some(file => file.id === id)) return
  if (contextFile.value?.id !== id && !attachedIds.value.includes(id)) attachedIds.value = [...attachedIds.value, id]
  if (sidebarOverlay.value) toggleSidebar()
  void nextTick(() => composer.value?.focus())
}

function markRead(entering = false) {
  const chat = conversation.value
  if (!chat || sidebarOverlay.value || props.visible === false || document.hidden || !document.hasFocus()) return
  if (entering || chat.unread !== 'manual') chat.unread = undefined
}
function onFocus() { markRead() }
watch([requestedConversation, () => props.visible, () => conversation.value?.unread, sidebarOverlay], ([id, visible], [oldId, wasVisible]) => {
  void nextTick(() => markRead(id !== oldId || (visible && !wasVisible)))
}, { immediate: true, flush: 'post' })
onMounted(() => window.addEventListener('focus', onFocus))
onBeforeUnmount(() => window.removeEventListener('focus', onFocus))

function routeDirectory(): WorkspaceDirectory {
  return { spaceId: typeof route.query.space === 'string' ? route.query.space : undefined,
    folderId: typeof route.query.folder === 'string' ? route.query.folder : undefined }
}

// Keep unsent text, attachments and binding choices separate for each member and conversation.
const draftOwner = platform.currentUser.id
const draftKey = computed(() => JSON.stringify([draftOwner, requestedConversation.value || route.fullPath]))
let loadedKey = ''
function parkDraft(key: string) {
  if (!draft.value && !attachedIds.value.length && !attachments.value.length) {
    ui.drafts.delete(key)
    return
  }
  ui.drafts.set(key, { text: draft.value, references: attachedIds.value, attachments: attachments.value,
    model: draftModelId.value, permission: draftPermission.value, assistant: selectedAssistant.value, directory: selectedDirectory.value })
}
let restoring = false
watch(draftKey, (key, previous) => {
  if (previous) parkDraft(previous)
  loadedKey = key
  const saved = ui.drafts.get(key)
  restoring = true
  draft.value = saved?.text ?? ''
  attachedIds.value = saved?.references ?? []
  attachments.value = saved?.attachments ?? []
  draftModelId.value = saved?.model ?? ''
  draftPermission.value = saved?.permission ?? defaultConversationPermission
  artifactOpen.value = false
  artifactId.value = ''
  closeReferences()
  if (!requestedConversation.value) {
    const source = recoverySource.value
    if (saved) {
      selectedAssistant.value = saved.assistant ?? ''
      selectedDirectory.value = saved.directory
    } else if (requestedSource.value) {
      selectedAssistant.value = source && !platform.conversationAssistantIssue(source.assistantId) ? platform.resolveAssistantId(source.assistantId) : ''
      selectedDirectory.value = source && !platform.conversationDirectoryIssue(source.directory) ? source.directory ?? {} : undefined
    } else {
      selectedAssistant.value = typeof route.query.assistant === 'string' ? platform.resolveAssistantId(route.query.assistant) : platform.preferredAssistantId
      selectedDirectory.value = routeDirectory()
    }
  }
  restoring = false
}, { immediate: true })
// The main view reads its draft before the old sidebar unmounts on a route change.
if (props.embeddedId) {
  watch([draft, attachedIds, attachments], () => parkDraft(loadedKey), { flush: 'sync' })
}
watch([requestedConversation, selectedAssistant, selectedDirectory, () => platform.currentUser.id], () => {
  if (props.embeddedId) return
  const userId = platform.currentUser.id
  const now = new Date().toISOString()
  ui.blank = requestedConversation.value || !selectedDirectory.value || !selectedAssistant.value ? undefined : {
    id: 'draft', userId, assistantId: selectedAssistant.value, directory: selectedDirectory.value,
    title: '新会话', messages: [], createdAt: now, updatedAt: now,
  }
}, { immediate: true })
onBeforeUnmount(() => {
  parkDraft(loadedKey)
  if (!props.embeddedId) ui.blank = undefined
})

watch([conversation, activeAssistant, activeDirectory], ([chat, assistant, directory]) => {
  if (!chat) return
  chat.assistantLabel ??= chat.assistantConfiguration?.assistantName ?? assistant?.name
  if (directory && !chat.directoryLabel) chat.directoryLabel = { label: directory.label, path: directory.path }
}, { immediate: true })

watch(() => selectedDirectory.value && workspaceDirectoryKey(selectedDirectory.value), () => {
  if (requestedConversation.value || restoring) return
  attachedIds.value = []
  closeReferences()
  const layout = sidebarLayout.value
  updateSidebarLayout({ ...layout, ...resetSidebarFiles(layout),
    secondary: layout.secondary && resetSidebarFiles(layout.secondary) })
}, { flush: 'sync' })

async function startRecovery() {
  const source = conversation.value
  if (!source || pendingId.value) return
  const text = draft.value
  const account = platform.currentUser.id
  await router.push({ path: '/work/chat', query: { from: source.id } })
  if (requestedSource.value !== source.id || platform.currentUser.id !== account) return
  fillDraft(text)
}

watch(
  [requestedConversation, () => conversation.value?.messages.length, pendingId],
  ([id], [previousId]) => {
    if (id !== previousId || followingTail.value) scrollToLatest()
  },
  { flush: 'post', immediate: true },
)

function onTranscriptScroll() {
  const element = scrollport.value
  if (element) followingTail.value = element.scrollHeight - element.clientHeight - element.scrollTop < 40
}

function scrollToLatest() {
  followingTail.value = true
  const element = scrollport.value
  if (element) element.scrollTop = element.scrollHeight
}

onMounted(scrollToLatest)

function fillDraft(text: string) {
  draft.value = text
  closeReferences()
  void nextTick(() => composer.value?.focus())
}

function toggleFile(id: string) {
  attachedIds.value = attachedIds.value.includes(id)
    ? attachedIds.value.filter((current) => current !== id)
    : [...attachedIds.value, id]
}

function closeReferences() {
  referenceMenuOpen.value = false
  referenceFilter.value = ''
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
  mention.value = { start: end - match[1].length, end }
  referenceFilter.value = match[2]
  menuIndex.value = 0
  referenceMenuOpen.value = true
}

async function choosePermission(value: ConversationPermission) {
  if (pendingId.value || value === permission.value || !Object.hasOwn(conversationPermissions, value)) return
  const owner = platform.currentUser.id
  const id = conversation.value?.id
  if (value === 'full-access') {
    if (platform.currentUser.role !== 'admin') return
    const accepted = await ElMessageBox.confirm('切换后，实际文件操作仍须通过组织与目录授权校验。', '切换到完全权限',
      { type: 'warning', confirmButtonText: '确认切换', cancelButtonText: '取消' }).catch(() => undefined)
    if (!accepted || platform.currentUser.id !== owner || conversation.value?.id !== id || pendingId.value) return
  }
  if (id) platform.setConversationPermission(id, value)
  else draftPermission.value = value
}

const commands = [
  { id: 'files', group: '添加', icon: Paperclip, label: '文件', description: '从本机添加文本附件', action: () => attachmentPicker.value?.click() },
  { id: 'permission', group: '指令', icon: Shield, label: '权限', description: '查看或切换会话权限', action: () => permissionButton.value?.click() },
  { id: 'model', group: '指令', icon: Database, label: '模型', description: '选择下一轮使用的模型', action: () => modelPicker.value?.open() },
]
const matchingCommands = computed(() => commands.filter(item => item.id.startsWith(slashCommand.value?.query ?? '')
  && (!automationMode.value || item.id !== 'permission')))
const commandGroups = computed(() => ['添加', '指令'].map(label => ({ label, commands: matchingCommands.value.filter(item => item.group === label) }))
  .filter(group => group.commands.length))

function runComposerCommand(action: () => void) {
  const range = slashCommand.value
  if (range) draft.value = draft.value.slice(0, range.start) + draft.value.slice(range.end)
  closeReferences()
  action()
}

async function addAttachments(files: File[]) {
  if (!files.length || pendingId.value) return
  if (files.some(file => !conversationAttachmentName.test(file.name))) {
    ElMessage.warning('支持 TXT、Markdown、CSV、TSV 和 JSON 附件。')
    return
  }
  if (files.reduce((total, file) => total + file.size, 0) > conversationAttachmentLimit) {
    ElMessage.warning('本次添加的附件请控制在 256 KB 以内。')
    return
  }
  const owner = platform.currentUser.id
  const target = requestedConversation.value
  try {
    const picked = await Promise.all(files.map(async file => ({ name: file.name, content: await file.text() })))
    if (owner !== platform.currentUser.id || target !== requestedConversation.value || pendingId.value) return
    const next = [...attachments.value, ...picked.filter(file => !attachments.value.some(item => item.name === file.name && item.content === file.content))]
    if (next.reduce((total, file) => total + new Blob([file.content]).size, 0) > conversationAttachmentLimit) {
      ElMessage.warning('附件共计超过 256 KB，请移除部分附件后再添加。')
      return
    }
    attachments.value = next
    void nextTick(() => composer.value?.focus())
  } catch {
    ElMessage.warning('附件读取失败，请重新选择。')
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
  if (!files.length) return
  event.preventDefault()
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
  if (!range) {
    toggleFile(id)
    return
  }
  if (contextFile.value?.id !== id && !attachedIds.value.includes(id)) attachedIds.value = [...attachedIds.value, id]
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
  if (event.defaultPrevented || event.isComposing || event.repeat) return
  if (referenceMenuOpen.value) {
    event.stopPropagation()
    closeReferences()
    if (event.target instanceof Node && referencePanel.value?.contains(event.target)) referenceButton.value?.focus()
  } else if (sidebarLayout.value.open && (event.target === composer.value
    || (event.target instanceof Element && event.target.closest('#conversation-right-sidebar')))) {
    if (sidebarExpanded.value && !narrowScreen.value) toggleSidebarExpanded()
    else toggleSidebar()
  }
}

function removeContext() {
  const query = { ...route.query }
  delete query.context
  delete query.workbench
  delete query.record
  delete query.etDrawing
  const target = { path: route.path, query }
  parkDraft(JSON.stringify([draftOwner, router.resolve(target).fullPath]))
  void router.replace(target)
}

function fileLabel(fileId: string) {
  return directoryFiles.value.find(file => file.id === fileId)?.name
}

function isSaved(messageId: string) {
  return directoryFiles.value.some(file => file.id === 'artifact-' + messageId)
}

function messageTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : messageTimeFormat.format(date)
}

async function copyMessage(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.error('复制失败，请重试')
  }
}

function replyToAutomation(id: string, text: string, previousRequest?: string) {
  if (previousRequest && /^取消(?:创建|设置)?[。！!]*$/.test(text)) return { text: '已取消创建。' }
  const request = previousRequest ? previousRequest + '\n' + text : text
  const taskDraft = parseAutomationRequest(text) ?? parseAutomationRequest(request)
  const current = platform.personalConversations.find(chat => chat.id === id)
  if (!current) throw new Error('关联会话不可用。')
  const task = taskDraft && automations.save({ ...taskDraft, target: 'session',
    sessionId: current.id, assistantId: platform.resolveAssistantId(current.assistantId), directory: current.directory ?? {} })
  if (task) {
    const start = automationStartFormat.format(new Date(task.startAt))
    const repeat = automationSummary(task)
    return { text: `已创建自动化任务「${task.name}」。\n计划从 ${start} 开始，${repeat}。`, automationTaskId: task.id }
  }
  return {
    text: `请补充任务内容和具体时间。可以设置仅一次、每天或每周。比如「${automationChatExample}」`,
    automationRequest: request,
  }
}

async function send() {
  const text = draft.value.trim()
  if (!text || pendingId.value || conversation.value?.archived) return
  const directory = activeDirectory.value
  if (bindingIssue.value || !directory) {
    ElMessage.warning(bindingIssue.value)
    return
  }
  const references = attachedFiles.value.map((file) => file.id)
  const sentAttachments = attachments.value
  if (contextFile.value && !references.includes(contextFile.value.id)) references.push(contextFile.value.id)
  const business = businessContext.value
  const message = business
    ? `引用业务记录：${business.workbench.name} / ${business.record.id} ${business.record.title}\n当前状态：${business.record.status}\n${business.record.detail}\n\n${text}`
    : text
  const previousReply = conversation.value?.messages.at(-1)
  const previousRequest = previousReply?.role === 'assistant' ? previousReply.automationRequest : undefined
  const scheduling = automationMode.value || !!previousRequest || isAutomationRequest(text)
  if (!scheduling && modelIssue.value) {
    ElMessage.warning(modelIssue.value)
    return
  }
  const id = conversation.value?.id ?? platform.createConversation(selectedAssistant.value,
    text.replace(/\s+/g, ' ').slice(0, 28), { spaceId: directory.spaceId, folderId: directory.folderId }, etDrawingLaunchId.value)
  if (!id) {
    ElMessage.warning('会话绑定已失效，请检查助理、工作目录和引用上下文')
    return
  }
  if (!conversation.value) {
    if (draftModelId.value) platform.setConversationModel(id, draftModelId.value)
    platform.setConversationPermission(id, permission.value)
  }
  const owner = platform.currentUser.id
  followingTail.value = true
  closeReferences()
  draft.value = ''
  attachedIds.value = []
  attachments.value = []
  try {
    if (!conversation.value) {
      storeSidebarLayout(id, sidebarLayout.value)
      await router.replace('/work/chat/' + id)
    }
    await platform.sendConversationMessage(id, message, references,
      scheduling ? () => replyToAutomation(id, text, previousRequest) : undefined, { attachments: sentAttachments })
  } catch (error) {
    if (requestedConversation.value === id && owner === platform.currentUser.id && composer.value && !draft.value) {
      draft.value = text
      attachedIds.value = references
      attachments.value = sentAttachments
    } else {
      const key = JSON.stringify([owner, id])
      if (!ui.drafts.has(key)) ui.drafts.set(key, { text, references, attachments: sentAttachments })
    }
    if (owner !== platform.currentUser.id) return
    if (error instanceof DOMException && error.name === 'AbortError') ElMessage.info(error.message)
    else ElMessage.error(error instanceof Error ? error.message : '发送失败，请重试')
  }
}

async function decide(review: 'accept' | 'decline') {
  const chat = conversation.value
  if (!chat || pendingId.value) return
  try {
    await platform.sendConversationMessage(chat.id, review === 'accept' ? '允许本次复核' : '拒绝本次复核', [], undefined, { review })
  } catch (error) {
    ElMessage.info(error instanceof Error ? error.message : '本次复核未完成')
  }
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
  void send()
}

function openArtifact(messageId: string) {
  artifactId.value = messageId
  artifactOpen.value = true
}

function adoptPlan(message: Message) {
  fillDraft(message.artifactContent ? `请根据这份方案继续。\n\n${message.artifactContent}` : '请按刚才确认的方案继续。')
}
</script>

<template>
  <div class="page-surface conversation-layout" :style="{ '--sidebar-width': sidebarWidth }" :class="{ embedded: embeddedId, 'has-sidebar': sidebarLayout.open, 'sidebar-expanded': sidebarExpanded }"
    @keydown.esc="handleEscape">
    <div class="conversation-main" :inert="sidebarOverlay">
      <header class="conversation-header" :class="{ 'is-blank': !conversation }">
        <div v-if="conversation" class="session-heading">
          <ElTooltip :content="conversation.title" placement="bottom-start" popper-class="session-title-tip"
            :show-after="100" :hide-after="0" :offset="6" :show-arrow="false" :enterable="false" :persistent="false">
            <h1>{{ conversation.title }}</h1>
          </ElTooltip>
          <div class="session-bindings" role="group" aria-label="会话绑定">
            <span :title="assistantDisplay"><Bot :size="14" aria-hidden="true" /><span>{{ assistantDisplay ?? '原助理' }}</span><small v-if="historyBindingIssues?.assistant">不可用</small></span>
            <span :title="directoryDisplay?.path"><FolderOpen :size="14" aria-hidden="true" /><span>{{ directoryDisplay?.label ?? '原工作目录' }}</span><small v-if="historyBindingIssues?.directory">不可用</small></span>
          </div>
        </div>
        <RouterLink v-if="embeddedId && conversation" class="open-main" :to="'/work/chat/' + conversation.id">主区打开</RouterLink>
        <button v-if="!embeddedId && associatedAutomations.length" type="button" class="icon-button sidebar-toggle" aria-label="关联自动化任务"
          title="关联自动化任务" @click="rightSidebar?.openTab('tasks')"><Clock :size="17" /></button>
        <button v-if="!embeddedId" v-show="!sidebarLayout.open" ref="sidebarToggle" class="icon-button sidebar-toggle" type="button"
          aria-label="展开右侧栏" title="展开右侧栏" aria-expanded="false" aria-controls="conversation-right-sidebar" @click="toggleSidebar">
          <PanelRight :size="18" aria-hidden="true" />
        </button>
      </header>

      <div ref="scrollport" class="conversation-page conversation-surface" :class="{ 'with-thread': conversation, 'is-new-chat': !requestedConversation && !automationMode }"
        @scroll.passive="onTranscriptScroll">
        <section v-if="!conversation" class="welcome">
          <Bot v-if="automationMode" :size="30" :stroke-width="1.7" aria-hidden="true" />
          <h1>{{ requestedConversation ? '会话不可用' : automationMode ? '创建自动化任务' : '有什么需要帮忙？' }}</h1>
        </section>

        <section v-else class="thread" :aria-label="'会话消息 · ' + conversation.title" role="log">
          <div v-if="boundDrawing && platform.canUseEtDrawingContext(boundDrawing)" class="drawing-conversation-context">
            <span><FileText :size="14" aria-hidden="true" />{{ boundDrawing.drawingName }} · {{ boundDrawing.scope }} · {{ boundDrawing.entityCount }} 个实体</span>
            <RouterLink :to="drawingWorkbenchLocation">返回 ET 设计工作台</RouterLink>
          </div>
          <section v-for="round in rounds" :key="round.id" class="conversation-turn" :aria-label="round.request ? '一次对话' : '会话开场'">
            <template v-for="message in round.request ? [round.request, ...round.replies] : round.replies" :key="message.id">
            <details v-if="message === round.replies[0] && round.request?.execution?.permission" class="turn-process">
              <summary>{{ round.request.execution.plan ? '方案准备' : '本轮处理' }}</summary>
              <ul>
                <li>会话权限 · {{ conversationPermissions[round.request.execution.permission] }}</li>
                <li v-if="round.request.model">本轮模型 · {{ round.request.model.name }}</li>
                <li v-if="Object.keys(round.request.execution.skillMarkers ?? {}).length">{{ Object.keys(round.request.execution.skillMarkers ?? {}).length }} 项技能</li>
              </ul>
            </details>
            <article :id="'message-' + message.id" class="message" :class="'is-' + message.role">
            <div class="message-body">
              <div v-if="message.references?.length" class="message-references">
                <template v-for="(reference, index) in message.references" :key="index">
                  <button v-if="fileLabel(reference) && !embeddedId" type="button" @click="rightSidebar?.openFile(reference)">
                    <Paperclip :size="14" aria-hidden="true" />{{ fileLabel(reference) }}
                  </button>
                  <span v-else><Paperclip :size="14" aria-hidden="true" />{{ fileLabel(reference) || '引用文件已不可用' }}</span>
                </template>
              </div>
              <div v-if="message.attachments?.length" class="message-references" aria-label="本轮附件">
                <span v-for="(item, index) in message.attachments" :key="index"><Paperclip :size="14" aria-hidden="true" />{{ item.name }}</span>
              </div>
              <p v-if="message.role === 'user'" class="message-text">{{ message.text }}</p>
              <ConversationMarkdown v-else class="assistant-response" :text="message.text" />
              <p v-if="message.execution?.state === 'blocked'" class="message-execution-warning" role="status">本轮未执行：{{ message.execution.reason }}</p>
              <details v-if="message.execution?.warnings?.length" class="message-execution-warning"><summary>本轮使用范围提示</summary><ul><li v-for="warning in message.execution.warnings" :key="warning">{{ warning }}</li></ul></details>
              <div v-if="message.artifactName" class="artifact-card">
                <button type="button" class="artifact-preview" :aria-label="'预览 ' + (fileLabel('artifact-' + message.id) ?? message.artifactName)"
                  @click="embeddedId ? openArtifact(message.id) : rightSidebar?.openArtifact(message.id)">
                  <span class="artifact-icon"><FileText :size="20" aria-hidden="true" /></span>
                  <span class="artifact-details">
                    <strong>{{ fileLabel('artifact-' + message.id) ?? message.artifactName }}</strong>
                    <small>{{ isSaved(message.id) ? '已保存到工作目录' : embeddedId ? '预览产物' : '在右侧栏预览' }}</small>
                  </span>
                </button>
                <button v-if="canSaveArtifact" class="artifact-edit" type="button" @click="openArtifact(message.id)">{{ isSaved(message.id) ? '编辑' : '编辑与保存' }}</button>
              </div>
              <button v-if="message.plan && canCompose && !pendingId && message === conversation.messages.at(-1)" type="button"
                class="composer-mode" @click="adoptPlan(message)">采用方案</button>
              <RouterLink v-if="message.automationTaskId && automationTaskIds.has(message.automationTaskId)"
                class="automation-link" :to="{ name: 'personal-automation-detail', params: { id: message.automationTaskId } }">
                <Clock :size="17" aria-hidden="true" /><span class="automation-card-copy"><strong>{{ automations.tasks.find(task => task.id === message.automationTaskId)?.name }}</strong><small>{{ automationSummary(automations.tasks.find(task => task.id === message.automationTaskId)!) }}</small></span><span>打开</span>
              </RouterLink>
            </div>
            <div class="message-actions">
              <button type="button" :aria-label="message.role === 'user' ? '复制消息' : '复制回复'" title="复制" @click="copyMessage(message.text)">
                <Copy :size="15" aria-hidden="true" />
              </button>
              <span v-if="message.model" class="message-model" :title="message.model.name">{{ message.model.name }}</span>
              <time :datetime="message.createdAt">{{ messageTime(message.createdAt) }}</time>
            </div>
            </article>
            </template>
          </section>
          <div v-if="pendingId === conversation.id" class="reply-status" role="status">
            <LoaderCircle :size="15" aria-hidden="true" />{{ activeAssistant?.name ?? '助理' }}正在处理
          </div>
        </section>

        <section class="composer-section" aria-label="会话操作">
          <button v-if="conversation && !followingTail" class="latest-button icon-button" aria-label="回到最新消息" title="回到最新消息" @click="scrollToLatest">
            <ArrowDown :size="17" aria-hidden="true" />
          </button>
          <div v-if="requestedSource" class="recovery-source">
            <template v-if="recoverySource">
              <p>可沿用原会话中仍可用的绑定。新会话从你发送的消息开始。</p>
              <RouterLink :to="'/work/chat/' + recoverySource.id">返回原会话</RouterLink>
            </template>
            <p v-else role="status">原会话不存在或当前账号无权查看，请重新选择助理和工作目录。</p>
          </div>
          <div v-if="!requestedConversation" class="composer-bindings" role="group" aria-label="会话绑定">
            <ConversationDirectorySelect v-model="selectedDirectory" :display="activeDirectory" />
            <el-select v-model="selectedAssistant" aria-label="选择助理" placeholder="选择助理" class="assistant-select"
              popper-class="conversation-binding-options" @visible-change="onAssistantPickerVisibility"
              :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 8, tether: false } }] }"
              :no-data-text="assistantScope === 'mine' ? '暂无自有助理' : '暂无共享助理'">
              <template #prefix><Bot :size="15" aria-hidden="true" /></template>
              <template #header>
                <FilterTabs v-model="assistantScope" class="assistant-picker-tabs" label="助理范围" :options="assistantScopes" />
              </template>
              <template #label><span>{{ activeAssistant ? assistantLabel(activeAssistant) : '原助理已不可用，请重新选择' }}</span></template>
              <el-option v-for="assistant in assistantOptions" :key="assistant.id" :value="assistant.id" :label="assistantLabel(assistant)" />
            </el-select>
          </div>
          <div v-if="requestedConversation && !conversation" class="binding-issue archived-conversation">
            <span role="status">会话不存在或当前账号无权查看。</span><RouterLink to="/work/chat">新建会话</RouterLink>
          </div>
          <div v-else-if="conversation && bindingIssue" class="binding-issue recovery-panel">
            <div class="recovery-status" role="status">
              <AlertCircle :size="18" aria-hidden="true" />
              <div>
                <strong>{{ conversation.archived ? '会话已归档，原绑定不可用' : '此会话无法继续' }}</strong>
                <ul v-if="historyBindingIssues">
                  <li v-if="historyBindingIssues.directory">{{ historyBindingIssues.directory }}</li>
                  <li v-if="historyBindingIssues.assistant">{{ historyBindingIssues.assistant }}</li>
                  <li v-if="historyBindingIssues.context">{{ historyBindingIssues.context }}</li>
                </ul>
                <p>历史消息仍可查看。{{ draft.trim() ? '新建时只带入未发送的文字，文件需重新添加。' : '' }}</p>
              </div>
            </div>
            <div class="recovery-actions">
              <button v-if="conversation.archived" type="button" class="composer-mode" @click="platform.setConversationArchived(conversation.id, false)">取消归档</button>
              <el-button type="primary" :disabled="!!pendingId" @click="startRecovery">新建会话继续</el-button>
            </div>
          </div>
          <div v-else-if="conversation?.archived" class="binding-issue archived-conversation">
            <span>此会话已归档</span>
            <button type="button" @click="platform.setConversationArchived(conversation.id, false)">取消归档</button>
          </div>
          <div v-else-if="conversation?.messages.at(-1)?.interaction === 'approval'" class="binding-issue approval-actions">
            <span>等待审批 · 模拟交付复核</span>
            <el-button size="small" @click="decide('decline')">拒绝</el-button>
            <el-button size="small" type="primary" @click="decide('accept')">允许本次复核</el-button>
          </div>
          <form v-else ref="composerSurface" class="composer" @submit.prevent="send" @dragover="allowAttachmentDrop" @drop="dropAttachments">
            <input ref="attachmentPicker" type="file" hidden multiple accept=".txt,.md,.csv,.tsv,.json" @change="pickAttachments" />
            <div v-if="contextLabel || attachedFiles.length || attachments.length" class="attachments">
              <button v-if="contextLabel" class="file-chip" type="button" aria-label="移除引用上下文" @click="removeContext">
                <Paperclip :size="14" aria-hidden="true" />{{ contextLabel }}<X :size="13" aria-hidden="true" />
              </button>
              <button v-for="file in attachedFiles" :key="file.id" type="button" class="file-chip"
                :aria-label="'移除引用 ' + file.name" @click="toggleFile(file.id)">
                <FileText :size="14" aria-hidden="true" />{{ file.name }}<X :size="13" aria-hidden="true" />
              </button>
              <button v-for="(file, index) in attachments" :key="file.name + index" class="file-chip" type="button"
                :aria-label="'移除附件 ' + file.name" :title="file.name" @click="attachments.splice(index, 1)">
                <Paperclip :size="14" aria-hidden="true" />{{ file.name }}<X :size="13" aria-hidden="true" />
              </button>
            </div>
            <textarea ref="composer" v-model="draft" rows="1" aria-label="工作内容"
              :placeholder="automationMode ? '输入执行时间和任务内容…' : '给助理发消息，输入 / 调用指令，@ 引用文件'"
              @input="updateMention" @compositionend="updateMention" @keydown.enter="handleEnter"
              @keydown.down="navigateComposerMenu($event, 1)" @keydown.up="navigateComposerMenu($event, -1)" @paste="pasteAttachments"></textarea>
            <div v-if="draftBindingIssues.length" class="binding-issue" role="status">
              <p v-for="issue in draftBindingIssues" :key="issue">{{ issue }}</p>
              <button v-if="etDrawingLaunchId && !drawingDraft" type="button" @click="removeContext">移除图纸引用</button>
            </div>
            <details v-if="activeAssistant && unavailableBindings" class="binding-issue" role="status"><summary>本轮将跳过 {{ unavailableBindings }} 项不可用资源</summary>
              <ul><li v-for="warning in unavailableBindingDetails" :key="warning">{{ warning }}</li></ul>
              <RouterLink v-if="activeAssistant.scope !== 'organization' && activeAssistant.userId === platform.currentUser.id"
                :to="{ name: 'personal-assistant-configuration', params: { id: activeAssistant.id }, query: { scope: 'own' } }">查看助理当前配置</RouterLink>
            </details>
            <p v-if="!automationMode && modelIssue" class="binding-issue" role="status">
              {{ modelIssue }}<RouterLink to="/work/resources">查看模型资产</RouterLink>
            </p>
            <el-popover :visible="referenceMenuOpen" :virtual-ref="composerSurface" virtual-triggering
              placement="top-start" width="calc(100cqi + 18px)" :show-arrow="false" :teleported="false"
              popper-class="conversation-command-popper">
              <div :id="commandMenuId" ref="referencePanel" class="attach-list"
                :aria-label="mention ? '引用文件' : '添加与指令'">
                <template v-if="!mention && !referenceFilter">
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
                <template v-if="!slashCommand">
                  <el-input v-if="!mention" v-model="referenceFilter" class="reference-search" aria-label="搜索工作目录文件" placeholder="搜索工作目录文件" clearable />
                  <strong v-if="matchingReferences.length">{{ activeDirectory?.label }}</strong>
                  <button v-for="(file, index) in matchingReferences" :key="file.id" class="attach-item"
                    :class="{ 'keyboard-current': mention && index === menuIndex }" type="button"
                    :aria-pressed="attachedIds.includes(file.id)" @click="chooseReference(file.id)">
                    <component :is="attachedIds.includes(file.id) ? Check : FileText" :size="15" aria-hidden="true" />
                    <span>{{ file.name }}</span>
                  </button>
                  <p v-if="activeDirectory && !directoryFiles.length" class="muted">暂无文件。<RouterLink :to="workspaceLocation">打开工作目录</RouterLink></p>
                  <p v-else-if="!matchingReferences.length" class="muted">没有匹配的文件</p>
                  <template v-if="!mention && !conversation && !referenceFilter">
                    <strong>工作示例</strong>
                    <button v-for="example in automationMode ? automationExamples : examples" :key="example.title" class="attach-item"
                      type="button" @click="fillDraft(example.text)">{{ example.title }}</button>
                  </template>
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
                  popper-class="conversation-permission-popper" @command="choosePermission" @visible-change="permissionMenuOpen = $event">
                  <button ref="permissionButton" type="button" class="composer-mode composer-permission" aria-label="会话权限"
                    :title="conversationPermissions[permission]" :aria-expanded="permissionMenuOpen" :disabled="!!pendingId">
                    <component :is="permissionIcons[permission]" :size="15" aria-hidden="true" />
                    <span>{{ conversationPermissions[permission] }}</span><ChevronDown class="composer-chevron" :size="12" aria-hidden="true" />
                  </button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item v-for="(label, value) in conversationPermissions" :key="value" :command="value"
                        :disabled="value === 'full-access' && platform.currentUser.role !== 'admin'">
                        <component :is="permissionIcons[value]" :size="14" aria-hidden="true" />{{ label }}
                        <Check v-if="value === permission" :size="14" class="permission-check" aria-label="当前档位" />
                      </el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
              <div class="composer-trailing">
                <ComposerModelSelect ref="modelPicker" v-model="composerModelId" class="conversation-model-select" dropdown
                  :disabled="!!pendingId || !!bindingIssue" />
                <button v-if="pendingId && conversation?.id === pendingId" type="button" class="send-button" aria-label="停止处理"
                  @click="platform.stopConversationReply(pendingId)"><Square :size="15" aria-hidden="true" /></button>
                <button v-else type="submit" class="send-button" aria-label="发送消息" :aria-busy="!!pendingId"
                  :disabled="!draft.trim() || !!pendingId || !!bindingIssue">
                  <ArrowUp :size="18" aria-hidden="true" />
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
    <div v-if="!embeddedId && ui.dragging && ui.dragging !== conversation?.id && !sidebarLayout.open"
      class="session-drop" @dragover.prevent @drop.stop.prevent="rightSidebar?.dropSession('primary')">
      <PanelRight :size="22" />在右侧栏打开会话
    </div>
    <ConversationRightSidebar v-if="!embeddedId" v-show="sidebarLayout.open" :key="sidebarStorageKey(sidebarSession)" ref="rightSidebar" class="conversation-sidebar"
      :layout="sidebarLayout" :conversation="conversation" :directory="activeDirectory" :expanded="sidebarExpanded"
      :overlay="sidebarOverlay" :can-save="canSaveArtifact" :can-reference="canCompose" :tasks="associatedAutomations"
      @update:layout="updateSidebarLayout" @close="toggleSidebar" @expand="toggleSidebarExpanded"
      @reference="addSidebarReference" @edit-artifact="openArtifact">
      <template #session="{ id, visible }">
        <ConversationView :embedded-id="id" :visible="visible" />
      </template>
    </ConversationRightSidebar>
    <ConversationArtifactDialog v-if="conversation" v-model="artifactOpen" :conversation-id="conversation.id" :message="artifact" :directory="activeDirectory" :can-save="canSaveArtifact" />
  </div>
</template>

<style scoped>
@import '../conversationSurface.css';

.conversation-layout.embedded { flex: 1; min-width: 0; }
.open-main { flex: none; color: var(--accent); font-size: 12px; }
.approval-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.approval-actions span { flex: 1; }
.session-drop { position: absolute; inset: 8px 8px 8px auto; width: min(44vw, 58%); z-index: 5; display: grid; justify-items: center;
  align-content: center; gap: 8px; background: color-mix(in srgb, var(--soft) 94%, transparent); border: 1px dashed var(--accent); border-radius: 12px; color: var(--accent); }
.session-drop svg { pointer-events: none; }
.conversation-layout { position: relative; height: 100%; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); }
.conversation-layout.has-sidebar { grid-template-columns: minmax(0, 1fr) clamp(300px, var(--sidebar-width), min(70vw, max(300px, calc(100% - 400px)))); }
.conversation-main {
  --conversation-header-height: 44px;
  display: flex; flex-direction: column; min-width: 0; min-height: 0; container-type: inline-size;
}
.conversation-sidebar { min-height: 0; border-inline-start: 1px solid var(--line); }
.sidebar-expanded .conversation-sidebar { position: fixed; inset: 0; z-index: 22; border: 0; }
.conversation-header {
  display: flex; align-items: center; flex: none; gap: 10px; justify-content: space-between;
  min-height: var(--conversation-header-height); padding: 5px 16px; border-bottom: 1px solid var(--line);
}
.conversation-header.is-blank { justify-content: flex-end; border-bottom: 0; }
.session-heading { display: flex; flex: 1; align-items: center; gap: 14px; min-width: 0; }
.session-heading h1 {
  min-width: 0; max-width: min(16em, 50%); margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 15px; line-height: 20px; font-weight: 650;
}
:global(.el-popper.session-title-tip) {
  max-width: min(480px, calc(100vw - 24px)); padding: 3px 7px; line-height: 1.5;
  overflow-wrap: anywhere; transition-duration: 80ms;
}
.session-bindings { display: flex; align-items: center; gap: 12px; min-width: 0; color: var(--muted); font-size: 12px; }
.session-bindings > span { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.session-bindings svg { flex: none; }
.session-bindings > span > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.session-bindings small { flex: none; color: var(--text-secondary); font-size: 11px; }
.sidebar-toggle { display: grid; flex: none; place-items: center; width: 32px; height: 32px; color: var(--muted); }

.conversation-page {
  display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0;
  overflow: auto; color: var(--text); scrollbar-gutter: stable both-edges; overscroll-behavior: contain;
}
.conversation-page:not(.with-thread) { padding-block: 16px 48px; }
.welcome { display: flex; align-items: center; justify-content: center; gap: 10px; margin: auto 12px 16px; color: var(--text); }
.welcome svg { flex: none; color: var(--text-secondary); }
.welcome h1 { margin: 0; font-size: clamp(26px, 4vw, 32px); font-weight: 550; line-height: 1.3; }
.conversation-page:not(.with-thread) .composer-section { margin-bottom: auto; }
.conversation-page.is-new-chat { padding-block: 16px calc(16px + var(--conversation-header-height)); }
.is-new-chat .welcome {
  flex: none; justify-content: center;
  width: min(var(--composer-width), calc(100% - 2 * var(--composer-gutter)));
  margin: auto auto 12px;
}
.is-new-chat .welcome h1 { font-size: clamp(24px, 4.2cqi, 28px); line-height: 1.25; }

.message-actions button { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: inherit; }
.message-actions button:hover { background: var(--surface-hover); color: var(--text); }
@media (hover: hover) {
  .message:not(:last-child) .message-actions { opacity: 0; }
  .message:is(:hover, :focus-within) .message-actions { opacity: 1; }
}
.artifact-card {
  display: flex; align-items: center; gap: 6px; width: min(100%, 370px); min-width: min(280px, 100%); margin-top: 12px;
  padding: 4px; border: 1px solid var(--line); border-radius: var(--radius-surface); background: var(--surface);
}
.artifact-preview, .artifact-edit {
  border: 0; border-radius: 8px; background: transparent; color: var(--text); text-align: start;
}
.artifact-preview { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; padding: 5px; }
.artifact-preview:hover, .artifact-edit:hover { background: var(--surface-hover); }
.artifact-icon { display: grid; flex: none; width: 36px; height: 36px; place-items: center; border-radius: var(--radius-surface); background: var(--surface-muted); color: var(--text-secondary); }
.artifact-details { display: grid; gap: 3px; min-width: 0; }
.artifact-details > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.artifact-details strong { font-size: 13px; font-weight: 600; }
.artifact-details small, .artifact-edit { color: var(--muted); font-size: 12px; }
.artifact-edit { flex: none; padding: 7px 5px; }
.automation-link { display: flex; align-items: center; gap: 10px; max-width: 440px; padding: 12px; margin-top: 12px; border: 1px solid var(--line); border-radius: 10px; color: var(--muted); font-size: 13px; }
.automation-card-copy { display: grid; gap: 4px; flex: 1; min-width: 0; }
.automation-card-copy strong { font-weight: 500; color: var(--text); overflow-wrap: anywhere; }
.automation-card-copy small { font-size: 12px; }
.reply-status { display: flex; align-items: center; gap: 7px; min-height: 28px; color: var(--muted); font-size: 13px; }
.reply-status svg, .send-button[aria-busy='true'] svg { animation: spin 1.2s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.composer-section { position: relative; flex: none; min-width: 0; padding-inline: var(--composer-gutter); }
.with-thread .composer-section {
  position: sticky; z-index: 3; bottom: 0; padding-block: 22px 12px;
  background: linear-gradient(transparent, var(--canvas) 32px);
}
.composer-bindings, .composer-section > .binding-issue { width: min(100%, var(--composer-width)); margin-inline: auto; }
.composer-bindings { display: flex; align-items: center; gap: 4px; margin-bottom: 8px; padding-inline: 8px; }
.composer-bindings :deep(.directory-trigger), .composer-bindings :deep(.el-select__wrapper) {
  gap: 6px; min-height: 29px; padding-inline: 8px; border-radius: 6px; box-shadow: none; background: transparent; font-size: 13px;
}
.composer-bindings :deep(.directory-trigger:hover), .composer-bindings :deep(.el-select__wrapper.is-hovering) {
  box-shadow: 0 0 0 1px var(--line-strong) inset;
}
.composer-bindings :deep(.directory-trigger:is(:focus-visible, [aria-expanded='true'])), .composer-bindings :deep(.el-select__wrapper.is-focused) {
  outline: none; box-shadow: 0 0 0 1px var(--accent) inset;
}
.assistant-select { flex: 0 1 140px; min-width: 0; }
:global(.conversation-binding-options) { width: min(312px, calc(100vw - 24px)); }
:global(.conversation-binding-options .el-select-dropdown__header) { padding: 8px; }
.assistant-picker-tabs { width: 100%; }
.assistant-picker-tabs :deep(.page-segment) { flex: 1; }
.composer { container-type: inline-size; border-radius: 18px; }
.conversation-page:not(.with-thread) textarea { min-height: 57px; }
.composer-toolbar, .composer-trailing { flex-wrap: nowrap; }
.composer-tools { display: flex; flex: none; align-items: center; gap: 8px; }
.composer-permission { padding-inline: 7px; font-size: 13px; white-space: nowrap; }
.composer-permission:is(:enabled:hover, [aria-expanded='true']) { background: var(--surface-muted); color: var(--text); }
.composer-chevron { color: var(--muted); }
.composer-permission[aria-expanded='true'] .composer-chevron { rotate: 180deg; }
.permission-check { margin-inline-start: auto; color: var(--accent); }
:global(.conversation-permission-popper .el-dropdown-menu__item) { gap: 7px; }
.composer .send-button:disabled { background: color-mix(in srgb, var(--accent) 38%, var(--surface)); color: var(--on-accent); }
.conversation-turn + .conversation-turn { margin-top: 18px; }
.turn-process { width: fit-content; max-width: 100%; margin: 4px 0 8px; color: var(--muted); font-size: 12px; }
.turn-process summary { cursor: pointer; }
.turn-process ul { display: flex; flex-wrap: wrap; gap: 3px 15px; margin: 6px 0; padding-inline-start: 16px; }
.attach-button, .latest-button { display: grid; flex: none; place-items: center; border: 0; border-radius: 50%; }
.attach-button { width: 30px; height: 30px; background: var(--surface-muted); color: var(--text); }
.attach-button:is(:hover, [aria-expanded='true']) { background: var(--surface-hover); }
.latest-button {
  position: absolute; z-index: 1; inset: -11px auto auto 50%; translate: -50% 0; width: 30px; height: 30px;
  border: 1px solid var(--line); background: var(--surface); color: var(--text-secondary);
}
.binding-issue { padding: 10px; color: var(--muted); background: var(--surface); border: 1px solid var(--line); border-radius: 9px; }
.binding-issue a { color: var(--accent); margin-inline: 4px; }
.recovery-panel { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px 16px; padding: 14px; }
.recovery-status { display: flex; align-items: flex-start; gap: 9px; min-width: 0; }
.recovery-status svg { flex: none; margin-top: 2px; color: var(--text-secondary); }
.recovery-status strong { color: var(--text); }
.recovery-status p { margin: 6px 0 0; }
.recovery-actions, .recovery-source { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
.recovery-source { width: min(100%, var(--composer-width)); margin: 0 auto 6px; font-size: 13px; color: var(--muted); }
.recovery-source p, .composer .binding-issue p { margin: 0; }
.recovery-source a { color: var(--accent); }
.message-execution-warning summary, .binding-issue summary { cursor: pointer; }
.message-execution-warning ul, .binding-issue ul { padding-inline-start: 18px; margin: 8px 0; }
.message-execution-warning { margin: 8px 0; padding: 8px 10px; border-radius: 6px; background: var(--surface-muted); color: var(--el-color-warning-dark-2); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.drawing-conversation-context { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; margin-bottom: 12px; padding: 8px 10px; background: var(--surface-muted); border-radius: 8px; color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
.drawing-conversation-context span { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.drawing-conversation-context svg { flex: none; }
.drawing-conversation-context a { color: var(--accent); }
.composer .binding-issue button { padding: 0; border: 0; background: none; color: var(--accent); cursor: pointer; }
.archived-conversation { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
.archived-conversation button { padding: 2px 4px; border: 0; background: transparent; color: var(--accent); }
.composer .binding-issue { margin: 0 0 5px; padding: 3px 7px; border: 0; font-size: 12px; }

.attachments, .message-references { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 5px; }
.file-chip, .message-references > * {
  display: inline-flex; align-items: center; gap: 5px; max-width: 100%; min-width: 0; overflow-wrap: anywhere;
  padding: 5px 7px; border: 1px solid var(--line); border-radius: var(--radius-surface); background: var(--surface-muted); color: var(--muted); font-size: 12px; text-align: start;
}
.file-chip svg, .message-references svg { flex: none; }
.file-chip:hover, .message-references button:hover { color: var(--accent); }
.attach-list { max-height: min(40dvh, 340px); overflow: auto; }
.composer :deep(.conversation-command-popper.el-popover) {
  padding: 5px; max-width: calc(100vw - 24px); border-radius: 13px; box-shadow: var(--el-box-shadow-light);
}
.attach-list strong { display: block; margin: 8px 3px 4px; color: var(--muted); font-size: 12px; font-weight: 600; }
.attach-list p { margin: 8px 3px; font-size: 12px; }
.attach-list a { color: var(--accent); }
.reference-search { margin-top: 6px; }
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

@media (max-width: 767px) {
  .conversation-layout.has-sidebar { grid-template-columns: minmax(0, 1fr); }
  .conversation-sidebar { position: fixed; inset: 0; z-index: 22; border: 0; }
}
@container (max-width: 560px) {
  .conversation-header { padding-inline: 10px; }
  .session-heading, .session-bindings { gap: 8px; }
  .session-heading h1 { max-width: 42%; }
  .conversation-page.is-new-chat { --composer-gutter: 12px; }
}
@media (prefers-reduced-motion: reduce) { .reply-status svg, .send-button svg { animation: none; } }
</style>
