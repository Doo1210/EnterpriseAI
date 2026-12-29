<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { packageOrigin } from '@/assetImportDetail'
import { capabilityExtensionDirectories, mcpDirectoryExtension } from '@/assetAccess'
import { ElMessage, ElMessageBox } from 'element-plus'
import { IdCard, Link2, Plus, Search, Smile, type LucideIcon } from 'lucide-vue-next'
import AdminAssetBindings from '@/components/AdminAssetBindings.vue'
import { capabilitySlot, initialValues, slotValue, updateCapabilitySlots } from '@/assetSlots'
import type { SlotValues } from '@/businessAssetPackage'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import AssistantResourceCards, { type ReferenceCard, type ReferenceKind } from '@/components/AssistantResourceCards.vue'
import AssistantResourceRow from '@/components/AssistantResourceRow.vue'
import AssistantCapabilitySettings, { type CapabilityCard } from '@/components/AssistantCapabilitySettings.vue'
import { toolIdentifier, toolPresentation } from '@/toolPresentation'
import { extensionTools, toolSection } from '@/toolCatalog'
import { dshTools, isDshToolId } from '@/dshTools'
import { organizationExtensions } from '@/extensionCatalog'
import AssistantResourcePicker, { type AssistantOption } from '@/components/AssistantResourcePicker.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useConnectorAccountsStore } from '@/stores/connectorAccounts'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assistantPromptLength, assistantPromptLimit } from '@/assistantPrompt'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { organizationUseGrant } from '@/resourceCard'
import { assetDetailLocation, extensionMenuIcon, memberResourceBreadcrumbs, portalResourceMenu } from '@/resourceNavigation'
import { useMemberResourceCatalog } from '@/memberResourceCatalog'
import { usePlatformStore, type Assistant, type AssistantDraft, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { assistantContents } from '@/editProtection'
import { assistantDraftKey, readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'

// 项目编辑器直接提供草稿。它与门户共享配置控件和个人授权校验，保存和导航由项目处理。
type ProjectKind = 'skill' | 'flow' | 'tool'
const props = defineProps<{
  project?: {
    id: string
    draft: AssistantDraft
    section: string
    nameError: string
    objects: Record<ProjectKind, AssistantOption[]>
  }
}>()
const emit = defineEmits<{
  sectionChange: [section: string]
  nameBlur: []
  changeProject: [kind: ProjectKind, ids: string[], active: boolean]
  createProject: [kind: ProjectKind]
  openProject: [id: string]
}>()
const informationSection = { id: 'information', label: '基本信息', icon: IdCard } as const
const instructionsSection = { id: 'instructions', label: '人格', icon: Smile } as const
const bindingsSection = { id: 'bindings', label: '资源绑定', icon: Link2, description: '绑定组织已有资源。保存后更新当前助理，成员使用权需另行授权。' } as const
const baseSections = [informationSection, instructionsSection] as const
const resourceSections = {
  技能: { id: 'skills' }, MCP: { id: 'mcp' }, 知识: { id: 'knowledge' }, 工具: { id: 'tools' }, 连接器: { id: 'connectors' },
} as const
type Section = (typeof baseSections)[number]['id'] | (typeof resourceSections)[keyof typeof resourceSections]['id']
  | typeof bindingsSection.id | `extension:${string}`
interface ConfigurationSection {
  id: Section
  label: string
  icon: LucideIcon
  extensionId?: string
  projectOnly?: boolean
}
const platform = usePlatformStore()
const access = useAssetAccessStore()
const accounts = useConnectorAccountsStore()
const route = useRoute()
const router = useRouter()
const section = ref<Section>('information')
const admin = useOrganizationAdminStore()
const memberCatalog = useMemberResourceCatalog()
const memberDetail = computed(() => route.name === 'admin-member-assistant-detail')
const organizationConfiguration = computed(() => route.name === 'admin-assistant-configuration')
const inAdmin = computed(() => memberDetail.value || organizationConfiguration.value)
const backToAdmin = computed(() => organizationConfiguration.value && admin.canVisitAdmin('admin-assistants'))
const resourceMember = computed(() => memberDetail.value ? admin.resourceMemberFor(route.params.memberId) : undefined)
const bindingMemberId = computed(() => resourceMember.value?.id ?? platform.currentUser.id)
const parent = computed(() => {
  if (resourceMember.value) {
    const { section, refSearch, refSource, ...query } = route.query
    return memberResourceBreadcrumbs(resourceMember.value, 'assistant', query)
  }
  if (backToAdmin.value && admin.isAdmin) {
    const origin = packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'agents', route.params.id)
    if (origin) return origin
  }
  return backToAdmin.value
    ? { label: '助理', to: { name: 'admin-assistants', query: { q: route.query.q, page: route.query.page } } }
    : { label: '我的助理', to: { name: 'personal-assistants', query: { scope: route.query.scope, q: route.query.q } } }
})
const assistant = computed<Assistant | undefined>(() => {
  if (props.project) return { ...props.project.draft, id: props.project.id, userId: platform.currentUser.id, scope: 'personal' }
  if (memberDetail.value) return
  if (organizationConfiguration.value) return platform.organizationAssistants.find(item => item.id === route.params.id)
  if (route.query.view !== '1') return platform.myAssistants.find(item => item.id === route.params.id && platform.canEditResourceConfiguration(item.id))
})
const usable = computed(() => platform.visibleAssistants.find(item => item.id === route.params.id))
const viewedAssistant = computed(() => memberDetail.value ? admin.assistantForResourceMember(route.params.id, route.params.memberId)
  : !inAdmin.value && route.query.view === '1' ? usable.value : undefined)
const shownAssistant = computed(() => assistant.value ?? viewedAssistant.value)
const importedAssistant = computed(() => organizationConfiguration.value && assistant.value?.deployment ? assistant.value : undefined)
function canConfigureCapability(type: string) {
  if (type === '技能') return admin.canVisitAdmin('admin-skills')
  if (type === '工具') return admin.canVisitAdmin('admin-tools')
  if (type === 'MCP') return admin.canVisitAdmin('admin-mcp')
  if (type === '连接器') return admin.canVisitAdmin('admin-connectors')
  return true
}
const bindingSlots = computed(() => importedAssistant.value?.deployment?.slots?.filter(slot => canConfigureCapability(slot.type)) ?? [])
const deploymentBlockers = computed(() => importedAssistant.value ? platform.organizationResourceIssues(importedAssistant.value.id) : [])
const hadOwnership = ref(false)
const draft = ref<AssistantDraft>(props.project?.draft ?? copyDraft())
const shownDraft = computed(() => assistant.value ? draft.value : copyDraft(shownAssistant.value))
const visibleSections = computed<readonly ConfigurationSection[]>(() => {
  const organization = organizationConfiguration.value
  const extensions = organization ? platform.installedExtensions : platform.capabilityExtensions
  const resources = portalResourceMenu(extensions, id => {
    if (!organization) return access.canOpenExtension(id, bindingMemberId.value)
    if (platform.capabilitySuspended(id)) return false
    if (id === mcpDirectoryExtension.id) return admin.canVisitAdmin('admin-mcp')
    return id === 'knowledge' ? admin.canVisitAdmin('admin-knowledge') : admin.canVisitAdmin('admin-agent-directory', id)
  })
  const sections = resources.flatMap((item): ConfigurationSection[] => {
    if (item.type === '模型') return []
    if (memberDetail.value && item.type === '工具' && !admin.canInspectResource('工具')) return []
    if (organization && !canConfigureCapability(item.type)) return []
    return [item.type === '能力扩展'
      ? { id: `extension:${item.id}`, extensionId: item.id, label: item.label, icon: item.icon }
      : { ...resourceSections[item.type], label: item.label, icon: item.icon }]
  })
  // 受限账号依然可以配置当前项目的工作流，不授予任何目录访问权限。
  if (props.project && !sections.some(item => item.extensionId === 'workflow')) {
    const index = sections.findIndex(item => item.id === 'tools')
    sections.splice(index < 0 ? sections.length : index, 0, {
      id: 'extension:workflow', label: '工作流', extensionId: 'workflow', icon: extensionMenuIcon('workflow'), projectOnly: true,
    })
  }
  if (bindingSlots.value.length) sections.push(bindingsSection)
  return [...baseSections, ...sections]
})
const activeSection = computed(() => visibleSections.value.find(item => item.id === section.value))
const projectKind = computed<ProjectKind | undefined>(() => {
  if (!props.project) return
  if (section.value === 'skills') return 'skill'
  if (section.value === 'tools') return 'tool'
  if (section.value === 'extension:workflow') return 'flow'
})
const projectOptions = computed(() => projectKind.value ? props.project?.objects[projectKind.value] : undefined)
const libraryHint = computed(() => activeSection.value?.projectOnly
  ? '当前账号未获工作流扩展授权或尚未开启扩展，仍可添加本项目的工作流。' : '')
function removeProjectReference(id: string) {
  if (projectKind.value) emit('changeProject', projectKind.value, [id], false)
}
const sectionList = ref<HTMLElement>()
function revealActiveSection() {
  const list = sectionList.value
  if (list && list.scrollWidth > list.clientWidth) {
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
watch(section, revealActiveSection, { flush: 'post' })
watch(sectionList, (list, _, onCleanup) => {
  if (!list) return
  const observer = new ResizeObserver(revealActiveSection)
  observer.observe(list)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
const savedDraft = ref('')
const savedRevision = ref('')
const draftKey = computed(() => !props.project && assistant.value ? assistantDraftKey(platform.currentUser.id, assistant.value.id) : undefined)
const draftStored = ref(false)
const nameError = ref('')
const promptLength = computed(() => assistantPromptLength(shownDraft.value.instructions))
const promptError = computed(() => assistant.value && promptLength.value > assistantPromptLimit ? '人格不能超过 20,000 个字符。' : '')
// 关掉再打开同一项可能改变 ID 顺序，不应留下无变化的草稿。
function draftSignature(value: AssistantDraft) {
  return JSON.stringify({ ...value, resourceIds: [...value.resourceIds].sort() })
}
const dirty = computed(() => !!assistant.value && draftSignature(draft.value) !== savedDraft.value)
const recoverableContents = ref('')
const contentsAtRisk = computed(() => dirty.value && !draftStored.value
  && assistantContents(draft.value, draft.value.instructions) !== recoverableContents.value)
if (!props.project) useUnsavedChanges(contentsAtRisk, ['view'])

const configurationConflict = computed(() => !props.project && !!assistant.value && platform.assistantConfigurationRevision(assistant.value) !== savedRevision.value)
const resources = computed(() => organizationConfiguration.value ? platform.organizationAssistantResources : platform.assistantBindableResources)
const resourcesById = computed(() => new Map((resourceMember.value ? platform.resources : resources.value).map(item => [item.id, item])))
const knownTypes = ref<Record<string, Resource['type']>>({})
const attachedIds = computed(() => new Set(shownDraft.value.resourceIds))
function resourceSource(ownerId?: string) {
  if (!ownerId) return ''
  if (ownerId === 'org') return organizationConfiguration.value ? '企业组织' : organizationUseGrant.authorizationLabel
  if (ownerId === bindingMemberId.value) return '我的'
  const owner = platform.users.find(user => user.id === ownerId)
  return owner ? `${owner.name} 授权` : ''
}
function resourceOwner(resource: Resource) {
  return resource.scope === 'organization' ? 'org' : resource.ownerId
}

// MCP 服务按引用添加，不在连接器中重复展示。
const references = computed(() => {
  const memberId = bindingMemberId.value
  const sections = new Set(visibleSections.value.map(item => item.id))
  const connections = new Map(platform.portalConnectorsFor(memberId).map(item => [item.id, item]))
  return shownDraft.value.resourceIds.flatMap(id => {
    if (platform.capabilitySuspended(id)) return []
    const type = knownTypes.value[id] ?? resourceType(id)
    const instance = platform.extensionInstances.get(id)
    const connection = connections.get(id) ?? platform.personalMcpConnections.find(item => item.id === id)
    const resource = resourcesById.value.get(id)
    let target: Section | undefined
    if (type === '技能') target = 'skills'
    else if (type === '工具') target = 'tools'
    else if (type === '知识') target = 'knowledge'
    else if (instance) target = `extension:${instance.extensionId}`
    else if (type === 'MCP' || connection?.type === 'MCP') target = 'mcp'
    else if (type === '连接器') target = 'connectors'
    if (!target || !sections.has(target)) return []
    if (organizationConfiguration.value) {
      const reason = instance ? platform.organizationBindingIssue(id) : resourceUnavailableReason(resource)
      return [{ id, name: instance?.name ?? resource?.name ?? '失效的资源引用', description: instance?.description ?? resource?.description,
        source: '企业组织', target, bound: true, canUse: !reason, status: reason ? '不可用' : '可用', reason }]
    }
    const binding = platform.runtimeBinding(id, memberId, undefined, shownAssistant.value)
    const inspectDetails = resourceMember.value && target !== 'mcp'
    const label = target === 'mcp' ? ' MCP 服务' : type ?? binding.type ?? '资源'
    const name = (inspectDetails ? instance?.name ?? connection?.name ?? resource?.name : undefined)
      ?? binding.name ?? (binding.status === '已删除' ? '失效的资源引用' : `未授权的${label}`)
    const description = inspectDetails || binding.name ? instance?.description ?? resource?.description ?? connections.get(id)?.description : undefined
    const ownerId = instance ? 'org' : connection?.ownerId ?? (resource && resourceOwner(resource))
    const source = binding.name && binding.status !== '未授权' ? resourceSource(ownerId) : ''
    return [{ ...binding, name, description, source, target, bound: true }]
  })
})
function capabilityBindings(id: string) {
  const values = draft.value.assetBindings
  return values ? bindingSlots.value.filter(slot => capabilitySlot(slot) && slotValue(values, slot.id) === id) : []
}
// 共享助理展示运行侧已保存的设置，接收人的个人入口不决定原助理的开关。
const extensionCatalog = computed(() => {
  const owner = shownAssistant.value
  if (!owner) return []
  const entries = owner.scope === 'organization' ? organizationExtensions(platform)
    : access.extensionCatalogFor(owner.userId)
  return extensionTools(entries.filter(item => !item.disabled))
})
const defaultCapabilities = computed(() => {
  const owner = shownAssistant.value
  return new Set(owner ? platform.defaultCapabilityIds(owner) : [])
})
function capabilityEnabled(id: string, available: boolean) {
  const disabled = shownDraft.value.disabledCapabilityIds
  return attachedIds.value.has(id) || (available && disabled !== undefined && !disabled.includes(id))
}
function connectorOptions() {
  if (!organizationConfiguration.value) {
    return access.connectorDirectoryFor(bindingMemberId.value, false).filter(item => item.type !== 'MCP')
  }
  // 后台按组织目录顺序展示。仅用于资源绑定的示例，绑定过后仍能在当前助理单独控制。
  const ids = new Set(platform.connectorApplications.filter(item => item.type !== 'MCP').map(item => item.id))
  for (const id of [...attachedIds.value, ...shownDraft.value.disabledCapabilityIds ?? []]) ids.add(id)
  return [...ids].flatMap(id => {
    const item = resourcesById.value.get(id)
    return item?.type === '连接器' && item.connectorType !== 'MCP' ? [item] : []
  })
}
// 开关沿用目录顺序。原有引用失效后仍可查看原因并关闭。
function capabilityCards(target: 'tools' | 'connectors'): CapabilityCard[] {
  const bound = new Map(references.value.filter(item => item.target === target).map(item => [item.id, item]))
  const cards: CapabilityCard[] = []
  const catalog = target === 'tools'
    ? [...resourcesById.value.values()].filter(item => item.type === '工具')
    : connectorOptions()
  for (const item of catalog) {
    // 旧演示资源可能仍被历史配置引用，内置工具统一使用 dsh 清单。
    if (item.type === '工具' && item.builtInTool) continue
    if (platform.capabilitySuspended(item.id)) continue
    const current = bound.get(item.id)
    const available = target === 'tools' && assistant.value
      ? resourcesById.value.get(item.id)?.status === '可用' : defaultCapabilities.value.has(item.id)
    if (target === 'tools' && !current && !available) continue
    let reason = current?.reason
    if (target === 'connectors') {
      reason = item.unavailableReason || reason
      if (reason && assistant.value && !organizationConfiguration.value) {
        const pending = accounts.inspect(item.id)?.pending
        if (pending) reason = pending.operation === 'check' ? '正在检查连接，请稍候。' : '正在连接，请在授权页完成确认。'
      }
    }
    const presentation = item.type === '工具' ? { icon: toolPresentation(item).icon, identifier: toolIdentifier(item), group: toolSection(item) } : {}
    const bindings = current && capabilityBindings(item.id).map(slot => slot.name)
    cards.push({ id: item.id, name: item.name, description: item.description, bound: capabilityEnabled(item.id, available), reason, bindings, ...presentation })
    bound.delete(item.id)
  }
  for (const item of bound.values()) {
    const tool = platform.resources.find(resource => resource.id === item.id && resource.type === '工具')
    if (tool?.builtInTool) continue
    cards.push({ ...item, group: target === 'tools' ? tool ? toolSection(tool)
      : { key: 'missing', title: '失效引用', order: Infinity, source: 'missing' } : undefined })
  }
  if (target === 'tools') {
    const disabled = new Set(shownDraft.value.disabledExtensionToolIds)
    for (const tool of extensionCatalog.value) {
      cards.push({ id: tool.id, name: tool.name, description: tool.description, group: toolSection(tool),
        identifier: toolIdentifier(tool), icon: toolPresentation(tool).icon, bound: !disabled.has(tool.id) })
    }
    const disabledBuiltins = new Set(shownDraft.value.disabledBuiltinToolIds)
    for (const tool of dshTools) {
      cards.push({ id: tool.id, name: tool.name, description: tool.description, group: toolSection(tool),
        identifier: tool.toolIdentifier, condition: tool.condition, bound: !disabledBuiltins.has(tool.id) })
    }
  }
  return cards
}
const capabilityQuery = ref('')
const capabilities = computed(() => {
  if (section.value === 'tools' || section.value === 'connectors') return capabilityCards(section.value)
})
const noun = computed(() => section.value === 'knowledge' ? '知识库' : section.value === 'mcp' ? ' MCP 服务' : activeSection.value?.label ?? '')
const sectionDescription = computed(() => {
  if (section.value === 'instructions') return assistant.value ? '描述助理的角色、做事方式和回复风格。' : '查看已保存的人格。'
  if (section.value === 'information') return assistant.value ? '设置助理的展示资料。' : '查看助理的展示资料。'
  if (section.value === 'bindings') return bindingsSection.description
  if (capabilities.value) {
    const count = capabilities.value.filter(item => item.bound).length
    if (section.value === 'tools') {
      if (projectOptions.value) {
        const enabled = projectOptions.value.filter(item => item.bound).length
        return `本项目已开启 ${enabled}/${projectOptions.value.length} 项 · 资源库及内置工具已开启 ${count}/${capabilities.value.length} 项`
      }
      const hint = assistant.value ? '保存后从下一轮生效。工具开关仅影响本助理，不改变交互插件和资源权限。' : '沿用原助理已保存的设置。'
      return `已开启 ${count} 项，共 ${capabilities.value.length} 项。${hint}`
    }
    return `已开启 ${count} 项` + (assistant.value ? `，共 ${capabilities.value.length} 项` : '')
  }
  if (projectOptions.value) {
    const count = projectOptions.value.filter(item => item.bound).length
    return `已添加 ${count + bindingRows.value.length} 项 · 本项目 ${count} 项 · 资源库 ${bindingRows.value.length} 项`
  }
  return `已添加 ${bindingRows.value.length} 项` + (props.project ? ' · 仅引用当前账号可用的资源库内容' : '')
})
const bindingRows = computed(() => references.value.filter(item => item.target === section.value))
const referenceKind = computed<ReferenceKind | undefined>(() => {
  if (section.value === 'skills') return '技能'
  if (section.value === 'mcp') return 'MCP'
  if (section.value === 'knowledge') return '知识'
  if (capabilityExtensionDirectories.some(item => item.id === activeSection.value?.extensionId)) return '能力扩展'
})
const supportsPicker = computed(() => !!referenceKind.value || !!activeSection.value?.extensionId)
function mcpTools(id: string) {
  if (resourceMember.value) return memberCatalog.detailFor(resourceMember.value.id, 'MCP', id)?.mcpTools
  if (resourcesById.value.get(id)?.connectorType !== 'MCP') return
  return access.connectorTools(id, organizationConfiguration.value ? 'admin' : 'portal')
}
function referenceDetail(kind: ReferenceKind, id: string): RouteLocationRaw | undefined {
  if (props.project || kind === 'MCP') return
  const memberId = resourceMember.value?.id
  if (kind === '能力扩展') {
    const instance = platform.extensionInstances.get(id)
    if (!instance || instance.extensionId !== activeSection.value?.extensionId) return
    const { extensionId, entryId } = instance
    if (memberId) {
      if (!memberCatalog.detailFor(memberId, instance.type, entryId)) return
      return { name: 'admin-member-asset-detail', params: { memberId, kind: extensionId, id: entryId } }
    }
    if (organizationConfiguration.value) {
      return { name: 'admin-agent-directory', params: { directoryId: extensionId, id: entryId } }
    }
    return assetDetailLocation({ kind: extensionId, id: entryId }, {})
  }
  if (memberId) {
    if (kind === '技能') {
      if (!admin.skillForResourceMember(id, memberId)) return
      return { name: 'admin-member-skill-detail', params: { memberId, id } }
    }
    if (!memberCatalog.detailFor(memberId, kind, id)) return
    return { name: 'admin-member-asset-detail', params: { memberId, kind: 'knowledge', id } }
  }
  // 编辑和共享查看都沿用当前目录的权限，不凭已保存的引用开放详情。
  const resource = resourcesById.value.get(id)
  if (resource?.type !== kind) return
  if (organizationConfiguration.value) {
    return { name: kind === '技能' ? 'admin-skill-detail' : 'admin-knowledge', params: { id } }
  }
  return assetDetailLocation({ kind: 'resource', id, type: kind }, {})
}
const referenceCards = computed<ReferenceCard[]>(() => {
  const kind = referenceKind.value
  if (!kind) return []
  const projectCards = projectOptions.value?.filter(item => item.bound).map(item => ({ ...item, project: true })) ?? []
  const libraryCards = bindingRows.value.map(item => ({
    id: item.id, name: item.name, description: item.description,
    source: projectOptions.value ? ['资源库', item.source].filter(Boolean).join(' · ') : item.source,
    detail: referenceDetail(kind, item.id), status: item.canUse ? undefined : item.status, reason: item.reason,
    mcpTools: kind === 'MCP' ? mcpTools(item.id) : undefined,
    bindings: kind === '技能' || kind === 'MCP' ? capabilityBindings(item.id).map(slot => slot.name) : undefined,
  }))
  return [...projectCards, ...libraryCards]
})
const pickerOpen = ref(false)
const pickerOptions = computed<AssistantOption[]>(() => {
  if (!pickerOpen.value || !assistant.value || activeSection.value?.projectOnly) return []
  const extensionId = activeSection.value?.extensionId
  if (extensionId) return [...platform.extensionInstances.values()].filter(item => item.extensionId === extensionId &&
    (!props.project || platform.runtimeBinding(item.id).status !== '未授权')).map(item => ({
    ...item, source: resourceSource('org'), owned: false, bound: attachedIds.value.has(item.id),
    reason: organizationConfiguration.value ? platform.organizationBindingIssue(item.id) : platform.runtimeBinding(item.id).reason,
  }))
  const kind = referenceKind.value
  return resources.value.flatMap(item => {
    const matches = kind === 'MCP' ? item.connectorType === 'MCP' : item.type === kind
    if (!matches || platform.capabilitySuspended(item.id)) return []
    const ownerId = resourceOwner(item)
    return [{ id: item.id, name: item.name, description: item.description, owned: ownerId === bindingMemberId.value, source: resourceSource(ownerId),
      bound: attachedIds.value.has(item.id), reason: resourceUnavailableReason(item)
        || (props.project && kind === '技能' ? platform.runtimeBinding(item.id).reason : '') }]
  })
})

function selectSection(id: Section) {
  if (section.value === id) return
  if (props.project) {
    section.value = id
    emit('sectionChange', id)
    return
  }
  void router.replace({ query: { ...route.query, section: id, refSearch: undefined, refSource: undefined } })
}
function selectRequestedSection() {
  const key = props.project?.section ?? route.query.section
  const requested = key === '系统提示词' ? 'instructions'
    : key === '工具' ? 'tools'
    : key === 'references' || key === '连接器与其他引用' || key === '连接器' ? 'connectors' : key
  section.value = visibleSections.value.find(item => item.id === requested || item.label === requested
    || (item.extensionId && item.extensionId === requested))?.id ?? 'information'
}
watch(() => props.project?.section ?? route.query.section, selectRequestedSection)
watch([() => route.params.id, () => route.params.memberId, () => platform.currentUser.id, () => assistant.value?.id, () => route.name, () => route.query.view], () => {
  const item = assistant.value
  if (item) hadOwnership.value = true
  selectRequestedSection()
  pickerOpen.value = false
  if (!props.project) loadDraft(item)
}, { immediate: true })
watch(section, () => { pickerOpen.value = false })
watch([section, bindingMemberId, () => shownAssistant.value?.id, () => route.name], () => {
  capabilityQuery.value = ''
})
watch(visibleSections, items => {
  if (!items.some(item => item.id === section.value)) section.value = 'information'
})
watch(() => draft.value.name, () => { nameError.value = '' })
watch(draft, () => {
  const key = draftKey.value
  if (!key) return
  if (dirty.value) {
    storeDraft(key)
  } else if (draftStored.value && !configurationConflict.value) {
    saveConfigurationDraft(key)
    draftStored.value = false
    recoverableContents.value = assistantContents(draft.value, draft.value.instructions)
  }
}, { deep: true })

function storeDraft(key: string) {
  draftStored.value = saveConfigurationDraft(key, {
    revision: savedRevision.value, fields: draft.value,
  })
  if (draftStored.value) recoverableContents.value = assistantContents(draft.value, draft.value.instructions)
}

function copyDraft(item?: Pick<Assistant, 'name' | 'description' | 'icon' | 'instructions' | 'resourceIds' | 'disabledSkillIds' | 'disabledCapabilityIds' | 'disabledBuiltinToolIds' | 'disabledExtensionToolIds' | 'modelId' | 'deployment'> & Pick<AssistantDraft, 'assetBindings'>): AssistantDraft {
  return { name: item?.name ?? '', description: item?.description ?? '', icon: item?.icon, instructions: item?.instructions ?? '',
    resourceIds: platform.assistantResourceIds(item?.resourceIds ?? [], item?.modelId),
    disabledSkillIds: [...new Set(item?.disabledSkillIds ?? [])],
    disabledCapabilityIds: item?.disabledCapabilityIds && [...new Set(item.disabledCapabilityIds)].sort(),
    disabledBuiltinToolIds: [...new Set(item?.disabledBuiltinToolIds ?? [])].sort(),
    disabledExtensionToolIds: [...new Set(item?.disabledExtensionToolIds ?? [])].sort(),
    assetBindings: item?.assetBindings || (item?.deployment?.slots?.length ? initialValues(item.deployment.slots, item.resourceIds) : undefined),
    allowedUserIds: [] }
}

function resourceType(id: string) {
  return platform.resolveConnectorId(id) ? '连接器' as const : platform.resources.find(resource => resource.id === id)?.type
}

function loadDraft(item?: Assistant, restore = true) {
  draft.value = copyDraft(item)
  savedDraft.value = draftSignature(draft.value)
  savedRevision.value = item ? platform.assistantConfigurationRevision(item) : ''
  const stored = restore && draftKey.value ? readConfigurationDraft<AssistantDraft>(draftKey.value) : undefined
  draftStored.value = !!stored
  if (stored) {
    draft.value = copyDraft(stored.fields)
    savedRevision.value = stored.revision
  }
  knownTypes.value = Object.fromEntries([...attachedIds.value].flatMap(id => {
    const type = resourceType(id)
    return type ? [[id, type]] : []
  }))
  recoverableContents.value = assistantContents(draft.value, draft.value.instructions)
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
  savedDraft.value = draftSignature(copyDraft(assistant.value))
  savedRevision.value = platform.assistantConfigurationRevision(assistant.value)
  if (draftKey.value) storeDraft(draftKey.value)
  reviewingLatest.value = false
}
function removeBinding(id: string) {
  const values = draft.value.assetBindings
  if (values) for (const slot of capabilityBindings(id)) values[slot.id] = ''
  draft.value.disabledSkillIds = draft.value.disabledSkillIds?.filter(current => current !== id) ?? []
  draft.value.resourceIds = draft.value.resourceIds.filter(current => current !== id)
}
function updateBindings(values: SlotValues) {
  if (!draft.value.assetBindings) return
  const previous = draft.value.resourceIds
  const next = updateCapabilitySlots(bindingSlots.value, previous, draft.value.assetBindings, values)
  if (draft.value.disabledCapabilityIds) {
    const disabled = new Set(draft.value.disabledCapabilityIds)
    for (const id of previous) {
      const resource = resourcesById.value.get(id)
      if (!next.includes(id) && (defaultCapabilities.value.has(id)
        || (resource?.type === '连接器' && resource.connectorType !== 'MCP'))) disabled.add(id)
    }
    for (const id of next) disabled.delete(id)
    draft.value.disabledCapabilityIds = [...disabled].sort()
  }
  draft.value.resourceIds = next
  draft.value.assetBindings = values
}
function toggleCapability(id: string, active: boolean) {
  if (!assistant.value || (section.value !== 'tools' && section.value !== 'connectors')) return
  if (section.value === 'tools') {
    const field = isDshToolId(id) ? 'disabledBuiltinToolIds'
      : extensionCatalog.value.some(tool => tool.id === id) ? 'disabledExtensionToolIds' : undefined
    if (field) {
      const disabled = new Set(draft.value[field])
      if (active) disabled.delete(id)
      else disabled.add(id)
      draft.value[field] = [...disabled].sort()
      return
    }
  }
  if (draft.value.disabledCapabilityIds) {
    const disabled = new Set(draft.value.disabledCapabilityIds)
    if (active && resourcesById.value.get(id)?.status !== '可用') return
    if (active) disabled.delete(id)
    else if (resourcesById.value.has(id)) disabled.add(id)
    draft.value.disabledCapabilityIds = [...disabled].sort()
    // 关闭再打开已绑定项时恢复原引用，普通开关只修改关闭清单。
    if (active && !assistant.value.resourceIds.some(value => platform.canonicalBindingId(value) === id)
      && (section.value !== 'connectors' || defaultCapabilities.value.has(id))) return
  }
  if (!active) return removeBinding(id)
  const resource = resourcesById.value.get(id)
  if (resource?.status !== '可用' || attachedIds.value.has(id)) return
  if (resource.connectorType === 'MCP' || (resource.type !== '工具' && resource.type !== '连接器')) return
  if (section.value !== resourceSections[resource.type].id) return
  knownTypes.value[id] = resource.type
  draft.value.resourceIds.push(id)
}
function applyPickerSelection(ids: string[], projectIds: string[]) {
  if (!assistant.value || !pickerOpen.value || !(ids.length || projectIds.length)) return
  const available = new Set(pickerOptions.value.filter(item => !item.bound && !item.reason).map(item => item.id))
  if (ids.some(id => !available.has(id))) return
  if (projectIds.length) {
    const availableObjects = new Set(projectOptions.value?.filter(item => !item.bound).map(item => item.id))
    if (!projectKind.value || projectIds.some(id => !availableObjects.has(id))) return
    emit('changeProject', projectKind.value, projectIds, true)
  }
  if (ids.length && section.value === 'skills') {
    draft.value.disabledSkillIds = draft.value.disabledSkillIds?.filter(id => !ids.includes(id))
  }
  draft.value.resourceIds.push(...ids)
  for (const id of ids) {
    const type = resourceType(id)
    if (type) knownTypes.value[id] = type
  }
  pickerOpen.value = false
}
function save() {
  if (props.project) return false
  const id = String(route.params.id)
  if (!assistant.value) { ElMessage.error('助理归属或权限已变更，当前账号无法保存。'); return false }
  if (configurationConflict.value) { ElMessage.warning('助理配置已被其他操作更新，草稿仍保留，请重新读取最新配置后编辑。'); return false }
  if (!draft.value.name.trim()) { selectSection('information'); nameError.value = '请输入助理名称'; return false }
  if (promptError.value) {
    selectSection('instructions')
    ElMessage.warning(promptError.value)
    return false
  }
  const saved = organizationConfiguration.value
    ? platform.saveOrganizationAssistant({ ...draft.value, capabilitySlotsSynced: true }, id, savedRevision.value)
    : platform.savePersonalAssistant(draft.value, id, savedRevision.value)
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
  <section class="page-surface page-with-control-inset configuration-page" :class="{ 'catalog-page': capabilities || referenceKind, 'configuration-project': project }"
    :aria-label="assistant ? '配置助理' : '查看助理配置'">
    <PageHeader v-if="!project" class="assistant-config-header" :title="shownAssistant?.name ?? '配置助理'" :parent="parent">
      <template v-if="shownAssistant" #actions>
        <template v-if="assistant">
          <span class="save-status muted" :class="{ dirty }" aria-live="polite">{{ dirty ? draftStored ? '未保存' : '草稿仅保留在当前页面' : '已生效' }}</span>
          <el-button type="primary" native-type="submit" form="assistant-config-form" :disabled="!dirty || configurationConflict">
            保存并生效
          </el-button>
        </template>
        <template v-else>
          <span class="save-status muted">只读配置</span>
          <RouterLink v-if="!inAdmin && usable"
            :to="{ path: '/work/chat', query: { assistant: shownAssistant.id } }" class="el-button el-button--primary">对话</RouterLink>
        </template>
      </template>
    </PageHeader>
    <div v-if="shownAssistant" class="page-body configuration-layout">
      <nav class="configuration-navigation" aria-label="助理配置导航">
        <ul ref="sectionList" class="configuration-section-list">
          <li v-for="item in visibleSections" :key="item.id"
            :class="{ 'configuration-section-break': item.id === 'skills' || item.id === 'tools' }">
            <button type="button" class="configuration-section-button" :aria-current="section === item.id ? 'true' : undefined"
              aria-controls="assistant-config-form" @click="selectSection(item.id)">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              <span class="configuration-section-label" :title="item.extensionId ? item.label : undefined">{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>
      <el-form id="assistant-config-form" class="configuration-content" label-position="top" @submit.prevent="assistant && save()">
        <div class="configuration-heading">
          <div class="heading-actions">
            <h2>{{ activeSection?.label }}</h2>
            <el-input v-if="capabilities?.length" v-model="capabilityQuery" class="capability-search"
              clearable :prefix-icon="Search" :aria-label="'搜索' + activeSection?.label"
              :placeholder="section === 'tools' ? '名称、标识或用途' : '名称或用途'" @keydown.enter.prevent />
            <div v-if="assistant && (supportsPicker || projectKind)" class="heading-buttons">
              <el-button v-if="projectKind" @click="emit('createProject', projectKind)">
                <Plus :size="15" />新建{{ projectKind === 'tool' ? '工具' : noun }}
              </el-button>
              <el-button v-if="supportsPicker" :type="projectKind ? 'primary' : 'default'" aria-haspopup="dialog" @click="pickerOpen = true">
                <Plus v-if="!projectKind" :size="15" />添加{{ noun }}
              </el-button>
            </div>
          </div>
          <p v-if="sectionDescription">{{ sectionDescription }}</p>
          <p v-if="libraryHint">{{ libraryHint }}</p>
        </div>
        <div v-if="deploymentBlockers.length" class="configuration-conflict" role="status">{{ deploymentBlockers.join('；') }}</div>
        <div v-if="configurationConflict" class="configuration-conflict" role="status">
          <p>助理配置已被其他操作更新，当前草稿仍保留。请重新读取后编辑，避免覆盖最新配置。</p>
          <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
          <el-button size="small" @click="reloadConfiguration">重新读取配置</el-button>
        </div>
        <AdminAssetBindings v-if="section === 'bindings' && bindingSlots.length && draft.assetBindings"
          :model-value="draft.assetBindings" :slots="bindingSlots" @update:model-value="updateBindings" />
        <div v-else-if="section === 'information'" class="profile-fields">
          <section class="panel configuration-panel">
            <div class="profile-identity">
              <el-form-item label="图标"><AssistantIconPicker :model-value="shownDraft.icon" profile :read-only="!assistant"
                @update:model-value="draft.icon = $event" /></el-form-item>
              <div class="profile-text">
                <el-form-item label="名称" :error="project?.nameError ?? nameError" :required="!!assistant">
                  <el-input :model-value="shownDraft.name" :readonly="!assistant" aria-label="助理名称" :maxlength="project ? 32 : 60"
                    placeholder="例如：项目周报助理" @update:model-value="draft.name = $event" @blur="emit('nameBlur')" />
                </el-form-item>
                <el-form-item label="描述">
                  <el-input :model-value="shownDraft.description" :readonly="!assistant" aria-label="描述" type="textarea" :rows="7"
                    :placeholder="assistant ? '说明这个助理能帮你完成什么工作' : '暂无描述'" @update:model-value="draft.description = $event" />
                </el-form-item>
                <el-form-item label="助理 ID"><AssistantIdField :id="shownAssistant.id" /></el-form-item>
              </div>
            </div>
          </section>
        </div>
        <section v-else-if="section === 'instructions'" class="panel configuration-panel instructions-layout">
          <el-input :model-value="shownDraft.instructions" :readonly="!assistant" aria-label="人格" :aria-invalid="!!promptError"
            type="textarea" :rows="project ? 11 : 16" :maxlength="project ? assistantPromptLimit : undefined"
            :placeholder="assistant ? '你希望这位助理如何与你协作？' : '暂无内容'"
            @update:model-value="draft.instructions = $event" />
          <div class="prompt-footer">
            <p class="sharing-note">{{ project ? '修改只保留在当前项目中。' : assistant ? '保存后用于新会话。' : '已保存的人格' }}</p>
            <span class="binding-meta" :class="{ 'binding-warning': promptError }">{{ promptLength.toLocaleString() }} / {{ assistantPromptLimit.toLocaleString() }}</span>
          </div>
          <p v-if="promptError" class="binding-warning prompt-error" role="status">{{ promptError }}</p>
          <slot v-if="project" name="promptActions" />
        </section>
        <AssistantResourceCards v-else-if="referenceKind" :key="section" :kind="referenceKind" :label="noun"
          :icon="activeSection?.extensionId ? activeSection.icon : undefined"
          :items="referenceCards" :read-only="!assistant" :local-filters="!!project" @remove="removeBinding"
          @remove-project="removeProjectReference" @open-project="emit('openProject', $event)" />
        <AssistantCapabilitySettings v-else-if="capabilities && activeSection" :key="section" :items="capabilities"
          :query="capabilityQuery" :read-only="!assistant" :organization="organizationConfiguration"
          :icon="activeSection.icon" :label="activeSection.label" :project-tools="projectOptions"
          @toggle="toggleCapability" @open-project="emit('openProject', $event)"
          @toggle-project="(id, active) => emit('changeProject', 'tool', [id], active)" />
        <section v-else-if="activeSection?.extensionId" class="panel configuration-panel binding-panel" :aria-label="'助理' + noun">
          <AssistantResourceRow v-for="item in bindingRows" :key="item.id" :name="item.name"
            :source="item.source" :description="item.description" :reason="item.reason">
            <el-button v-if="assistant" link type="danger" @click="removeBinding(item.id)">移除</el-button>
            <el-tag v-else size="small" effect="plain" disable-transitions :type="item.canUse ? 'success' : 'warning'">
              {{ item.canUse ? '已引用' : item.status }}
            </el-tag>
          </AssistantResourceRow>
          <p v-if="!bindingRows.length" class="binding-empty">尚未添加{{ noun }}。</p>
        </section>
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
    <AssistantResourcePicker v-if="assistant && pickerOpen && activeSection && supportsPicker" :noun="noun" :icon="activeSection.icon"
      :options="pickerOptions" :project-options="projectOptions" :library-hint="libraryHint" :organization="organizationConfiguration"
      @close="pickerOpen = false" @apply="applyPickerSelection" />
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
.heading-actions { display: flex; align-items: center; justify-content: space-between; gap: 6px 12px; flex-wrap: wrap; }
.heading-buttons { display:flex; flex-wrap:wrap; gap:6px; }
.heading-buttons :deep(.el-button + .el-button) { margin-inline-start:0; }
.configuration-project .heading-buttons :deep(.el-button) { padding-inline:10px; font-size:13px; }
.configuration-project .capability-search { flex:1 1 128px; max-width:232px; }
.heading-actions :deep(.el-button svg) { margin-inline-end: 5px; }
.capability-search { width: min(232px, 100%); }
.catalog-page { height: 100%; }
.catalog-page .configuration-layout { min-height: 0; grid-template-rows: minmax(0, 1fr); }
.catalog-page .configuration-content { display: flex; flex-direction: column; align-self: stretch; min-height: 0; }
.catalog-page .configuration-navigation { min-height: 0; overflow: auto; }
.catalog-page .configuration-heading, .catalog-page .configuration-conflict { flex: none; }
.binding-panel { padding-block: 6px; }
.instructions-layout :deep(.el-textarea__inner) { min-height: 350px; padding: 14px 16px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; line-height: 1.75; }
.prompt-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; }
.prompt-footer .sharing-note, .prompt-error { margin: 0; }
.prompt-error { font-size: 12px; }
.binding-meta, .binding-empty, .sharing-note { color: var(--muted); font-size: 12px; }
.binding-warning { color: var(--el-color-warning-dark-2); }
.binding-empty { margin: 0; padding: 10px 0; }
.sharing-note { margin: 6px 0 0; line-height: 1.5; }
.configuration-conflict { margin-bottom: 14px; padding: 12px; border-radius: 8px; background: var(--el-color-warning-light-9); line-height: 1.6; }
.configuration-conflict p { margin: 0 0 8px; }
@container (max-width: 640px) {
  .catalog-page .configuration-layout { grid-template-rows: auto minmax(0, 1fr); }
  .capability-search { flex: 0 1 200px; }
  .configuration-section-break { margin-top: 0; padding-top: 0; padding-inline-start: 4px; border-top: 0; border-inline-start: 1px solid var(--line); }
}
@container (max-width: 440px) {
  .profile-identity { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: flex-start; }
}
</style>

<style scoped src="../configurationLayout.css"></style>
