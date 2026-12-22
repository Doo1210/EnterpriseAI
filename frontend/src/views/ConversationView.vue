<script setup lang="ts">
import { useConversationUi, conversationActivity } from '@/stores/conversationUi'
import { usePersonalSettings } from '@/stores/personalSettings'
import { demoStorage } from '@/demoStorage'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, ArrowDown, Bot, Clock, Copy, FileText, FolderOpen, LoaderCircle, PanelRight, Paperclip } from 'lucide-vue-next'
import { ElMessage, ElMessageBox, ElTooltip } from 'element-plus'
import { usePlatformStore, type Assistant, type Message } from '@/stores/platform'
import { ET_DESIGN_WORKBENCH_ID } from '@/stores/sample'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { etWorkspaceId } from '@/stores/sharedWorkspaces'
import { workspaceDirectoryKey, type WorkspaceDirectory } from '@/workspaceDirectory'
import { automationSummary } from '@/automationSchedule'
import { automationChatExample, isAutomationRequest, parseAutomationRequest } from '@/automationChatRequest'
import ConversationComposer from '@/components/ConversationComposer.vue'
import ConversationArtifactDialog from '@/components/ConversationArtifactDialog.vue'
import ConversationDirectorySelect from '@/components/ConversationDirectorySelect.vue'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import ConversationRightSidebar from '@/components/ConversationRightSidebar.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import CadSessionPanel from '@/components/CadSessionPanel.vue'
import { cadExtensionId } from '@/stores/sessionExtensionSample'
import { filterSidebarExtensions, readSidebarLayout, resetSidebarFiles, sidebarGuide, type SidebarLayout } from '@/components/conversationSidebarLayout'
import { downloadAttachment, type ConversationAttachment } from '@/conversationAttachments'
import { conversationPermissions, type ConversationPermission } from '@/conversationPermission'

const props = withDefaults(defineProps<{ embeddedId?: string; visible?: boolean }>(), { visible: true })
const ui = useConversationUi()
const platform = usePlatformStore()
const settings = usePersonalSettings()
const prefs = computed(() => settings.current)
const emit = defineEmits<{ openWeb: [url: string] }>()
const automations = usePersonalAutomationsStore()
const route = useRoute()
const router = useRouter()
const selectedAssistant = ref('')
const assistantScopes = [{ value: 'mine', label: '我的' }, { value: 'shared', label: '共享' }] as const
const assistantScope = ref<(typeof assistantScopes)[number]['value']>('mine')
const draftModelId = ref('')
const draftPermission = ref<ConversationPermission>()
const attachments = ref<ConversationAttachment[]>([])
const selectedDirectory = ref<WorkspaceDirectory | undefined>({})
const draft = ref('')
const attachedIds = ref<string[]>([])
const artifactId = ref('')
const artifactOpen = ref(false)
const composer = ref<InstanceType<typeof ConversationComposer>>()
const scrollport = ref<HTMLElement>()
const followingTail = ref(true)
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
const followUps = computed(() => ui.followUps.get(pendingId.value))
const busyAction = computed(() => followUps.value ? (prefs.value.busy === 'queue' ? '排队发送' : '插话发送') : undefined)
const requestedSource = computed(() => !requestedConversation.value && typeof route.query.from === 'string' ? route.query.from : '')
const recoverySource = computed(() => platform.personalConversations.find(item => item.id === requestedSource.value))
const permission = computed(() => platform.effectiveConversationPermission(conversation.value
  ? conversation.value.permission : draftPermission.value ?? prefs.value.permission))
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
const expandedTurns = ref(new Map<string, boolean>())
watch([requestedConversation, () => prefs.value.steps, () => prefs.value.collapse, () => rounds.value.length],
  () => expandedTurns.value.clear())
function isExpanded(id: string) {
  return expandedTurns.value.get(id) ?? (prefs.value.steps === 'verbose'
    || (prefs.value.collapse === 'next-input' && id === rounds.value.at(-1)?.id))
}
function toggleTurn(id: string, event: Event) {
  expandedTurns.value.set(id, (event.currentTarget as HTMLDetailsElement).open)
}
function openWebLink(event: MouseEvent) {
  if (prefs.value.links !== 'sidebar' || event.defaultPrevented || event.button !== 0 || event.metaKey
    || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return
  const link = event.target.closest<HTMLAnchorElement>('a[href]')
  if (!link || !['http:', 'https:'].includes(link.protocol)) return
  event.preventDefault()
  if (props.embeddedId) emit('openWeb', link.href)
  else rightSidebar.value?.openWeb(link.href)
}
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
const assistantOptions = computed(() => (assistantScope.value === 'mine' ? platform.myAssistants : [
  ...platform.sharedAssistants.filter(assistant => assistant.scope === 'organization'),
  ...platform.sharedAssistants.filter(assistant => assistant.scope !== 'organization'),
]).map(assistantOption))

const activeDirectory = computed(() => {
  if (conversation.value) return platform.resolveConversationDirectory(conversation.value.directory)
  if (selectedDirectory.value) return platform.resolveConversationDirectory(selectedDirectory.value)
})
const directoryFiles = computed(() => activeDirectory.value?.files ?? [])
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
const automationStartFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })
const messageTimeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function assistantOption({ id, name, scope, userId }: Assistant) {
  let grant = ''
  if (scope === 'organization') grant = '企业组织授权'
  else if (userId !== platform.currentUser.id) {
    const owner = platform.users.find(user => user.id === userId)
    grant = `${owner?.name ?? '成员'} 授权`
  }
  return { id, name, grant, label: grant ? `${name} · ${grant}` : name }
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
})
onBeforeUnmount(() => {
  sidebarBreakpoint.removeEventListener('change', updateScreenSize)
})

watch([() => sidebarLayout.value.open, sidebarOverlay], ([open, overlay], [wasOpen, wasOverlay]) => {
  if (open && (!wasOpen || (overlay && !wasOverlay))) {
    void nextTick(() => rightSidebar.value?.focusTab())
  }
})

const enabledExtensions = computed(() => new Set(platform.activeSessionExtensions.map(item => item.id)))
watch(enabledExtensions, allowed => {
  if (props.embeddedId) return
  const layout = filterSidebarExtensions(sidebarLayout.value, allowed)
  if (layout !== sidebarLayout.value) updateSidebarLayout(layout)
})

watch([sidebarSession, () => platform.currentUser.id], ([id]) => {
  sidebarLayout.value = { ...sidebarGuide, open: false }
  const key = sidebarStorageKey(id)
  if (props.embeddedId) return
  const saved = readSidebarLayout(JSON.parse(demoStorage.get(key) ?? 'null'))
  if (saved) sidebarLayout.value = filterSidebarExtensions(saved, enabledExtensions.value)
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

function askAboutDrawing(prompt: string) {
  if (!canCompose.value) return
  draft.value = [draft.value.trim(), prompt].filter(Boolean).join('\n')
  if (sidebarOverlay.value) toggleSidebar()
  void nextTick(() => composer.value?.focus())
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
  draftPermission.value = saved?.permission
  artifactOpen.value = false
  artifactId.value = ''
  composer.value?.closeReferences()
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
  if (directory && chat.directoryLabel?.path !== directory.path) chat.directoryLabel = { label: directory.label, path: directory.path }
}, { immediate: true })

watch(() => selectedDirectory.value && workspaceDirectoryKey(selectedDirectory.value), () => {
  if (requestedConversation.value || restoring) return
  attachedIds.value = []
  composer.value?.closeReferences()
  platform.cadDrawings.delete(platform.cadKey())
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
  composer.value?.closeReferences()
  void nextTick(() => composer.value?.focus())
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

function handleEscape(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat) return
  if (sidebarLayout.value.open && (event.target === composer.value?.editor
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
  if ((!text && (!attachments.value.length || automationMode.value)) || conversation.value?.archived) return
  if (pendingId.value) {
    const current = conversation.value?.messages.at(-1)
    if (!text || !followUps.value || current?.execution?.state !== 'pending' || attachedIds.value.length || attachments.value.length) return
    if (prefs.value.busy === 'queue') followUps.value.push(text)
    else current.text += '\n\n' + text
    draft.value = ''
    return
  }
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
    (text || sentAttachments[0]?.name || '新建会话').replace(/\s+/g, ' ').slice(0, 28),
    { spaceId: directory.spaceId, folderId: directory.folderId }, etDrawingLaunchId.value)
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
  composer.value?.closeReferences()
  draft.value = ''
  attachedIds.value = []
  attachments.value = []
  let unsent = text
  let queuedTurn = false
  try {
    if (!conversation.value) {
      const drawing = platform.cadDrawings.get(platform.cadKey())
      if (drawing) {
        platform.cadDrawings.set(platform.cadKey(id), drawing)
        platform.cadDrawings.delete(platform.cadKey())
      }
      storeSidebarLayout(id, sidebarLayout.value)
      demoStorage.delete(sidebarStorageKey('new'))
      await router.replace('/work/chat/' + id)
    }
    if (!scheduling) ui.followUps.set(id, [])
    let openedCad = await platform.sendConversationMessage(id, message, references,
      scheduling ? () => replyToAutomation(id, text, previousRequest) : undefined, { attachments: sentAttachments })
    // Start a separate turn for each queued message, rechecking the live session and permissions.
    const queue = ui.followUps.get(id)
    while (queue?.length && owner === platform.currentUser.id) {
      queuedTurn = true
      unsent = queue.shift()!
      const task = isAutomationRequest(unsent) ? () => replyToAutomation(id, unsent, undefined) : undefined
      const opened = await platform.sendConversationMessage(id, unsent, [], task)
      openedCad ||= opened
    }
    if (openedCad && requestedConversation.value === id && owner === platform.currentUser.id && enabledExtensions.value.has(cadExtensionId)) {
      rightSidebar.value?.openTab(`extension:${cadExtensionId}`, undefined, true)
    }
  } catch (error) {
    const retry = [unsent, ...(ui.followUps.get(id) ?? [])].join('\n\n')
    if (requestedConversation.value === id && owner === platform.currentUser.id && composer.value && !draft.value) {
      draft.value = retry
      attachedIds.value = queuedTurn ? [] : references
      attachments.value = queuedTurn ? [] : sentAttachments
    } else {
      const key = JSON.stringify([owner, id])
      if (!ui.drafts.has(key)) ui.drafts.set(key, { text: retry, references: queuedTurn ? [] : references, attachments: queuedTurn ? [] : sentAttachments })
    }
    if (owner !== platform.currentUser.id) return
    if (error instanceof DOMException && error.name === 'AbortError') ElMessage.info(error.message)
    else ElMessage.error(error instanceof Error ? error.message : '发送失败，请重试')
  } finally {
    ui.followUps.delete(id)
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
            <details v-if="message === round.replies[0] && round.request?.execution?.permission" class="turn-process"
              :open="isExpanded(round.id)" @toggle="toggleTurn(round.id, $event)">
              <summary>{{ round.request.execution.plan ? '方案准备' : '本轮处理' }}</summary>
              <ul>
                <li>会话权限 · {{ conversationPermissions[round.request.execution.permission] }}</li>
                <template v-if="prefs.steps !== 'compact'">
                  <li v-if="round.request.model">本轮模型 · {{ round.request.model.name }}</li>
                  <li v-if="Object.keys(round.request.execution.skillMarkers ?? {}).length">{{ Object.keys(round.request.execution.skillMarkers ?? {}).length }} 项技能</li>
                </template>
                <template v-if="prefs.steps === 'detailed' || prefs.steps === 'verbose'">
                  <li>可用资源 · {{ round.request.execution.resourceIds?.length ?? 0 }} 项</li>
                  <li>引用文件 · {{ (round.request.references?.length ?? 0) + (round.request.attachments?.length ?? 0) }} 份</li>
                </template>
              </ul>
            </details>
            <article v-show="message.role === 'user' || !round.request?.execution?.permission || message === round.replies.at(-1)
              || message.artifactName || message.interaction || message.automationTaskId || prefs.replies === 'all'
              || prefs.steps === 'verbose' || isExpanded(round.id)"
              :id="'message-' + message.id" class="message" :class="'is-' + message.role">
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
                <button v-for="(item, index) in message.attachments" :key="index" type="button"
                  :title="'下载 ' + item.name" @click="downloadAttachment(item)"><Paperclip :size="14" aria-hidden="true" />{{ item.name }}</button>
              </div>
              <p v-if="message.role === 'user' && message.text" class="message-text">{{ message.text }}</p>
              <ConversationMarkdown v-else-if="message.role !== 'user'" class="assistant-response" :text="message.text" @click="openWebLink" />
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
              <button v-if="message.text" type="button" :aria-label="message.role === 'user' ? '复制消息' : '复制回复'" title="复制" @click="copyMessage(message.text)">
                <Copy :size="15" aria-hidden="true" />
              </button>
              <span v-if="message.model" class="message-model" :title="message.model.name">{{ message.model.name }}</span>
              <span v-if="message === round.replies.at(-1) && round.request?.estimatedTokens && prefs.usage === 'detailed'">
                耗时 {{ Math.max(0, (Date.parse(message.createdAt) - Date.parse(round.request.createdAt)) / 1000).toFixed(1) }} 秒 ·
                预估输入 {{ round.request.estimatedTokens }} Tokens
              </span>
              <time :datetime="message.createdAt">{{ messageTime(message.createdAt) }}</time>
            </div>
            </article>
            </template>
          </section>
          <div v-if="pendingId === conversation.id" class="reply-status" role="status">
            <LoaderCircle :size="15" aria-hidden="true" />{{ activeAssistant?.name ?? '助理' }}正在处理
            <span v-if="followUps?.length">{{ followUps.length }} 条消息排队中</span>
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
            <ConversationDirectorySelect v-model="selectedDirectory" :display="activeDirectory"
              :can-copy-from-workspace="activeDirectory?.canWrite && permission !== 'read-only' && !bindingIssue && !pendingId" />
            <el-select v-model="selectedAssistant" aria-label="选择助理" placeholder="选择助理" class="assistant-select"
              popper-class="conversation-binding-options" @visible-change="onAssistantPickerVisibility"
              :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 8, tether: false } }] }"
              :no-data-text="assistantScope === 'mine' ? '暂无自有助理' : '暂无共享助理'">
              <template #prefix><Bot :size="15" aria-hidden="true" /></template>
              <template #header>
                <FilterTabs v-model="assistantScope" class="assistant-picker-tabs" label="助理范围" :options="assistantScopes" />
              </template>
              <template #label><span>{{ activeAssistant ? assistantOption(activeAssistant).label : '原助理已不可用，请重新选择' }}</span></template>
              <el-option v-for="option in assistantOptions" :key="option.id" :value="option.id" :label="option.label">
                <span class="assistant-option" :title="option.label">
                  <span>{{ option.name }}</span>
                  <small v-if="option.grant">· {{ option.grant }}</small>
                </span>
              </el-option>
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
          <ConversationComposer v-else ref="composer" v-model="draft" v-model:model-id="composerModelId"
            v-model:attachments="attachments" v-model:attached-ids="attachedIds" :session-id="requestedConversation"
            :directory="activeDirectory" :initial="!conversation" :automation-mode="automationMode"
            :context-label="contextLabel" :context-file-id="contextFile?.id" :permission="permission"
            :pending="!!pendingId" :busy-action="busyAction" :blocked="!!bindingIssue" @permission="choosePermission" @remove-context="removeContext"
            @send="send" @stop="platform.stopConversationReply(pendingId)">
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
          </ConversationComposer>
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
      <template #cad>
        <CadSessionPanel v-if="enabledExtensions.has(cadExtensionId)" :conversation-id="conversation?.id"
          :directory="activeDirectory" :host="platform.cadHost(activeAssistant)" :permission="permission"
          :can-write="conversation ? canSaveArtifact : canCompose && permission !== 'read-only'" :can-ask="canCompose && !pendingId"
          @ask="askAboutDrawing" />
      </template>
      <template #session="{ id, visible }">
        <ConversationView :embedded-id="id" :visible="visible" @open-web="rightSidebar?.openWeb($event)" />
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

.message-actions { max-width: 100%; flex-wrap: wrap; }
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
.reply-status svg { animation: spin 1.2s linear infinite; }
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
.assistant-option { display: flex; align-items: baseline; gap: 4px; }
.assistant-option > * { overflow: hidden; text-overflow: ellipsis; }
.assistant-option small {
  flex: none; max-width: 48%; font-size: 12px; font-weight: 400;
  color: color-mix(in srgb, var(--muted) 88%, var(--surface));
}
.conversation-turn + .conversation-turn { margin-top: 18px; }
.turn-process { width: fit-content; max-width: 100%; margin: 4px 0 8px; color: var(--muted); font-size: 12px; }
.turn-process summary { cursor: pointer; }
.turn-process ul { display: flex; flex-wrap: wrap; gap: 3px 15px; margin: 6px 0; padding-inline-start: 16px; }
.latest-button { display: grid; flex: none; place-items: center; border: 0; border-radius: 50%; }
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
@media (prefers-reduced-motion: reduce) { .reply-status svg { animation: none; } }
</style>
