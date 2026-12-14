<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { packageOrigin } from '@/assetImportDetail'
import { Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { FileText, IdCard, Link2, Sparkles, type LucideIcon } from 'lucide-vue-next'
import AdminAssetBindings from '@/components/AdminAssetBindings.vue'
import { initialValues } from '@/assetSlots'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import AssistantSkillSettings from '@/components/AssistantSkillSettings.vue'
import AssistantToolSettings from '@/components/AssistantToolSettings.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assistantExtensionInstances } from '@/assetDetailContent'
import { assistantPromptLimit, assistantPromptParts, containsPromptPartHeading, readAssistantPrompt, writeAssistantPrompt, type AssistantPromptPart } from '@/assistantPrompt'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { formatEffectivePermissions } from '@/resourceGovernance'
import { memberResourceBreadcrumbs, portalResourceMenu } from '@/resourceNavigation'
import { usePlatformStore, type Assistant, type AssistantDraft, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { assistantContents } from '@/editProtection'
import { readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'

const informationSection = { id: 'information', label: '基本信息', icon: IdCard, description: '设置助理的展示资料。' } as const
const instructionsSection = { id: 'instructions', label: '系统提示词', icon: FileText, description: '定义助理负责什么、怎么工作、遵守哪些规范。' } as const
const bindingsSection = { id: 'bindings', label: '资源绑定', icon: Link2, description: '绑定组织已有资源。保存后更新当前助理，成员使用权需另行授权。' } as const
const baseSections = [informationSection, instructionsSection] as const
const resourceSections = {
  技能: { id: 'skills', description: '管理助理引用的技能，保存后在新会话生效。' },
  MCP: { id: 'mcp', description: '选择助理可引用的 MCP 服务。' },
  知识: { id: 'knowledge', description: '选择助理可引用的知识库。实际使用时检查使用者的知识引擎和知识库权限。' },
  工具: { id: 'tools' },
  连接器: { id: 'connectors', description: '选择助理可引用的企业连接实例。' },
} as const
type Section = (typeof baseSections)[number]['id'] | (typeof resourceSections)[keyof typeof resourceSections]['id']
  | typeof bindingsSection.id | `extension:${string}`
interface ConfigurationSection {
  id: Section
  label: string
  icon: LucideIcon
  description?: string
  extensionId?: string
}
const platform = usePlatformStore()
const access = useAssetAccessStore()
const route = useRoute()
const router = useRouter()
const section = ref<Section>('information')
const admin = useOrganizationAdminStore()
const memberDetail = computed(() => route.name === 'admin-member-assistant-detail')
const organizationConfiguration = computed(() => route.name === 'admin-assistant-configuration')
const inAdmin = computed(() => memberDetail.value || organizationConfiguration.value)
const backToAdmin = computed(() => inAdmin.value && route.query.from !== 'portal' && admin.canVisitAdmin('admin-assistants'))
const catalogAssistant = computed(() => {
  if (memberDetail.value) return admin.assistantForResourceMember(route.params.id, route.params.memberId)
  if (!backToAdmin.value) return
  return platform.assistants.find(item => item.id === route.params.id && item.scope === 'organization')
})
const resourceMember = computed(() => memberDetail.value ? admin.resourceMemberFor(route.params.memberId) : undefined)
const bindingMemberId = computed(() => resourceMember.value?.id ?? platform.currentUser.id)
const parent = computed(() => {
  if (resourceMember.value) return memberResourceBreadcrumbs(resourceMember.value, 'assistant', route.query)
  if (backToAdmin.value && admin.isAdmin) {
    const origin = packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'agents', route.params.id)
    if (origin) return origin
  }
  return backToAdmin.value
    ? { label: '助理', to: { name: 'admin-assistants', query: { q: route.query.q, page: route.query.page } } }
    : { label: '我的助理', to: { name: 'personal-assistants', query: { scope: route.query.scope, q: route.query.q } } }
})
const editable = computed(() => platform.editableAssistants.find(item => item.id === route.params.id))
const assistant = computed(() => {
  const item = editable.value
  if (!item || memberDetail.value || (inAdmin.value ? item.scope !== 'organization' : item.scope === 'organization' || route.query.view === '1')) return
  return item
})
const usable = computed(() => platform.visibleAssistants.find(item => item.id === route.params.id))
const viewedAssistant = computed(() => memberDetail.value ? catalogAssistant.value
  : !inAdmin.value && route.query.view === '1' ? usable.value : undefined)
const catalogSummary = computed<Assistant | undefined>(() => {
  const item = catalogAssistant.value
  if (!item || assistant.value || viewedAssistant.value) return
  return { id: item.id, userId: item.userId, scope: item.scope, name: item.name, description: item.description, icon: item.icon,
    instructions: '', resourceIds: [] }
})
const shownAssistant = computed(() => assistant.value ?? viewedAssistant.value ?? catalogSummary.value)
const memberAssistantIssue = computed(() => {
  const member = resourceMember.value
  if (!member || !viewedAssistant.value) return
  if (member.status === 'disabled') return '账号已停用。'
  return platform.conversationAssistantIssue(viewedAssistant.value.id, member.id) || platform.modelSelectionForMember(member.id).reason
})
const importedAssistant = computed(() => backToAdmin.value && !memberDetail.value && catalogAssistant.value?.deployment
  ? catalogAssistant.value : undefined)
const deploymentBlockers = computed(() => importedAssistant.value ? platform.organizationResourceIssues(importedAssistant.value.id) : [])
const hadOwnership = ref(false)
const draft = ref<AssistantDraft>(copyDraft())
const shownDraft = computed(() => assistant.value ? draft.value : copyDraft(shownAssistant.value))
const visibleSections = computed<readonly ConfigurationSection[]>(() => {
  if (catalogSummary.value) return [informationSection]
  const extensions = organizationConfiguration.value ? platform.installedExtensions : platform.capabilityExtensions
  const resources = portalResourceMenu(extensions, id => access.canOpenExtension(id, bindingMemberId.value))
  const sections = resources.flatMap((item): ConfigurationSection[] => {
    if (item.type === '模型') return []
    return [item.type === '能力扩展'
      ? { id: `extension:${item.id}`, extensionId: item.id, label: item.label, icon: item.icon }
      : { ...resourceSections[item.type], label: item.label, icon: item.icon }]
  })
  if (organizationConfiguration.value && assistant.value?.deployment?.slots?.length) sections.push(bindingsSection)
  return [...baseSections, ...sections]
})
const activeSection = computed(() => visibleSections.value.find(item => item.id === section.value))
const sectionDescription = computed(() => {
  if (section.value === 'tools') return assistant.value ? '工具按助理创建人的权限调用。启停设置保存后用于新会话。' : '此助理按创建人的权限调用已启用的工具。'
  if (assistant.value) return activeSection.value?.description
  if (!viewedAssistant.value || activeSection.value?.extensionId) return
  switch (section.value) {
    case 'information': return resourceMember.value ? '查看助理资料、归属和授权情况。' : '查看助理的展示资料。'
    case 'instructions': return '查看助理的岗位职责、作业流程和工作规范。'
    case 'skills': return '查看助理已添加的技能和启用状态。'
    case 'knowledge': return '查看助理已引用的知识库。'
    case 'mcp': return '查看助理已引用的 MCP 服务。'
    case 'connectors': return '查看助理已引用的企业连接实例。'
  }
})
const savedDraft = ref('')
const savedRevision = ref('')
const draftKey = computed(() => assistant.value && `ai-worker-draft:assistant:${platform.currentUser.id}:${assistant.value.id}`)
const draftStored = ref(false)
const nameError = ref('')
const promptPart = ref<AssistantPromptPart>('responsibility')
const promptDraft = ref(readAssistantPrompt(''))
const shownPrompt = computed(() => assistant.value ? promptDraft.value : readAssistantPrompt(shownAssistant.value?.instructions ?? ''))
const initialPrompt = ref('')
const promptChanged = computed(() => JSON.stringify(promptDraft.value) !== initialPrompt.value)
const promptText = computed(() => promptChanged.value ? writeAssistantPrompt(promptDraft.value) : draft.value.instructions)
const promptLength = computed(() => Array.from(assistant.value ? promptText.value : shownDraft.value.instructions).length)
const promptError = computed(() => {
  if (!promptChanged.value) return ''
  if (promptLength.value > assistantPromptLimit) return '系统提示词不能超过 20,000 字符。'
  if (containsPromptPartHeading(promptDraft.value)) return '正文请使用其他小标题，岗位职责、作业流程和工作规范会自动生成。'
  return ''
})
const dirty = computed(() => !!assistant.value && (promptChanged.value || JSON.stringify(draft.value) !== savedDraft.value))
const recoverableContents = ref('')
const contentsAtRisk = computed(() => dirty.value && !draftStored.value
  && assistantContents(draft.value, promptText.value) !== recoverableContents.value)
useUnsavedChanges(contentsAtRisk, ['view'])

const configurationConflict = computed(() => !!assistant.value && platform.assistantConfigurationRevision(assistant.value) !== savedRevision.value)
const resourcesById = computed(() => {
  const resources = resourceMember.value && viewedAssistant.value ? platform.resources : platform.assistantBindableResources
  return new Map(resources.map(resource => [resource.id, resource]))
})
const knownTypes = ref<Record<string, Resource['type']>>({})
const attachedIds = computed(() => [...new Set([...shownDraft.value.resourceIds, ...(shownDraft.value.disabledSkillIds ?? [])])])
const installedSkills = computed(() => attachedIds.value.flatMap(id => {
  const resource = resourcesById.value.get(id)
  const type = resource?.type ?? (assistant.value ? knownTypes.value[id] : resourceType(id))
  if (type !== '技能' && !shownDraft.value.disabledSkillIds?.includes(id)) return []
  const reason = viewedAssistant.value && type === '技能'
    ? platform.runtimeBinding(id, bindingMemberId.value, undefined, viewedAssistant.value).reason
    : resourceUnavailableReason(resource)
  return [{ id, resource, active: shownDraft.value.resourceIds.includes(id), reason, source: resource ? source(resource) : '' }]
}))
function connectorSections(type: string, personal: boolean): Section[] {
  if (personal) return ['mcp']
  return type === 'MCP' ? ['mcp', 'connectors'] : ['connectors']
}

// 只读页从已保存的引用出发，避免混入管理员自己的候选资源。
const savedReferences = computed(() => {
  if (!viewedAssistant.value) return []
  const memberId = bindingMemberId.value
  const sections = new Set(visibleSections.value.map(item => item.id))
  const connections = new Map(platform.portalConnectorsFor(memberId).map(item => [item.id, item]))
  return shownDraft.value.resourceIds.flatMap(id => {
    const type = resourceType(id)
    if (type === '技能' || type === '工具' || shownDraft.value.disabledSkillIds?.includes(id)) return []
    const binding = platform.runtimeBinding(id, memberId)
    const instance = assistantExtensionInstances.get(id)
    const connection = connections.get(id)
    const resource = resourcesById.value.get(id)
    const personalMcp = !connection ? platform.personalMcpConnections.find(item => item.id === id) : undefined
    let targets: Section[] = []
    if (type === '知识') targets = ['knowledge']
    else if (instance) targets = [`extension:${instance.extensionId}`]
    else if (connection) targets = connectorSections(connection.type, connection.personal)
    else if (personalMcp || type === 'MCP') targets = ['mcp']
    else if (type === '连接器') targets = ['connectors']

    // 入口关闭或引用已失效时，仍可从基本信息核对原配置。
    const destinations = targets.filter(target => sections.has(target))
    if (!destinations.length) destinations.push('information')
    const reference = instance ?? connection ?? resource
    const name = binding.name ?? (resourceMember.value ? reference?.name ?? personalMcp?.name ?? id : undefined)
      ?? (binding.status === '已删除' ? '失效的资源引用' : `未授权的${binding.type ?? '资源'}`)
    const description = resourceMember.value || binding.name ? reference?.description : undefined
    return [{ ...binding, name, description, destinations }]
  })
})
const knowledgeOptions = computed(() => {
  const libraries = platform.assistantBindableResources.filter(item => item.type === '知识')
  const bound = new Set(shownDraft.value.resourceIds)
  const boundLibraries = [...bound].filter(id => knownTypes.value[id] === '知识')
  const ids = new Set([...libraries.map(item => item.id), ...boundLibraries])
  return [...ids].map(id => {
    const resource = resourcesById.value.get(id)
    const binding = platform.runtimeBinding(id, bindingMemberId.value)
    return { id, description: resource?.description, name: resource?.name ?? binding.name ?? '不可用的知识库',
      canUse: binding.canUse, reason: binding.reason, bound: bound.has(id) }
  })
})
const bindingOptions = computed(() => {
  if (section.value === 'knowledge') return knowledgeOptions.value
  if (section.value === 'mcp' || section.value === 'connectors') {
    const mcpOnly = section.value === 'mcp'
    const bound = new Set(draft.value.resourceIds)
    return platform.portalConnectors.flatMap(({ id, type, personal }) => {
      if (organizationConfiguration.value && personal) return []
      if (!connectorSections(type, personal).includes(section.value)) return []
      const resource = resourcesById.value.get(id)
      if (!resource && !bound.has(id)) return []
      const binding = platform.runtimeBinding(id)
      return [{ id, name: binding.name ?? (mcpOnly ? '未授权的 MCP 服务' : '未授权的连接器'),
        description: resource?.description, canUse: binding.canUse, reason: binding.reason, bound: bound.has(id) }]
    })
  }
  const extensionId = activeSection.value?.extensionId
  if (!extensionId) return []
  return [...assistantExtensionInstances.values()].filter(item => item.extensionId === extensionId).map(item => {
    const { canUse, reason } = platform.runtimeBinding(item.id)
    return { ...item, canUse, reason, bound: draft.value.resourceIds.includes(item.id) }
  })
})
const bindingRows = computed(() => assistant.value ? bindingOptions.value
  : savedReferences.value.filter(item => item.destinations.includes(section.value)))
const bindingPanelLabel = computed(() => {
  if (section.value === 'information' && bindingRows.value.length) return '其他已保存引用'
  if (section.value === 'knowledge') return '助理知识库'
  if (section.value === 'mcp' || section.value === 'connectors' || activeSection.value?.extensionId) {
    return `助理${activeSection.value?.label}配置`
  }
})
const bindingEmpty = computed(() => {
  if (viewedAssistant.value) {
    if (section.value === 'knowledge') return '尚未引用知识库。'
    if (section.value === 'mcp') return '尚未引用 MCP 服务。'
    return `尚未引用${activeSection.value?.label}。`
  }
  if (section.value === 'mcp') return '暂无已获授权的 MCP 服务。'
  if (section.value === 'connectors') return '暂无已获授权的连接器。'
  if (section.value !== 'knowledge') return '暂无可引用的实例。'
  return platform.canUseKnowledgeEngine() ? '暂无已获授权的知识库。' : '当前账号无法使用知识引擎。'
})
const unknownBindings = computed(() => draft.value.resourceIds.filter(id => !resourcesById.value.has(id)
  && !knownTypes.value[id] && !assistantExtensionInstances.has(id)))
const picker = ref<{ replacing?: string }>()
const pickerSelection = ref<string[]>([])
const pickerSearch = ref('')
const pickerScopes = [
  { value: 'all', label: '全部' }, { value: 'own', label: '我的' }, { value: 'shared', label: '共享' },
] as const
const pickerScope = ref<(typeof pickerScopes)[number]['value']>('all')
const pickerTitle = computed(() => picker.value?.replacing ? '替换技能' : '从资源库添加技能')
const pickerOptions = computed(() => {
  const boundIds = new Set(attachedIds.value)
  return platform.visibleResources.filter(resource => resource.type === '技能').map(resource => {
    const reason = resourceUnavailableReason(resource)
    const bound = boundIds.has(resource.id)
    const { owned, sources, grant } = platform.skillCatalogAccess(resource)
    const authorization = grant ? `${grant.authorizationLabel} ｜ ${formatEffectivePermissions(grant.permissions)}` : ''
    return { resource, reason, bound, owned, authorization, sources, selectable: !bound && resource.status === '可用' && !reason }
  })
})
const filteredPickerOptions = computed(() => {
  const query = pickerSearch.value.trim().toLocaleLowerCase()
  return pickerOptions.value.filter(option => (pickerScope.value === 'all' || (pickerScope.value === 'own') === option.owned)
    && [option.resource.name, option.resource.description, option.authorization, option.sources.join('、') || '已授权']
      .some(value => value.toLocaleLowerCase().includes(query)))
})
const selectedIds = computed(() => pickerSelection.value.filter(id =>
  pickerOptions.value.some(option => option.resource.id === id && option.selectable)))

watch([() => route.params.id, () => route.params.memberId, () => platform.currentUser.id, () => !!assistant.value, () => !!viewedAssistant.value, () => !!catalogSummary.value, inAdmin], () => {
  const item = assistant.value
  if (item) hadOwnership.value = true
  const requested = route.query.section === 'references' || route.query.section === '连接器与其他引用' ? 'connectors' : route.query.section
  section.value = visibleSections.value.find(item => item.id === requested || item.label === requested
    || (item.extensionId && item.extensionId === requested))?.id ?? 'information'
  promptPart.value = 'responsibility'
  picker.value = undefined
  loadDraft(item)
}, { immediate: true })
watch(visibleSections, items => {
  if (!items.some(item => item.id === section.value)) section.value = 'information'
})
watch(() => draft.value.name, () => { nameError.value = '' })
watch([draft, promptText], () => {
  const key = draftKey.value
  if (!key) return
  if (dirty.value) {
    storeDraft(key)
  } else if (draftStored.value && !configurationConflict.value) {
    saveConfigurationDraft(key)
    draftStored.value = false
    recoverableContents.value = assistantContents(draft.value, promptText.value)
  }
}, { deep: true })

function storeDraft(key: string) {
  draftStored.value = saveConfigurationDraft(key, {
    revision: savedRevision.value, fields: { ...draft.value, instructions: promptText.value },
  })
  if (draftStored.value) recoverableContents.value = assistantContents(draft.value, promptText.value)
}

function copyDraft(item?: Pick<Assistant, 'name' | 'description' | 'icon' | 'instructions' | 'resourceIds' | 'disabledSkillIds' | 'modelId' | 'deployment'> & Pick<AssistantDraft, 'assetBindings'>): AssistantDraft {
  return { name: item?.name ?? '', description: item?.description ?? '', icon: item?.icon, instructions: item?.instructions ?? '',
    resourceIds: platform.assistantResourceIds(item?.resourceIds ?? [], item?.modelId),
    disabledSkillIds: [...new Set(item?.disabledSkillIds ?? [])],
    assetBindings: item?.assetBindings || (item?.deployment?.slots?.length ? initialValues(item.deployment.slots, item.resourceIds) : undefined),
    allowedUserIds: [] }
}

function resourceType(id: string) {
  return platform.resolveConnectorId(id) ? '连接器' as const : platform.resources.find(resource => resource.id === id)?.type
}

function loadDraft(item?: Assistant, restore = true) {
  draft.value = copyDraft(item)
  savedDraft.value = JSON.stringify(draft.value)
  savedRevision.value = item ? platform.assistantConfigurationRevision(item) : ''
  const stored = restore && draftKey.value ? readConfigurationDraft<AssistantDraft>(draftKey.value) : undefined
  draftStored.value = !!stored
  if (stored) {
    draft.value = copyDraft(stored.fields)
    savedRevision.value = stored.revision
  }
  knownTypes.value = Object.fromEntries(attachedIds.value.flatMap(id => {
    const type = resourceType(id)
    return type ? [[id, type]] : []
  }))
  promptDraft.value = readAssistantPrompt(draft.value.instructions)
  initialPrompt.value = JSON.stringify(promptDraft.value)
  recoverableContents.value = assistantContents(draft.value, promptText.value)
  nameError.value = ''
}
async function reloadConfiguration() {
  if (!assistant.value) return
  try {
    await ElMessageBox.confirm('读取最新配置会清除当前草稿。', '重新读取配置', {
      type: 'warning', confirmButtonText: '清除草稿并读取', cancelButtonText: '保留草稿',
    })
  } catch { return }
  const currentSection = section.value
  if (draftKey.value) saveConfigurationDraft(draftKey.value)
  loadDraft(assistant.value, false)
  section.value = currentSection
}

const reviewingLatest = ref(false)
function keepDraftOnLatest() {
  if (!assistant.value) return
  savedDraft.value = JSON.stringify(copyDraft(assistant.value))
  savedRevision.value = platform.assistantConfigurationRevision(assistant.value)
  if (draftKey.value) storeDraft(draftKey.value)
  reviewingLatest.value = false
}
function replaceBinding(id: string, replacementId?: string) {
  const wasDisabled = draft.value.disabledSkillIds?.includes(id)
  draft.value.disabledSkillIds = draft.value.disabledSkillIds?.filter(current => current !== id) ?? []
  draft.value.resourceIds = draft.value.resourceIds.filter(current => current !== id)
  if (replacementId && !attachedIds.value.includes(replacementId)) {
    if (wasDisabled) draft.value.disabledSkillIds.push(replacementId)
    else draft.value.resourceIds.push(replacementId)
  }
}
function toggleSkill(id: string, active: boolean) {
  const skill = installedSkills.value.find(item => item.id === id)
  if (!skill || skill.active === active || (active && skill.reason)) return
  replaceBinding(id)
  if (active) draft.value.resourceIds.push(id)
  else draft.value.disabledSkillIds?.push(id)
}
function toggleTool(id: string, active: boolean) {
  if (!active) {
    replaceBinding(id)
    return
  }
  const resource = resourcesById.value.get(id)
  if (resource?.type === '工具' && resource.status === '可用' && !draft.value.resourceIds.includes(id)) {
    knownTypes.value[id] = '工具'
    draft.value.resourceIds.push(id)
  }
}
function toggleInstance(id: string, enabled: boolean) {
  if (!assistant.value) return
  if (!enabled) {
    replaceBinding(id)
    return
  }
  const option = bindingOptions.value.find(item => item.id === id)
  if (!option?.canUse || option.bound) return
  const type = resourceType(id)
  if (type) knownTypes.value[id] = type
  draft.value.resourceIds.push(id)
}
function openPicker(replacing?: string) {
  pickerSelection.value = []
  pickerSearch.value = ''
  pickerScope.value = 'all'
  picker.value = { replacing }
}
function selectPickerOption(id: string, checked: boolean) {
  if (!checked) pickerSelection.value = pickerSelection.value.filter(current => current !== id)
  else if (picker.value?.replacing) pickerSelection.value = [id]
  else if (!pickerSelection.value.includes(id)) pickerSelection.value.push(id)
}
function applyPickerSelection() {
  const current = picker.value
  const ids = selectedIds.value
  const [first, ...others] = ids
  if (!current || !first) return
  if (current.replacing) replaceBinding(current.replacing, first)
  else draft.value.resourceIds.push(first, ...others)
  for (const id of ids) knownTypes.value[id] = '技能'
  picker.value = undefined
}
function source(resource: Resource) {
  return platform.resourceAccess(resource.id, bindingMemberId.value).sources.join('、') || (resourceMember.value ? '未授权' : '已授权')
}
function save() {
  const id = String(route.params.id)
  if (!assistant.value) { ElMessage.error('助理归属或权限已变更，当前账号无法保存。'); return false }
  if (configurationConflict.value) { ElMessage.warning('助理配置已被其他操作更新，草稿仍保留，请重新读取最新配置后编辑。'); return false }
  if (!draft.value.name.trim()) { section.value = 'information'; nameError.value = '请输入助理名称'; return false }
  if (promptError.value) {
    section.value = 'instructions'
    ElMessage.warning(promptError.value)
    return false
  }
  const saved = platform.savePersonalAssistant({ ...draft.value, instructions: promptText.value }, id, savedRevision.value)
  if (!saved) { ElMessage.error('保存失败，请检查最新归属及新增资源的授权与可用状态。'); return false }
  const currentSection = section.value
  if (draftKey.value) saveConfigurationDraft(draftKey.value)
  loadDraft(saved, false)
  section.value = currentSection
  ElMessage.success('助理配置已保存')
  return true
}
</script>

<template>
  <section class="page-surface page-with-control-inset configuration-page" :aria-label="assistant ? '配置助理' : '查看助理配置'">
    <PageHeader class="assistant-config-header" :title="shownAssistant?.name ?? '配置助理'" :parent="parent">
      <template v-if="shownAssistant" #actions>
        <AdminAssistantConversation v-if="inAdmin && shownAssistant.scope === 'organization'" :assistant-id="shownAssistant.id" :name="shownAssistant.name" />
        <template v-if="assistant">
          <span class="save-status muted" :class="{ dirty }" aria-live="polite">{{ dirty ? draftStored ? '个人草稿' : '草稿仅保留在当前页面' : '已生效' }}</span>
          <el-button type="primary" native-type="submit" form="assistant-config-form" :disabled="!dirty || configurationConflict">
            保存并生效
          </el-button>
        </template>
        <template v-else>
          <span class="save-status muted">{{ catalogSummary ? '配置摘要' : '只读配置' }}</span>
          <RouterLink v-if="usable && (!inAdmin || shownAssistant.scope !== 'organization')"
            :to="{ path: '/work/chat', query: { assistant: shownAssistant.id } }" class="el-button el-button--primary">对话</RouterLink>
        </template>
      </template>
    </PageHeader>
    <div v-if="shownAssistant" class="page-body configuration-layout">
      <nav class="configuration-navigation" aria-label="助理配置导航">
        <ul class="configuration-section-list">
          <li v-for="item in visibleSections" :key="item.id"
            :class="{ 'configuration-section-break': item.id === 'tools' }">
            <button type="button" class="configuration-section-button" :aria-current="section === item.id ? 'true' : undefined"
              aria-controls="assistant-config-form" @click="section = item.id">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              <span class="configuration-section-label" :title="item.extensionId ? item.label : undefined">{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>
      <el-form id="assistant-config-form" class="configuration-content" label-position="top" @submit.prevent="assistant && save()">
        <div class="configuration-heading">
          <h2>{{ activeSection?.label }}</h2>
          <p v-if="sectionDescription">{{ sectionDescription }}</p>
        </div>
        <div v-if="deploymentBlockers.length" class="configuration-conflict" role="status">{{ deploymentBlockers.join('；') }}</div>
        <div v-if="configurationConflict" class="configuration-conflict" role="status">
          <p>助理配置已被其他操作更新，当前草稿仍保留。请重新读取后编辑，避免覆盖最新配置。</p>
          <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
          <el-button size="small" @click="reloadConfiguration">重新读取配置</el-button>
        </div>
        <AdminAssetBindings v-if="section === 'bindings' && assistant?.deployment?.slots && draft.assetBindings"
          v-model="draft.assetBindings" :slots="assistant.deployment.slots" />
        <div v-else-if="section === 'information'" class="profile-fields">
          <section class="panel configuration-panel">
            <h3>助理资料</h3>
            <div class="profile-identity">
              <el-form-item label="图标"><AssistantIconPicker :model-value="shownDraft.icon" profile :read-only="!assistant"
                @update:model-value="draft.icon = $event" /></el-form-item>
              <div class="profile-text">
                <el-form-item label="名称" :error="nameError" :required="!!assistant">
                  <el-input :model-value="shownDraft.name" :readonly="!assistant" aria-label="助理名称" maxlength="60"
                    placeholder="例如：项目周报助理" @update:model-value="draft.name = $event" />
                </el-form-item>
                <el-form-item label="描述">
                  <el-input :model-value="shownDraft.description" :readonly="!assistant" aria-label="描述" type="textarea" :rows="7"
                    :placeholder="assistant ? '说明这个助理能帮你完成什么工作' : '暂无描述'" @update:model-value="draft.description = $event" />
                </el-form-item>
                <el-form-item label="助理 ID"><AssistantIdField :id="shownAssistant.id" /></el-form-item>
                <div v-if="backToAdmin || resourceMember" class="profile-access">
                  <el-form-item label="归属">
                    {{ shownAssistant.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === shownAssistant?.userId)?.name ?? '—' }}
                  </el-form-item>
                  <el-form-item v-if="resourceMember && shownAssistant.creatorId" label="创建人">
                    {{ platform.users.find(user => user.id === shownAssistant?.creatorId)?.name ?? shownAssistant.creatorId }}
                  </el-form-item>
                  <el-form-item v-if="resourceMember" label="授权来源">
                    {{ shownAssistant.scope !== 'organization' && shownAssistant.userId === resourceMember.id ? '自有' : platform.capabilityGrantSources(shownAssistant.id, resourceMember.id).join('、') || '共享' }}
                  </el-form-item>
                  <el-form-item v-if="resourceMember" label="当前可用状态">{{ memberAssistantIssue || '可用' }}</el-form-item>
                </div>
              </div>
            </div>
          </section>
        </div>
        <section v-else-if="section === 'instructions'" class="panel configuration-panel instructions-layout">
          <FilterTabs v-model="promptPart" class="prompt-tabs" label="提示词分段" :options="assistantPromptParts" />
          <el-input v-for="part in assistantPromptParts" v-show="promptPart === part.value" :key="part.value"
            :model-value="shownPrompt[part.value]" :readonly="!assistant" :aria-label="part.label" :aria-invalid="!!promptError"
            type="textarea" :rows="16" :placeholder="assistant ? part.placeholder : '暂无内容'" @update:model-value="promptDraft[part.value] = $event" />
          <div class="prompt-footer">
            <p class="sharing-note">{{ assistant ? '三段合为一份系统提示词，保存后用于新会话。' : '三段合为一份系统提示词。' }}</p>
            <span class="binding-meta" :class="{ 'binding-warning': promptError }">{{ promptLength.toLocaleString() }} / {{ assistantPromptLimit.toLocaleString() }}</span>
          </div>
          <p v-if="promptError" class="binding-warning prompt-error" role="status">{{ promptError }}</p>
        </section>
        <AssistantSkillSettings v-else-if="section === 'skills'" :skills="installedSkills" :read-only="!assistant" :show-original="!!resourceMember" @add="openPicker()"
          @toggle="toggleSkill" @replace="openPicker" @remove="replaceBinding" />
        <AssistantToolSettings v-else-if="section === 'tools' && shownAssistant" :assistant="shownAssistant" :enabled-ids="shownDraft.resourceIds" :read-only="!assistant"
          :member-id="resourceMember?.id" :show-bound-tool-names="!!resourceMember || (backToAdmin && !!assistant)" @toggle="toggleTool" />
        <section v-if="bindingPanelLabel" class="panel configuration-panel" :aria-label="bindingPanelLabel"
          :class="{ 'additional-references': section === 'information' }">
          <h3 v-if="section === 'information'">{{ bindingPanelLabel }}</h3>
          <div v-for="item in bindingRows" :key="item.id" class="binding-row">
            <div class="binding-info">
              <strong>{{ item.name }}</strong>
              <span v-if="item.description" class="binding-meta">{{ item.description }}</span>
              <span v-if="item.reason" class="binding-warning binding-meta">{{ item.reason }}</span>
            </div>
            <el-checkbox v-if="assistant && 'bound' in item" :model-value="item.bound" :disabled="!item.bound && !item.canUse"
              :aria-label="`引用 ${item.name}`" @update:model-value="toggleInstance(item.id, Boolean($event))">引用</el-checkbox>
            <el-tag v-else-if="'status' in item" size="small" effect="plain" disable-transitions
              :type="item.canUse ? 'success' : 'warning'">{{ item.canUse ? '已引用' : item.status }}</el-tag>
          </div>
          <p v-if="!bindingRows.length" class="binding-empty">{{ bindingEmpty }}</p>
        </section>
        <div v-if="assistant && unknownBindings.length" class="unavailable-bindings">
          <p class="sharing-note">有 {{ unknownBindings.length }} 项已删除或无法识别的历史引用。</p>
          <el-button v-for="id in unknownBindings" :key="id" link @click="replaceBinding(id)">移除失效引用</el-button>
        </div>
      </el-form>
    </div>
    <div v-else class="page-body"><el-empty :description="hadOwnership ? '助理归属或权限已变更' : '该助理不存在或当前账号无权查看配置'" :image-size="84" /></div>
    <el-dialog v-if="assistant && configurationConflict" v-model="reviewingLatest" title="核对最新助理配置" width="min(660px, 94vw)" append-to-body>
      <p>{{ assistant.name }} · {{ assistant.description || '暂无描述' }}</p>
      <pre class="prompt-preview">{{ assistant.instructions }}</pre>
      <p class="muted">绑定资源：{{ assistant.resourceIds.join('、') || '无' }}</p>
      <template #footer>
        <el-button @click="reviewingLatest = false">返回草稿</el-button>
        <el-button type="primary" @click="keepDraftOnLatest">已核对，继续编辑草稿</el-button>
      </template>
    </el-dialog>
    <el-dialog :model-value="!!picker" :title="pickerTitle" width="min(540px, calc(100vw - 26px))"
      append-to-body align-center :close-on-click-modal="false" @update:model-value="(open: boolean) => { if (!open) picker = undefined }">
      <div v-if="picker" class="assistant-asset-picker">
        <FilterTabs v-model="pickerScope" label="技能资源范围" :options="pickerScopes" />
        <el-input v-model="pickerSearch" :prefix-icon="Search" aria-label="搜索资源" placeholder="搜索技能" clearable />
        <div v-if="filteredPickerOptions.length" class="asset-picker-options" :role="picker.replacing ? 'radiogroup' : 'group'" :aria-label="pickerTitle">
          <div v-for="option in filteredPickerOptions" :key="option.resource.id" class="asset-picker-option"
            :class="{ selected: selectedIds.includes(option.resource.id) }">
            <label class="asset-picker-choice">
              <input :type="picker.replacing ? 'radio' : 'checkbox'" name="assistant-picker-option"
                :aria-label="option.resource.name" :checked="selectedIds.includes(option.resource.id)" :disabled="!option.selectable"
                @change="selectPickerOption(option.resource.id, ($event.target as HTMLInputElement).checked)">
              <span class="asset-picker-icon"><Sparkles :size="16" aria-hidden="true" /></span>
              <span class="binding-info"><strong>{{ option.resource.name }}</strong>
                <span v-if="option.authorization" class="binding-meta">{{ option.authorization }}</span>
                <span v-if="option.bound" class="binding-meta">已添加</span>
                <span v-if="option.reason" class="binding-warning">{{ option.reason }}</span>
              </span>
            </label>
          </div>
        </div>
        <p v-else class="binding-empty">{{ pickerSearch.trim() ? '没有符合搜索条件的技能。' : '当前范围暂无已授权的技能。' }}</p>
      </div>
      <template #footer>
        <el-button @click="picker = undefined">取消</el-button>
        <el-button type="primary" :disabled="!selectedIds.length" @click="applyPickerSelection">
          {{ picker?.replacing ? '替换' : selectedIds.length ? `添加 ${selectedIds.length} 项` : '添加' }}
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.configuration-page {
  --admin-stroke: var(--line);
  --admin-card-radius: 10px;
  --admin-control-border: var(--line);
  --admin-control-radius: var(--radius-surface);
}
.configuration-section-break { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
.configuration-section-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.configuration-heading h2 { overflow-wrap: anywhere; }
.save-status { font-size: 12px; white-space: nowrap; }
.save-status.dirty { color: var(--el-color-warning-dark-2); }
.save-status.dirty::before { display: inline-block; width: 6px; height: 6px; margin-inline-end: 6px; border-radius: 50%; background: currentColor; content: ''; }
.profile-fields, .instructions-layout { display: grid; gap: 12px; }
.profile-fields :deep(.el-form-item) { margin-bottom: 0; }
.profile-fields :deep(.el-form-item__label) { color: var(--text-secondary); font-size: 13px; font-weight: 600; }
.profile-identity { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 20px; align-items: start; }
.profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: center; }
.profile-text { display: grid; gap: 12px; min-width: 0; }
.profile-access {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
  gap: 8px 16px; padding-top: 12px; border-top: 1px solid var(--line); overflow-wrap: anywhere;
}
.instructions-layout { padding-top: 0; }
.prompt-tabs { width: 100%; gap: 16px; padding: 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: transparent; }
.prompt-tabs :deep(.page-segment) { border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: transparent; color: var(--muted); }
.prompt-tabs :deep(.page-segment:has(input:checked)) { border-bottom-color: var(--accent); background: transparent; box-shadow: none; color: var(--accent); font-weight: 600; }
.prompt-tabs :deep(.page-segment > span) { display: flex; align-items: center; min-height: 43px; padding-inline: 6px; }
.instructions-layout :deep(.el-textarea__inner) { min-height: 350px; padding: 14px 16px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; line-height: 1.75; }
.prompt-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; }
.prompt-footer .sharing-note, .prompt-error { margin: 0; }
.prompt-error { font-size: 12px; }
.additional-references { margin-top: 12px; }
.binding-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; padding: 10px 0; }
.binding-row + .binding-row { border-top: 1px solid var(--line); }
.binding-info { display: grid; flex: 1 1 160px; gap: 3px; min-width: 0; line-height: 1.5; overflow-wrap: anywhere; }
.binding-meta, .binding-empty, .sharing-note { color: var(--muted); font-size: 12px; }
.binding-warning { color: var(--el-color-warning-dark-2); }
.assistant-asset-picker { display: grid; gap: 12px; }
.assistant-asset-picker :deep(.page-segments) { justify-self: start; max-width: 100%; }
.asset-picker-options { display: grid; gap: 6px; max-height: min(48vh, 340px); overflow: auto; }
.asset-picker-option { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
.asset-picker-option.selected { background: var(--soft); border-color: var(--accent); }
.asset-picker-choice { display: flex; align-items: center; flex: 1 1 150px; gap: 8px; min-width: 0; }
.asset-picker-choice input { margin: 0; accent-color: var(--accent); }
.asset-picker-icon { display: grid; place-items: center; flex: 0 0 30px; height: 30px; border-radius: 8px; background: var(--soft); color: var(--accent); }
.asset-picker-choice:has(input:disabled) strong { color: var(--muted); }
.asset-picker-choice .binding-warning { font-size: 12px; }
.binding-empty { margin: 0; padding: 10px 0; }
.sharing-note { margin: 6px 0 0; line-height: 1.5; }
.configuration-conflict { margin-bottom: 14px; padding: 12px; border-radius: 8px; background: var(--el-color-warning-light-9); line-height: 1.6; }
.configuration-conflict p { margin: 0 0 8px; }
.unavailable-bindings { margin-top: 8px; padding: 0 10px; border-radius: var(--radius-surface); background: var(--el-color-warning-light-9); }
@container (max-width: 640px) {
  .configuration-section-break { margin-top: 0; padding-top: 0; padding-inline-start: 4px; border-top: 0; border-inline-start: 1px solid var(--line); }
}
@container (max-width: 440px) {
  .profile-identity { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: flex-start; }
}
</style>

<style scoped src="../configurationLayout.css"></style>
