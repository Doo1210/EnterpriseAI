import { cadReply, currentCad, readCad, type CadDrawing } from '@/sessionCad'
import { cadExtensionId } from './sessionExtensionSample'
import { enabledDshToolIds, isDshToolId } from '@/dshTools'
import { filterSidebarExtensions, readSidebarLayout } from '@/components/conversationSidebarLayout'
import { clearMemberDrafts, demoStorage } from '@/demoStorage'
import { changeGroupGrants, groupGrant, type GroupAction, type GroupDecision } from '@/groupGrants'
import { isContentResource } from '@/resourceAvailability'
import { modelConfigForDisplay } from '@/modelAccess'
import {
  grantPolicyField, grantSummaryLabels, managedGrantLevels, managedPermissionLabels, managedPermissionLevel, memberGrantPermissions, memberGrantPolicy, validResourceEndpoint,
  type ManagedResourcePermission, type ResourceGrant,
} from '@/resourceGovernance'
import {
  defaultModelCapabilities, isConversationModel, isPortalModel, modelCategoryOf, modelConnectionIssue, modelIdentifierIssue,
  validModelCapabilities, validModelCategory, validModelProtocol, validModelProvider,
  type ModelCapability, type ModelCategory, type ModelProtocol, type ModelProvider,
} from '@/modelConfiguration'
import { contextMarker, type AssistantRuntimeConfiguration, type ResourceAssignmentOptions, type RuntimeBinding, type SkillContextSnapshot } from '@/assistantRuntime'
import { capabilityNodes, dependencyIssues, pluginIssues, type DependencyMember } from '@/adminDependencies'
import { personalConnectorEnabled, personalConnectorIssue } from '@/connectorAccount'
import { connectionTargetIssue, hasMcpGrant, mcpCheckState, mcpImportCredential, mcpImportIssue,
  retainsMcpToken, savedMcpConfig, simulateMcpConnectionTest, storedMcpTest, uniqueMcpName, type McpEditDraft, type McpImportDraft } from '@/mcpConnection'
import { bindingOptions, editBindings, isLiveAssistantResource } from '@/assetSlots'
import { supportsBusinessApiOperation, type SlotValues, type BusinessApiOperation, type BusinessAssetImport } from '@/businessAssetPackage'
import { capabilityExtensionCatalog, connectorCatalog, connectorSummary, defaultWorkbenchIds, demoWorkbenchIds, isAssetDiscoverable, mcpDirectoryExtension, resourceApplicationsEnabled, type AssetAccessRequest } from '@/assetAccess'
import { assistantExtensionInstances, hasKnowledgeContent, knowledgeDirectoryItems, knowledgeDocumentsFor, type KnowledgeDocument } from '@/assetDetailContent'
import type { ImportedSkill, SkillFile } from '@/skillPackage'
import { useAdminUsageStore } from './adminUsage'
import { addAssistantCatalogSamples } from './assistantCatalogSample'
import { addResourceCatalogSamples } from './resourceCatalogSample'
import { mcpServiceDescription } from './mcpCatalogSample'
import { addPluginPackageSamples } from './pluginPackageSamples'
import type { PluginDirectory } from '@/pluginDirectory'
import { addPluginUpgradeSamples } from './pluginUpgradeSample'
import { addConversationHistorySamples } from './conversationHistorySample'
import { assetDiscoverySampleVersion, makeAssetDiscoverySamples, makePendingAssetRequests, previousSampleModelNames } from './assetDiscoverySample'
import { computed, reactive, shallowRef, toRefs, watch, watchEffect } from 'vue'
import { defineStore } from 'pinia'
import {
  ET_DESIGN_ASSISTANT_ID, ET_DESIGN_WORKBENCH_ID,
  generalAssistantSample, makeSampleEtDesignAssistant, makeSampleSharedAssistants, makeSampleState, makeSampleTenderAssistant,
} from './sample'
import { AO_WORKBENCH_ID, AO_WORKBENCH_NAME, CODING_WORKBENCH_ID, COST_WORKBENCH_ID, EID_WORKBENCH_ID, TRADE_WORKBENCH_ID, linBusinessWorkbenchIds } from './workbenchScenarios'
import { TENDER_WORKBENCH_ID } from './tenderSample'
import { DESIGN_STUDIO_WORKBENCH_ID } from './designStudio'
import { PROJECT_WORKBENCH_ID } from './projectWorkbench'
import { draftOfficeDocument } from '@/officeDocument'
import { orderConversationsByActivity } from '@/conversationOrder'
import { attachmentIssue, type ConversationAttachment } from '@/conversationAttachments'
import { conversationPermissions, defaultConversationPermission, type ConversationPermission } from '@/conversationPermission'
import { conversationDirectoryDisplay, validWorkspaceEntryName, workspaceFolderTree, type DirectoryFile, type ResolvedWorkspaceDirectory, type WorkspaceDirectory, type WorkspaceDirectoryDisplay } from '@/workspaceDirectory'
import { isWorkspaceTextFile, isWorkspaceTextFileName, planWorkspaceTextFiles, workspaceFileSizeLimit, workspaceTotalSizeLimit, type WorkspaceTextWrite } from '@/workspaceTextFiles'
import { managementRoleFor, migrateOrganizationRoles, permissionsForRole, permissionsForSystemRole, type ManagementPermission, type OrganizationRole, type RoleAssignment } from './organizationRoles'
import { organizationDepartmentSampleVersion, upgradeSampleOrganizationDepartments } from './organizationDepartmentSample'
import { addOrganizationUserSamples } from './organizationUserSample'
import { addResourcePermissionSamples } from './resourcePermissionSample'
import { etWorkspaceId, useSharedWorkspacesStore } from './sharedWorkspaces'
import { usePersonalAutomationsStore } from './personalAutomations'
import { useConversationUi } from './conversationUi'
import { useEtDrawingReviewStore } from './etDrawingReview'
import {
  activeCapabilityVersion, activeConfiguration, capabilityConnectionId, capabilityVersions, migratePluginPackageContents,
  type AdminPlugin, type AdminChange, type AdminConnection, type ImportedCapabilityExtension, type OrganizationCapabilityFields, type OrganizationDepartment,
  type OrganizationGroup, type organizationRoleLabels,
} from './organizationAdminData'

export interface User {
  defaultModelId?: string
  removedModelIds?: string[]
  removedSkillIds?: string[]
  removedKnowledgeIds?: string[]
  removedMcpIds?: string[]
  extensionEntrySettings?: Partial<Record<string, boolean>>
  workbenchEntrySettings?: Partial<Record<string, boolean>>
  id: string
  loginName?: string
  name: string
  email?: string
  mobile?: string
  roleAssignedAt?: string
  role: keyof typeof organizationRoleLabels
  department: string
  departmentId?: string
  title: string
  initials: string
  status?: 'active' | 'disabled'
}

export interface Assistant extends OrganizationCapabilityFields {
  suspended?: boolean
  editorIds?: string[]
  dismissedMemberIds?: string[]
  grantActors?: Record<string, string>
  disabledSkillIds?: string[]
  // 工具和非 MCP 连接器只记录单独关闭项。MCP 服务与技能一样保存在 resourceIds。
  disabledCapabilityIds?: string[]
  disabledBuiltinToolIds?: string[]
  disabledExtensionToolIds?: string[]
  icon?: string
  modelSelection?: 'default' | 'specified'
  modelId?: string
  id: string
  creatorId?: string
  userId: string
  scope?: 'personal' | 'organization'
  allowedUserIds?: string[]
  name: string
  description: string
  instructions: string
  resourceIds: string[]
}

function assistantCreatorId(assistant: Assistant) {
  return assistant.creatorId ?? (assistant.userId !== 'org' ? assistant.userId : undefined)
}

export interface AssistantDraft {
  assetBindings?: SlotValues
  capabilitySlotsSynced?: boolean
  icon?: string
  disabledSkillIds?: string[]
  disabledCapabilityIds?: string[]
  disabledBuiltinToolIds?: string[]
  disabledExtensionToolIds?: string[]
  name: string
  description: string
  instructions: string
  resourceIds: string[]
  allowedUserIds: string[]
}

export interface Message {
  execution?: { state: 'pending' | 'complete' | 'blocked'; reason?: string; warnings?: string[]; resourceIds?: string[]; contextMarker?: string; skillMarkers?: Record<string, string>; permission?: ConversationPermission; plan?: boolean }
  id: string
  role: 'user' | 'assistant'
  text: string
  createdAt: string
  references?: string[]
  attachments?: ConversationAttachment[]
  taskId?: string
  taskProposal?: EmployeeTaskDraft
  artifactName?: string
  artifactContent?: string
  plan?: boolean
  automationTaskId?: string
  automationRequest?: string
  interaction?: 'approval' | 'question'
  runningChildren?: number
  model?: ComposerModel
  estimatedTokens?: number
}

type AutomationReply = Pick<Message, 'text' | 'automationTaskId' | 'automationRequest'>

export interface EtDrawingContext {
  drawingName: string
  reviewVersion?: 'V1' | 'V2'
  scope: '当前框选范围' | '整张图纸预览'
  entityCount: number
  layerCount: number
  layers: string
  types: string
  dimensions: string
}

export interface Conversation {
  id: string
  userId: string
  title: string
  readonly assistantId: string
  readonly directory?: WorkspaceDirectory
  readonly etDrawing?: EtDrawingContext
  assistantLabel?: string
  directoryLabel?: WorkspaceDirectoryDisplay
  modelId?: string
  permission?: ConversationPermission
  assistantConfiguration?: AssistantRuntimeConfiguration
  archived?: boolean
  pinned?: boolean
  unread?: 'done' | 'failed' | 'manual'
  messages: Message[]
  createdAt: string
  updatedAt: string
}

interface OrganizationAssistantDebugSession {
  assistantId: string
  userId: string
  configuration: AssistantRuntimeConfiguration
  directory: Omit<ResolvedWorkspaceDirectory, 'files'> & { files: (DirectoryFile & ConversationAttachment)[] }
  messages: Message[]
}

export interface WorkspaceFolder {
  id: string
  userId: string
  name: string
  updatedAt: string
  parentId?: string
}

export interface WorkspaceFile {
  id: string
  userId: string
  name: string
  type: 'document' | 'sheet' | 'pdf' | 'text' | 'image'
  size: number
  content: string
  updatedAt: string
  source: 'upload' | 'assistant' | 'sample' | 'coding' | 'transfer'
  folderId?: string
  dataUrl?: string
}

export type WorkspaceEntryKind = 'file' | 'folder'

interface ArtifactSaveOptions {
  name: string
  content: string
  folderId?: string
}

export type ResourceAssignmentSource = 'admin' | 'admin-mcp' | 'portal'

export interface Resource extends OrganizationCapabilityFields {
  editorIds?: string[]
  modelCategory?: ModelCategory
  modelIdentifier?: string
  modelProtocol?: ModelProtocol
  modelProvider?: ModelProvider
  modelCapabilities?: ModelCapability[]
  modelChecked?: boolean
  connectorType?: Exclude<AdminConnection['type'], '模型'>
  knowledgeDocuments?: KnowledgeDocument[]
  id: string
  name: string
  skillInstructions?: string
  skillSlug?: string
  skillImportedFromZip?: boolean
  skillFiles?: SkillFile[]
  skillMetadata?: Record<string, unknown>
  builtInTool?: boolean
  toolIdentifier?: string
  toolCategory?: import('@/toolPresentation').ToolCategory
  businessApiOperation?: BusinessApiOperation
  unavailableReason?: string
  personalEndpoint?: string
  personalCredentialRef?: string
  statusBeforeSuspension?: '可用' | '未连接' | '停用'
  type: '模型' | '技能' | '工具' | 'MCP' | '知识' | '可调用服务' | '连接器'
  description: string
  scope: 'personal' | 'organization' | 'shared'
  ownerId: string
  allowedUserIds: string[]
  status: '可用' | '未连接' | '停用'
}

export type ComposerModel = Pick<Resource, 'id' | 'name'>

export interface Employee extends OrganizationCapabilityFields {
  id: string
  name: string
  role: string
  description: string
  instructions: string
  ownerId: string
  configuratorIds?: string[]
  status: 'draft' | 'published' | 'paused'
  allowedUserIds: string[]
  resourceIds: string[]
  color: string
  trainingNotes: string[]
}

export interface EmployeeThread {
  id: string
  userId: string
  employeeId: string
  messages: Message[]
  updatedAt: string
}

export interface Task {
  id: string
  userId: string
  employeeId: string
  threadId: string
  title: string
  request?: string
  deliverable?: string
  createdAt?: string
  status: '进行中' | '待补充' | '已完成'
  progress: number
  detail: string
  result?: string
  updatedAt: string
}

export interface EmployeeTaskDraft {
  title: string
  request: string
  deliverable?: string
}

export interface WorkbenchRecord {
  id: string
  title: string
  category: string
  status: '待处理' | '处理中' | '已完成'
  updatedAt: string
  detail: string
}

export interface Workbench extends OrganizationCapabilityFields {
  id: string
  name: string
  description: string
  status: 'active' | 'disabled'
  allowedUserIds: string[]
  pairedAssistantId?: string | null
  records: WorkbenchRecord[]
  icon: string
  color: string
}

type PersonalMcpConnection = AdminConnection & { type: 'MCP'; ownerId: string }

export interface PlatformState {
  currentUserId: string
  users: User[]
  assistantSharingVersion: number
  assistantCatalogSampleVersion: number
  resourceCatalogSampleVersion: number
  conversationHistorySampleVersion: number
  assistants: Assistant[]
  retiredAssistants?: Assistant[]
  conversations: Conversation[]
  files: WorkspaceFile[]
  workspaceFolders: WorkspaceFolder[]
  resources: Resource[]
  employees: Employee[]
  threads: EmployeeThread[]
  tasks: Task[]
  workbenches: Workbench[]
  retiredWorkbenchRecords?: Record<string, WorkbenchRecord[]>
  assetAccessRequests: AssetAccessRequest[]
  businessAssetImports: BusinessAssetImport[]
  assetDiscoverySampleVersion: number
  pluginPackageSampleVersion: number
  organizationPlugins: AdminPlugin[]
  pluginDirectory: PluginDirectory
  organizationConnections: AdminConnection[]
  personalMcpConnections: PersonalMcpConnection[]
  organizationExtensions: ImportedCapabilityExtension[]
  disabledPresetExtensionIds?: string[]
  clearedExtensionData?: string[]
  directoryResourceStates?: Record<string, '停用' | '已删除'>
  organizationChanges: AdminChange[]
  organizationDepartments: OrganizationDepartment[]
  organizationDepartmentSampleVersion: number
  organizationUserSampleVersion: number
  resourcePermissionSampleVersion: number
  organizationRoles: OrganizationRole[]
  organizationRoleAssignments: RoleAssignment[]
  organizationDirectGrants: Record<string, string[]>
  organizationExtensionGrants: Partial<Record<string, ResourceGrant[]>>
  organizationGroups: OrganizationGroup[]
}

const storageKey = 'ai-worker-platform-prototype-v2'
// The page-local JSON snapshot cannot encode File objects. Only retain originals for live messages.
const snapshotFiles = new Map<string, (File | undefined)[]>()
const retiredWorkbenchIds = new Set(['workbench-service', 'workbench-procurement', 'workbench-quality'])
export const nowIso = () => new Date().toISOString()
export const generalAssistantName = '通用助理'
const generalAssistantDescription = '协助起草邮件、整理会议纪要与办公资料，并把零散想法汇总成清晰的文稿、提纲或后续行动清单。'
const personalGeneralAssistantPrefix = 'assistant-general-'
const personalGeneralAssistantId = (memberId: string) => personalGeneralAssistantPrefix + memberId
const assistantGrantKey = (grant: Pick<ResourceGrant, 'subject' | 'id'>) => `${grant.subject}:${grant.id}`
export const makeId = (prefix = 'item') => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`

function persistState(state: PlatformState) {
  try {
    demoStorage.set(storageKey, JSON.stringify(state))
    snapshotFiles.clear()
    for (const conversation of state.conversations) {
      for (const message of conversation.messages) {
        if (message.attachments?.length) snapshotFiles.set(message.id, message.attachments.map(item => item.sourceFile))
      }
    }
    return true
  } catch {
    return false
  }
}

function migrateEtDesignPair(state: PlatformState, workbench: Workbench | undefined) {
  if (!workbench || state.retiredAssistants?.some(item => item.id === ET_DESIGN_ASSISTANT_ID)) return false
  // Null is a saved choice to leave the workbench unpaired.
  const pair = workbench.pairedAssistantId
  if (pair !== undefined && pair !== ET_DESIGN_ASSISTANT_ID) return false

  const assistant = state.assistants.find(item => item.id === ET_DESIGN_ASSISTANT_ID)
  const alreadyPaired = state.workbenches.some(item => item !== workbench && item.pairedAssistantId === ET_DESIGN_ASSISTANT_ID)
  if (alreadyPaired || (assistant && assistant.scope !== 'organization')) return false
  if (pair === ET_DESIGN_ASSISTANT_ID && assistant) return false

  if (!assistant) state.assistants.push({ ...makeSampleEtDesignAssistant(), allowedUserIds: [] })
  workbench.pairedAssistantId = ET_DESIGN_ASSISTANT_ID
  return true
}

function migrateAssistantAvailability(state: PlatformState) {
  let changed = false
  const retired = new Map(state.retiredAssistants?.map(item => [item.id, item]))
  const importedIds = new Set(state.businessAssetImports.flatMap(receipt => receipt.agents.map(agent => agent.id)))
  // The legacy migration stripped "enabled" when it retired a disabled assistant.
  // Restore only those imported records with an import event and no explicit deletion.
  for (const id of importedIds) {
    const item = retired.get(id)
    if (!item || Object.hasOwn(item, 'enabled') || item.deployment?.kind !== 'asset'
      || state.assistants.some(agent => agent.id === id)) continue
    const changes = state.organizationChanges.filter(change => change.targetId === id)
    if (!changes.some(change => change.action === '从资产包导入并绑定助理') || changes.some(change => change.action === '删除助理')) continue
    state.assistants.push(item)
    retired.delete(id)
    changed = true
  }
  state.assistants = state.assistants.filter((item: Assistant & { enabled?: boolean }) => {
    if (!Object.hasOwn(item, 'enabled')) return true
    changed = true
    const wasDisabled = item.enabled === false && !importedIds.has(item.id) && item.deployment?.kind !== 'asset'
    delete item.enabled
    if (wasDisabled) retired.set(item.id, item)
    return !wasDisabled
  })
  if (changed) {
    state.retiredAssistants = [...retired.values()]
    for (const conversation of state.conversations) {
      const assistant = retired.get(conversation.assistantId)
      if (assistant && !conversation.assistantLabel) conversation.assistantLabel = assistant.name
    }
  }
  return changed
}

function migrateWorkbenchConfiguration(item: Workbench) {
  const snapshot = item.versionSnapshots?.[activeCapabilityVersion(item) ?? '']
  const changed = ['activeVersion', 'availableVersions', 'versionSnapshots', 'releases'].some(key => key in item)
  if (snapshot) {
    item.name = snapshot.name
    item.description = snapshot.description
    item.dependencyIds = [...snapshot.resourceIds]
  }
  delete item.activeVersion
  delete item.availableVersions
  delete item.versionSnapshots
  delete item.releases
  if (item.id === AO_WORKBENCH_ID && item.name === 'AO 工艺文件编制智能助手') {
    item.name = AO_WORKBENCH_NAME
    return true
  }
  return changed
}

function migrateDepartmentMembership(state: PlatformState) {
  let changed = false
  for (const user of state.users) {
    let department = state.organizationDepartments.find(item => item.id === user.departmentId)
      ?? state.organizationDepartments.find(item => item.name === user.department)
    if (!department && user.department) {
      department = { id: makeId('department'), name: user.department }
      state.organizationDepartments.push(department)
    }
    if (!department || (user.departmentId === department.id && user.department === department.name)) continue
    user.departmentId = department.id
    user.department = department.name
    changed = true
  }
  for (const department of state.organizationDepartments) {
    if (department.leaderId && !state.users.some(user =>
      user.id === department.leaderId && user.departmentId === department.id && user.status !== 'disabled')) {
      delete department.leaderId
      changed = true
    }
  }
  return changed
}

function migrateSampleConversationTimes(conversations: Conversation[], examples: Conversation[]) {
  // The original sample messages all used the same timestamp.
  const oldSampleTime = '2026-11-11T09:30:00+08:00'
  let changed = false
  for (const example of examples) {
    const saved = conversations.find(chat => chat.id === example.id && chat.userId === example.userId)
    if (!saved) continue
    for (const message of example.messages) {
      if (message.createdAt === oldSampleTime) continue
      const old = saved.messages.find(item => item.id === message.id && item.createdAt === oldSampleTime)
      if (!old) continue
      old.createdAt = message.createdAt
      changed = true
    }
  }
  return changed
}

function migrateSampleModelNames(state: PlatformState, sampleResources: readonly Resource[]) {
  const modelNames = new Map(sampleResources.filter(item => item.type === '模型').map(item => [item.id, item.name]))

  function rename(id: string, entry: { name: string }) {
    const name = modelNames.get(id)
    if (name && previousSampleModelNames.get(id)?.includes(entry.name)) entry.name = name
  }

  for (const model of state.resources.filter(item => item.type === '模型' && previousSampleModelNames.has(item.id))) {
    rename(model.id, model)
    for (const snapshot of Object.values(model.versionSnapshots ?? {})) rename(model.id, snapshot)
  }
  for (const { asset } of state.assetAccessRequests) {
    if (asset.kind === 'resource' && asset.type === '模型') rename(asset.id, asset)
  }
}

const previousAssetDescriptions = new Map([
  ['收录装配工序说明、常用检验要求及工艺指令示例。', '收录装配工序说明、常用检验要求及工艺指令范本。'],
  ['收录常见故障、处理流程和交付沟通示例。', '收录常见故障、处理流程和交付沟通范本。'],
  ['收录项目交付复盘、延期处理和整改跟进的演示案例。', '收录项目交付复盘、延期处理和整改跟进案例。'],
  ['整理演示情景、步骤和预期结果。', '整理迭代验收的场景、步骤和预期结果。'],
  ['收录常见采购条款和合同示例。', '收录常见采购条款和合同范本。'],
  ['收录回访提纲、典型问答和处理示例。', '收录回访提纲、典型问答和处理案例。'],
  ['整理样品检验记录、复核意见和整改示例。', '整理样品检验记录、复核意见和整改案例。'],
  ['收藏常用的工作要求、文档和参考示例。', '收藏常用的工作要求、文档和参考资料。'],
  ['组织分配的多模态模型演示配置。', '组织分配的多模态模型，用于理解文本和图片。'],
  ['周可欣共享的邮件措辞和服务沟通示例。', '周可欣共享的邮件措辞和服务沟通范本。'],
  ['模拟装柜与装车，复核余货并生成外贸装箱单。', '规划装柜与装车，复核余货并生成外贸装箱单。'],
])

const assistantSampleDescriptions = new Map<string, readonly [string, string]>([
  ['assistant-report', ['整理工作材料，撰写周报和汇报初稿。', '根据工作记录和会议材料起草周报、阶段汇报及项目简报，归纳主要进展、待解决问题和下一步计划。']],
  ['assistant-review', ['按交付规范检查资料与评审要点。', '按交付规范核对文件版本、材料完整性及评审要点，归纳待修改内容，并整理成逐项可复查的检查清单。']],
  ['assistant-customer-writing', ['起草客户回复和服务跟进说明。', '结合来信和服务工单起草客户回复，简明说明处理进度、预计时间和下一步行动，并列出需要补充的信息。']],
  ['assistant-shared-handover', ['整理交付材料并生成交接清单。', '准备项目交付材料、验收记录和接手说明，核对各项文件的版本与责任人，整理待补充事项及交接清单。']],
  ['assistant-org-documents', ['整理工作资料，提炼结论和后续事项。', '汇总会议纪要、项目材料和往来文档，提炼主要结论、待确认问题、责任人及下一步行动，便于协作跟进。']],
  ['sample-assistant-project-delivery', ['梳理交付材料、验收清单和待补事项。', '根据项目交付模板核对验收材料、文件版本和提交批次，标记缺件及责任人，并整理待补事项和验收清单。']],
])

function migratePresetAssetCopy(state: PlatformState) {
  let changed = false
  for (const assistant of state.assistants) {
    const copy: readonly [string, string] | undefined = assistantSampleDescriptions.get(assistant.id) ?? (assistant.id === personalGeneralAssistantId(assistant.userId)
      ? ['处理日常办公，协助整理资料和起草文稿。', generalAssistantDescription] : undefined)
    if (!copy) continue
    for (const configuration of [assistant, ...Object.values(assistant.versionSnapshots ?? {})]) {
      if (configuration.description !== copy[0]) continue
      configuration.description = copy[1]
      changed = true
    }
  }
  for (const asset of [...state.resources, ...state.workbenches]) {
    if (!asset.id.startsWith('demo-') && asset.id !== 'knowledge-writing' && asset.id !== TRADE_WORKBENCH_ID) continue
    for (const copy of [asset, ...Object.values(asset.versionSnapshots ?? {})]) {
      const description = previousAssetDescriptions.get(copy.description)
      if (description) { copy.description = description; changed = true }
      if (asset.id === 'demo-expanded-iteration-demo' && copy.name === '迭代演示脚本') {
        copy.name = '迭代验收脚本'
        changed = true
      }
    }
  }
  for (const { asset } of state.assetAccessRequests) {
    if (asset.id === 'demo-expanded-iteration-demo' && asset.name === '迭代演示脚本') {
      asset.name = '迭代验收脚本'
      changed = true
    }
  }
  return changed
}

function hasWorkbenchGrantChange(state: PlatformState, workbenchId: string, memberId: string) {
  return state.organizationChanges.some(change => change.action === '分配使用权' && (
    (change.targetId === workbenchId && change.relatedIds?.includes(memberId))
    || (change.targetId === memberId && change.relatedIds?.includes(workbenchId))
  ))
}

function retireLinWorkbenchSampleGrants(state: PlatformState) {
  const memberId = 'lin'
  const retiredIds = new Set<string>()
  for (const workbench of state.workbenches) {
    if (!demoWorkbenchIds.has(workbench.id) || workbench.grants !== undefined) continue
    // Older editors changed direct grants through either the workbench or the member ledger.
    if (hasWorkbenchGrantChange(state, workbench.id, memberId)) continue
    workbench.allowedUserIds = workbench.allowedUserIds.filter(id => id !== memberId)
    retiredIds.add(workbench.id)
  }
  const ledger = state.organizationDirectGrants[memberId]
  if (Array.isArray(ledger)) state.organizationDirectGrants[memberId] = ledger.filter(id => !retiredIds.has(id))
}

const replacedLinWorkbenchIds = new Set([
  'demo-mine-workbench-project-review', 'demo-mine-workbench-service-handover', 'demo-mine-workbench-document-archive',
])

function updateLinWorkbenchSamples(state: PlatformState) {
  const memberId = 'lin'
  if (!state.users.some(user => user.id === memberId && user.status !== 'disabled')) return
  const savedGrants = state.organizationDirectGrants[memberId]
  const ledger = Array.isArray(savedGrants) ? new Set(savedGrants) : undefined
  for (const workbench of state.workbenches) {
    const add = linBusinessWorkbenchIds.has(workbench.id)
    if (!add && !replacedLinWorkbenchIds.has(workbench.id)) continue
    if (workbench.grants !== undefined || hasWorkbenchGrantChange(state, workbench.id, memberId)) continue
    if (add) {
      if (!workbench.allowedUserIds.includes(memberId)) workbench.allowedUserIds.push(memberId)
      ledger?.add(workbench.id)
    } else {
      workbench.allowedUserIds = workbench.allowedUserIds.filter(id => id !== memberId)
      ledger?.delete(workbench.id)
    }
  }
  if (ledger) state.organizationDirectGrants[memberId] = [...ledger]
}

function migrateAssetDiscoverySamples(state: PlatformState, sampleResources: readonly Resource[], previousVersion?: number) {
  const installedVersion = typeof previousVersion === 'number' ? previousVersion : 0
  if (installedVersion >= assetDiscoverySampleVersion) return false
  const { resources, workbenches, connections, personalMcpConnections, approvals } = makeAssetDiscoverySamples(installedVersion)
  const activeMembers = new Set(state.users.filter(user => user.status !== 'disabled').map(user => user.id))
  const newResources = resources.filter(example => (example.scope === 'organization' || activeMembers.has(example.ownerId))
    && !state.resources.some(item => item.id === example.id))
  const newWorkbenches = workbenches.filter(example => !state.workbenches.some(item => item.id === example.id))
  for (const asset of [...newResources, ...newWorkbenches]) {
    asset.allowedUserIds = asset.allowedUserIds.filter(id => activeMembers.has(id))
    if ('scope' in asset && asset.scope !== 'organization') continue
    for (const memberId of asset.allowedUserIds) {
      const grants = state.organizationDirectGrants[memberId]
      if (Array.isArray(grants) && !grants.includes(asset.id)) grants.push(asset.id)
    }
  }
  state.resources.push(...newResources)
  state.workbenches.push(...newWorkbenches)
  for (const example of personalMcpConnections) {
    if (!activeMembers.has(example.ownerId) || state.personalMcpConnections.some(item => item.id === example.id)) continue
    const taken = state.personalMcpConnections.filter(item => item.ownerId === example.ownerId).map(item => item.name)
    state.personalMcpConnections.push({ ...example, name: uniqueMcpName(example.name, taken) })
  }
  for (const connection of connections) {
    if (state.organizationConnections.some(item => item.id === connection.id)) continue
    if (connection.grants) connection.grants = connection.grants.filter(grant => grant.subject !== 'member' || activeMembers.has(grant.id))
    state.organizationConnections.push(connection)
  }
  const newRequests = [
    ...approvals,
    ...makePendingAssetRequests(state.resources, state.workbenches, state.organizationConnections),
  ].filter(example => activeMembers.has(example.memberId)
    && (!example.reviewerId || state.users.some(user => user.id === example.reviewerId))
    && !state.assetAccessRequests.some(request => request.id === example.id || (request.memberId === example.memberId
      && request.asset.kind === example.asset.kind && request.asset.id === example.asset.id)))
  state.assetAccessRequests.push(...newRequests)
  state.assetAccessRequests.sort((left, right) => Date.parse(right.submittedAt) - Date.parse(left.submittedAt))
  if (installedVersion < 5) migrateSampleModelNames(state, sampleResources)
  if (installedVersion < 9) retireLinWorkbenchSampleGrants(state)
  if (installedVersion < 10) updateLinWorkbenchSamples(state)
  state.assetDiscoverySampleVersion = assetDiscoverySampleVersion
  return true
}

function backfillSampleModelIdentifiers(state: PlatformState, sampleResources: readonly Resource[]) {
  const identifiers = new Map(sampleResources.filter(item => item.type === '模型').map(item => [item.id, item.modelIdentifier]))
  let changed = false
  for (const resource of state.resources) {
    if (resource.type !== '模型' || resource.modelIdentifier?.trim()) continue
    const identifier = identifiers.get(resource.id)
    if (identifier) {
      resource.modelIdentifier = identifier
      changed = true
    }
  }
  return changed
}

function migratePersonalAssistantSharing(assistants: Assistant[]) {
  let changed = false
  for (const assistant of assistants) {
    if (assistant.scope === 'organization') continue
    const previousEditors = (assistant.editorIds ?? []).filter(id => id !== assistant.userId)
    const hasHigherPermissions = assistant.grants?.some(grant => {
      const policy = memberGrantPolicy(grant)
      return grant.permission === 'copy' || policy?.permissions.some(level => level !== 'use')
        || policy?.members?.some(member => member.permissions.some(level => level !== 'use'))
    })
    if (!previousEditors.length && !hasHigherPermissions) continue

    const useOnly = (levels: ManagedResourcePermission[]): ManagedResourcePermission[] => levels.length ? ['use'] : []
    if (assistant.grants) {
      const grants = assistant.grants.map((grant): ResourceGrant => {
        const policy = memberGrantPolicy(grant)
        const updated: ResourceGrant = { ...grant, permission: 'use' }
        if (policy) {
          updated[grantPolicyField(grant)] = {
            permissions: useOnly(policy.permissions),
            members: policy.members?.map(member => ({ id: member.id, permissions: useOnly(member.permissions) })),
          }
        }
        return updated
      })
      for (const id of previousEditors) {
        if (!grants.some(grant => grant.subject === 'member' && grant.id === id)) grants.push({ subject: 'member', id, permission: 'use' })
      }
      assistant.grants = grants
    }
    if (previousEditors.length) assistant.allowedUserIds = [...new Set([...(assistant.allowedUserIds ?? []), ...previousEditors])]
    delete assistant.editorIds
    changed = true
  }
  return changed
}

function loadState(): PlatformState {
  try {
    const saved = demoStorage.get(storageKey)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<PlatformState>
      const seed = makeSampleState()
      if (Array.isArray(parsed.users) && parsed.users.length) {
        const state = { ...seed, ...parsed }
        state.assetAccessRequests = Array.isArray(parsed.assetAccessRequests) ? parsed.assetAccessRequests : seed.assetAccessRequests
        state.resources = Array.isArray(parsed.resources) ? parsed.resources : seed.resources
        for (const resource of seed.resources.filter(item => item.defaultAccess !== undefined)) {
          if (!state.resources.some(item => item.id === resource.id)) state.resources.push(resource)
        }
        state.organizationConnections = Array.isArray(parsed.organizationConnections) ? parsed.organizationConnections : seed.organizationConnections
        state.personalMcpConnections = Array.isArray(parsed.personalMcpConnections) ? parsed.personalMcpConnections : []
        // 旧版停用的个人服务须重新检测，不能因升级直接恢复调用。
        for (const service of state.personalMcpConnections) {
          if (service.status === '已停用') service.status = service.lastError ? '异常' : '待检测'
        }
        state.organizationExtensions = Array.isArray(parsed.organizationExtensions) ? parsed.organizationExtensions : []
        state.businessAssetImports = Array.isArray(parsed.businessAssetImports) ? parsed.businessAssetImports : []
        state.conversations = Array.isArray(parsed.conversations) ? parsed.conversations : seed.conversations
        let recoveredInterruptedTurns = false
        for (const conversation of state.conversations) {
          for (const message of conversation.messages) {
            const originals = snapshotFiles.get(message.id)
            message.attachments?.forEach((item, index) => { item.sourceFile = originals?.[index] })
            if (message.execution?.state !== 'pending') continue
            message.execution = { state: 'blocked', reason: '页面刷新中断了本轮执行，请重新发送。' }
            message.estimatedTokens = undefined
            recoveredInterruptedTurns = true
          }
        }
        const migratedConversationTimes = migrateSampleConversationTimes(state.conversations, seed.conversations)
        state.organizationDepartments = Array.isArray(parsed.organizationDepartments) ? parsed.organizationDepartments : seed.organizationDepartments
        const upgradedDepartmentSample = (parsed.organizationDepartmentSampleVersion ?? 0) < organizationDepartmentSampleVersion
        state.organizationRoles = Array.isArray(parsed.organizationRoles) ? parsed.organizationRoles : seed.organizationRoles
        state.organizationRoleAssignments = Array.isArray(parsed.organizationRoleAssignments) ? parsed.organizationRoleAssignments : []
        state.organizationDirectGrants = parsed.organizationDirectGrants && typeof parsed.organizationDirectGrants === 'object' ? parsed.organizationDirectGrants : {}
        state.organizationExtensionGrants = Object.fromEntries([...capabilityExtensionCatalog, ...state.organizationExtensions, ...assistantExtensionInstances.values()].flatMap(({ id }) => {
          const grants = parsed.organizationExtensionGrants?.[id]
          const defaults = seed.organizationExtensionGrants[id]
          return Array.isArray(grants) ? [[id, grants]] : defaults ? [[id, defaults]] : []
        }))
        state.organizationGroups = Array.isArray(parsed.organizationGroups) ? parsed.organizationGroups : []
        state.organizationPlugins = Array.isArray(parsed.organizationPlugins) ? parsed.organizationPlugins : seed.organizationPlugins
        for (const plugin of state.organizationPlugins) {
          const sample = seed.organizationPlugins.find(item => item.id === plugin.id)
          plugin.deliveryType ??= sample?.deliveryType
          plugin.source ??= sample?.source
        }
        const migratedRoles = migrateOrganizationRoles(state.organizationRoles, state.organizationRoleAssignments, state.users)
        if (state.users.find(user => user.id === 'lin')?.title === '组织管理员') state.users.find(user => user.id === 'lin')!.title = '系统管理员'
        const migratedDepartments = migrateDepartmentMembership(state)
        if (upgradedDepartmentSample) {
          upgradeSampleOrganizationDepartments(state.organizationDepartments)
          migrateDepartmentMembership(state)
          state.organizationDepartmentSampleVersion = organizationDepartmentSampleVersion
        }
        state.organizationUserSampleVersion = parsed.organizationUserSampleVersion ?? 0
        const addedOrganizationUserSamples = addOrganizationUserSamples(state)
        const userIds = new Set(state.users.map(user => user.id))
        const savedWorkbenches = Array.isArray(parsed.workbenches) ? parsed.workbenches : seed.workbenches
        const existingWorkbenches = savedWorkbenches.filter(item => !retiredWorkbenchIds.has(item.id))
        const removedWorkbenches = existingWorkbenches.length < savedWorkbenches.length
        const workbenchIds = new Set(existingWorkbenches.map(item => item.id))
        const uninstalled = new Set(state.organizationChanges.filter(item => item.action === '卸载插件')
          .flatMap(item => item.relatedIds ?? []))
        const newWorkbenches = seed.workbenches
          .filter(item => !uninstalled.has(item.id))
          .filter(item => [AO_WORKBENCH_ID, EID_WORKBENCH_ID, CODING_WORKBENCH_ID, COST_WORKBENCH_ID, TENDER_WORKBENCH_ID, TRADE_WORKBENCH_ID, DESIGN_STUDIO_WORKBENCH_ID, PROJECT_WORKBENCH_ID].includes(item.id) && !workbenchIds.has(item.id))
          .map(item => ({ ...item, allowedUserIds: item.allowedUserIds.filter(id => userIds.has(id)) }))
        state.workbenches = [...existingWorkbenches, ...newWorkbenches]
        for (const workbench of newWorkbenches.filter(item => [AO_WORKBENCH_ID, EID_WORKBENCH_ID, CODING_WORKBENCH_ID].includes(item.id))) {
          for (const userId of workbench.allowedUserIds) {
            const grants = state.organizationDirectGrants[userId]
            if (Array.isArray(grants) && !grants.includes(workbench.id)) grants.push(workbench.id)
          }
        }
        let migratedWorkbenchConfiguration = false
        for (const item of state.workbenches) migratedWorkbenchConfiguration = migrateWorkbenchConfiguration(item) || migratedWorkbenchConfiguration
        const designWorkbench = state.workbenches.find(item => item.id === ET_DESIGN_WORKBENCH_ID)
        if (!Array.isArray(parsed.assistants)) {
          state.assistants = seed.assistants.filter(item =>
            item.scope !== 'organization' && !item.allowedUserIds?.length && userIds.has(item.userId))
        }
        const migratedAssistantAvailability = migrateAssistantAvailability(state)
        const retiredAssistantIds = new Set(state.retiredAssistants?.map(item => item.id))
        const migrateAssistantSharing = typeof parsed.assistantSharingVersion !== 'number'
          || parsed.assistantSharingVersion < seed.assistantSharingVersion
        if (migrateAssistantSharing) {
          const existingIds = new Set(state.assistants.map(assistant => assistant.id))
          const examples = makeSampleSharedAssistants()
            .filter(assistant => !existingIds.has(assistant.id)
              && !retiredAssistantIds.has(assistant.id)
              && (assistant.scope === 'organization' || userIds.has(assistant.userId)))
            .map(assistant => ({
              ...assistant,
              allowedUserIds: assistant.allowedUserIds?.filter(id => userIds.has(id)) ?? [],
            }))
          state.assistants = [...state.assistants, ...examples]
          state.assistantSharingVersion = seed.assistantSharingVersion
        }
        if (!Array.isArray(parsed.workspaceFolders)) {
          state.workspaceFolders = seed.workspaceFolders
          state.files = (Array.isArray(parsed.files) ? parsed.files : seed.files).map(file => {
            if (file.folderId !== undefined) return file
            const example = seed.files.find(item => item.id === file.id && item.userId === file.userId && item.source === file.source)
            return example?.folderId ? { ...file, folderId: example.folderId } : file
          })
        }
        state.conversationHistorySampleVersion = typeof parsed.conversationHistorySampleVersion === 'number' ? parsed.conversationHistorySampleVersion : 0
        const addedConversationHistorySamples = addConversationHistorySamples(state)
        const migratedEtPair = migrateEtDesignPair(state, designWorkbench)
        const migratedDiscoverySamples = migrateAssetDiscoverySamples(state, seed.resources, parsed.assetDiscoverySampleVersion)
        state.assistantCatalogSampleVersion = typeof parsed.assistantCatalogSampleVersion === 'number' ? parsed.assistantCatalogSampleVersion : 0
        const migratedAssistantCatalog = addAssistantCatalogSamples(state)
        const tenderAssistant = makeSampleTenderAssistant()
        const addedTenderAssistant = !retiredAssistantIds.has(tenderAssistant.id) && !state.assistants.some(item => item.id === tenderAssistant.id)
        if (addedTenderAssistant) {
          tenderAssistant.allowedUserIds = tenderAssistant.allowedUserIds?.filter(id => userIds.has(id))
          state.assistants.push(tenderAssistant)
          for (const id of tenderAssistant.allowedUserIds ?? []) state.organizationDirectGrants[id]?.push(tenderAssistant.id)
        }
        state.resourceCatalogSampleVersion = typeof parsed.resourceCatalogSampleVersion === 'number' ? parsed.resourceCatalogSampleVersion : 0
        const addedResourceCatalogSamples = addResourceCatalogSamples(state)
        state.resourcePermissionSampleVersion = parsed.resourcePermissionSampleVersion ?? 0
        const addedResourcePermissionSamples = addResourcePermissionSamples(state)
        const migratedAssetCopy = migratePresetAssetCopy(state)
        const migratedPersonalSharing = migratePersonalAssistantSharing(state.assistants)
        const filledModelIdentifiers = backfillSampleModelIdentifiers(state, seed.resources)
        state.pluginPackageSampleVersion = parsed.pluginPackageSampleVersion ?? 0
        const addedPluginPackageSamples = addPluginPackageSamples(state)
        const migratedPluginPackages = migratePluginPackageContents(state)
        const addedPluginUpgradeSamples = addPluginUpgradeSamples(state, seed.organizationPlugins)
        let migratedAssetDeployments = false
        for (const resource of state.resources) {
          // 旧版内容资源没有保存停用前的状态。
          if (isContentResource(resource.type) && resource.status === '停用' && !resource.statusBeforeSuspension) {
            resource.status = '可用'
            migratedAssetDeployments = true
          }
          if (resource.type === '知识' && 'knowledgeIndexStatus' in resource) {
            delete resource.knowledgeIndexStatus
            migratedAssetDeployments = true
          }
        }
        for (const asset of state.businessAssetImports) {
          const connectors = new Set(asset.connectors.filter(item => !item.reused).map(item => item.id))
          const tools = new Set(asset.tools.map(item => item.id))
          const agents = new Set(asset.agents.map(item => item.id))
          for (const item of [...state.organizationConnections.filter(item => connectors.has(item.id)),
            ...state.resources.filter(item => tools.has(item.id)), ...state.assistants.filter(item => agents.has(item.id))]) {
            if (item.deployment) continue
            item.deployment = { kind: 'asset', packageId: asset.packageId }
            migratedAssetDeployments = true
          }
        }
        const sampleCreators = new Map(seed.assistants.map(item => [item.id, item.creatorId]))
        let migratedAssistantCreators = false
        for (const assistant of state.assistants) {
          if (assistant.deployment?.kind === 'asset' && assistant.deployment.slots?.some(slot => String(slot.type) === '对话模型')) {
            assistant.deployment.slots = assistant.deployment.slots.filter(slot => String(slot.type) !== '对话模型')
            assistant.resourceIds = assistant.resourceIds.filter(id => id !== assistant.modelId)
            delete assistant.modelId
            delete assistant.modelSelection
            migratedAssetDeployments = true
          }
          if (assistant.creatorId || assistant.userId !== 'org') continue
          const creatorId = sampleCreators.get(assistant.id)
          if (!creatorId) continue
          assistant.creatorId = creatorId
          migratedAssistantCreators = true
        }
        if (recoveredInterruptedTurns || migratedRoles || migrateAssistantSharing || migratedAssistantAvailability || removedWorkbenches || newWorkbenches.length || migratedEtPair || migratedDepartments || upgradedDepartmentSample || addedOrganizationUserSamples || migratedWorkbenchConfiguration || migratedConversationTimes || addedConversationHistorySamples || migratedDiscoverySamples || migratedAssistantCatalog || addedTenderAssistant || addedResourceCatalogSamples || addedResourcePermissionSamples || migratedAssetCopy || migratedPersonalSharing || filledModelIdentifiers || addedPluginPackageSamples || migratedPluginPackages || addedPluginUpgradeSamples || migratedAssetDeployments || migratedAssistantCreators) persistState(state)
        return state
      }
    }
  } catch {
    // Storage may be unavailable in a private browser session.
  }
  const state = makeSampleState()
  addPluginUpgradeSamples(state)
  migratePresetAssetCopy(state)
  return state
}

function recentFirst<T extends { updatedAt: string }>(items: T[]) {
  return [...items].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

function newMessage(role: Message['role'], text: string, extra: Partial<Message> = {}): Message {
  return { id: makeId('message'), role, text, createdAt: nowIso(), ...extra }
}

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

function draftEtDrawingReply(prompt: string, drawing: EtDrawingContext) {
  const version = drawing.reviewVersion ? `（${etWorkspaceId} · ${drawing.reviewVersion}）` : ''
  const overview = `《${drawing.drawingName}》${version}的${drawing.scope}包含 ${drawing.entityCount} 个可预览实体，分布于 ${drawing.layerCount} 个图层。\n\n图层：${drawing.layers}。\n实体类型：${drawing.types}。\n范围宽高：${drawing.dimensions}。`
  const checklist = /检查|交付|出图/.test(prompt)
  const text = checklist ? overview + '\n\n1. 核对所列图层的命名、可见性和打印设置。\n2. 对照原图复核关键尺寸、单位、标注及版本。\n3. 导出后重新打开文件，确认交付内容和选区一致。' : overview
  return { text, artifactName: checklist ? '图纸检查清单.md' : '图纸范围摘要.md', artifactContent: text }
}

function draftReply(prompt: string, name: string, sourceNames: string[], resourceNames: string[]) {
  if (!prompt && sourceNames.length) return { text: '已收到附件。希望我如何处理这些文件？' }
  const context = sourceNames.length ? `\n\n参考资料：${sourceNames.join('、')}` : ''
  const abilities = resourceNames.length ? `\n已选用的配置资源：${resourceNames.join('、')}` : ''
  if (/会议|纪要|周会/.test(prompt)) {
    return {
      text: `我整理了一份会议纪要草稿。\n\n会议结论\n• 优先处理本周交付范围内的问题，新增需求单独确认。\n• 由各负责人核对未完成事项和依赖。\n\n后续行动\n1. 更新交付清单，标记负责人和预计完成时间。\n2. 汇总待确认的风险，约定下一次同步时间。\n3. 会后补充实际参会人、具体结论和截止日期。${context}${abilities}`,
      artifactName: '会议纪要草稿.md',
    }
  }
  if (/周报|汇报|总结|分析|报告/.test(prompt)) {
    return {
      text: `我按「进展、问题、下一步」整理了一份工作报告草稿。\n\n已完成\n• 核对本期工作范围，梳理已交付事项和对应材料。\n\n需要关注\n• 补齐关键指标和业务口径，确认待处理事项的负责人。\n\n下一步\n1. 根据真实进度补充数字和完成日期。\n2. 对需要协调的事项明确处理顺序。\n3. 将确认后的版本保存为工作产物。${context}${abilities}`,
      artifactName: '工作报告草稿.md',
    }
  }
  if (/计划|拆解|安排|检查清单/.test(prompt)) {
    return {
      text: `可以按三个阶段推进这项工作。\n\n1. 明确目标：确定需要交付的结果、范围与完成时间。\n2. 准备执行：收集已有资料，把关键事项拆成可验收的步骤。\n3. 检查交付：核对结果和遗留问题，确认后续负责人。\n\n你可以补充截止日期，我再把这些步骤排成具体的时间表。${context}${abilities}`,
      artifactName: '行动计划.md',
    }
  }
  if (/邮件|回复|撰写|起草/.test(prompt)) {
    return {
      text: `这里是一份可以继续调整的初稿。\n\n您好，\n\n关于本次事项，我们已开始核对相关资料，并会在确认处理方案后同步进展。若有需要补充的信息，也欢迎直接回复。\n\n感谢配合。\n\n发送前建议补充事项名称、具体结论及预计回复时间。${context}${abilities}`,
      artifactName: '沟通初稿.md',
    }
  }
  const excerpt = prompt.replace(/\s+/g, ' ').slice(0, 55)
  return {
    text: `${name}已收到你的需求「${excerpt}${prompt.length > 55 ? '…' : ''}」。\n\n我先把这项工作拆成三步：\n1. 明确目标和需要交付的形式。\n2. 整理可用材料，列出需要核对的重点。\n3. 输出可继续修改的初稿，并标记待确认事项。\n\n你可以补充具体背景或文件，我会据此继续整理。${context}${abilities}`,
    artifactName: '工作整理.md',
  }
}

export const usePlatformStore = defineStore('platform', () => {
  const state = reactive(loadState())
  const workbenchShortcuts = reactive(new Map<string, string[]>())
  const etDrawingLaunch = shallowRef<{ id: string; userId: string; context: EtDrawingContext }>()
  const pendingConversations = new Map<string, { controller: AbortController; resourceIds: string[]; enabledBuiltinToolIds: string[] }>()
  // Temporary files belong only to the debug session, never to a member's workspace.
  const debugSessionsByDirectory = reactive(new Map<string, OrganizationAssistantDebugSession>())
  const pendingThreads = new Set<string>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const currentUser = computed(() => state.users.find(user => user.id === state.currentUserId && user.status !== 'disabled')
    ?? state.users.find(user => user.status !== 'disabled') ?? state.users[0]!)
  watch(() => currentUser.value.id, () => debugSessionsByDirectory.clear(), { flush: 'sync' })
  const nodes = computed(() => capabilityNodes(state))
  // 门户保留预置演示入口，后台只管理已安装插件登记的扩展。
  const extensions = computed(() => [
    ...capabilityExtensionCatalog.filter(item => !state.organizationPlugins.some(plugin => plugin.removedCapability?.id === item.id))
      .map(item => ({ ...item, enabled: !state.disabledPresetExtensionIds?.includes(item.id) })),
    ...state.organizationExtensions,
  ])
  const capabilityExtensions = computed(() => extensions.value.filter(item => item.type === '能力扩展'))
  const sessionExtensions = computed(() => extensions.value.filter(item => item.type === '会话扩展' && sourceBundleFor(item.id)))

  function sessionExtensionDirectoryFor(memberId = currentUser.value.id) {
    return sessionExtensions.value.filter(item => activeMemberIds.value.has(memberId) && matchingAssignments(item.id, memberId).length)
      .map(item => {
        const suspended = capabilitySuspended(item.id)
        const available = extensionAvailableForMember(item.id, memberId)
        return { ...item, suspended, available, entryEnabled: available && extensionEntryEnabled(item.id, memberId) }
      })
  }
  const activeSessionExtensions = computed(() => sessionExtensionDirectoryFor().filter(item => item.entryEnabled))

  const cadDrawings = reactive(new Map<string, CadDrawing>())
  function cadKey(id = 'new', memberId = currentUser.value.id) {
    return JSON.stringify([memberId, id])
  }

  function openCadDrawing(chatId?: string, file?: DirectoryFile) {
    if (!activeSessionExtensions.value.some(item => item.id === cadExtensionId)) return
    const key = cadKey(chatId)
    const previous = cadDrawings.get(key)
    if (previous && previous.fileId === file?.id && currentCad(previous, file ? [file] : [])) return
    if (previous?.output && !previous.output.savedId) {
      throw new Error('请先在「CAD 图纸」保存或放弃当前拆分结果。')
    }
    const next = readCad(file, previous && previous.fileId === file?.id ? previous.version + 1 : 1)
    cadDrawings.set(key, next)
  }

  function cadHost(assistant?: Assistant) {
    if (!assistant || !sessionExtensions.value.some(item => item.id === cadExtensionId && item.enabled)
      || organizationResourceIssues(cadExtensionId).length) return 'unavailable'
    if (assistant.scope === 'organization') return 'remote'
    const owner = assistant.userId
    if (!sessionExtensionDirectoryFor(owner).some(item => item.id === cadExtensionId && item.entryEnabled)) return 'unavailable'
    return owner === currentUser.value.id ? 'local' : 'remote'
  }

  function setSessionExtensionEnabled(id: string, enabled: boolean) {
    if (!sessionExtensionDirectoryFor().some(item => item.id === id && item.available)) return false
    const user = currentUser.value
    user.extensionEntrySettings = { ...user.extensionEntrySettings, [id]: enabled }
    return true
  }

  function extensionEntryEnabled(id: string, memberId = currentUser.value.id) {
    if (capabilitySuspended(id)) return false
    const entry = id === mcpDirectoryExtension.id ? mcpDirectoryExtension : capabilityExtensions.value.find(item => item.id === id)
    return state.users.find(user => user.id === memberId)?.extensionEntrySettings?.[id] ?? entry?.defaultEnabled ?? false
  }
  const installedExtensions = computed(() => capabilityExtensions.value.filter(item => sourceBundleFor(item.id)))
  // 预置的本体和工作流数据只在当前演示中清理，不改写下一轮演示的样例。
  const extensionInstances = computed(() => new Map([...assistantExtensionInstances]
    .filter(([id, item]) => !state.clearedExtensionData?.includes(item.extensionId) && state.directoryResourceStates?.[id] !== '已删除')))
  function extensionDirectoryItems(kind: 'ontology' | 'workflow', search: string, discover = false, memberId?: string) {
    return knowledgeDirectoryItems(kind, search, discover).filter(item => {
      if (discover) return true
      const id = kind + ':' + item.id
      return extensionInstances.value.has(id) && (!memberId || runtimeBinding(id, memberId).canUse)
    })
  }
  const myMcpConnections = computed(() => state.personalMcpConnections.filter(item => item.ownerId === currentUser.value.id))
  const activeMemberIds = computed(() => new Set(state.users.filter(user => user.status !== 'disabled').map(user => user.id)))

  function resolveAssistantId(id: string, memberId = currentUser.value.id) {
    return id === 'default' ? personalGeneralAssistantId(memberId) : id
  }

  function memberGroupGrants(memberId: string, groups = state.organizationGroups) {
    if (!activeMemberIds.value.has(memberId)) return []
    return groups.filter(group => group.enabled && group.memberIds.includes(memberId))
  }

  function canManagePersonalMcpGrants() {
    const actor = currentUser.value
    return hasAdminPermission(actor, 'members') && hasAdminPermission(actor, 'mcp')
  }

  function sharingTarget(id: string) {
    const assistant = state.assistants.find(item => item.id === id)
    if (assistant) return { item: assistant, ownerId: assistant.userId, kind: 'assistant' as const, direct: assistant.allowedUserIds ?? [] }
    const resource = state.resources.find(item => item.id === id && ['技能', '模型', '工具', '知识'].includes(item.type))
    if (resource) {
      const kind = resource.type === '技能' ? 'skill' as const : resource.type === '工具' ? 'tool' as const
        : resource.type === '知识' ? 'knowledge' as const : 'model' as const
      return { item: resource, ownerId: resource.ownerId, kind, direct: resource.allowedUserIds }
    }
    const workbench = state.workbenches.find(item => item.id === id)
    if (workbench) return { item: workbench, kind: 'workbench' as const, direct: workbench.allowedUserIds }
    const connector = state.organizationConnections.find(item => item.id === id && item.type !== '模型')
    if (connector) return { item: connector, kind: 'connector' as const, direct: [] }
    const personal = state.personalMcpConnections.find(item => item.id === id)
    if (personal && (personal.ownerId === currentUser.value.id || canManagePersonalMcpGrants())) {
      // 授权名单与归属人的门户共用，授权对象不携带接入配置或凭据。
      const { name, type, status, ownerId, defaultAccess } = personal
      const item = {
        id, name, type, status, defaultAccess,
        get grants() { return personal.grants },
        set grants(grants) { personal.grants = grants },
      }
      return { item, ownerId, kind: 'connector' as const, direct: [] }
    }
    const instance = extensionInstances.value.get(id)
    if (instance) {
      // 预置实例沿用扩展的初始成员范围。单独调整后，实例和扩展分别校验。
      const grants = state.organizationExtensionGrants[id] ?? resourceAssignments(instance.extensionId)
      return { kind: 'instance' as const, ownerId: 'org', direct: [],
        item: { ...instance, grants, defaultAccess: undefined, status: state.directoryResourceStates?.[id] } }
    }
    const extension = extensions.value.find(item => item.id === id)
    if (extension) return { item: { ...extension, grants: state.organizationExtensionGrants[extension.id], defaultAccess: undefined }, ownerId: 'org', kind: 'extension' as const, direct: [] }
  }

  const agentDirectories = computed(() => capabilityExtensions.value.flatMap(extension => {
    const name = extension.id === 'knowledge' ? '知识' : 'directoryName' in extension && extension.directoryName
    if (!name) return []
    const plugin = sourceBundleFor(extension.id)
    if (!plugin) return []
    const id: ManagementPermission = extension.id === 'knowledge' ? 'knowledge' : `directory:${extension.id}`
    return [{ id, name, extensionId: extension.id, paused: !plugin.enabled || plugin.loadStatus !== '已加载',
      path: extension.id === 'knowledge' ? '/admin/knowledge' : '/admin/agent-directory/' + encodeURIComponent(extension.id) }]
  }))

  function hasAdminPermission(actor: User, kind: ManagementPermission) {
    if (actor.status === 'disabled') return false
    if ((kind === 'knowledge' || kind.startsWith('directory:'))
      && !agentDirectories.value.some(menu => menu.id === kind && !menu.paused)) return false
    if (actor.role === 'admin') return true
    if (kind === 'appearance') return false
    const role = managementRoleFor(actor, state.organizationRoles, state.organizationRoleAssignments)
    return role ? role.enabled && permissionsForRole(role).includes(kind) : permissionsForSystemRole(actor.role).includes(kind)
  }

  const canManageAssets = computed(() => hasAdminPermission(currentUser.value, 'assets'))

  function canManageMcpServiceGrants(id: string) {
    const target = sharingTarget(id)
    return target?.kind === 'connector' && target.item.type === 'MCP'
      && (target.ownerId ? canManagePersonalMcpGrants() : hasAdminPermission(currentUser.value, 'mcp'))
  }

  function canDistributeResource(id: string) {
    const target = sharingTarget(id)
    const actor = currentUser.value
    if (!target || actor.status === 'disabled') return false
    if (target.kind === 'instance') return hasAdminPermission(actor, `directory:${target.item.extensionId}`)
    if (target.kind === 'extension' && !sourceBundleFor(id)) return false
    if ((target.kind === 'connector' && target.ownerId) || (target.kind === 'knowledge' && target.item.scope !== 'organization')) return false
    if (target.kind === 'connector' && target.item.type === 'MCP' && hasAdminPermission(actor, 'mcp')) return true
    if (target.kind === 'extension' && target.item.type === '会话扩展') return hasAdminPermission(actor, 'session-extension')
    return hasAdminPermission(actor, target.kind)
  }

  function organizationResourceIssues(id: string, stage: 'enable' | 'assign' | 'connect' = 'assign') {
    const target = sharingTarget(id)
    if (target?.kind === 'connector' && target.ownerId !== undefined) {
      return target.item.status === '正常' ? [] : ['请先启用服务并通过连接测试，再新增授权。']
    }
    if (stage === 'assign' && target && isSuspendedAgentResource(target)) return [`「${target.item.name}」已停用`]
    if (stage === 'assign' && target?.kind === 'extension' && !target.item.enabled) return [`「${target.item.name}」已停用`]
    if (stage === 'assign' && target?.kind === 'model' && target.item.modelChecked === false) return ['请先测试模型连接，再新增授权。']
    if (!target || (!('deployment' in target.item && target.item.deployment) && target.kind !== 'connector')) return []
    const node = nodes.value.find(item => item.id === id)
    if (!node) return [`缺少功能或资源「${id}」`]
    if (target.kind === 'connector' && stage !== 'assign') {
      const configurationIssues = []
      if (connectionTargetIssue(target.item.endpoint, target.item.mcpConfig)) configurationIssues.push(target.item.mcpConfig?.transport === 'stdio'
        ? `「${target.item.name}」缺少启动命令` : `「${target.item.name}」缺少有效的目标地址`)
      if (target.item.credentialMode === 'organization' && !target.item.credentialRef) configurationIssues.push(`「${target.item.name}」缺少组织凭据`)
      if (stage === 'connect' && target.item.status === '已停用') configurationIssues.push(`「${target.item.name}」尚未启用`)
      const root = { ...node, connectionId: undefined }
      return [...configurationIssues, ...dependencyIssues(id, nodes.value.map(item => item.id === id ? root : item),
        state.organizationConnections, state.organizationPlugins)]
    }
    return dependencyIssues(id, nodes.value, state.organizationConnections, state.organizationPlugins, undefined, new Set(), stage === 'assign')
  }

  function optionalDeploymentIssues(id: string) {
    const node = nodes.value.find(item => item.id === id)
    return [...new Set((node?.deployment?.optionalIds ?? []).flatMap(dependency =>
      dependencyIssues(dependency, nodes.value, state.organizationConnections, state.organizationPlugins, undefined, new Set([id]), true)))]
  }

  function memberDeploymentIssues(id: string, memberId: string | undefined, memberForDependency?: DependencyMember, visited = new Set<string>()): string[] {
    if (visited.has(id)) return []
    visited.add(id)
    const node = nodes.value.find(item => item.id === id)
    if (!node?.deployment) return []
    const dependencies = new Set(node.deployment.kind === 'asset' ? node.dependencies : node.deployment.requiredIds ?? [])
    if (node.connectionId && node.connectionId !== id) dependencies.add(node.connectionId)
    return [...dependencies].flatMap(dependency => {
      const target = sharingTarget(dependency)
      if (!target) return []
      const dependencyMember = memberForDependency ? memberForDependency(dependency, memberId) : memberId
      const creatorTool = target.kind === 'tool' && !!memberForDependency
      if (creatorTool && (!dependencyMember || !activeMemberIds.value.has(dependencyMember))) return ['助理创建人不可用，无法调用必需工具。']
      if (!dependencyMember || !capabilityMemberIds(dependency, target.direct).includes(dependencyMember)) {
        return [`${creatorTool ? '助理创建人' : ''}未获得「${target.item.name}」的使用权`]
      }
      return memberDeploymentIssues(dependency, dependencyMember, memberForDependency, new Set(visited))
    })
  }

  function setImportedResourceEnabled(id: string, enabled: boolean) {
    if (currentUser.value.role !== 'admin' || currentUser.value.status === 'disabled') return false
    const item = extensions.value.find(extension => extension.id === id && sourceBundleFor(id))
    if (!item || (enabled && organizationResourceIssues(id, 'enable').length)) return false
    const previous = item.enabled === false ? '已停用' : '已启用'
    if (enabled === (item.enabled !== false)) return true
    if ('deployment' in item) item.enabled = enabled
    else {
      const disabled = new Set(state.disabledPresetExtensionIds)
      if (enabled) disabled.delete(id)
      else disabled.add(id)
      state.disabledPresetExtensionIds = [...disabled]
    }
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: item.name,
      targetId: id, targetType: 'capability', action: enabled ? '启用资源' : '停用资源', before: previous, after: enabled ? '已启用' : '已停用' })
    return true
  }

  function canDistributeEditors(id: string, via: 'admin' | 'portal') {
    const target = sharingTarget(id)
    if (!target || (target.kind !== 'assistant' && target.kind !== 'skill' && target.kind !== 'knowledge')) return false
    if (target.kind === 'knowledge' && via === 'portal' && !canUseKnowledgeEngine()) return false
    return target.item.scope === 'organization' ? via === 'admin' && canDistributeResource(id)
      : via === 'portal' && target.ownerId === currentUser.value.id && activeMemberIds.value.has(currentUser.value.id)
  }

  function canShareInPortal(id: string) {
    const target = sharingTarget(id)
    return target?.kind === 'connector'
      ? target.ownerId === currentUser.value.id && activeMemberIds.value.has(currentUser.value.id)
      : canDistributeEditors(id, 'portal')
  }

  function resourceEditorIds(id: string): string[] {
    const target = sharingTarget(id)
    if (!target || (target.kind !== 'assistant' && target.kind !== 'skill')) return []
    if (target.kind === 'assistant' && target.item.scope !== 'organization') return []
    if (target.item.editorIds) return target.item.editorIds
    if (target.item.scope !== 'organization') return []
    const legacyMaintainer = target.kind === 'assistant' ? assistantOwner(target.item) : skillOwner(target.item)
    return legacyMaintainer && activeMemberIds.value.has(legacyMaintainer) ? [legacyMaintainer] : []
  }

  // A package is managed through the admin catalog. This does not grant portal access or copying rights.
  function canManagePackageAsset(id: string, memberId = currentUser.value.id) {
    const target = sharingTarget(id)
    if (!target || (target.kind !== 'assistant' && target.kind !== 'skill' && target.kind !== 'tool')
      || target.item.scope !== 'organization' || target.item.deployment?.kind !== 'asset') return false
    const actor = state.users.find(item => item.id === memberId)
    return !!actor && hasAdminPermission(actor, target.kind) && (target.kind !== 'tool' || hasAdminPermission(actor, 'catalog'))
  }

  function canEditResourceConfiguration(id: string, memberId = currentUser.value.id) {
    const target = sharingTarget(id)
    if (!target) return false
    const actor = state.users.find(item => item.id === memberId)
    if (!actor) return false
    // 企业目录按菜单维护原件。门户授权、历史编辑者和成员移除记录只影响门户。
    if (target.kind === 'assistant' || target.kind === 'skill' || target.kind === 'knowledge' || target.kind === 'model') {
      return target.item.scope === 'organization' ? hasAdminPermission(actor, target.kind) : hasResourceEditPermission(id, memberId)
    }
    if (target.kind === 'connector' && target.item.type === 'MCP' && !target.ownerId) {
      return hasAdminPermission(actor, 'mcp')
    }
    return canManagePackageAsset(id, memberId)
  }

  function hasResourceEditPermission(id: string, memberId: string) {
    const target = sharingTarget(id)
    if (target?.kind === 'skill' && target.item.status === '停用') return false
    if (target?.kind === 'knowledge') return target.item.status !== '停用' && canUseKnowledgeEngine(memberId)
      && ((target.item.scope !== 'organization' && target.ownerId === memberId)
        || matchingAssignments(id, memberId).some(grant => grant.permission === 'edit'))
    return !!target && (target.kind === 'assistant' || target.kind === 'skill') && activeMemberIds.value.has(memberId)
      && (target.kind !== 'assistant' || !assistantDismissedForMember(id, memberId))
      && (target.kind !== 'skill' || !resourceRemovedForMember(id, memberId))
      && ((target.item.scope !== 'organization' && target.ownerId === memberId)
        || ((target.kind === 'skill' || target.item.scope === 'organization')
          && (resourceEditorIds(id).includes(memberId) || target.item.grants?.some(grant => memberGrantPolicy(grant)
            && memberInGrantScope(grant, memberId) && memberGrantPermissions(grant, memberId).includes('edit')) === true)))
  }

  function canDebugOrganizationAssistant(id: string) {
    const target = sharingTarget(id)
    return target?.kind === 'assistant' && target.item.scope === 'organization' && !target.item.suspended && canEditResourceConfiguration(id)
  }

  function validEditorChange(id: string, via: 'admin' | 'portal', edit: ResourceAssignmentOptions['editors']) {
    if (!edit) return true
    const target = sharingTarget(id)
    if (target?.kind === 'assistant' && target.item.scope !== 'organization') return false
    const current = resourceEditorIds(id)
    return canDistributeEditors(id, via) && JSON.stringify(current) === JSON.stringify(edit.expectedMemberIds)
      && new Set(edit.memberIds).size === edit.memberIds.length
      && edit.memberIds.every(memberId => current.includes(memberId))
  }

  function writeEditors(id: string, edit: ResourceAssignmentOptions['editors']) {
    if (!edit || JSON.stringify(edit.memberIds) === JSON.stringify(edit.expectedMemberIds)) return
    const target = sharingTarget(id)
    if (!target || (target.kind !== 'assistant' && target.kind !== 'skill')) return
    if (target.item.scope === 'organization' && !target.item.editorIds && !target.item.maintainerId) {
      const legacyOwner = target.kind === 'assistant' ? assistantOwner(target.item) : skillOwner(target.item)
      if (legacyOwner !== 'org') target.item.maintainerId = legacyOwner
    }
    target.item.editorIds = [...edit.memberIds]
    const names = (ids: string[]) => ids.map(memberId => state.users.find(user => user.id === memberId)?.name ?? memberId).join('、') || '无'
    state.organizationChanges.unshift({
      id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: target.item.name, targetId: id,
      targetType: 'capability', action: '更新资源编辑权限', before: names(edit.expectedMemberIds), after: names(edit.memberIds),
    })
  }

  function departmentContains(ancestor: string, departmentId?: string) {
    const visited = new Set<string>()
    for (let id = departmentId; id && !visited.has(id); id = state.organizationDepartments.find(item => item.id === id)?.parentId) {
      if (id === ancestor) return true
      visited.add(id)
    }
    return false
  }

  function resourceAssignmentSubject({ subject, id, sourceGroupIds }: ResourceGrant) {
    if (subject === 'everyone') return { name: '全员', detail: '全部启用账号' }
    if (subject === 'member') {
      const member = state.users.find(user => user.id === id)
      if (sourceGroupIds) return { name: member?.name ?? id, detail: '分组 · ' + groupNames(sourceGroupIds).join('、') }
      return { name: member?.name ?? id, detail: member?.department ? `个人 · ${member.department}` : '个人' }
    }
    if (subject === 'department') {
      return { name: state.organizationDepartments.find(item => item.id === id)?.name ?? id, detail: '部门及下属部门' }
    }
    const group = state.organizationGroups.find(item => item.id === id)
    return { name: group?.name ?? id, detail: group?.enabled ? `用户分组 · ${group.memberIds.length} 人` : '用户分组 · 已停用' }
  }

  function resourceAssignments(id: string): ResourceGrant[] {
    const target = sharingTarget(id)
    if (!target || (target.kind === 'model' && target.item.scope !== 'organization')) return []
    if (target.item.grants && target.kind !== 'tool') return target.item.grants
    if (target.kind === 'extension') return target.item.defaultEnabled ? [{ subject: 'everyone', id: '*', permission: 'use' }] : []
    if (target.kind === 'connector') {
      if (target.ownerId) return []
      const grants = state.resources.filter(item => item.type === 'MCP' && capabilityConnectionId(item) === id)
        .flatMap((item): ResourceGrant[] => {
          const direct = item.scope === 'organization' ? state.users.filter(user => state.organizationDirectGrants[user.id]
            ? state.organizationDirectGrants[user.id]!.includes(item.id) : item.allowedUserIds.includes(user.id)).map(user => user.id) : item.allowedUserIds
          return [
            ...(item.grants ?? [...direct.map(id => ({ subject: 'member' as const, id, permission: 'use' as const })),
              ...state.organizationGroups.filter(group => group.capabilityIds.includes(item.id)).map(group => ({ subject: 'group' as const, id: group.id, permission: 'use' as const }))]),
            ...(item.scope !== 'organization' ? [{ subject: 'member' as const, id: item.ownerId, permission: 'use' as const }] : []),
            ...(item.defaultAccess ? [{ subject: 'everyone' as const, id: '*', permission: 'use' as const }] : []),
          ]
        })
      grants.push(...state.organizationGroups.filter(group => group.capabilityIds.includes(id))
        .map(group => ({ subject: 'group' as const, id: group.id, permission: 'use' as const })))
      for (const request of state.assetAccessRequests.filter(request => request.status === 'approved'
        && request.asset.kind === 'connector' && resolveConnectorId(request.asset.id) === id)) {
        grants.push({ subject: 'member', id: request.memberId, permission: 'use' })
      }
      const unique = new Map(grants.map(grant => [grant.subject + ':' + grant.id, { ...grant, permission: 'use' as const }]))
      return [...unique.values()]
    }
    const usesLedger = target.kind === 'workbench' || (target.kind !== 'knowledge' && 'scope' in target.item && target.item.scope === 'organization')
    const targetDirect: readonly string[] = target.direct
    const direct = usesLedger ? state.users.filter(user => state.organizationDirectGrants[user.id]
      ? state.organizationDirectGrants[user.id]!.includes(id) : targetDirect.includes(user.id)).map(user => user.id) : targetDirect
    const grants = target.item.grants ?? [
      ...direct.map(id => ({ subject: 'member' as const, id, permission: 'use' as const })),
      ...state.organizationGroups.filter(group => group.capabilityIds.includes(id))
        .map(group => ({ subject: 'group' as const, id: group.id, permission: 'use' as const })),
    ]
    if (target.kind !== 'tool') return grants
    const previous: ResourceGrant[] = []
    if (target.item.defaultAccess && !grants.some(grant => grant.subject === 'everyone')) {
      previous.push({ subject: 'everyone', id: '*', permission: 'use' })
    }
    if (!usesLedger && state.users.some(user => user.id === target.ownerId)
      && !grants.some(grant => grant.subject === 'member' && grant.id === target.ownerId)) {
      previous.push({ subject: 'member', id: target.ownerId, permission: 'use' })
    }
    return [...previous, ...grants]
  }

  function memberInGrantScope(grant: Pick<ResourceGrant, 'subject' | 'id'>, memberId: string, groups = state.organizationGroups) {
    if (grant.subject === 'department') return departmentContains(grant.id, state.users.find(user => user.id === memberId)?.departmentId)
    return grant.subject === 'group' && groups.some(group => group.id === grant.id && group.enabled && group.memberIds.includes(memberId))
  }

  function assignmentIncludes(grant: ResourceGrant, memberId: string, groups = state.organizationGroups) {
    if (grant.subject === 'everyone') return memberGrantPermissions(grant, memberId).length > 0
    if (grant.subject === 'member') return grant.id === memberId
    return memberInGrantScope(grant, memberId, groups) && memberGrantPermissions(grant, memberId).length > 0
  }

  function assignmentMatches(grant: ResourceGrant, memberId: string, groups = state.organizationGroups) {
    return activeMemberIds.value.has(memberId) && assignmentIncludes(grant, memberId, groups)
  }

  function matchingAssignments(id: string, memberId: string, groups = state.organizationGroups) {
    if (assistantDismissedForMember(id, memberId) || modelRemovedForMember(id, memberId) || resourceRemovedForMember(id, memberId)) return []
    const directEditor = activeMemberIds.value.has(memberId) && resourceEditorIds(id).includes(memberId)
    const matches: ResourceGrant[] = resourceAssignments(id).filter(grant => assignmentMatches(grant, memberId, groups)).map(grant => {
      if (directEditor && grant.subject === 'member') return { ...grant, permission: 'copy' }
      const [level] = memberGrantPermissions(grant, memberId)
      const permission = level === 'edit' && sharingTarget(id)?.kind !== 'knowledge' ? 'copy' : level ?? 'use'
      return permission === grant.permission ? grant : { ...grant, permission }
    })
    if (directEditor && !matches.some(grant => grant.subject === 'member')) matches.push({ subject: 'member', id: memberId, permission: 'copy' })
    return matches
  }

  function capabilityMemberIds(id: string, baseMemberIds: readonly string[] = [], groups = state.organizationGroups) {
    const connectorId = state.resources.some(item => item.id === id && item.type === 'MCP') ? resolveConnectorId(id) : undefined
    if (connectorId && connectorId !== id) return state.users.filter(user => connectorAccess(connectorId, user.id).hasUsePermission).map(user => user.id)
    const target = sharingTarget(id)
    if (target?.kind === 'model' && target.item.scope !== 'organization') return []
    if (target?.kind === 'extension') {
      const grants = resourceAssignments(id)
      return state.users.filter(user => grants.some(grant => assignmentMatches(grant, user.id, groups))).map(user => user.id)
    }
    const grants = target?.kind === 'connector' || target?.kind === 'tool' || target?.item.grants ? resourceAssignments(id) : undefined
    const assignedGroups = groups.filter(group => group.capabilityIds.includes(id))
    const directEditors = resourceEditorIds(id)
    return state.users.filter(user => user.status !== 'disabled'
      && (target?.kind !== 'assistant' || !target.item.dismissedMemberIds?.includes(user.id))
      && (target?.kind !== 'skill' || !user.removedSkillIds?.includes(id))
      && (target?.kind !== 'knowledge' || !user.removedKnowledgeIds?.includes(id))
      && (target?.kind !== 'connector' || !user.removedMcpIds?.includes(id))
      && (target?.kind !== 'model' || !user.removedModelIds?.includes(id)) && (
      target?.item.defaultAccess === true || directEditors.includes(user.id) || legacyCapabilityRoles(id, user.id).length > 0
      || (grants ? grants.some(grant => assignmentMatches(grant, user.id, groups))
        : baseMemberIds.includes(user.id) || memberGroupGrants(user.id, assignedGroups).length > 0)
    )).map(user => user.id)
  }

  function bundleAuthorizedMemberIds(id: string) {
    const target = sharingTarget(id)
    return target ? capabilityMemberIds(id, target.direct) : []
  }

  function managedResource(id: string) {
    const target = sharingTarget(id)
    if (!target) return
    if (target.kind === 'instance' || target.kind === 'workbench') return target
    if (target.kind === 'connector') return !target.ownerId ? target : undefined
    if (target.kind === 'extension') return sourceBundleFor(id) ? target : undefined
    if (target.item.scope === 'organization') return target
  }

  function isSuspendedAgentResource(target: ReturnType<typeof sharingTarget>) {
    if (target?.kind === 'assistant') return !!target.item.suspended
    if (target?.kind === 'connector') return !target.ownerId && target.item.type === 'MCP' && target.item.status === '已停用'
    if (target?.kind === 'instance') return target.item.status === '停用'
    return !!target && (target.kind === 'model' || target.kind === 'skill' || target.kind === 'knowledge')
      && target.item.scope === 'organization' && target.item.status === '停用'
  }

  function agentResourceSuspended(id: string) {
    return isSuspendedAgentResource(sharingTarget(id))
  }

  function resourceGrantIds(id: string) {
    return new Set([id, ...state.resources.filter(item => item.type === 'MCP' && capabilityConnectionId(item) === id).map(item => item.id)])
  }

  // 名单人数只统计当前有效成员，删除还要核对已停用账号、部门授权及历史授权来源。
  function resourceGrantSnapshot(id: string) {
    const target = managedResource(id)
    if (!target) return ''
    const ids = resourceGrantIds(id)
    const grants = resourceAssignments(id)
    const editors = resourceEditorIds(id)
    const roles = state.organizationRoleAssignments.filter(role => role.capabilityIds.some(key => ids.has(key)))
    const members = bundleAuthorizedMemberIds(id)
    return grants.length || editors.length || roles.length || members.length || target.item.defaultAccess
      ? JSON.stringify([grants, editors, roles, members, target.item.defaultAccess]) : ''
  }

  function resourceRemovalIssue(id: string) {
    const target = managedResource(id)
    if (!target || currentUser.value.role !== 'admin' || !canDistributeResource(id)) return '当前资源不存在或无权删除。'
    if (!resourceGrantSnapshot(id)) return ''
    const count = bundleAuthorizedMemberIds(id).length
    return `「${target.item.name}」${count ? '已授权 ' + count + ' 人' : '仍有授权记录'}，请先逐人或批量撤回授权并保存。没有授权记录后才能删除。`
  }

  function setDirectoryResourceState(id: string, status?: '停用' | '已删除') {
    const target = managedResource(id)
    if (target?.kind !== 'instance' || currentUser.value.role !== 'admin' || !canDistributeResource(id)
      || (status === '已删除' && resourceRemovalIssue(id))) return false
    if (status) (state.directoryResourceStates ??= {})[id] = status
    else delete state.directoryResourceStates?.[id]
    if (status === '已删除') delete state.organizationExtensionGrants[id]
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      targetId: id, target: target.item.name, targetType: 'capability', action: status === '已删除' ? '删除资源' : status ? '停用资源' : '启用资源',
      before: target.item.status ?? '已启用', after: status ?? '已启用' })
    return true
  }

  const suspendedCapabilities = computed(() => new Set([
    ...state.resources.filter(item => item.type === '工具' && item.status === '停用'),
    ...state.organizationConnections.filter(item => item.type !== '模型' && item.status === '已停用'),
    ...state.workbenches.filter(item => item.status !== 'active'),
    ...extensions.value.filter(item => !item.enabled),
  ].map(item => item.id)))
  function capabilitySuspended(id: string) {
    return suspendedCapabilities.value.has(id)
  }

  function capabilityRemovalIssue(id: string) {
    if (currentUser.value.role !== 'admin' || currentUser.value.status === 'disabled') return '当前账号无权删除应用实例。'
    const target = sharingTarget(id)
    if (!target || !(target.kind === 'workbench'
      || (target.kind === 'tool' && target.item.scope === 'organization')
      || (target.kind === 'connector' && !target.ownerId)
      || (target.kind === 'extension' && sourceBundleFor(id)))) return '未找到可删除的应用实例。'
    return resourceRemovalIssue(id)
  }

  function organizationLibraries() {
    return state.resources.filter(item => item.type === '知识' && item.scope === 'organization')
  }

  function capabilityDataSummary(id: string) {
    const target = sharingTarget(id)
    if (target?.kind === 'workbench' && target.item.records.length) return `${target.item.records.length} 条工作台业务记录`
    if (target?.kind !== 'extension') return ''
    if (id === 'knowledge') {
      const libraries = organizationLibraries()
      const documents = libraries.reduce((total, item) => total + knowledgeDocumentsFor(item).length, 0)
      return libraries.length ? `${libraries.length} 个企业知识库及其中的 ${documents} 份资料` : ''
    }
    if (id === 'ontology' || id === 'workflow') {
      const count = extensionDirectoryItems(id, '').length
      if (count) return `${count} 个${id === 'ontology' ? '本体' : '工作流'}实例`
    }
    return ''
  }

  function removeCapabilityInstance(id: string, deleteData = false) {
    const issue = capabilityRemovalIssue(id)
    if (issue) return issue
    const target = sharingTarget(id)!
    const data = capabilityDataSummary(id)
    const deletedIds = new Set([id])
    const type = target.kind === 'tool' ? '工具' : target.kind === 'connector' ? '连接器'
      : target.kind === 'extension' ? target.item.type : '工作台'
    const directory = agentDirectories.value.find(item => item.extensionId === id)
    const source = sourceBundleFor(id)
    if (source) {
      source.removedCapability = { id, name: target.item.name, type }
      source.capabilityIds = source.capabilityIds.filter(value => value !== id)
      delete source.authorizedVersion
    }
    if (target.kind === 'workbench') {
      if (deleteData && state.retiredWorkbenchRecords) delete state.retiredWorkbenchRecords[id]
      if (!deleteData && target.item.records.length) (state.retiredWorkbenchRecords ??= {})[id] = target.item.records
      state.workbenches = state.workbenches.filter(item => item.id !== id)
    } else if (target.kind === 'tool') {
      state.resources = state.resources.filter(item => item.id !== id)
    } else if (target.kind === 'connector') {
      if (target.item.type === 'MCP') {
        for (const key of resourceGrantIds(id)) deletedIds.add(key)
        state.resources = state.resources.filter(item => !deletedIds.has(item.id))
        clearDeletedMcpSettings(deletedIds)
      }
      state.organizationConnections = state.organizationConnections.filter(item => item.id !== id)
    } else if (target.kind === 'extension') {
      if (deleteData && data && id === 'knowledge') {
        for (const library of organizationLibraries()) deletedIds.add(library.id)
        state.resources = state.resources.filter(item => !deletedIds.has(item.id))
        for (const user of state.users) {
          if (user.removedKnowledgeIds) user.removedKnowledgeIds = user.removedKnowledgeIds.filter(key => !deletedIds.has(key))
        }
      } else if (deleteData && data && (id === 'ontology' || id === 'workflow')) {
        (state.clearedExtensionData ??= []).push(id)
      }
      state.disabledPresetExtensionIds = state.disabledPresetExtensionIds?.filter(key => key !== id)
      if (type === '会话扩展') for (const user of state.users) delete user.extensionEntrySettings?.[id]
      state.organizationExtensions = state.organizationExtensions.filter(item => item.id !== id)
      state.organizationExtensionGrants[id] = []
    }
    for (const subject of [...state.organizationGroups, ...state.organizationRoles, ...state.organizationRoleAssignments]) {
      if (subject.capabilityIds.some(key => deletedIds.has(key))) subject.capabilityIds = subject.capabilityIds.filter(key => !deletedIds.has(key))
    }
    for (const [member, grants] of Object.entries(state.organizationDirectGrants)) {
      if (grants.some(key => deletedIds.has(key))) state.organizationDirectGrants[member] = grants.filter(key => !deletedIds.has(key))
    }
    if (directory) for (const role of state.organizationRoles) {
      if (!role.managementPermissions?.includes(directory.id)) continue
      role.managementPermissions = role.managementPermissions.filter(value => value !== directory.id)
      role.version++
    }
    state.organizationChanges.unshift({
      id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      target: target.item.name, targetId: id, targetType: target.kind === 'connector' ? 'connection' : 'capability',
      action: '删除应用实例', before: type, after: data ? `已删除，${deleteData ? '同时删除' : '保留'}${data}` : '已删除', relatedIds: source ? [source.id] : [],
    })
    return ''
  }

  function sourcePluginsFor(id: string) {
    const target = sharingTarget(id)?.item
    if (!target) return []
    const deployment = 'deployment' in target ? target.deployment : undefined
    const sourceId = deployment?.kind === 'plugin' ? deployment.packageId : undefined
    return state.organizationPlugins.filter(plugin =>
      !plugin.pendingInstallation && plugin.capabilityIds.includes(id) && (!sourceId || plugin.id === sourceId))
  }

  function sourceBundleFor(id: string) {
    const bundles = sourcePluginsFor(id)
    return bundles.length === 1 ? bundles[0] : undefined
  }

  function bundleAuthorization(id: string, bundle: AdminPlugin) {
    const memberIds = bundleAuthorizedMemberIds(id)
    const authorizedVersion = memberIds.length ? bundle.authorizedVersion ?? bundle.version : undefined
    return {
      authorizedVersion,
      pendingMemberIds: authorizedVersion && authorizedVersion !== bundle.version ? memberIds : [],
    }
  }

  function needsAuthorizationUpgrade(id: string) {
    const bundle = sourceBundleFor(id)
    return !!bundle && bundleAuthorization(id, bundle).pendingMemberIds.length > 0
  }

  function legacyCapabilityRoles(id: string, memberId: string) {
    if (!activeMemberIds.value.has(memberId)) return []
    const ids = state.organizationConnections.some(item => item.id === id && item.type !== '模型')
      ? [id, ...state.resources.filter(item => item.type === 'MCP' && capabilityConnectionId(item) === id).map(item => item.id)] : [id]
    return state.organizationRoles.filter(role => role.enabled && role.kind === 'business'
      && state.organizationRoleAssignments.some(assignment => assignment.memberId === memberId
        && assignment.roleId === role.id && assignment.capabilityIds.some(value => ids.includes(value))))
  }

  function resolveConnectorId(id: string) {
    if (state.personalMcpConnections.some(item => item.id === id)
      || state.organizationConnections.some(item => item.id === id && item.type !== '模型')) return id
    const entry = connectorCatalog.find(item => item.id === id)
    const resource = state.resources.find(item => item.id === id && item.type === 'MCP')
    const linked = entry?.connectionId ?? (resource && capabilityConnectionId(resource))
    if (linked && state.organizationConnections.some(item => item.id === linked && item.type !== '模型')) return linked
    if (entry && !entry.connectionId) {
      const dedicated = new Set(connectorCatalog.flatMap(item => item.connectionId ? [item.connectionId] : []))
      const candidates = state.organizationConnections.filter(item => item.type === entry.type && !dedicated.has(item.id))
      if (candidates.length === 1) return candidates[0]!.id
    }
  }

  function connectorIsDiscoverable(id: string) {
    const connection = state.organizationConnections.find(item => item.id === id && item.type !== '模型')
    if (!connection) return false
    return connection.discoverable ?? (connectorCatalog.some(item => item.connectionId === id)
      || state.resources.some(item => item.type === 'MCP' && item.scope === 'organization'
        && capabilityConnectionId(item) === id && isAssetDiscoverable(item))
      || connectorCatalog.some(item => !item.connectionId && resolveConnectorId(item.id) === id))
  }

  function connectorAccess(id: string, memberId = currentUser.value.id) {
    const personal = state.personalMcpConnections.find(item => item.id === id)
    if (personal) {
      const owned = personal.ownerId === memberId
      const hasUsePermission = activeMemberIds.value.has(memberId) && (owned
        || (activeMemberIds.value.has(personal.ownerId) && !resourceRemovedForMember(id, memberId)
          && !!personal.grants?.some(grant => assignmentMatches(grant, memberId))))
      const ready = hasUsePermission && personal.status === '正常'
      const hasCredential = hasUsePermission && (personal.credentialMode !== 'organization' || !!personal.credentialRef)
      const reason = !hasUsePermission ? '未获得此连接实例的使用权。'
        : !ready ? (owned && personal.lastError) || `连接${personal.status}。` : !hasCredential ? owned ? '需配置本人凭据。' : '请联系服务归属人配置凭据。' : ''
      const owner = state.users.find(user => user.id === personal.ownerId)
      return { id, hasUsePermission, ready, hasCredential, canBind: ready && hasCredential, reason,
        sources: hasUsePermission ? [owned ? '本人导入' : `${owner?.name ?? '成员'} 授权`] : [] }
    }
    const canonicalId = resolveConnectorId(id)
    const connection = state.organizationConnections.find(item => item.id === canonicalId && item.type !== '模型')
    const hasUsePermission = !!connection && activeMemberIds.value.has(memberId)
      && !resourceRemovedForMember(connection.id, memberId)
      && (matchingAssignments(connection.id, memberId).length > 0 || connection.defaultAccess === true
        || legacyCapabilityRoles(connection.id, memberId).length > 0)
    const pluginReady = !!connection && state.organizationPlugins.filter(item => item.capabilityIds.includes(connection.id))
      .every(item => !pluginIssues(item.id, state.organizationPlugins).length)
    const deploymentIssues = connection?.deployment ? organizationResourceIssues(connection.id) : []
    const memberIssues = connection?.deployment ? memberDeploymentIssues(connection.id, memberId) : []
    const ready = connection?.status === '正常' && pluginReady && !deploymentIssues.length && !memberIssues.length
    const hasCredential = hasUsePermission && (connection.credentialMode === 'member'
      ? !!connection.memberCredentialRefs?.[memberId] && connection.memberAccounts?.[memberId]?.problem !== 'expired'
      : connection.credentialMode !== 'organization' || !!connection.credentialRef)
    const personalIssue = connection && hasUsePermission ? personalConnectorIssue(connection, memberId) : ''
    const reason = !connection ? '连接实例不存在或已删除。' : !hasUsePermission ? '未获得此连接实例的使用权。'
      : !ready ? [...deploymentIssues, ...memberIssues].join('；') || (connection.status === '正常' ? '连接插件未就绪，请联系管理员检查。' : `连接${connection.status}，请联系管理员检查接入。`)
        : personalIssue || (!hasCredential ? connection.credentialMode === 'member' ? '需绑定本人凭据。' : '待管理员配置组织凭据。' : '')
    return { id: canonicalId, hasUsePermission, ready, hasCredential, canBind: hasUsePermission && ready && hasCredential && !personalIssue, reason,
      sources: canonicalId ? capabilityGrantSources(canonicalId, memberId) : [] }
  }

  function saveMyConnectorCredential(id: string, credential: string) {
    const personal = myMcpConnections.value.find(item => item.id === id)
    if (personal) {
      if (personal.credentialMode !== 'organization' || !connectorAccess(id).hasUsePermission
        || !credential.trim() || /\$\{[^}]+\}/.test(credential)) return false
      personal.credentialRef = makeId('demo-personal-credential')
      personal.lastCheckedAt = undefined
      personal.lastError = undefined
      personal.status = '待检测'
      return true
    }
    const connection = state.organizationConnections.find(item => item.id === resolveConnectorId(id))
    if (!connection || connection.credentialMode !== 'member' || !credential.trim()
      || (connection.accountProvider && connection.accountProvider !== 'credential')
      || !personalConnectorEnabled(connection, currentUser.value.id)) return false
    const access = connectorAccess(id)
    if (!access.hasUsePermission || !access.ready) return false
    connection.memberCredentialRefs ??= {}
    connection.memberCredentialRefs[currentUser.value.id] = makeId('demo-member-credential')
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      targetId: connection.id, target: connection.name, targetType: 'connection', action: '绑定本人连接凭据', before: '凭据状态', after: '已配置' })
    return true
  }

  function setAssetDiscoverable(id: string, open: boolean) {
    if (!resourceApplicationsEnabled || currentUser.value.role !== 'admin') return false
    const item = state.resources.find(item => item.id === id && item.type !== '工具' && item.type !== '模型')
      ?? state.workbenches.find(item => item.id === id) ?? state.organizationConnections.find(item => item.id === id && item.type !== '模型')
    if (!item) return false
    item.discoverable = open
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      targetId: item.id, target: item.name, targetType: 'capability', action: open ? '开放资产申请' : '停止开放资产申请', before: open ? '关闭' : '开放', after: open ? '开放' : '关闭' })
    return true
  }

  function describeConnector(item: AdminConnection) {
    const catalog = connectorCatalog.find(entry => entry.connectionId === item.id)
    const description = item.type === 'MCP' ? mcpServiceDescription(item) : item.description || catalog?.description
    return { id: item.id, connectionId: item.id, type: item.type as Exclude<AdminConnection['type'], '模型'>, personal: false, ownerId: 'org',
      name: item.name.replace(/（演示）$/, ''), description: description || `通过${item.type}连接获授权的工具与业务数据。` }
  }
  const organizationConnectors = computed(() => state.organizationConnections.filter(item => item.type !== '模型').map(describeConnector))
  // 组织目录独立于当前登录人的个人授权。额外导入的实例排在预置项之后。
  const connectorApplications = computed(() => {
    const order = (item: AdminConnection) => typeof item.connectorSample === 'number' ? item.connectorSample : Infinity
    return state.organizationConnections.filter(item => item.type !== '模型'
      && (item.connectorSample !== 'dependency' || (item.type !== 'MCP' && item.grants?.length)))
      .sort((a, b) => order(a) - order(b))
      .map(item => {
        const info = describeConnector(item)
        return { ...info, ...connectorSummary(info) }
      })
  })
  function portalConnectorsFor(memberId: string) {
    return [
      ...organizationConnectors.value,
      ...state.personalMcpConnections.filter(item => connectorAccess(item.id, memberId).hasUsePermission)
        .map(item => ({ id: item.id, connectionId: item.id, type: item.type, personal: true, ownerId: item.ownerId,
          name: item.name, description: mcpServiceDescription(item) || (item.ownerId === memberId ? '本人导入的 MCP 服务。' : '成员授权的 MCP 服务。') })),
    ]
  }
  const portalConnectors = computed(() => portalConnectorsFor(currentUser.value.id))

  function groupNames(ids: string[]) {
    return ids.map(id => state.organizationGroups.find(group => group.id === id)?.name ?? id)
  }

  function capabilityGrantSources(id: string, memberId: string) {
    const connectorId = resolveConnectorId(id)
    if (connectorId && connectorId !== id) return capabilityGrantSources(connectorId, memberId)
    if (!activeMemberIds.value.has(memberId) || assistantDismissedForMember(id, memberId)
      || modelRemovedForMember(id, memberId) || resourceRemovedForMember(id, memberId)) return []
    const target = sharingTarget(id)
    if (target?.kind === 'extension' && target.item.grants === undefined) return target.item.defaultEnabled ? ['平台默认'] : []
    return [
      ...(target?.kind !== 'tool' && target?.item.defaultAccess ? ['默认全员'] : []),
      ...matchingAssignments(id, memberId).flatMap(grant => {
        if (grant.sourceGroupIds) return groupNames(grant.sourceGroupIds).map(name => '分组 · ' + name)
        if (grant.subject === 'everyone') return '全员授权'
        if (grant.subject === 'member') return '直接分配'
        if (grant.subject === 'department') return '部门 · ' + (state.organizationDepartments.find(item => item.id === grant.id)?.name ?? grant.id)
        return '分组 · ' + (state.organizationGroups.find(item => item.id === grant.id)?.name ?? grant.id)
      }),
      ...(target?.kind === 'extension' ? [] : legacyCapabilityRoles(id, memberId).map(role => `角色 · ${role.name}`)),
    ]
  }

  function resourceAccess(id: string, memberId = currentUser.value.id) {
    const item = state.resources.find(resource => resource.id === id)
    const ownerId = item && (item.type === '技能' ? skillOwner(item) : item.ownerId)
    // 企业资源的历史维护人并非个人归属人，撤回其授权后不能再凭维护记录使用原件。
    const isOwner = !!item && item.scope !== 'organization' && item.type !== '工具' && activeMemberIds.value.has(memberId) && ownerId === memberId
      && ((item.type !== '技能' && item.type !== '知识') || !resourceRemovedForMember(id, memberId))
    const hasUsePermission = item?.type === 'MCP' && resolveConnectorId(id) ? connectorAccess(id, memberId).hasUsePermission
      : !!item && activeMemberIds.value.has(memberId) && (item.type !== '模型' || !modelRemovedForMember(id, memberId)) && (isOwner
      || (!(item.type === '模型' && item.scope !== 'organization') && capabilityMemberIds(id, item.allowedUserIds).includes(memberId)))
    const hasCopyPermission = item?.type === '技能' && hasUsePermission
      && ((item.scope !== 'organization' && isOwner) || matchingAssignments(id, memberId).some(grant => grant.permission === 'copy'))
    const unauthorizedDependency = item?.type === '技能' && skillHasUnauthorizedDependency(id, memberId)
    const apiConnection = item?.type === '工具' && item.businessApiOperation && item.connectionId ? connectorAccess(item.connectionId, memberId) : undefined
    const apiOperationMissing = item?.businessApiOperation
      && !state.organizationConnections.some(connection => connection.id === item.connectionId && connection.type === '业务 API'
        && supportsBusinessApiOperation(connection, item.businessApiOperation!))
    const deploymentIssue = item?.deployment ? [...new Set([
      ...dependencyIssues(id, nodes.value, state.organizationConnections, state.organizationPlugins, memberId, new Set(), true),
      ...memberDeploymentIssues(id, memberId),
    ])].join('；') : ''
    const knowledgeIssue = item?.type !== '知识' ? '' : item.status === '停用' ? '知识库已停用。' : !canUseKnowledgeEngine(memberId) ? '知识引擎未开放或当前不可用。'
      : !hasKnowledgeContent(item) ? '知识库暂无资料。' : ''
    const available = !!item && !knowledgeIssue && !deploymentIssue && !unauthorizedDependency && !apiOperationMissing && (!apiConnection || apiConnection.canBind) && item.status === '可用' && (item.type === 'MCP'
      ? connectorAccess(id, memberId).canBind : item.scope !== 'organization' && item.type !== '技能'
        || !dependencyIssues(id, nodes.value, state.organizationConnections, state.organizationPlugins, memberId).length)
    return { ownerId, isOwner, hasUsePermission, canUse: hasUsePermission && available,
      canEdit: item?.type === '技能' || item?.type === '知识' ? hasResourceEditPermission(id, memberId)
        : isOwner && !!item && item.scope !== 'organization' && !['工具', 'MCP', '连接器'].includes(item.type),
      hasCopyPermission, canCopy: hasCopyPermission && available,
      sources: isOwner ? ['归属人'] : capabilityGrantSources(id, memberId),
      unavailableReason: item?.type === 'MCP' && !resolveConnectorId(id) ? '历史 MCP 条目未关联连接实例，请联系管理员补齐接入。'
        : unauthorizedDependency ? '技能依赖的资源未授权，请联系归属人或管理员补齐权限。'
          : knowledgeIssue || deploymentIssue || apiConnection?.reason || (apiOperationMissing ? '连接插件缺少兼容的业务 API 操作。' : undefined),
    }
  }

  function extensionAvailableForMember(id: string, memberId: string) {
    return activeMemberIds.value.has(memberId) && sharingTarget(id)?.kind === 'extension'
      && !organizationResourceIssues(id).length && !memberDeploymentIssues(id, memberId).length
      && !state.organizationPlugins.some(plugin => plugin.capabilityIds.includes(id) && pluginIssues(plugin.id, state.organizationPlugins).length)
  }

  function canUseKnowledgeEngine(memberId = currentUser.value.id) {
    return extensionAvailableForMember('knowledge', memberId) && matchingAssignments('knowledge', memberId).length > 0
  }

  function skillHasUnauthorizedDependency(id: string, memberId: string, visited = new Set<string>()): boolean {
    if (visited.has(id)) return false
    visited.add(id)
    return (nodes.value.find(item => item.id === id)?.dependencies ?? []).some(dependencyId => {
      if (resourceRemovedForMember(dependencyId, memberId)) return true
      const resource = state.resources.find(item => item.id === dependencyId)
      const owner = resource?.scope !== 'organization' && resource?.type !== '工具' ? resource?.ownerId : undefined
      const entitled = owner === memberId || (!(resource?.type === '模型' && resource.scope !== 'organization')
        && capabilityMemberIds(dependencyId, resource?.allowedUserIds).includes(memberId))
      return !entitled || skillHasUnauthorizedDependency(dependencyId, memberId, visited)
    })
  }

  function canManageAssignments(id: string, source: ResourceAssignmentSource) {
    // MCP 服务授权与连接器插件的授权版本分开管理。
    if (source === 'admin-mcp') return canManageMcpServiceGrants(id)
    if (source === 'admin') return canDistributeResource(id) && !needsAuthorizationUpgrade(id)
    return canShareInPortal(id)
  }

  function validResourceAssignments(id: string, grants: ResourceGrant[], source: ResourceAssignmentSource) {
    const target = sharingTarget(id)
    if (!target || (target.kind === 'model' && target.item.scope !== 'organization')) return false
    const via = source === 'admin-mcp' ? 'admin' : source
    if (!canManageAssignments(id, source)) return false
    const keys = new Set<string>()
    const previous = resourceAssignments(id)
    if (((via === 'admin' && organizationResourceIssues(id).length) || (target.kind === 'connector' && target.item.status !== '正常')) && grants.some(grant => {
      const old = previous.find(existing => existing.subject === grant.subject && existing.id === grant.id)
      if (!old) return true
      if (memberGrantPermissions(grant).some(permission => !memberGrantPermissions(old).includes(permission))) return true
      return state.users.some(user => memberGrantPermissions(grant, user.id).some(permission => !memberGrantPermissions(old, user.id).includes(permission)))
    })) return false
    const levels = managedGrantLevels(target.kind)
    const validMemberPermissions = (permissions: ManagedResourcePermission[]) => Array.isArray(permissions)
      && permissions.every(permission => ['use', 'copy', 'edit'].includes(permission))
      && new Set(permissions).size === permissions.length && !(permissions.includes('use') && permissions.includes('copy'))
    for (const grant of grants) {
      const key = grant.subject + ':' + grant.id
      const original = previous.find(item => item.subject === grant.subject && item.id === grant.id)
      if (grant.sourceGroupIds !== undefined) {
        const ids = grant.sourceGroupIds
        if (grant.subject !== 'member' || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) return false
        if (!original && ids.some(id => !state.organizationGroups.some(group =>
          group.enabled && group.id === id && group.memberIds.includes(grant.id)))) return false
      }
      if (original && JSON.stringify(original.sourceGroupIds) !== JSON.stringify(grant.sourceGroupIds)) return false
      if (keys.has(key) || (!levels.includes(grant.permission)
        && !(target.kind === 'assistant' && grant.permission === 'copy' && original?.permission === 'copy'))) return false
      if (((via === 'portal' && target.kind === 'knowledge') || (target.kind === 'connector' && target.ownerId))
        && (grant.subject === 'everyone' || (grant.subject === 'member' && grant.id === target.ownerId))) return false
      keys.add(key)
      if ((grant.departmentPolicy && grant.subject !== 'department') || (grant.groupPolicy && grant.subject !== 'group')
        || (grant.everyonePolicy && grant.subject !== 'everyone')) return false
      const policy = memberGrantPolicy(grant)
      if (policy) {
        const members = policy.members ?? []
        if (!validMemberPermissions(policy.permissions) || !Array.isArray(members)
          || new Set(members.map(member => member.id)).size !== members.length
          || members.some(member => !state.users.some(user => user.id === member.id) || !validMemberPermissions(member.permissions))) return false
        // Single-level resources only support excluding individuals from an inherited grant.
        if (!['assistant', 'skill', 'knowledge'].includes(target.kind)
          && (policy.permissions.length !== 1 || policy.permissions[0] !== 'use' || members.some(member => member.permissions.length))) return false
        if (grant.subject === 'everyone' && managedPermissionLevel(policy.permissions) !== grant.permission) return false
        if (target.kind === 'knowledge' && [policy, ...members].some(entry =>
          entry.permissions.length > 1 || entry.permissions.includes('copy'))) return false

        const base = managedPermissionLevel(policy.permissions)
        const oldBase = original && memberGrantPermissions(original)[0]
        // Keep legacy grants on their original subjects without expanding their higher privileges.
        if (base && !levels.some(level => level === base) && (base !== oldBase || memberGrantPolicy(original)?.members?.some(member =>
          managedPermissionLevel(member.permissions) !== base && memberGrantPermissions(grant, member.id)[0] === base))) return false
        if (members.some(member => {
          const level = managedPermissionLevel(member.permissions)
          return level && !levels.some(allowed => allowed === level) && (!original || memberGrantPermissions(original, member.id)[0] !== level)
        })) return false
      }
      if (target.kind === 'assistant' || target.kind === 'skill') {
        if (!canDistributeEditors(id, via) && grant.subject !== 'member') {
          const editPolicy = (item?: ResourceGrant) => {
            const policy = memberGrantPolicy(item)
            if (!policy) return [false, []]
            const defaultEdit = policy.permissions.includes('edit')
            return [defaultEdit, (policy.members ?? []).filter(member => member.permissions.includes('edit') !== defaultEdit).map(member => member.id).sort()]
          }
          if (JSON.stringify(editPolicy(original)) !== JSON.stringify(editPolicy(grant))) return false
        }
      }
      if (target.kind === 'assistant' && grant.subject === 'everyone'
        && !target.item.grants?.some(existing => existing.subject === 'everyone' && existing.id === grant.id
          && existing.permission === grant.permission)) return false
      if (target.kind === 'skill' && grant.subject === 'everyone'
        && !resourceAssignments(id).some(existing => existing.subject === 'everyone' && existing.permission === grant.permission)) return false
      if (target.kind === 'tool' && grant.subject === 'everyone'
        && !resourceAssignments(id).some(existing => existing.subject === 'everyone')) return false
      if (target.kind === 'knowledge' && grant.subject === 'everyone' && !original) return false
      if ((grant.subject === 'everyone' && grant.id !== '*')
        || (grant.subject === 'member' && !state.users.some(user => user.id === grant.id))
        || (grant.subject === 'department' && !state.organizationDepartments.some(item => item.id === grant.id))
        || (grant.subject === 'group' && !state.organizationGroups.some(item => item.id === grant.id))) return false
      if (grant.subject !== 'everyone' && grant.subject !== 'member' && grant.subject !== 'department' && grant.subject !== 'group') return false
      if (grant.quota !== undefined && (target.kind !== 'model' || !Number.isSafeInteger(grant.quota) || grant.quota < 1
        || (grant.period !== 'day' && grant.period !== 'month'))) return false
    }
    if (!canDistributeEditors(id, via) && previous.some(grant => {
      const policy = memberGrantPolicy(grant)
      return (policy?.permissions.includes('edit') || policy?.members?.some(member => member.permissions.includes('edit')))
        && !grants.some(next => next.subject === grant.subject && next.id === grant.id)
    })) return false
    return true
  }

  function writeResourceAssignments(id: string, grants: ResourceGrant[], via: ResourceAssignmentSource, action = '更新资源使用权限') {
    if (!validResourceAssignments(id, grants, via)) return false
    return commitResourceAssignments(id, grants, action)
  }

  function commitResourceAssignments(id: string, grants: ResourceGrant[], action: string) {
    const target = sharingTarget(id)!
    const previous = resourceAssignments(id)
    const next = grants.map(grant => {
      const policy = memberGrantPolicy(grant)
      if (!policy) return { ...grant }
      return { ...grant, [grantPolicyField(grant)]: {
        permissions: policy.permissions.length ? [managedPermissionLevel(policy.permissions)!] : [],
        members: policy.members?.map(member => ({ id: member.id, permissions: memberGrantPermissions(grant, member.id) })),
      } }
    })
    if (target.kind === 'assistant') {
      const saved = new Map(previous.map(grant => [assistantGrantKey(grant), grant]))
      const actors = target.item.grantActors
      target.item.grantActors = Object.fromEntries(next.flatMap(grant => {
        const key = assistantGrantKey(grant)
        const actor = JSON.stringify(saved.get(key)) === JSON.stringify(grant) ? actors?.[key] : currentUser.value.id
        return actor ? [[key, actor]] : []
      }))
    }
    if (target.kind === 'extension' || target.kind === 'instance') state.organizationExtensionGrants[target.item.id] = next
    else target.item.grants = next
    if (target.kind === 'connector' && target.item.type === 'MCP') {
      // 最后一份授权撤回后，下一次授权按新授权处理。
      for (const user of state.users) {
        if (user.removedMcpIds?.includes(id) && !hasSavedCapabilityGrant(id, user.id, target.item.defaultAccess)) {
          user.removedMcpIds = user.removedMcpIds.filter(key => key !== id)
        }
      }
    }
    if (target.kind === 'tool') {
      target.item.scope = 'organization'
      target.item.ownerId = 'org'
      target.item.defaultAccess = false
    }
    if (target.kind === 'knowledge' && target.item.scope !== 'organization') target.item.scope = next.length ? 'shared' : 'personal'
    const direct = next.filter(grant => grant.subject === 'member').map(grant => grant.id)
    if (target.kind !== 'connector' && target.kind !== 'extension' && target.kind !== 'instance') {
      target.item.allowedUserIds = direct
      if (target.kind === 'workbench' || target.item.scope === 'organization') {
        for (const user of state.users) {
          const remaining = (state.organizationDirectGrants[user.id] ?? []).filter(value => value !== id)
          state.organizationDirectGrants[user.id] = direct.includes(user.id) ? [...remaining, id] : remaining
        }
      }
    }
    for (const group of state.organizationGroups) {
      const related = next.some(grant => grant.subject === 'group' && grant.id === group.id)
      if (related && !group.capabilityIds.includes(id)) group.capabilityIds.push(id)
      if (!related && group.capabilityIds.includes(id)) group.capabilityIds = group.capabilityIds.filter(value => value !== id)
    }
    const replacesExtensionDefaults = target.kind === 'extension' && target.item.grants === undefined
    if (JSON.stringify(previous) !== JSON.stringify(next) || replacesExtensionDefaults) {
      const subjectKey = (grant: ResourceGrant) => JSON.stringify([grant.subject, grant.id, grant.permission, memberGrantPolicy(grant), grant.sourceGroupIds])
      const previousKeys = new Set(previous.map(subjectKey))
      const nextKeys = new Set(next.map(subjectKey))
      const names = (items: ResourceGrant[]) => items.map(grant => resourceAssignmentSubject(grant).name
        + ((target.kind === 'assistant' || target.kind === 'skill' || target.kind === 'knowledge') && memberGrantPermissions(grant)[0]
          ? ` · ${managedPermissionLabels[memberGrantPermissions(grant)[0]!]}` : '')).join('、')
      const hasDetailedHistory = target.kind === 'assistant' || target.kind === 'skill' || target.kind === 'knowledge' || target.kind === 'extension'
      state.organizationChanges.unshift({
        id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: target.item.name,
        action,
        before: replacesExtensionDefaults ? '平台默认开通规则'
          : hasDetailedHistory ? names(previous.filter(grant => !nextKeys.has(subjectKey(grant)))) || '无' : previous.length + ' 项授权',
        after: replacesExtensionDefaults ? names(next) || '无使用权'
          : hasDetailedHistory ? names(next.filter(grant => !previousKeys.has(subjectKey(grant)))) || '无' : next.length + ' 项授权',
        targetId: id, targetType: target.kind === 'connector' ? 'connection' : 'capability',
      })
    }
    return true
  }

  function groupGrantChanges(group: OrganizationGroup, action: GroupAction, decision: GroupDecision) {
    const records = [...state.assistants, ...state.resources, ...state.workbenches,
      ...state.organizationConnections, ...state.personalMcpConnections]
    const ids = new Set([...group.capabilityIds, ...records.filter(item => item.grants?.some(grant => groupGrant(grant, group.id))).map(item => item.id)])
    for (const [id, grants] of Object.entries(state.organizationExtensionGrants)) {
      if (grants?.some(grant => groupGrant(grant, group.id))) ids.add(id)
    }
    return [...ids].flatMap(id => {
      const target = sharingTarget(id)
      // Personal MCP grants belong to the service owner, who may be a different demo account.
      const record = records.find(item => item.id === id)
      const before = target ? resourceAssignments(id) : record?.grants ?? state.organizationExtensionGrants[id] ?? []
      if (!before.some(grant => groupGrant(grant, group.id))) return []
      return [{ id, target, record, before, ...changeGroupGrants(before, group, action, decision) }]
    })
  }

  function groupActionImpact(groupId: string) {
    const group = state.organizationGroups.find(item => item.id === groupId)
    if (!group || !hasAdminPermission(currentUser.value, 'groups')) return []
    const changes = groupGrantChanges(group, 'delete', 'revoke')
    return state.users.flatMap(user => {
      const id = user.id
      const affected = changes.filter(change => change.affected.has(id))
      if (!affected.length) return []
      let effect: 'lost' | 'lower' | 'kept' = 'kept'
      for (const change of affected) {
        const level = (grants: ResourceGrant[]) => {
          const levels = grants.filter(grant => assignmentIncludes(grant, id)).flatMap(grant => memberGrantPermissions(grant, id))
          if (resourceEditorIds(change.id).includes(id)) levels.push('copy')
          if (change.target?.item.defaultAccess || legacyCapabilityRoles(change.id, id).length) levels.push('use')
          return managedPermissionLevel(levels)
        }
        const before = level(change.before)
        const after = level(change.grants)
        if (before && !after) { effect = 'lost'; break }
        if (before !== after) effect = 'lower'
      }
      return [{ name: user.name, effect }]
    })
  }

  function applyGroupAction(groupId: string, action: GroupAction, decision: GroupDecision) {
    const index = state.organizationGroups.findIndex(item => item.id === groupId)
    const group = state.organizationGroups[index]
    if (!group || !hasAdminPermission(currentUser.value, 'groups') || !['disable', 'delete'].includes(action)
      || !['keep', 'revoke'].includes(decision) || (action === 'disable' && !group.enabled)) return false
    const title = action === 'delete' ? '删除用户分组' : '停用用户分组'
    const handling = decision === 'keep' ? '保留已有权限' : '撤回本组授权'
    const changes = groupGrantChanges(group, action, decision)
    for (const { id, target, record, before, grants } of changes) {
      if (JSON.stringify(before) === JSON.stringify(grants)) continue
      if (target) commitResourceAssignments(id, grants, title + ' · ' + handling)
      else if (record) record.grants = grants
      else state.organizationExtensionGrants[id] = grants
    }
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      targetId: groupId, targetType: 'group', target: group.name, action: title, before: group.enabled ? '已启用' : '已停用',
      after: (action === 'delete' ? '已删除' : '已停用') + ' · ' + handling, relatedIds: [...group.memberIds, ...changes.map(item => item.id)] })
    if (action === 'delete') state.organizationGroups.splice(index, 1)
    else group.enabled = false
    return true
  }

  function saveResourceAssignments(id: string, grants: ResourceGrant[], source: ResourceAssignmentSource, options: ResourceAssignmentOptions = {}) {
    if (options.expectedGrants !== undefined && options.expectedGrants !== JSON.stringify(resourceAssignments(id))) return false
    const via = source === 'admin-mcp' ? 'admin' : source
    if (!validEditorChange(id, via, options.editors) || !writeResourceAssignments(id, grants, source)) return false
    writeEditors(id, options.editors)
    return true
  }

  function effectiveAssignmentMembers(id: string, grants: ResourceGrant[], editorIds = resourceEditorIds(id)) {
    const target = sharingTarget(id)
    return state.users.filter(user => user.status !== 'disabled'
      && (target?.kind !== 'assistant' || !target.item.dismissedMemberIds?.includes(user.id))
      && (target?.kind !== 'knowledge' || !user.removedKnowledgeIds?.includes(id))
      && (target?.kind !== 'connector' || !user.removedMcpIds?.includes(id))
      && (target?.kind !== 'skill' || !user.removedSkillIds?.includes(id)) && (target?.item.defaultAccess === true
      || editorIds.includes(user.id) || legacyCapabilityRoles(id, user.id).length > 0
      || grants.some(grant => assignmentMatches(grant, user.id))))
  }

  function skillGrantImpact(id: string, draft: ResourceGrant[], editorIds = resourceEditorIds(id)) {
    const skill = state.resources.find(item => item.id === id && item.type === '技能')
    if (!skill) return []
    const saved = resourceAssignments(id)
    const savedEditors = resourceEditorIds(id)
    const before = new Set(effectiveAssignmentMembers(id, saved, savedEditors).map(member => member.id))
    const after = new Set(effectiveAssignmentMembers(id, draft, editorIds).map(member => member.id))
    const label = (memberId: string, grants: ResourceGrant[], members: Set<string>, editors: string[]) => {
      if (resourceRemovedForMember(id, memberId)) return '无授权'
      if ((skill.scope !== 'organization' && skillOwner(skill) === memberId) || editors.includes(memberId)) return managedPermissionLabels.edit
      const level = managedPermissionLevel(grants.filter(grant => assignmentMatches(grant, memberId)).flatMap(grant => memberGrantPermissions(grant, memberId)))
      return level ? managedPermissionLabels[level] : members.has(memberId) ? managedPermissionLabels.use : '无授权'
    }
    return state.users.filter(member => member.status !== 'disabled').flatMap(member => {
      const from = label(member.id, saved, before, savedEditors)
      const to = label(member.id, draft, after, editorIds)
      return from === to ? [] : [{ id: member.id, name: member.name, before: from, after: to }]
    })
  }

  function runtimeBinding(id: string, memberId = currentUser.value.id, configuration?: AssistantRuntimeConfiguration,
    assistant?: Assistant | null, path = new Set<string>()): RuntimeBinding {
    const canonicalId = canonicalBindingId(id)
    const instance = extensionInstances.value.get(canonicalId)
    if (instance) {
      const { type, extensionId } = instance
      if (!activeMemberIds.value.has(memberId) || !matchingAssignments(extensionId, memberId).length || !matchingAssignments(canonicalId, memberId).length) {
        return { id: canonicalId, type, status: '未授权', reason: '当前成员未获得该资源或对应资源扩展的使用权。', canUse: false }
      }
      if (agentResourceSuspended(canonicalId)) return { id: canonicalId, type, name: instance.name, status: '停用', reason: '资源已停用。', canUse: false }
      const available = extensionAvailableForMember(extensionId, memberId)
      return { id: canonicalId, type, name: instance.name, status: available ? '可用' : '未连接', canUse: available,
        reason: available ? '' : '对应资源扩展当前不可用。' }
    }
    const connection = state.organizationConnections.find(item => item.id === canonicalId && item.type !== '模型')
      ?? state.personalMcpConnections.find(item => item.id === canonicalId)
    if (connection) {
      const access = connectorAccess(canonicalId, memberId)
      return { id: canonicalId, type: '连接器', name: access.hasUsePermission ? connection.name.replace(/（演示）$/, '') : undefined,
        status: !access.hasUsePermission ? '未授权' : access.canBind ? '可用' : connection.status === '已停用' ? '停用' : '未连接',
        reason: access.reason, canUse: access.canBind }
    }
    const resource = state.resources.find(item => item.id === canonicalId)
    const type = resource?.type ?? configuration?.bindingTypes?.[canonicalId]
    if (!resource) return { id: canonicalId, type, status: '已删除', reason: '资源已删除或引用已失效，本轮不使用。', canUse: false }
    const creatorTool = resource.type === '工具' && assistant !== undefined
    const viewerRights = resourceAccess(resource.id, memberId)
    const base = { id: canonicalId, type: resource.type, name: viewerRights.hasUsePermission ? resource.name : undefined }
    const creatorId = creatorTool && assistant ? assistantCreatorId(assistant) : undefined
    if (creatorTool && (!creatorId || !activeMemberIds.value.has(creatorId))) {
      return { ...base, status: '未授权', reason: '助理创建人不可用，暂无法调用此工具。', canUse: false }
    }
    const rights = creatorId && creatorId !== memberId ? resourceAccess(resource.id, creatorId) : viewerRights
    if (!rights.hasUsePermission) return { ...base, status: '未授权', canUse: false,
      reason: creatorTool ? '助理创建人未获得此工具的使用权。' : '未获得该资源的使用权，本轮不使用。' }
    if (resource.status === '停用') return { ...base, status: '停用', reason: '资源已停用，本轮不使用。', canUse: false }
    if (resource.status !== '可用') return { ...base, status: '未连接', reason: '资源尚未就绪，本轮不使用。', canUse: false }
    if (resource.type === '技能') {
      if (path.has(resource.id)) return { ...base, status: '未连接', reason: '技能依赖存在循环，本轮跳过。', canUse: false }
      const ownNodes = nodes.value.map(node => node.id === resource.id ? { ...node, dependencies: [] } : node)
      if (dependencyIssues(resource.id, ownNodes, state.organizationConnections, state.organizationPlugins, memberId).length) {
        return { ...base, status: '未连接', reason: '技能接入或插件尚未就绪，本轮跳过。', canUse: false }
      }
      const dependencies = configuration?.skills?.[resource.id]?.dependencyIds ?? resource.dependencyIds ?? []
      const nextPath = new Set(path).add(resource.id)
      if (dependencies.some(dependency => !runtimeBinding(dependency, memberId, configuration, assistant, nextPath).canUse)) {
        return { ...base, status: '未连接', reason: '技能依赖未授权或不可用，本轮跳过该技能。', canUse: false }
      }
      return { ...base, status: '可用', reason: '', canUse: true }
    }
    const reason = creatorTool && !viewerRights.hasUsePermission ? '助理创建人的工具接入尚未就绪，本轮不使用。'
      : rights.unavailableReason ?? '资源连接或插件尚未就绪，本轮不使用。'
    return { ...base, status: rights.canUse ? '可用' : '未连接', reason: rights.canUse ? '' : reason, canUse: rights.canUse }
  }

  function transferResourceOwnership(ids: string[], memberId: string, retain: boolean) {
    if (currentUser.value.role !== 'admin' || !ids.length || new Set(ids).size !== ids.length
      || !activeMemberIds.value.has(memberId)) return false
    const items = ids.map(id => {
      const assistant = state.assistants.find(item => item.id === id)
      const skill = state.resources.find(item => item.id === id && item.type === '技能')
      const previousOwner = assistant ? assistantOwner(assistant) : skill ? skillOwner(skill) : undefined
      const grants = resourceAssignments(id).map(grant => ({ ...grant }))
      if (retain && previousOwner && previousOwner !== memberId && state.users.some(user => user.id === previousOwner)
        && !grants.some(grant => grant.subject === 'member' && grant.id === previousOwner)) grants.push({ subject: 'member', id: previousOwner, permission: 'use' })
      return { id, assistant, skill, previousOwner, grants }
    })
    if (items.some(item => (!item.assistant && !item.skill) || (item.assistant ?? item.skill)?.scope === 'organization'
      || !validResourceAssignments(item.id, item.grants, 'admin'))) return false
    for (const item of items) {
      if (item.previousOwner === memberId) continue
      if (item.assistant) {
        item.assistant.creatorId ??= item.assistant.userId
        item.assistant.userId = memberId
        item.assistant.dismissedMemberIds = item.assistant.dismissedMemberIds?.filter(id => id !== memberId)
      }
      if (item.skill) item.skill.ownerId = memberId
      if (retain) writeResourceAssignments(item.id, item.grants, 'admin', '移交后保留原归属人使用权')
    }
    return true
  }

  function canCopySkill(id: string) {
    return resourceAccess(id).canCopy
  }

  function canCopyAssistant(id: string, memberId = currentUser.value.id) {
    const assistant = state.assistants.find(item => item.id === id)
    if (!assistant || assistant.suspended || !activeMemberIds.value.has(memberId)) return false
    if (assistant.scope === 'organization') return matchingAssignments(id, memberId).some(grant => grant.permission === 'copy')
    return assistant.userId === memberId && (assistant.creatorId ?? assistant.userId) === memberId
      && !assistant.id.startsWith(personalGeneralAssistantPrefix)
  }

  function copyAssistant(id: string) {
    if (!canCopyAssistant(id)) return
    const source = state.assistants.find(item => item.id === id)!
    const available = new Map(assistantBindableResources.value.filter(item => item.status === '可用').map(item => [item.id, item]))
    const bindings = assistantResourceIds(source.resourceIds, source.modelId)
    const resourceIds = bindings.filter(resourceId => personalBindingEnabled(resourceId) && (available.has(resourceId)
      || (assistantExtensionInstances.has(resourceId) && runtimeBinding(resourceId).canUse)))
    const disabledSkillIds = (source.disabledSkillIds ?? []).map(canonicalBindingId).filter(resourceId => available.get(resourceId)?.type === '技能')
    const configuration = savePersonalAssistant({
      name: source.name.slice(0, 55) + '（副本）', description: source.description, icon: source.icon, instructions: source.instructions,
      resourceIds, disabledSkillIds, disabledCapabilityIds: source.disabledCapabilityIds,
      disabledBuiltinToolIds: source.disabledBuiltinToolIds,
      disabledExtensionToolIds: source.disabledExtensionToolIds, allowedUserIds: [],
    })
    if (!configuration) return
    return { configuration, omittedBindings: bindings.length - resourceIds.length + (source.disabledSkillIds?.length ?? 0) - disabledSkillIds.length }
  }

  function copySkill(id: string) {
    if (!canCopySkill(id)) return
    const source = state.resources.find(item => item.id === id)!
    // Copy the complete supported payload, including unfamiliar package content, but never its authority.
    const copy: Resource = JSON.parse(JSON.stringify(source))
    for (const key of ['editorIds', 'maintainerId', 'publisherIds', 'packageKey', 'defaultAccess', 'grants', 'versionSnapshots',
      'publishedVersion', 'activeVersion', 'availableVersions', 'releases', 'versions', 'statusBeforeSuspension', 'personalCredentialRef', 'personalEndpoint', 'skillImportedFromZip']) {
      delete (copy as unknown as Record<string, unknown>)[key]
    }
    Object.assign(copy, { id: makeId('resource'), name: source.name.slice(0, 55) + '（副本）', ownerId: currentUser.value.id,
      scope: 'personal', status: '可用', allowedUserIds: [], grants: [], discoverable: false,
      skillSlug: uniqueSkillSlug((source.skillSlug ?? 'skill').slice(0, 50) + '-copy', currentUser.value.id) })
    state.resources.push(copy)
    return copy
  }

  function resourceRemovedForMember(id: string, memberId: string) {
    const member = memberId === currentUser.value.id ? currentUser.value : state.users.find(user => user.id === memberId)
    return member?.removedSkillIds?.includes(id) === true || member?.removedKnowledgeIds?.includes(id) === true
      || member?.removedMcpIds?.includes(id) === true
  }

  function dismissSharedResource(id: string, type: '技能' | '知识') {
    const item = state.resources.find(resource => resource.id === id && resource.type === type)
    const actor = currentUser.value
    if (!item || (item.scope !== 'organization' && item.ownerId === actor.id)) return false
    if (type === '知识' && !canUseKnowledgeEngine()) return false
    const rights = resourceAccess(id)
    if (!rights.hasUsePermission && !rights.canEdit) return false

    return updateDismissal(item, type, actor.id, true)
  }

  const dismissalOptions = {
    技能: { key: 'removedSkillIds', remove: '成员移除授权技能', restore: '恢复成员的技能授权' },
    知识: { key: 'removedKnowledgeIds', remove: '成员移除共享知识库', restore: '恢复成员的知识库授权' },
    MCP: { key: 'removedMcpIds', remove: '成员移除授权 MCP 服务', restore: '恢复成员的 MCP 授权' },
  } as const

  function updateDismissal(item: { id: string; name: string }, type: keyof typeof dismissalOptions, memberId: string, removed: boolean) {
    const { id } = item
    const { key, remove, restore } = dismissalOptions[type]
    const users = state.users.map(user => user.id === memberId
      ? { ...user, [key]: removed ? [...(user[key] ?? []), id] : user[key]?.filter(resourceId => resourceId !== id) } : user)
    const organizationChanges: AdminChange[] = [{
      id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: item.name, targetId: id,
      targetType: 'capability', action: removed ? remove : restore, before: removed ? '已获授权' : '本人已移除',
      after: removed ? '本人已移除' : users.find(user => user.id === memberId)?.name ?? memberId,
    }, ...state.organizationChanges]
    const changes = { users, organizationChanges }
    if (!persistState({ ...state, ...changes })) return false
    Object.assign(state, changes)
    return true
  }

  function restoreDismissedResource(id: string, memberId: string, via: ResourceAssignmentSource, type: '技能' | '知识' | 'MCP') {
    const target = sharingTarget(id)
    if (!target || !resourceRemovedForMember(id, memberId) || !activeMemberIds.value.has(memberId)) return false
    if (type === 'MCP') {
      if (target.kind !== 'connector' || target.item.type !== 'MCP' || target.item.status !== '正常'
        || !canManageAssignments(id, via) || (via !== 'portal' && organizationResourceIssues(id).length)) return false
    } else if ((target.kind !== 'skill' && target.kind !== 'knowledge') || target.item.type !== type
      || !(via === 'admin' ? canDistributeResource(id) : canDistributeEditors(id, 'portal'))) return false
    const item = target.item
    if (!hasSavedCapabilityGrant(id, memberId, item.defaultAccess)) return false

    return updateDismissal(item, type, memberId, false)
  }

  function deleteSkill(id: string, via: 'portal' | 'admin') {
    const item = state.resources.find(resource => resource.id === id && resource.type === '技能')
    const actor = currentUser.value
    if (!item || actor.status === 'disabled' || !(via === 'admin' ? actor.role === 'admin'
      : item.scope !== 'organization' && item.ownerId === actor.id)) return false

    return deleteResourceAndGrants(item, via === 'portal' ? '删除个人技能' : '删除资源')
  }

  function deleteKnowledgeLibrary(id: string, via: 'portal' | 'admin', confirmedName: string) {
    const item = state.resources.find(resource => resource.id === id && resource.type === '知识')
    if (!item || !confirmedName || item.name !== confirmedName || !canDistributeEditors(id, via)) return false
    return deleteResourceAndGrants(item, via === 'portal' ? '删除个人知识库' : '删除企业知识库')
  }

  function deleteOrganizationModel(id: string) {
    const item = state.resources.find(resource => resource.id === id && resource.type === '模型' && resource.scope === 'organization')
    return !!item && deleteResourceAndGrants(item, '删除企业模型')
  }

  function deleteResourceAndGrants(item: Resource, action: string) {
    const { id } = item
    if (item.scope === 'organization' && resourceRemovalIssue(id)) return false
    const key = item.type === '技能' ? 'removedSkillIds' : item.type === '模型' ? 'removedModelIds' : 'removedKnowledgeIds'
    const withoutResource = (ids: string[]) => ids.filter(value => value !== id)
    const resources = state.resources.filter(resource => resource.id !== id)
    const organizationGroups = state.organizationGroups.map(group => group.capabilityIds.includes(id)
      ? { ...group, capabilityIds: withoutResource(group.capabilityIds) } : group)
    const organizationPlugins = state.organizationPlugins.map(plugin => plugin.capabilityIds.includes(id)
      ? { ...plugin, capabilityIds: withoutResource(plugin.capabilityIds) } : plugin)
    const organizationRoleAssignments = state.organizationRoleAssignments.map(assignment => assignment.capabilityIds.includes(id)
      ? { ...assignment, capabilityIds: withoutResource(assignment.capabilityIds) } : assignment)
    const organizationDirectGrants = Object.fromEntries(Object.entries(state.organizationDirectGrants)
      .map(([memberId, ids]) => [memberId, withoutResource(ids)]))
    const users = state.users.map(user => {
      const updated = user[key]?.includes(id) ? { ...user, [key]: withoutResource(user[key]) } : user
      return item.type === '模型' && updated.defaultModelId === id ? { ...updated, defaultModelId: undefined } : updated
    })
    const organizationChanges: AdminChange[] = [{
      id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: item.name, targetId: id,
      targetType: 'capability', action, before: item.name, after: '已删除',
    }, ...state.organizationChanges]
    const changes = { resources, users, organizationGroups, organizationPlugins, organizationRoleAssignments, organizationDirectGrants, organizationChanges }
    if (!persistState({ ...state, ...changes })) return false
    Object.assign(state, changes)
    return true
  }

  function uniqueSkillSlug(base: string, ownerId: string, exceptId?: string) {
    let slug = base
    let suffix = 2
    while (state.resources.some(item => item.type === '技能' && (item.scope === 'organization' ? ownerId === 'org' : item.ownerId === ownerId)
      && item.id !== exceptId && item.skillSlug === slug)) slug = `${base}-${suffix++}`
    return slug
  }

  function assistantOwner(item: Assistant) {
    return item.userId === 'org' ? item.maintainerId ?? (item.editorIds ? item.userId : state.users.find(user => user.role === 'admin')?.id) : item.userId
  }
  function assistantDismissedForMember(id: string, memberId = currentUser.value.id) {
    return state.assistants.find(item => item.id === id)?.dismissedMemberIds?.includes(memberId) === true
  }

  function assistantGrantDetails(item: Assistant, memberId = currentUser.value.id) {
    const owner = item.scope !== 'organization' ? state.users.find(user => user.id === item.userId) : undefined
    const sources = capabilityGrantSources(item.id, memberId)
    const assignments = matchingAssignments(item.id, memberId)
    const hasUsePermission = capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)
    const permissions = grantSummaryLabels('assistant', { hasUsePermission })
    const actors = assignments.map(grant => item.grantActors?.[assistantGrantKey(grant)]).filter(Boolean)
    const assigners = state.users.filter(user => actors.includes(user.id)).map(user => user.name)
    const origin = item.scope === 'organization' ? '组织分配' : owner ? `${owner.name}共享` : '成员共享'
    const ownerName = item.scope === 'organization' ? '企业组织' : owner?.name ?? '归属人'
    const authorizationLabel = `${ownerName} 授权`
    return { ownerName, authorizationLabel,
      sources: [...new Set([origin, ...sources])], assigners: [...new Set(assigners)], permissions }
  }

  function assistantAuthorizedMemberCount(id: string) {
    const item = state.assistants.find(assistant => assistant.id === id)
    if (!item) return 0
    const members = capabilityMemberIds(id, item.allowedUserIds)
    return item.scope === 'organization' ? members.length : members.filter(memberId => memberId !== item.userId).length
  }

  function dismissSharedAssistant(id: string) {
    const item = state.assistants.find(assistant => assistant.id === id)
    const member = currentUser.value.id
    if (!item || (item.scope !== 'organization' && item.userId === member)
      || !capabilityMemberIds(id, item.allowedUserIds).includes(member)) return false
    item.dismissedMemberIds = [...(item.dismissedMemberIds ?? []), member]
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      target: item.name, targetId: id, targetType: 'capability', action: '成员移除共享助理', before: '已获授权', after: '已移除' })
    return true
  }

  function restoreDismissedAssistant(id: string, memberId: string, via: 'portal' | 'admin') {
    const item = state.assistants.find(assistant => assistant.id === id)
    if (!item?.dismissedMemberIds?.includes(memberId) || !activeMemberIds.value.has(memberId)
      || !(via === 'admin' ? canDistributeResource(id) : canDistributeEditors(id, via))) return false
    if (!hasSavedCapabilityGrant(id, memberId, item.defaultAccess)) return false
    item.dismissedMemberIds = item.dismissedMemberIds.filter(member => member !== memberId)
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      target: item.name, targetId: id, targetType: 'capability', action: '恢复成员的助理授权',
      before: '已移除', after: state.users.find(user => user.id === memberId)?.name ?? memberId })
    return true
  }

  function hasSavedCapabilityGrant(id: string, memberId: string, defaultAccess?: boolean) {
    return defaultAccess || resourceEditorIds(id).includes(memberId) || legacyCapabilityRoles(id, memberId).length > 0
      || resourceAssignments(id).some(grant => assignmentMatches(grant, memberId))
  }

  function removeAssistant(id: string, via: 'portal' | 'admin', confirmedName: string) {
    const item = state.assistants.find(assistant => assistant.id === id)
    if (!item || !confirmedName || confirmedName !== item.name) return false
    if (!(via === 'admin' ? currentUser.value.role === 'admin'
      : item.scope !== 'organization' && item.userId === currentUser.value.id)) return false
    if (item.scope === 'organization' && resourceRemovalIssue(id)) return false
    state.retiredAssistants = [...(state.retiredAssistants ?? []), item]
    state.assistants = state.assistants.filter(assistant => assistant.id !== id)
    for (const group of state.organizationGroups) group.capabilityIds = group.capabilityIds.filter(value => value !== id)
    for (const plugin of state.organizationPlugins) plugin.capabilityIds = plugin.capabilityIds.filter(value => value !== id)
    for (const user of state.users) {
      const grants = state.organizationDirectGrants[user.id]
      if (grants?.includes(id)) state.organizationDirectGrants[user.id] = grants.filter(value => value !== id)
    }
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      target: item.name, targetId: id, targetType: 'capability', action: '删除助理', before: item.name, after: '已删除' })
    return true
  }
  function skillOwner(item: Resource) {
    return item.ownerId === 'org' ? item.maintainerId ?? (item.editorIds ? item.ownerId : state.users.find(user => user.role === 'admin')?.id) : item.ownerId
  }

  function skillCatalogAccess(item: Resource, memberId = currentUser.value.id) {
    const { isOwner, ownerId, canCopy, hasUsePermission, hasCopyPermission, sources } = resourceAccess(item.id, memberId)
    const owned = item.scope !== 'organization' && isOwner
    const ownerName = item.scope === 'organization' ? '企业组织' : state.users.find(user => user.id === ownerId)?.name ?? '归属人'
    const permissions = grantSummaryLabels('skill', { hasUsePermission, hasCopyPermission })
    const grant = owned ? undefined : {
      authorizationLabel: `${ownerName} 授权`,
      permissions: permissions.length ? permissions : ['可查阅'],
    }
    return { owned, ownerId, canCopy, sources, grant }
  }

  function portalAssistantsFor(memberId: string) {
    const owned: Assistant[] = []
    const shared: Assistant[] = []
    for (const item of state.assistants) {
      if (item.scope !== 'organization' && item.userId === memberId) owned.push(item)
      else if (!item.suspended && capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)
        && (!item.deployment || !conversationAssistantIssue(item.id, memberId))) shared.push(item)
    }
    return { owned, shared }
  }
  const portalAssistants = computed(() => portalAssistantsFor(currentUser.value.id))
  const myAssistants = computed(() => portalAssistants.value.owned)
  const editableAssistants = computed(() => state.assistants.filter(item => canEditResourceConfiguration(item.id)))
  const sharedAssistants = computed(() => portalAssistants.value.shared)
  const organizationAssistants = computed(() => hasAdminPermission(currentUser.value, 'assistant')
    ? state.assistants.filter(item => item.scope === 'organization') : [])
  const visibleAssistants = computed<Assistant[]>(() => [...myAssistants.value, ...sharedAssistants.value])
  const preferredAssistantId = computed(() => myAssistants.value.find(item => item.id === resolveAssistantId('default'))?.id
    ?? visibleAssistants.value[0]?.id ?? '')
  const myFiles = computed(() => recentFirst(state.files.filter(file => file.userId === currentUser.value.id)))
  const myFolders = computed(() => recentFirst(state.workspaceFolders.filter(folder => folder.userId === currentUser.value.id)))
  function visibleResourcesFor(memberId: string, type?: Resource['type']) {
    return state.resources.flatMap<Resource>(item => {
      if ((type && item.type !== type) || (item.type === '模型' && !isPortalModel(item))
        || (item.type === '知识' && !canUseKnowledgeEngine(memberId))) return []
      const rights = resourceAccess(item.id, memberId)
      if (!rights.hasUsePermission) return []
      const connection = state.organizationConnections.find(value => value.id === capabilityConnectionId(item))
      if (item.type === 'MCP' && connection && capabilitySuspended(connection.id)) return []
      if (item.type === 'MCP' && connection?.grants !== undefined
        && !capabilityMemberIds(connection.id).includes(memberId)) return { ...item, status: '未连接' as const }
      const snapshot = item.scope === 'organization' && !['技能', '模型', '知识'].includes(item.type) ? item.versionSnapshots?.[activeCapabilityVersion(item) ?? ''] : undefined
      let resource = snapshot ? { ...item, name: snapshot.name, description: snapshot.description } : item
      if (item.type === '技能' && !rights.canEdit) {
        // Recipients see the usage card, not the skill's editable body or package payload.
        resource = { id: item.id, name: item.name, description: item.description, type: item.type,
          scope: item.scope, ownerId: item.ownerId, status: item.status, allowedUserIds: [], skillSlug: item.skillSlug }
      }
      return (item.scope === 'organization' || item.type === '技能' || item.type === 'MCP' || item.type === '知识') && item.status === '可用' && !rights.canUse
        ? { ...resource, status: '未连接' as const, unavailableReason: rights.unavailableReason } : resource
    })
  }
  const visibleResources = computed(() => visibleResourcesFor(currentUser.value.id))
  function catalogResourcesFor(memberId: string, type?: Resource['type']) {
    const visible = memberId === currentUser.value.id && !type ? visibleResources.value : visibleResourcesFor(memberId, type)
    if (type && type !== '技能') return visible
    return [...visible, ...state.resources.filter(item => item.type === '技能' && hasResourceEditPermission(item.id, memberId)
      && !resourceAccess(item.id, memberId).hasUsePermission)]
  }
  const catalogResources = computed(() => catalogResourcesFor(currentUser.value.id))
  function modelUsage(memberId: string, id: string, period: NonNullable<ResourceGrant['period']>) {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), period === 'day' ? now.getDate() : 1).getTime()
    return state.conversations.reduce((sum, conversation) => sum + (conversation.userId === memberId
      ? conversation.messages.reduce((used, message) => used + (message.model?.id === id && Date.parse(message.createdAt) >= start
        ? message.estimatedTokens ?? 0 : 0), 0) : 0), 0)
  }

  function modelRemovedForMember(id: string, memberId = currentUser.value.id) {
    const member = memberId === currentUser.value.id ? currentUser.value : state.users.find(user => user.id === memberId)
    return member?.removedModelIds?.includes(id) === true
  }

  function removeMyModel(id: string, action: 'delete' | 'remove') {
    const model = state.resources.find(item => item.id === id && item.type === '模型')
    const member = currentUser.value
    if (!model || !isPortalModel(model) || !resourceAccess(id).hasUsePermission) return false
    const personal = model.scope !== 'organization'
    if (action === 'delete' ? !personal || model.ownerId !== member.id : personal) return false

    const resources = personal ? state.resources.filter(item => item.id !== id) : state.resources
    const users = state.users.map(user => user.id === member.id ? {
      ...user,
      defaultModelId: user.defaultModelId === id ? undefined : user.defaultModelId,
      ...(!personal ? { removedModelIds: [...(user.removedModelIds ?? []), id] } : {}),
    } : user)
    const changes: AdminChange[] = [{
      id: makeId('admin-change'), at: nowIso(), actor: member.name, target: model.name, targetId: id, targetType: 'capability',
      action: personal ? '删除个人模型' : '成员移除授权模型',
      before: model.name, after: personal ? '已删除' : '本人已移除',
    }, ...state.organizationChanges]
    if (!persistState({ ...state, resources, users, organizationChanges: changes })) return false
    if (personal) state.resources = resources
    state.users = users
    state.organizationChanges = changes
    return true
  }

  function modelQuota(id: string, memberId = currentUser.value.id, desired = 1) {
    const item = state.resources.find(resource => resource.id === id && resource.type === '模型')
    const rights = resourceAccess(id, memberId)
    const grants = matchingAssignments(id, memberId)
    const unlimited = rights.isOwner || item?.defaultAccess === true || legacyCapabilityRoles(id, memberId).length > 0
      || !grants.length || grants.some(grant => grant.quota === undefined)
    const periods = ['day', 'month'] as const
    const limits = periods.flatMap(period => {
      const values = grants.filter(grant => grant.quota !== undefined && (grant.period ?? 'month') === period).map(grant => grant.quota!)
      if (!values.length) return []
      const limit = Math.max(...values)
      const used = modelUsage(memberId, id, period)
      const now = new Date()
      const reset = period === 'day' ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) : new Date(now.getFullYear(), now.getMonth() + 1, 1)
      return [{ period, limit, used, remaining: Math.max(0, limit - used), resetAt: reset.toISOString() }]
    })
    const allowed = rights.canUse && (unlimited || limits.some(limit => limit.remaining >= desired))
    const summary = unlimited ? '不限额' : limits.map(limit => `${limit.period === 'day' ? '每日' : '每月'} ${limit.used.toLocaleString()} / ${limit.limit.toLocaleString()}`).join(' · ')
    const reason = !rights.hasUsePermission ? '未获得此模型的使用权。' : !rights.canUse ? '模型已停用或连接未就绪。'
      : !allowed ? 'Token 额度不足，请选择其他模型或等待额度恢复。' : ''
    return { unlimited, limits, allowed, summary, reason }
  }

  const availableComposerModels = computed(() => visibleResources.value.filter(item => isConversationModel(item)
    && item.status === '可用' && modelQuota(item.id).allowed))

  function modelSelectionForMember(memberId: string, modelId?: string, desired = 1) {
    if (modelId) {
      const visible = state.resources.find(item => item.id === modelId && item.type === '模型' && resourceAccess(item.id, memberId).hasUsePermission)
      if (visible && !isConversationModel(visible)) return { model: undefined, reason: '请选择可用于会话的对话模型。' }
      const quota = modelQuota(modelId, memberId, desired)
      const model = visible && quota.allowed ? { id: visible.id, name: visible.name } : undefined
      return { model, reason: model ? '' : quota.reason || '指定模型已失效，请重新选择模型。' }
    }
    const candidates = state.resources.filter(item => isConversationModel(item) && modelQuota(item.id, memberId, desired).allowed)
    const chosen = candidates.find(item => item.id === state.users.find(user => user.id === memberId)?.defaultModelId) ?? candidates[0]
    return { model: chosen ? { id: chosen.id, name: chosen.name } : undefined,
      reason: chosen ? '' : '暂无可用模型，请联系管理员分配公共模型、接入个人模型或等待额度恢复。' }
  }

  function modelSelectionStatus(modelId?: string, desired = 1) {
    return modelSelectionForMember(currentUser.value.id, modelId, desired)
  }

  function resolveComposerModel(modelId?: string, estimatedTokens = 1): ComposerModel | undefined {
    return modelSelectionStatus(modelId, estimatedTokens).model
  }

  function setDefaultModel(id: string) {
    if (!availableComposerModels.value.some(item => item.id === id)) return false
    currentUser.value.defaultModelId = id
    return true
  }

  function authorizedModel(id: string) {
    const model = visibleResources.value.find(item => item.id === id && item.type === '模型' && item.scope === 'organization')
    if (!model) return
    const connectionId = capabilityConnectionId(model)
    const connection = state.organizationConnections.find(item => item.id === connectionId && item.type === '模型')
    return { model, connection }
  }

  function authorizedModelConfig(id: string) {
    const target = authorizedModel(id)
    if (target) return modelConfigForDisplay(target.model, target.connection)
  }

  // 模拟组织侧凭资源 ID 测试，重新校验当前授权，不修改连接、模型状态或用量。
  function testAuthorizedModel(id: string) {
    const target = authorizedModel(id)
    if (!target) return '当前账号无权测试该模型。'
    const { model, connection } = target
    if (model.status === '停用' || connection?.status === '已停用') return '企业模型已停用，请联系管理员。'
    if (!connection || modelIdentifierIssue(model.modelIdentifier ?? '') || !validResourceEndpoint(connection.endpoint)
      || !validModelProtocol(connection.modelProtocol ?? model.modelProtocol ?? 'openai-chat')
      || (connection.credentialMode === 'organization' && !connection.credentialRef)
      || (connection.credentialMode === 'member' && !connection.memberCredentialRefs?.[currentUser.value.id])) {
      return '企业模型接入配置不完整，请联系管理员。'
    }
    if (model.status !== '可用' || model.modelChecked === false || connection.status !== '正常') {
      return '连接测试未通过，请联系管理员检查企业模型。'
    }
    return ''
  }

  function testPersonalModel(id: string) {
    const model = state.resources.find(item => item.id === id && item.type === '模型' && item.scope !== 'organization' && item.ownerId === currentUser.value.id)
    if (!model || model.statusBeforeSuspension !== undefined) return '模型已被管理员停用或当前账号无权维护。'
    if (!model.modelIdentifier || !model.modelProtocol) return '请先填写模型 ID 和接口协议。'
    const issue = modelIdentifierIssue(model.modelIdentifier)
      || modelConnectionIssue(model.personalEndpoint ?? '', model.modelProtocol, !!model.personalCredentialRef)
    if (issue) return issue
    model.status = '可用'
    return ''
  }

  const personalConversations = computed(() => orderConversationsByActivity(state.conversations.filter(item => item.userId === currentUser.value.id)))
  function visibleEmployeesFor(memberId: string) {
    return state.employees.filter(item => item.status === 'published' && item.allowedUserIds.includes(memberId)
      && capabilityVersions(item).some(version => version === activeCapabilityVersion(item))).map(activeConfiguration)
  }
  const visibleEmployees = computed(() => visibleEmployeesFor(currentUser.value.id))

  function portalReferencesFor(memberId: string, id: string, connector: boolean) {
    const self = memberId === currentUser.value.id
    const assistants = self ? myAssistants.value : portalAssistantsFor(memberId).owned
    const references = assistants.filter(item => item.resourceIds.some(key => (connector ? canonicalBindingId(key) : key) === id))
      .map(item => ({ id: item.id, name: item.name, kind: connector ? '引用此连接插件的助理' : '引用此资产的助理', target: 'assistant' as const }))
    if (connector) {
      const resources = self ? visibleResources.value : visibleResourcesFor(memberId)
      const related = resources.filter(item => item.connectionId === id)
        .map(item => ({ id: item.id, name: item.name, kind: `关联${item.type}`, target: 'resource' as const, type: item.type }))
      return [...related, ...references]
    }
    const employees = self ? visibleEmployees.value : visibleEmployeesFor(memberId)
    return [...references, ...employees.filter(item => item.resourceIds.includes(id))
      .map(item => ({ id: item.id, name: item.name, kind: '引用此资产的 AI 员工', target: 'employee' as const }))]
  }
  const employeeThreads = computed(() => recentFirst(state.threads.filter(item => item.userId === currentUser.value.id && visibleEmployees.value.some(employee => employee.id === item.employeeId))))
  const myTasks = computed(() => recentFirst(state.tasks.filter(item => item.userId === currentUser.value.id && visibleEmployees.value.some(employee => employee.id === item.employeeId))))
  function visibleWorkbenchesFor(memberId: string) {
    return state.workbenches.filter(item => item.status === 'active'
      && capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)
      && !dependencyIssues(item.id, nodes.value, state.organizationConnections, state.organizationPlugins, memberId).length
      && !memberDeploymentIssues(item.id, memberId).length)
  }
  const visibleWorkbenches = computed(() => visibleWorkbenchesFor(currentUser.value.id))
  const defaultWorkbenches = computed(() => [...defaultWorkbenchIds].flatMap(id => state.workbenches.find(item => item.id === id) ?? []))
  const workbenchCatalogItems = computed(() => [
    ...defaultWorkbenches.value,
    ...state.workbenches.filter(item => !defaultWorkbenchIds.has(item.id)),
  ])
  function hasDemoWorkbenchShortcut(item: Workbench, memberId: string) {
    return resourceApplicationsEnabled && item.grants === undefined && demoWorkbenchIds.has(item.id)
      && (workbenchShortcuts.get(memberId) ?? []).includes(item.id) && isAssetDiscoverable(item)
  }

  function openableWorkbenchesFor(memberId: string, visible: Workbench[]) {
    const authorizedIds = new Set(visible.map(item => item.id))
    return state.workbenches.filter(item => authorizedIds.has(item.id) || (
      item.status === 'active' && hasDemoWorkbenchShortcut(item, memberId)
      && !dependencyIssues(item.id, nodes.value, state.organizationConnections, state.organizationPlugins).length
    ))
  }
  const openableWorkbenches = computed(() => openableWorkbenchesFor(currentUser.value.id, visibleWorkbenches.value))
  function workbenchDirectoryFor(memberId: string) {
    const self = memberId === currentUser.value.id
    const visible = self ? visibleWorkbenches.value : visibleWorkbenchesFor(memberId)
    const openable = self ? openableWorkbenches.value : openableWorkbenchesFor(memberId, visible)
    const available = new Set(openable.map(item => item.id))
    // 目录保留已下发但被组织停用的工作台，导航和直链仍按可用状态判断。
    const authorized = workbenchCatalogItems.value.filter(item => available.has(item.id)
      || (item.status !== 'active' && capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)))
    const card = (item: Workbench) => ({ ...item, canOpen: available.has(item.id), suspended: item.status !== 'active' })
    if (!resourceApplicationsEnabled) return authorized.map(card)
    const defaults = authorized.filter(item => defaultWorkbenchIds.has(item.id))
    const groupManagedIds = new Set(state.organizationGroups.flatMap(group => group.capabilityIds))
    const managed = [...defaults, ...authorized.filter(item => (!demoWorkbenchIds.has(item.id) || item.grants !== undefined || groupManagedIds.has(item.id)) && !defaultWorkbenchIds.has(item.id))]
    const shortcutIds = workbenchShortcuts.get(memberId) ?? []
    const shortcuts = shortcutIds.flatMap(id => {
      if (managed.some(item => item.id === id)) return []
      const item = workbenchCatalogItems.value.find(workbench => workbench.id === id)
      if (!item || item.status !== 'active' || !isAssetDiscoverable(item)) return []
      const latestRequest = state.assetAccessRequests.find(request => request.memberId === memberId
        && request.asset.kind === 'workbench' && request.asset.id === id)
      return available.has(id) || latestRequest?.status === 'pending' ? [item] : []
    })
    return [...managed, ...shortcuts].map(card)
  }
  const workbenchDirectoryItems = computed(() => workbenchDirectoryFor(currentUser.value.id))
  function workbenchEntryEnabled(id: string, memberId = currentUser.value.id) {
    if (capabilitySuspended(id)) return false
    return state.users.find(user => user.id === memberId)?.workbenchEntrySettings?.[id] ?? defaultWorkbenchIds.has(id)
  }

  const workbenchNavigationItems = computed(() => workbenchDirectoryItems.value
    .filter(item => !item.suspended && (!item.canOpen || workbenchEntryEnabled(item.id))))

  function setWorkbenchEntryEnabled(id: string, enabled: boolean) {
    if (!workbenchDirectoryItems.value.some(item => item.id === id && item.canOpen)) return false
    const member = currentUser.value
    member.workbenchEntrySettings = { ...member.workbenchEntrySettings, [id]: enabled }
    return true
  }

  function rememberWorkbenchShortcut(id: string) {
    if (!resourceApplicationsEnabled) return
    const memberId = currentUser.value.id
    const shortcuts = workbenchShortcuts.get(memberId) ?? []
    if (!shortcuts.includes(id)) workbenchShortcuts.set(memberId, [...shortcuts, id])
  }

  watch(state, () => persistState(state), { deep: true })
  watch(activeMemberIds, ids => {
    const known = new Set([...state.assistants, ...(state.retiredAssistants ?? [])].map(item => item.id))
    const missing = [...ids].filter(id => !known.has(personalGeneralAssistantId(id)))
    if (missing.length) state.assistants.unshift(...missing.map(userId => ({
      id: personalGeneralAssistantId(userId), userId, scope: 'personal' as const, name: generalAssistantName,
      description: generalAssistantDescription, ...generalAssistantSample(userId), disabledCapabilityIds: [], allowedUserIds: [], grants: [],
    })))
  }, { immediate: true })

  function setCurrentUser(id: string) {
    if (state.users.some(user => user.id === id && user.status !== 'disabled')) state.currentUserId = id
  }

  function purgeDeletedMemberData(id: string) {
    if (!id || id === 'org' || state.users.some(user => user.id === id)) return
    // 按当前归属清除个人原件。已移交的资产和其他用户的独立副本各自保留。
    const ownAssistant = (item: Assistant) => item.scope !== 'organization' && item.userId === id
    const ownResource = (item: Resource) => item.scope !== 'organization' && item.ownerId === id
    const removed = new Set([
      ...state.assistants.filter(ownAssistant), ...(state.retiredAssistants ?? []).filter(ownAssistant),
      ...state.resources.filter(ownResource), ...state.personalMcpConnections.filter(item => item.ownerId === id),
    ].map(item => item.id))
    state.assistants = state.assistants.filter(item => !ownAssistant(item))
    if (state.retiredAssistants) state.retiredAssistants = state.retiredAssistants.filter(item => !ownAssistant(item))
    state.resources = state.resources.filter(item => !ownResource(item))
    state.personalMcpConnections = state.personalMcpConnections.filter(item => item.ownerId !== id)
    const retained = (itemId: string) => !removed.has(itemId)
    for (const source of [...state.organizationGroups, ...state.organizationRoles,
      ...state.organizationRoleAssignments, ...state.organizationPlugins]) {
      if (source.capabilityIds.some(key => removed.has(key))) source.capabilityIds = source.capabilityIds.filter(retained)
    }
    for (const [memberId, ids] of Object.entries(state.organizationDirectGrants)) {
      if (ids.some(key => removed.has(key))) state.organizationDirectGrants[memberId] = ids.filter(retained)
    }
    for (const user of state.users) {
      if (user.defaultModelId && removed.has(user.defaultModelId)) delete user.defaultModelId
      for (const key of ['removedModelIds', 'removedSkillIds', 'removedKnowledgeIds', 'removedMcpIds'] as const) {
        if (user[key]?.some(value => removed.has(value))) user[key] = user[key]?.filter(retained)
      }
    }

    for (const chat of state.conversations) {
      if (chat.userId === id) pendingConversations.get(chat.id)?.controller.abort()
    }
    for (const task of state.tasks) {
      if (task.userId !== id) continue
      clearTimeout(timers.get(task.id))
      timers.delete(task.id)
    }
    const otherUser = (item: { userId: string }) => item.userId !== id
    state.conversations = state.conversations.filter(otherUser)
    state.workspaceFolders = state.workspaceFolders.filter(otherUser)
    state.files = state.files.filter(otherUser)
    state.threads = state.threads.filter(otherUser)
    state.tasks = state.tasks.filter(otherUser)
    state.assetAccessRequests = state.assetAccessRequests.filter(item => item.memberId !== id)
    state.organizationChanges = state.organizationChanges.filter(change =>
      change.targetId !== id && (!change.targetId || !removed.has(change.targetId)))
    const usage = useAdminUsageStore()
    usage.records = usage.records.filter(otherUser)
    usePersonalAutomationsStore().purgeDeletedMemberTasks(id)
    useSharedWorkspacesStore().removeDeletedMember(id)
    useEtDrawingReviewStore().clearDeletedMemberDrafts(id)
    workbenchShortcuts.delete(id)
    if (etDrawingLaunch.value?.userId === id) etDrawingLaunch.value = undefined
    const ui = useConversationUi()
    if (ui.blank?.userId === id) ui.blank = undefined
    for (const key of ui.drafts.keys()) {
      if (key.startsWith('[' + JSON.stringify(id) + ',')) ui.drafts.delete(key)
    }
    clearMemberDrafts(id, removed)
  }

  function clearDeletedMcpSettings(deletedIds: Set<string>) {
    for (const user of state.users) {
      if (user.removedMcpIds?.some(id => deletedIds.has(id))) user.removedMcpIds = user.removedMcpIds.filter(id => !deletedIds.has(id))
    }
  }

  function deletePersonalMcp(id: string) {
    const actor = currentUser.value
    const item = myMcpConnections.value.find(service => service.id === id)
    if (!item || actor.status === 'disabled' || actor.extensionEntrySettings?.[mcpDirectoryExtension.id] === false) return false
    state.personalMcpConnections = state.personalMcpConnections.filter(service => service.id !== id)
    for (const group of state.organizationGroups) {
      if (group.capabilityIds.includes(id)) group.capabilityIds = group.capabilityIds.filter(key => key !== id)
    }
    clearDeletedMcpSettings(new Set([id]))
    state.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: actor.name,
      target: item.name, targetId: id, targetType: 'connection', action: '删除个人 MCP 服务', before: item.name, after: '已删除' })
    return true
  }

  function dismissSharedMcp(id: string) {
    const actor = currentUser.value
    const service = state.personalMcpConnections.find(item => item.id === id && item.ownerId !== actor.id)
      ?? state.organizationConnections.find(item => item.id === id && item.type === 'MCP')
    if (!service || actor.extensionEntrySettings?.[mcpDirectoryExtension.id] === false || !connectorAccess(id).hasUsePermission) return false
    return updateDismissal(service, 'MCP', actor.id, true)
  }

  function importPersonalMcp(draft: McpImportDraft) {
    const actor = currentUser.value
    if (actor.status === 'disabled' || actor.extensionEntrySettings?.[mcpDirectoryExtension.id] === false || mcpImportIssue(draft)) return
    const connection: PersonalMcpConnection = {
      id: makeId('personal-mcp'), type: 'MCP', ownerId: actor.id, status: '待检测',
      mcpImportMode: draft.mcpImportMode ?? 'manual',
      name: uniqueMcpName(draft.name, myMcpConnections.value.map(item => item.name)),
      description: draft.description?.trim(),
      endpoint: draft.mcpConfig.transport === 'stdio' ? '' : draft.endpoint.trim(), mcpConfig: savedMcpConfig(draft.mcpConfig, makeId),
      credentialMode: draft.credentialMode,
      credentialRef: hasMcpGrant(draft) ? makeId('demo-personal-oauth')
        : draft.credentialMode === 'organization' && mcpImportCredential(draft) ? makeId('demo-personal-credential') : undefined,
    }
    checkPersonalMcpConnection(connection, simulateMcpConnectionTest(draft))
    const personalMcpConnections = [connection, ...state.personalMcpConnections]
    if (!persistState({ ...state, personalMcpConnections })) return
    state.personalMcpConnections = personalMcpConnections
    return connection
  }

  function updatePersonalMcp(id: string, draft: McpEditDraft) {
    const connection = myMcpConnections.value.find(item => item.id === id)
    if (!connection || !connectorAccess(id).hasUsePermission
      || currentUser.value.extensionEntrySettings?.[mcpDirectoryExtension.id] === false
      || !['none', 'organization', 'oauth'].includes(draft.credentialMode) || mcpImportIssue(draft, connection)) return false
    const name = draft.name.trim()
    if (myMcpConnections.value.some(item => item.id !== id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return false
    const check = simulateMcpConnectionTest(draft, connection)
    if (connection.status === '正常' && check.status === '异常') return false
    const token = mcpImportCredential(draft)
    if (draft.credentialValue?.trim() && !token) return false
    const credentialRef = hasMcpGrant(draft, connection) ? (draft.oauthGranted ? makeId('demo-personal-oauth') : connection.credentialRef)
      : draft.credentialMode !== 'organization' ? undefined
      : token ? makeId('demo-personal-credential') : retainsMcpToken(connection, draft) ? connection.credentialRef : undefined
    // 更新原件，保留实例标识、授权及助理引用。
    Object.assign(connection, { name, description: draft.description?.trim() ?? connection.description,
      endpoint: draft.mcpConfig.transport === 'stdio' ? '' : draft.endpoint.trim(),
      mcpConfig: savedMcpConfig(draft.mcpConfig, makeId), credentialMode: draft.credentialMode, credentialRef })
    checkPersonalMcpConnection(connection, check)
    return true
  }

  function testPersonalMcp(id: string) {
    const connection = myMcpConnections.value.find(item => item.id === id)
    if (!connection || !connectorAccess(id).hasUsePermission || connectionTargetIssue(connection.endpoint, connection.mcpConfig)) return
    return checkPersonalMcpConnection(connection, storedMcpTest(connection, true))
  }

  function checkPersonalMcpConnection(connection: PersonalMcpConnection, check: ReturnType<typeof simulateMcpConnectionTest>) {
    Object.assign(connection, mcpCheckState(check))
    connection.checks ??= []
    connection.checks.unshift(check)
    return check
  }

  const assistantBindableResources = computed<Resource[]>(() => [
    ...visibleResources.value.filter(item => item.type !== 'MCP' && item.type !== '模型' && !capabilitySuspended(item.id)),
    ...portalConnectors.value.flatMap(item => {
      if (!item.personal && capabilitySuspended(item.id)) return []
      const access = connectorAccess(item.id)
      return access.hasUsePermission ? [{ id: item.id, name: item.name, description: item.description, type: '连接器' as const,
        connectorType: item.type, scope: !item.personal ? 'organization' as const : item.ownerId === currentUser.value.id ? 'personal' as const : 'shared' as const,
        ownerId: item.ownerId, status: access.canBind ? '可用' as const : '未连接' as const,
        allowedUserIds: [], unavailableReason: access.reason }] : []
    }),
  ])

  // 后台配置核对组织侧依赖。实际运行时再校验会话成员的使用权和个人凭据。
  function organizationBindingIssue(id: string) {
    const instance = extensionInstances.value.get(id)
    if (instance && agentResourceSuspended(id)) return '资源已停用。'
    if (instance && !hasAdminPermission(currentUser.value, `directory:${instance.extensionId}`)) return '当前目录不可用。'
    const issues = dependencyIssues(instance?.extensionId ?? id, nodes.value, state.organizationConnections,
      state.organizationPlugins, undefined, new Set(), true)
    const item = state.resources.find(resource => resource.id === id)
    if (item?.type === '知识') {
      if (!hasKnowledgeContent(item)) issues.push('知识库暂无资料。')
      issues.push(...organizationResourceIssues('knowledge'))
    }
    return issues.join('；')
  }

  const organizationAssistantResources = computed<Resource[]>(() => {
    const actor = currentUser.value
    const skills = hasAdminPermission(actor, 'skill')
    const libraries = hasAdminPermission(actor, 'knowledge')
    const tools = hasAdminPermission(actor, 'tool')
    const connectors = hasAdminPermission(actor, 'connector')
    const mcp = hasAdminPermission(actor, 'mcp')
    const options = state.resources.filter(item => item.scope === 'organization'
      && ((skills && item.type === '技能') || (libraries && item.type === '知识') || (tools && item.type === '工具'))).map<Resource>(item => {
      const reason = organizationBindingIssue(item.id)
      return reason ? { ...item, status: '未连接', unavailableReason: reason } : item
    })
    for (const item of organizationConnectors.value) {
      if (item.type === 'MCP' ? !mcp : !connectors) continue
      const reason = organizationBindingIssue(item.id)
      options.push({ id: item.id, name: item.name, description: item.description, type: '连接器', connectorType: item.type,
        scope: 'organization', ownerId: 'org', status: reason ? '未连接' : '可用', unavailableReason: reason, allowedUserIds: [] })
    }
    return options
  })

  function defaultOnCapability(resource: Resource) {
    return resource.type === '工具' || (resource.type === '连接器' && resource.connectorType !== 'MCP')
  }

  // 默认可用的能力不写入资源引用，避免把整个工具目录变成资产包的必需依赖。
  function defaultCapabilityIds(assistant: Assistant) {
    if (!assistant.disabledCapabilityIds) return []
    const organization = assistant.scope === 'organization'
    const owner = assistant.userId
    const tools = state.resources.filter(item => item.type === '工具' && item.status === '可用'
      && (organization ? item.scope === 'organization' && !organizationBindingIssue(item.id) : resourceAccess(item.id, owner).canUse))
    // 仅目录中的非 MCP 连接器参与默认开关。
    const published = new Set(connectorApplications.value.map(item => item.id))
    const connectors = state.organizationConnections.filter(item => {
      if (item.type === '模型' || item.type === 'MCP' || item.status === '已停用' || !published.has(item.id)) return false
      if (organization) return !organizationBindingIssue(item.id)
      const access = connectorAccess(item.id, owner)
      if (!access.hasUsePermission || access.canBind) return access.canBind
      // 本人暂时不可用时保留原来的默认开关。调用前由 runtimeBinding 复核会话成员的连接。
      return item.credentialMode === 'member'
        ? !!item.memberCredentialRefs?.[owner] || !!item.memberAccounts?.[owner]?.previouslyConnected
        : access.ready && access.hasCredential
    })
    return [...tools, ...connectors].map(item => item.id)
  }

  function canonicalBindingId(id: string) {
    return resolveConnectorId(id) ?? id
  }

  // 按原始资源归类，授权失效或目录隐藏时也能清除对应的助理配置。
  function assistantBindingExtension(id: string) {
    const instance = assistantExtensionInstances.get(id)
    if (instance) return instance.extensionId
    const type = state.resources.find(item => item.id === id)?.type
    if (type === '知识') return 'knowledge'
    if (type === 'MCP') return mcpDirectoryExtension.id
    const connectionId = resolveConnectorId(id)
    if (connectionId && (state.personalMcpConnections.some(item => item.id === connectionId)
      || state.organizationConnections.some(item => item.id === connectionId && item.type === 'MCP'))) return mcpDirectoryExtension.id
  }

  function personalBindingEnabled(id: string) {
    const extension = assistantBindingExtension(id)
    return !extension || extensionEntryEnabled(extension)
  }

  function assistantResourceIds(ids: string[], legacyModelId?: string) {
    return [...new Set(ids.map(canonicalBindingId))].filter(id => id !== legacyModelId
      && !state.resources.some(item => item.id === id && item.type === '模型'))
  }

  function importPersonalSkill(skill: ImportedSkill, via: 'admin' | 'portal' = 'portal') {
    const actor = currentUser.value
    const scope = via === 'admin' ? 'organization' : 'personal'
    const ownerId = scope === 'organization' ? 'org' : actor.id
    if (actor.status === 'disabled' || (via === 'admin' && actor.role !== 'admin')) throw new Error('当前账号无法导入技能。')
    if (uniqueSkillSlug(skill.skillSlug, ownerId) !== skill.skillSlug) {
      throw new Error(`「${skill.skillSlug}」已存在于你的技能库，请使用不同标识的技能包。`)
    }
    const resource: Resource = {
      ...skill, id: makeId('resource'), type: '技能', ownerId, scope, skillImportedFromZip: true,
      ...(scope === 'organization' ? { editorIds: [] } : {}),
      status: '可用', allowedUserIds: [], grants: [], discoverable: false,
    }
    const change: AdminChange | undefined = via === 'admin' ? {
      id: makeId('admin-change'), at: nowIso(), actor: actor.name, target: resource.name, targetId: resource.id,
      targetType: 'capability', action: '导入技能包', before: '无', after: resource.skillSlug ?? '',
    } : undefined
    const organizationChanges = change ? [change, ...state.organizationChanges] : state.organizationChanges
    if (!persistState({ ...state, resources: [resource, ...state.resources], organizationChanges })) {
      throw new Error('浏览器无法保存技能包，请检查可用存储空间后重试。')
    }
    state.resources.unshift(resource)
    if (change) state.organizationChanges.unshift(change)
    return resource
  }

  function commitPluginChanges(directory: PluginDirectory, registrations: {
    plugin: AdminPlugin; workbenches: Workbench[]; resources: Resource[]
    connections: AdminConnection[]; extensions: ImportedCapabilityExtension[]; change: AdminChange
  }[] = [], removal?: { plugin: AdminPlugin; change: AdminChange }) {
    const actor = currentUser.value
    if (!hasAdminPermission(actor, 'platform')) return false
    const plugins = registrations.map(({ plugin }) => {
      const previous = state.organizationPlugins.find(item => item.id === plugin.id)
      const [capabilityId] = plugin.capabilityIds
      return capabilityId && previous?.capabilityIds.includes(capabilityId) && bundleAuthorizedMemberIds(capabilityId).length
        ? { ...plugin, authorizedVersion: previous.authorizedVersion ?? previous.version } : plugin
    })
    const removed = new Set(removal?.plugin.capabilityIds)
    function upsert<T extends { id: string }>(existing: T[], incoming: T[]) {
      if (!incoming.length && !removed.size) return existing
      const byId = new Map(existing.filter(item => !removed.has(item.id)).map(item => [item.id, item]))
      incoming.forEach(item => byId.set(item.id, item))
      return [...byId.values()]
    }
    const changes = {
      pluginDirectory: directory,
      organizationPlugins: removal ? state.organizationPlugins.filter(item => item.id !== removal.plugin.id)
        : upsert(state.organizationPlugins, plugins),
      workbenches: upsert(state.workbenches, registrations.flatMap(entry => entry.workbenches).map(item => {
        const records = state.retiredWorkbenchRecords?.[item.id]
        return records && !item.records.length ? { ...item, records } : item
      })),
      resources: upsert(state.resources, registrations.flatMap(entry => entry.resources)),
      organizationConnections: upsert(state.organizationConnections, registrations.flatMap(entry => entry.connections)),
      organizationExtensions: upsert(state.organizationExtensions, registrations.flatMap(entry => entry.extensions)),
      organizationChanges: [...(removal ? [removal.change] : registrations.map(entry => entry.change)), ...state.organizationChanges],
    }
    // A reinstalled directory starts with no custom-role access.
    const retired = state.organizationExtensions.filter(item => item.directoryName
      && !changes.organizationExtensions.some(next => next.id === item.id && next.directoryName))
    const organizationRoles = state.organizationRoles.map(role => {
      const lost = retired.filter(item => role.managementPermissions?.includes(`directory:${item.id}`))
      if (!lost.length) return role
      changes.organizationChanges.unshift({ id: makeId('admin-change'), at: nowIso(), actor: actor.name,
        action: '移除扩展菜单权限', targetId: role.id, targetType: 'role', target: role.name,
        before: lost.map(item => item.directoryName).join('、'), after: '目录已移除' })
      return { ...role, version: role.version + 1,
        managementPermissions: role.managementPermissions?.filter(id => !lost.some(item => id === 'directory:' + item.id)) }
    })
    const next = { ...changes, organizationRoles }
    if (!persistState({ ...state, ...next })) return false
    Object.assign(state, next)
    return true
  }

  function upgradeBundleAuthorization(id: string, bundleId: string, version: string, confirmedMembers: readonly string[]) {
    const bundle = state.organizationPlugins.find(item => item.id === bundleId)
    if (!canDistributeResource(id) || !bundle || bundle.capabilityIds.length !== 1 || bundle.capabilityIds[0] !== id
      || bundle.version !== version || !bundle.enabled || bundle.loadStatus !== '已加载' || bundle.pendingInstallation) return false
    const previousVersion = bundle.authorizedVersion ?? bundle.version
    const authorized = bundleAuthorizedMemberIds(id)
    const confirmed = new Set(confirmedMembers)
    if (previousVersion === version || !authorized.length || confirmed.size !== authorized.length
      || authorized.some(memberId => !confirmed.has(memberId))) return false
    const organizationPlugins = state.organizationPlugins.map(item => item.id === bundle.id ? { ...item, authorizedVersion: version } : item)
    const change: AdminChange = {
      id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name, target: sharingTarget(id)!.item.name,
      targetId: id, targetType: 'capability', action: '升级授权版本',
      before: previousVersion, after: version,
      relatedIds: [bundle.id, ...authorized],
    }
    const changes = { organizationPlugins, organizationChanges: [change, ...state.organizationChanges] }
    if (!persistState({ ...state, ...changes })) return false
    Object.assign(state, changes)
    return true
  }

  function commitImportedResources(assistants: Assistant[], resources: Resource[], changes: AdminChange[],
    assetPackage?: { connections: AdminConnection[]; receipt?: BusinessAssetImport }) {
    if (currentUser.value.status === 'disabled' || (currentUser.value.role !== 'admin' && (!assetPackage?.receipt || !canManageAssets.value))) return false
    const importedAssistants = assistants.map(assistant => {
      const existing = state.assistants.find(item => item.id === assistant.id)
      return { disabledCapabilityIds: [], ...assistant, creatorId: existing ? existing.creatorId : currentUser.value.id }
    })
    const updates = new Map([...importedAssistants, ...resources].map(item => [item.id, item]))
    function merge<Item extends { id: string }>(current: Item[], incoming: Item[]) {
      const ids = new Set(current.map(item => item.id))
      const byId = new Map(incoming.map(item => [item.id, item]))
      return [...current.map(item => byId.get(item.id) ?? item), ...incoming.filter(item => !ids.has(item.id))]
    }
    const organizationChanges = [...changes, ...state.organizationChanges]
    const organizationConnections = assetPackage ? [...state.organizationConnections, ...assetPackage.connections] : state.organizationConnections
    const businessAssetImports = assetPackage?.receipt ? [assetPackage.receipt, ...state.businessAssetImports] : state.businessAssetImports
    if (!persistState({ ...state, assistants: merge(state.assistants, importedAssistants),
      resources: merge(state.resources, resources), organizationConnections, businessAssetImports, organizationChanges })) return false
    state.organizationConnections = organizationConnections
    for (const item of [...state.resources, ...state.assistants]) {
      const incoming = updates.get(item.id)
      if (!incoming) continue
      Object.assign(item, incoming)
      updates.delete(item.id)
    }
    state.resources.push(...resources.filter(item => updates.has(item.id)))
    state.assistants.push(...importedAssistants.filter(item => updates.has(item.id)))
    state.organizationChanges = organizationChanges
    state.businessAssetImports = businessAssetImports
    return true
  }

  function slotOptions(type: Parameters<typeof bindingOptions>[1]) {
    return bindingOptions(state, type, id => !organizationResourceIssues(id).length
      && (sharingTarget(id)?.kind !== 'extension' || !!sourceBundleFor(id)))
  }

  function skillConfigurationRevision(skill: Resource) {
    return JSON.stringify([skill.ownerId, skill.name, skill.description, skill.skillSlug, skill.skillInstructions,
      skill.skillFiles, skill.skillMetadata, skill.dependencyIds, ...(skill.deployment?.slots?.length ? [skill.deployment.slots] : [])])
  }

  type ResourceDraft = Pick<Resource, 'name' | 'description' | 'type' | 'status' | 'allowedUserIds' | 'skillInstructions' | 'skillSlug'
    | 'personalEndpoint' | 'modelIdentifier' | 'modelProtocol' | 'modelProvider' | 'modelCapabilities' | 'modelCategory'>
    & { credentialValue?: string; tested?: boolean; assetBindings?: SlotValues }

  function savePersonalResource(draft: ResourceDraft, id?: string, expectedConfiguration?: string) {
    return saveResource(draft, 'portal', id, expectedConfiguration)
  }

  function saveOrganizationSkill(draft: ResourceDraft, id: string, expectedConfiguration?: string) {
    if (!id || draft.type !== '技能') return
    return saveResource(draft, 'admin', id, expectedConfiguration)
  }

  function saveResource(draft: ResourceDraft, via: 'admin' | 'portal', id?: string, expectedConfiguration?: string) {
    const actor = currentUser.value.id
    const existing = state.resources.find(item => item.id === id && (via === 'admin'
      ? item.scope === 'organization' && canEditResourceConfiguration(item.id)
      : item.scope !== 'organization' && resourceAccess(item.id).canEdit))
    const ownerId = existing?.ownerId ?? actor
    if (expectedConfiguration !== undefined && (!existing || skillConfigurationRevision(existing) !== expectedConfiguration)) return
    const name = draft.name.trim()
    const endpoint = draft.type === '模型' ? draft.personalEndpoint?.trim() : undefined
    const category = draft.modelCategory ?? modelCategoryOf(existing ?? draft)
    if (draft.type === '模型' && (!validModelCategory(category)
      || (existing && category !== modelCategoryOf(existing)))) return
    const capabilities = draft.modelCapabilities ?? existing?.modelCapabilities
      ?? (existing ? defaultModelCapabilities(modelCategoryOf(existing)) : [])
    const allowedUserIds = draft.type === '模型' ? [] : draft.type === '技能' ? existing?.allowedUserIds ?? []
      : [...new Set(draft.allowedUserIds)].filter(userId => userId !== ownerId)
    const slugOwner = existing?.scope === 'organization' ? 'org' : ownerId
    // A saved skill keeps its identifier, including legacy assets using the resource ID as fallback.
    const slug = draft.type !== '技能' ? undefined : existing ? existing.skillSlug
      : draft.skillSlug?.trim().replace(/^\//, '') || uniqueSkillSlug('skill', slugOwner, id)
    if (draft.type === '技能' && ((existing && draft.skillSlug !== undefined && draft.skillSlug !== existing.skillSlug)
      || (draft.skillInstructions !== undefined && !draft.skillInstructions.trim())
      || draft.description.trim().length > 1024 || (existing?.description && !draft.description.trim()))) return
    if (!name || (id !== undefined && !existing) || (existing && existing.type !== draft.type)
      || ['工具', 'MCP', '连接器', '知识'].includes(draft.type)
      || (draft.modelProtocol !== undefined && !validModelProtocol(draft.modelProtocol))
      || (draft.modelProvider !== undefined && !validModelProvider(draft.modelProvider))
      || (draft.type === '模型' && draft.modelIdentifier !== undefined && modelIdentifierIssue(draft.modelIdentifier))
      || (draft.type === '模型' && !validModelCapabilities(capabilities))
      || (slug && (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(slug) || (slug !== existing?.skillSlug && uniqueSkillSlug(slug, slugOwner, id) !== slug)))
      || (endpoint && !validResourceEndpoint(endpoint))
      || (draft.type !== '技能' && allowedUserIds.some(userId => !state.users.some(user => user.id === userId && user.status !== 'disabled')))) return
    const scope = existing?.scope === 'organization' ? 'organization' : allowedUserIds.length ? 'shared' : 'personal'
    const tested = draft.type === '模型' ? draft.tested : undefined
    if (tested && (!draft.modelIdentifier || !draft.modelProtocol || modelConnectionIssue(endpoint ?? '', draft.modelProtocol,
      !!(draft.credentialValue?.trim() || existing?.personalCredentialRef)))) return
    const status = tested === undefined ? draft.status : tested ? '可用' : '未连接'
    const values = { name, description: draft.description.trim(), type: draft.type,
      status: existing?.statusBeforeSuspension !== undefined ? '停用' : draft.type === '技能' ? '可用' : status, allowedUserIds, scope, ownerId,
      skillSlug: slug,
      skillInstructions: draft.type === '技能' ? draft.skillInstructions?.trim() ?? existing?.skillInstructions : undefined,
      modelCategory: draft.type === '模型' ? category : undefined,
      modelIdentifier: draft.type === '模型' ? draft.modelIdentifier?.trim() ?? existing?.modelIdentifier : undefined,
      modelProtocol: draft.type === '模型' ? draft.modelProtocol ?? existing?.modelProtocol ?? 'openai-chat' : undefined,
      modelProvider: draft.type === '模型' ? draft.modelProvider ?? existing?.modelProvider : undefined,
      modelCapabilities: draft.type === '模型' ? [...capabilities] : undefined,
      personalEndpoint: endpoint || existing?.personalEndpoint,
      personalCredentialRef: endpoint && draft.credentialValue?.trim() ? makeId('demo-personal-credential') : existing?.personalCredentialRef,
    } as const
    if (existing) {
      if (existing.type === '技能') {
        const saved = { ...existing, ...values }
        if (draft.assetBindings && existing.scope === 'organization' && existing.deployment?.slots?.length) {
          const ids = existing.dependencyIds ?? []
          try {
            const updated = editBindings(existing.deployment, ids, ids, draft.assetBindings, slotOptions)
            saved.deployment = updated.deployment
            saved.dependencyIds = updated.ids
          } catch { return }
        }
        const changes = configurationChanges(existing, '保存技能配置')
        if (!persistState({ ...state, resources: state.resources.map(item => item.id === id ? saved : item), organizationChanges: changes })) return
        state.organizationChanges = changes
        return Object.assign(existing, saved)
      }
      const modelChanged = draft.type === '模型' && (values.personalEndpoint !== existing.personalEndpoint
        || values.personalCredentialRef !== existing.personalCredentialRef || values.modelIdentifier !== existing.modelIdentifier
        || values.modelProtocol !== existing.modelProtocol
        || (values.modelProvider ?? 'openai-compatible') !== (existing.modelProvider ?? 'openai-compatible')
        || JSON.stringify([...capabilities].sort())
          !== JSON.stringify([...(existing.modelCapabilities ?? defaultModelCapabilities(modelCategoryOf(existing)))].sort()))
      const nextState = modelChanged && !tested
        ? existing.statusBeforeSuspension === undefined ? { status: '未连接' as const } : { statusBeforeSuspension: '未连接' as const }
        : {}
      return Object.assign(existing, values, nextState)
    }
    const resource: Resource = { id: makeId('resource'), ...values, ...(draft.type === '技能' ? { grants: [] } : {}) }
    state.resources.push(resource)
    return resource
  }

  function assistantResourceBindings(id: string) {
    const assistant = visibleAssistants.value.find(item => item.id === id)
    if (!assistant) return []
    const visible = new Map(assistantBindableResources.value.map(resource => [resource.id, resource]))
    const types = new Map([
      ...state.resources.map(resource => [resource.id, resource.type] as const),
      ...state.organizationConnections.map(item => [item.id, 'MCP'] as const),
    ])
    return assistantResourceIds(assistant.resourceIds, assistant.modelId).map(resourceId => {
      if (assistantExtensionInstances.has(resourceId)) {
        const { type, status, reason } = runtimeBinding(resourceId)
        return { resource: undefined, type, status, reason }
      }
      const resource = visible.get(canonicalBindingId(resourceId))
      const type = resolveConnectorId(resourceId) ? '连接器' as const : types.get(resourceId)
      if (type === '工具' || type === '技能') {
        const binding = runtimeBinding(resourceId, currentUser.value.id, undefined, assistant)
        return { resource, type, status: binding.status, reason: binding.reason }
      }
      const status = resource?.status === '可用' ? '可用' : !resource && type ? '未授权' : '已失效'
      return { resource, type, status }
    })
  }

  function saveAssistant(draft: AssistantDraft, scope: 'personal' | 'organization', id?: string, creationId?: string, expectedConfiguration?: string): Assistant | undefined {
    if (scope === 'organization' && id === undefined && currentUser.value.role !== 'admin') return
    if (creationId !== undefined && (!/^assistant-[a-z0-9-]+$/.test(creationId) || sharingTarget(creationId))) return
    const isOrganization = scope === 'organization'
    const existing = id === undefined ? undefined : state.assistants.find(item => item.id === id
      && (item.scope === 'organization') === isOrganization && canEditResourceConfiguration(id))
    if (id !== undefined && !existing) return
    if (expectedConfiguration !== undefined && (!existing || assistantConfigurationRevision(existing) !== expectedConfiguration)) return

    // 两端共用配置页。修改已有助理时，按原归属校验可选资源并保留原授权。
    const name = draft.name.trim()
    const userId = isOrganization ? 'org' : currentUser.value.id
    const recipients = existing ? existing.allowedUserIds : draft.allowedUserIds
    const allowedUserIds = [...new Set(recipients)].filter(id => isOrganization || id !== userId)
    const resourceIds = assistantResourceIds(draft.resourceIds, existing?.modelId)
    const available = isOrganization ? organizationAssistantResources.value : assistantBindableResources.value
    const allowedResources = available.filter(resource => resource.status === '可用')
    const previousIds = existing?.resourceIds.map(canonicalBindingId) ?? []
    const previousToolIds = existing?.disabledExtensionToolIds ?? []
    const disabledCapabilities = draft.disabledCapabilityIds ?? existing?.disabledCapabilityIds
    const disabledCapabilityIds = disabledCapabilities && [...new Set(disabledCapabilities)].filter(id => !resourceIds.includes(id)).sort()
    // 从关闭清单移除也属于重新开启。草稿暂存期间可能已退出登录、停用或失去使用权。
    if (existing?.disabledCapabilityIds?.some(id => !disabledCapabilityIds?.includes(id)
      && state.organizationConnections.some(item => item.id === id && item.type !== '模型' && item.type !== 'MCP')
      && !allowedResources.some(resource => resource.id === id))) return
    if (isOrganization && disabledCapabilityIds) {
      const previous = new Set(existing?.disabledCapabilityIds)
      const next = new Set(disabledCapabilityIds)
      for (const id of new Set([...previous, ...next])) {
        if (previous.has(id) === next.has(id)) continue
        const resource = available.find(item => item.id === id)
        if (!resource || !defaultOnCapability(resource)) return
      }
    }
    const previousBuiltins = existing?.disabledBuiltinToolIds ?? []
    const disabledBuiltinToolIds = [...new Set(draft.disabledBuiltinToolIds ?? previousBuiltins)].sort()
    if (disabledBuiltinToolIds.some(id => !isDshToolId(id))) return
    const disabledExtensionToolIds = [...new Set(draft.disabledExtensionToolIds ?? previousToolIds)].sort()
    if (isOrganization && !hasAdminPermission(currentUser.value, 'tool')
      && (JSON.stringify(disabledBuiltinToolIds) !== JSON.stringify([...previousBuiltins].sort())
        || JSON.stringify(disabledExtensionToolIds) !== JSON.stringify([...previousToolIds].sort()))) return
    const previousDisabledSkills = existing?.disabledSkillIds ?? []
    const disabledSkillIds = [...new Set(draft.disabledSkillIds ?? previousDisabledSkills)].filter(id => !resourceIds.includes(id))
    const invalidDisabledSkill = disabledSkillIds.some(id => {
      if (previousDisabledSkills.includes(id)) return false
      if (previousIds.includes(id)) {
        const type = state.resources.find(resource => resource.id === id)?.type
        return type !== undefined && type !== '技能'
      }
      return !allowedResources.some(resource => resource.id === id && resource.type === '技能')
    })
    const invalidReference = resourceIds.some(id => {
      if (previousIds.includes(id)) return false
      if (!isOrganization && !personalBindingEnabled(id)) return true
      if (allowedResources.some(resource => resource.id === id)) return false
      return !extensionInstances.value.has(id) || (isOrganization ? !!organizationBindingIssue(id) : !runtimeBinding(id).canUse)
    })
    if (!name || invalidDisabledSkill || invalidReference
      || (isOrganization && state.personalMcpConnections.some(item => resourceIds.includes(item.id) && !previousIds.includes(item.id)))
      || allowedUserIds.some(id => !state.users.some(user => user.id === id))) return

    const values = {
      userId: existing?.userId ?? userId, scope: existing?.scope ?? scope, name, description: draft.description.trim(), instructions: draft.instructions.trim(),
      resourceIds, allowedUserIds, disabledCapabilityIds, disabledBuiltinToolIds, disabledExtensionToolIds,
      ...(draft.disabledSkillIds || existing?.disabledSkillIds ? { disabledSkillIds } : {}),
      ...(draft.icon !== undefined ? { icon: draft.icon } : {}),
    }
    if (existing) {
      const saved = { ...existing, ...values, versionSnapshots: undefined }
      if (draft.assetBindings && existing.scope === 'organization' && existing.deployment?.slots?.length) {
        try {
          const updated = editBindings(existing.deployment, previousIds, resourceIds, draft.assetBindings, type => {
            const options = slotOptions(type)
            return isLiveAssistantResource(type)
              ? options.filter(option => allowedResources.some(item => item.id === option.id)) : options
          }, draft.capabilitySlotsSynced)
          saved.deployment = updated.deployment
          saved.resourceIds = updated.ids
          if (saved.disabledSkillIds) saved.disabledSkillIds = saved.disabledSkillIds.filter(id => !updated.ids.includes(id))
        } catch { return }
      }
      const changes = configurationChanges(existing, '保存助理配置')
      if (!persistState({ ...state, assistants: state.assistants.map(item => item.id === id ? saved : item), organizationChanges: changes })) return
      state.organizationChanges = changes
      return Object.assign(existing, saved)
    }
    const created: Assistant = { id: creationId ?? makeId('assistant'), creatorId: currentUser.value.id, ...values }
    if (isOrganization) {
      created.availableVersions = []
      created.editorIds = []
      const organizationChanges: AdminChange[] = [{ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
        targetId: created.id, target: created.name, targetType: 'capability', action: '新建组织助理', before: '无', after: '已创建' },
      ...state.organizationChanges]
      if (!persistState({ ...state, assistants: [...state.assistants, created], organizationChanges })) return
      state.organizationChanges = organizationChanges
    }
    state.assistants.push(created)
    return created
  }

  function configurationChanges(item: { id: string; name: string }, action: string): AdminChange[] {
    return [{ id: makeId('admin-change'), at: nowIso(), actor: currentUser.value.name,
      targetId: item.id, target: item.name, targetType: 'capability', action, before: '原配置', after: '配置已生效' },
    ...state.organizationChanges]
  }

  function assistantConfigurationRevision(assistant: Assistant) {
    return JSON.stringify([assistantOwner(assistant), assistant.name, assistant.description, assistant.instructions,
      assistant.resourceIds, assistant.disabledSkillIds, assistant.disabledCapabilityIds, assistant.disabledBuiltinToolIds, assistant.disabledExtensionToolIds,
      assistant.modelSelection, assistant.modelId, assistant.icon, ...(assistant.deployment?.slots?.length ? [assistant.deployment.slots] : [])])
  }

  function createPersonalAssistant(draft: AssistantDraft, creationId: string): Assistant | undefined {
    return saveAssistant({ disabledCapabilityIds: [], ...draft }, 'personal', undefined, creationId)
  }

  function createOrganizationAssistant(draft: AssistantDraft, creationId: string): Assistant | undefined {
    return saveAssistant({ disabledCapabilityIds: [], ...draft }, 'organization', undefined, creationId)
  }

  function savePersonalAssistant(draft: AssistantDraft, id?: string, expectedConfiguration?: string): Assistant | undefined {
    return saveAssistant(draft, 'personal', id, undefined, expectedConfiguration)
  }

  function saveOrganizationAssistant(draft: AssistantDraft, id?: string, expectedConfiguration?: string): Assistant | undefined {
    return saveAssistant(draft, 'organization', id, undefined, expectedConfiguration)
  }

  function workspaceDirectoryHasName(name: string, parentId?: string, excluded?: { kind: WorkspaceEntryKind; id: string }) {
    const normalized = name.normalize('NFC').toLowerCase()
    const sameName = (existing: string) => existing.normalize('NFC').toLowerCase() === normalized
    return myFolders.value.some(folder => folder.parentId === parentId && sameName(folder.name)
      && (excluded?.kind !== 'folder' || excluded.id !== folder.id))
      || myFiles.value.some(file => file.folderId === parentId && sameName(file.name)
        && (excluded?.kind !== 'file' || excluded.id !== file.id))
  }

  function createWorkspaceFolder(name: string, parentId?: string): WorkspaceFolder | undefined {
    const trimmed = name.trim()
    if (!validWorkspaceEntryName(trimmed) || workspaceDirectoryHasName(trimmed, parentId)) return
    if (parentId !== undefined && !myFolders.value.some(folder => folder.id === parentId)) return

    const folder: WorkspaceFolder = {
      id: makeId('folder'), userId: currentUser.value.id, name: trimmed, updatedAt: nowIso(),
      ...(parentId === undefined ? {} : { parentId }),
    }
    state.workspaceFolders.push(folder)
    return folder
  }

  function findWorkspaceEntry(kind: WorkspaceEntryKind, id: string) {
    if (kind === 'folder') {
      const item = myFolders.value.find(folder => folder.id === id)
      return item ? { kind, item, parentId: item.parentId } : undefined
    }
    const item = myFiles.value.find(file => file.id === id)
    return item ? { kind, item, parentId: item.folderId } : undefined
  }

  function renameWorkspaceEntry(kind: WorkspaceEntryKind, id: string, name: string): boolean {
    const target = findWorkspaceEntry(kind, id)
    const trimmed = name.trim()
    if (!target || !validWorkspaceEntryName(trimmed)) return false
    if (target.item.name === trimmed) return true
    if (workspaceDirectoryHasName(trimmed, target.parentId, { kind, id })) return false
    target.item.name = trimmed
    target.item.updatedAt = nowIso()
    return true
  }

  function moveWorkspaceEntry(kind: WorkspaceEntryKind, id: string, folderId?: string): boolean {
    const target = findWorkspaceEntry(kind, id)
    if (!target || (folderId !== undefined && !myFolders.value.some(folder => folder.id === folderId))) return false
    if (kind === 'folder' && folderId !== undefined && workspaceFolderTree(myFolders.value, id).has(folderId)) return false
    if (target.parentId === folderId) return true
    if (workspaceDirectoryHasName(target.item.name, folderId, { kind, id })) return false
    if (target.kind === 'folder') {
      target.item.parentId = folderId
    } else target.item.folderId = folderId
    target.item.updatedAt = nowIso()
    return true
  }

  function deleteWorkspaceEntry(kind: WorkspaceEntryKind, id: string): boolean {
    const target = findWorkspaceEntry(kind, id)
    if (!target) return false
    const userId = currentUser.value.id
    if (target.kind === 'file') {
      state.files = state.files.filter(file => file.userId !== userId || file.id !== id)
    } else {
      const folders = workspaceFolderTree(myFolders.value, id)
      state.workspaceFolders = state.workspaceFolders.filter(folder => folder.userId !== userId || !folders.has(folder.id))
      state.files = state.files.filter(file => file.userId !== userId || file.folderId === undefined || !folders.has(file.folderId))
    }
    return true
  }

  function resolveConversationDirectory(directory: WorkspaceDirectory = {}): ResolvedWorkspaceDirectory | undefined {
    const { spaceId, folderId } = directory
    const shared = spaceId === undefined ? undefined : useSharedWorkspacesStore()
    const space = shared?.editableWorkspaces.find(workspace => workspace.id === spaceId)
    if (shared && !space) return

    const folders = space?.folders ?? myFolders.value
    const files = space?.files ?? myFiles.value
    const foldersById = new Map(folders.map(folder => [folder.id, folder]))
    if (folderId !== undefined && !foldersById.has(folderId)) return
    const subtree = folderId === undefined ? undefined : workspaceFolderTree(folders, folderId)
    return {
      spaceId, folderId,
      ...conversationDirectoryDisplay(space?.name, foldersById, folderId),
      folders: subtree ? folders.filter(folder => folder.id !== folderId && subtree.has(folder.id)) : folders,
      files: subtree ? files.filter(file => file.folderId !== undefined && subtree.has(file.folderId)) : files,
      canWrite: true,
    }
  }

  function commitWorkspaceFiles(files: WorkspaceFile[], workspaceFolders: WorkspaceFolder[]) {
    if (!persistState({ ...state, files, workspaceFolders })) return false
    state.files = files
    state.workspaceFolders = workspaceFolders
    return true
  }

  function addWorkspaceTextFiles(
    rootId: string | undefined, entries: Iterable<[string, string]>, source: WorkspaceFile['source'], rootFolder?: WorkspaceFolder,
  ) {
    const userId = currentUser.value.id
    const folders = rootFolder ? [...myFolders.value, rootFolder] : myFolders.value
    const additions = planWorkspaceTextFiles(folders, myFiles.value, rootId, entries, () => makeId('folder'))
    if (!additions) return
    const updatedAt = nowIso()
    const addedFiles: WorkspaceFile[] = additions.files.map(file => ({
      ...file, updatedAt, userId, id: makeId('file'), source,
    }))
    const files = [...state.files, ...addedFiles]
    if (files.reduce((total, file) => total + file.size, 0) > workspaceTotalSizeLimit) return
    const workspaceFolders = [...state.workspaceFolders, ...(rootFolder ? [rootFolder] : []),
      ...additions.folders.map(folder => ({ ...folder, userId, updatedAt }))]
    if (commitWorkspaceFiles(files, workspaceFolders)) return addedFiles
  }

  function importWorkspaceTextProject(id: string, name: string, entries: Record<string, string>, source: 'sample' | 'upload') {
    if (myFolders.value.some(folder => folder.id === id)) return true
    const original = validWorkspaceEntryName(name.trim()) ? name.trim() : 'Coding 项目'
    let uniqueName = original
    for (let suffix = 2; workspaceDirectoryHasName(uniqueName); suffix++) uniqueName = `${original} (${suffix})`
    const folder = { id, name: uniqueName, userId: currentUser.value.id, updatedAt: nowIso() }
    return !!addWorkspaceTextFiles(id, Object.entries(entries), source, folder)
  }

  function createWorkspaceTextProject(parent: WorkspaceDirectory, name: string, entries: Record<string, string>) {
    if (!resolveConversationDirectory(parent)?.canWrite || !validWorkspaceEntryName(name)) return
    if (parent.spaceId) return useSharedWorkspacesStore().createTextProject(parent.spaceId, parent.folderId, name, entries)
    if (workspaceDirectoryHasName(name, parent.folderId)) return
    const folder = { id: makeId('folder'), name, parentId: parent.folderId, userId: currentUser.value.id, updatedAt: nowIso() }
    if (addWorkspaceTextFiles(folder.id, Object.entries(entries), 'coding', folder)) return folder.id
  }

  function writeWorkspaceTextFile(directory: WorkspaceDirectory, change: WorkspaceTextWrite): string | undefined {
    if (directory.spaceId !== undefined) {
      return useSharedWorkspacesStore().writeWorkspaceTextFile(directory.spaceId, directory.folderId, change)
    }
    const resolved = resolveConversationDirectory(directory)
    if (!resolved?.canWrite) return
    if ('path' in change) return addWorkspaceTextFiles(directory.folderId, [[change.path, '']], 'coding')?.[0]?.id

    const file = resolved.files.find(item => item.id === change.fileId)
    if (!file || !isWorkspaceTextFile(file) || file.content !== change.before) return
    const size = new Blob([change.content]).size
    const userId = currentUser.value.id
    if (size > workspaceFileSizeLimit || state.files.reduce((total, item) =>
      total + (item.id === file.id && item.userId === userId ? 0 : item.size), size) > workspaceTotalSizeLimit) return
    const files = state.files.map(item => item.id === file.id && item.userId === userId
      ? { ...item, content: change.content, size, updatedAt: nowIso() } : item)
    if (!persistState({ ...state, files })) return
    state.files = files
    return file.id
  }

  function canUseEtDrawingContext(context: EtDrawingContext) {
    return openableWorkbenches.value.some(workbench => workbench.id === ET_DESIGN_WORKBENCH_ID)
      && (!context.reviewVersion || useSharedWorkspacesStore().canEdit(etWorkspaceId))
  }

  function prepareEtDrawingConversation(context: EtDrawingContext) {
    if (!canUseEtDrawingContext(context)) return
    const id = makeId('drawing-context')
    etDrawingLaunch.value = { id, userId: currentUser.value.id, context: { ...context } }
    return id
  }

  function getEtDrawingLaunch(id: string) {
    const launch = etDrawingLaunch.value
    if (launch?.id === id && launch.userId === currentUser.value.id && canUseEtDrawingContext(launch.context)) return launch.context
  }

  function runtimeConfiguration(assistant: Assistant, existing?: AssistantRuntimeConfiguration, legacy = false,
    recordedModelId?: string): AssistantRuntimeConfiguration {
    if (existing?.snapshotVersion === 1) return existing
    const source = existing ?? assistant
    // Older records stored the selected model among resource IDs, even when it has since been deleted.
    const resourceIds = assistantResourceIds(source.resourceIds, source.modelId ?? recordedModelId)
    const bindingTypes = Object.fromEntries(resourceIds.flatMap(id => {
      const type = state.personalMcpConnections.some(item => item.id === id) ? 'MCP' as const
        : state.organizationConnections.some(item => item.id === id && item.type !== '模型') ? '连接器' as const
        : state.resources.find(item => item.id === id)?.type ?? assistantExtensionInstances.get(id)?.type ?? existing?.bindingTypes?.[id]
      return type ? [[id, type]] : []
    }))
    return { snapshotVersion: 1, capturedAt: nowIso(), source: legacy || !!existing ? 'legacy-recovery' : 'first-send',
      assistantName: existing?.assistantName ?? assistant.name, instructions: source.instructions, resourceIds,
      bindingTypes, skills: existing?.skills ? JSON.parse(JSON.stringify(existing.skills)) : {} }
  }

  function findConversationAssistant(id: string) {
    return state.assistants.find(item => item.id === resolveAssistantId(id))
  }

  function conversationAssistantIssue(id: string, memberId = currentUser.value.id) {
    const assistant = state.assistants.find(item => item.id === resolveAssistantId(id, memberId))
    if (!assistant) return '原助理已删除或不存在。'
    const hasAccess = (assistant.scope !== 'organization' && assistant.userId === memberId)
      || capabilityMemberIds(assistant.id, assistant.allowedUserIds).includes(memberId)
    if (!hasAccess) return '当前账号已无法使用此会话的助理，请联系助理归属人或管理员恢复使用权限。'
    return assistantRunIssues(assistant, memberId).join('；')
  }

  function assistantRunIssues(assistant: Assistant, memberId: string) {
    if (assistant.suspended) return ['原助理已停用，请联系管理员重新启用。']
    if (assistant.deployment) {
      const memberForDependency: DependencyMember = (dependencyId, parentMemberId) =>
        sharingTarget(dependencyId)?.kind === 'tool' ? assistantCreatorId(assistant) : parentMemberId
      return [
        ...dependencyIssues(assistant.id, nodes.value, state.organizationConnections, state.organizationPlugins, memberId, new Set(), true, memberForDependency),
        ...memberDeploymentIssues(assistant.id, memberId, memberForDependency),
      ]
    }
    const root = { id: assistant.id, name: assistant.name, enabled: true, dependencies: [] as string[], connectionId: capabilityConnectionId(assistant) }
    return dependencyIssues(assistant.id, [root], state.organizationConnections, state.organizationPlugins, memberId).length
      ? ['原助理的运行接入或插件未就绪。'] : []
  }

  // 每轮开始时读取技能、MCP 引用和能力开关，知识等引用和已使用的技能正文仍沿用会话快照。
  function requestBindings(configuration: AssistantRuntimeConfiguration, memberId: string, assistant?: Assistant, pendingIds?: string[]) {
    const resolve = (id: string) => runtimeBinding(id, memberId, configuration, assistant ?? null)
    if (pendingIds) return pendingIds.map(resolve)
    if (!assistant) return configuration.resourceIds.map(resolve)
    const liveIds = new Set([
      ...state.resources.filter(item => isLiveAssistantResource(item.type)).map(item => item.id),
      ...state.organizationConnections.filter(item => item.type !== '模型').map(item => item.id),
      ...state.personalMcpConnections.map(item => item.id),
      ...Object.keys(configuration.bindingTypes ?? {}).filter(id => isLiveAssistantResource(configuration.bindingTypes?.[id])),
    ])
    const enabled = new Set(assistantResourceIds(assistant.resourceIds, assistant.modelId).filter(id => liveIds.has(id)))
    const ids = new Set(configuration.resourceIds.filter(id => !liveIds.has(id) || enabled.has(id)))
    for (const id of enabled) ids.add(id)
    const bindings = [...ids].map(resolve)
    for (const id of defaultCapabilityIds(assistant)) {
      if (ids.has(id) || assistant.disabledCapabilityIds?.includes(id)) continue
      const binding = resolve(id)
      if (binding.canUse) bindings.push(binding)
    }
    return bindings
  }

  function startOrganizationAssistantDebug(assistantId: string) {
    if (!canDebugOrganizationAssistant(assistantId)) return
    const assistant = state.assistants.find(item => item.id === assistantId)
    if (!assistant) return
    const directoryId = makeId('assistant-debug')
    debugSessionsByDirectory.set(directoryId, {
      assistantId, userId: currentUser.value.id, configuration: runtimeConfiguration(assistant),
      directory: { label: '临时工作目录', path: directoryId, folderId: directoryId, folders: [], files: [], canWrite: false },
      messages: [],
    })
    return directoryId
  }

  function readOrganizationAssistantDebug(directoryId: string, desired = 1, modelId?: string) {
    const session = debugSessionsByDirectory.get(directoryId)
    if (!session || session.userId !== currentUser.value.id || !canDebugOrganizationAssistant(session.assistantId)) return
    const assistant = state.assistants.find(item => item.id === session.assistantId)
    if (!assistant) return
    const configuration = session.configuration
    const defaultSelection = modelSelectionForMember(session.userId, undefined, desired)
    const { model, reason: modelIssue } = modelId ? modelSelectionForMember(session.userId, modelId, desired) : defaultSelection
    const runIssues = assistantRunIssues(assistant, session.userId)
    const blockers = [...new Set([...runIssues, modelIssue].filter(Boolean))]
    const warnings = requestBindings(configuration, session.userId, assistant)
      .filter(binding => !binding.canUse)
      .map(binding => `${binding.name ?? binding.type ?? '资源'}：${binding.reason}`)
    return { directory: session.directory, messages: session.messages, model, defaultSelection, blockers, warnings,
      enabledBuiltinToolIds: enabledDshToolIds(assistant.disabledBuiltinToolIds) }
  }

  function sendOrganizationAssistantDebug(
    directoryId: string, text: string, modelId?: string, { attachments = [], references = [] }: Pick<Message, 'attachments' | 'references'> = {},
  ) {
    const content = text.trim()
    const session = debugSessionsByDirectory.get(directoryId)
    if (!session || (!content && !attachments.length)) return false
    const context = readOrganizationAssistantDebug(directoryId, Math.max(1, Array.from(content).length), modelId)
    if (!context?.model || context.blockers.length) return false
    const files = session.directory.files
    const referenced = files.filter(file => references.includes(file.id))
    if (referenced.length !== new Set(references).size || attachmentIssue(attachments)) return false
    for (const file of attachments) {
      if (files.some(item => item.name === file.name && item.sourceFile === file.sourceFile && item.content === file.content)) continue
      const type = file.sourceFile?.type.startsWith('image/') ? 'image' : /\.(?:xlsx?|csv|tsv)$/i.test(file.name) ? 'sheet'
        : /\.pdf$/i.test(file.name) ? 'pdf' : isWorkspaceTextFileName(file.name) ? 'text' : 'document'
      files.push({ ...file, id: makeId('debug-file'), folderId: directoryId, type })
    }
    const sources = [...referenced, ...attachments].map(({ name, content, sourceFile }) => ({ name, content, sourceFile }))
    const reply = draftReply(content, session.configuration.assistantName ?? '组织助理', sources.map(file => file.name), []).text
    session.messages.push(newMessage('user', content, { attachments: sources }), newMessage('assistant', reply, { model: context.model }))
    return true
  }

  function endOrganizationAssistantDebug(directoryId: string) {
    if (debugSessionsByDirectory.get(directoryId)?.userId === currentUser.value.id) debugSessionsByDirectory.delete(directoryId)
  }

  function conversationDirectoryIssue(directory: WorkspaceDirectory = {}) {
    if (directory.spaceId !== undefined) {
      const shared = useSharedWorkspacesStore()
      if (!shared.canAccess(directory.spaceId)) return '原共享空间已不存在，或当前账号已无权访问。'
      if (!shared.canEdit(directory.spaceId)) return '当前仅可查看该共享空间。请恢复编辑权限，或新建会话选择其他工作目录。'
    }
    return resolveConversationDirectory(directory) ? '' : '原工作目录已删除或不存在。'
  }

  function conversationBindingIssues(conversation: Pick<Conversation, 'assistantId' | 'directory' | 'etDrawing'>) {
    return {
      assistant: conversationAssistantIssue(conversation.assistantId),
      directory: conversationDirectoryIssue(conversation.directory),
      context: conversation.etDrawing && !canUseEtDrawingContext(conversation.etDrawing) ? '当前图纸上下文已不可继续使用。' : '',
    }
  }

  function runtimeSkillMetadata(skill: Resource) {
    // Keep the original package metadata for inspection. A copy or an edit has its own effective identity.
    return { ...skill.skillMetadata, name: skill.skillSlug || skill.id, displayName: skill.name, description: skill.description }
  }

  function conversationRuntime(id: string, override?: string, desired = 1, skipModel = false) {
    const conversation = personalConversations.value.find(item => item.id === id)
    if (!conversation) return
    const memberId = currentUser.value.id
    const assistant = findConversationAssistant(conversation.assistantId)
    const bindingIssues = conversationBindingIssues(conversation)
    const bindingIssue = Object.values(bindingIssues).filter(Boolean).join(' ')
    const configuration = conversation.assistantConfiguration?.snapshotVersion === 1 ? conversation.assistantConfiguration
      : assistant ? runtimeConfiguration(assistant, conversation.assistantConfiguration, conversation.messages.length > 0,
        conversation.messages.find(message => message.model)?.model?.id) : conversation.assistantConfiguration
    // 请求开始时固定本轮开关，执行前仍按最新授权和凭据校验每一项。
    const pending = pendingConversations.get(id)
    const bindings = configuration ? requestBindings(configuration, memberId, assistant, pending?.resourceIds) : []
    const enabledBuiltinToolIds = assistant ? pending?.enabledBuiltinToolIds ?? enabledDshToolIds(assistant.disabledBuiltinToolIds) : []
    const model = configuration ? modelSelectionForMember(memberId, override ?? conversation.modelId, desired)
      : { model: undefined, reason: '无法恢复会话配置，请新建会话。' }
    const snapshotNotice = !configuration ? '' : configuration.source === 'legacy-recovery'
      ? '历史记录缺少完整的首次配置；继续时保留已记录内容，其余按兼容配置固定，技能在首次使用时固定。'
      : configuration.snapshotVersion === 1 && conversation.assistantConfiguration
        ? '本会话保留首次发送时的人格、知识等引用和已使用的技能内容。技能、工具、MCP 和连接插件按本轮开始时的助理设置调用。' : ''
    const skillContentChanged = Object.values(configuration?.skills ?? {}).some(snapshot => {
      const skill = state.resources.find(item => item.id === snapshot.id && item.type === '技能')
      return !!skill && JSON.stringify([snapshot.instructions, snapshot.dependencyIds, snapshot.skillSlug, snapshot.skillFiles, snapshot.skillMetadata])
        !== JSON.stringify([skill.skillInstructions ?? '', (skill.dependencyIds ?? []).map(canonicalBindingId), skill.skillSlug, skill.skillFiles, runtimeSkillMetadata(skill)])
    })
    const configurationChanged = !!assistant && !!conversation.assistantConfiguration && !!configuration && (
      assistant.instructions !== configuration.instructions
      || JSON.stringify(assistantResourceIds(assistant.resourceIds, assistant.modelId)) !== JSON.stringify(configuration.resourceIds)
      || skillContentChanged)
    return { assistant, configuration, bindings, enabledBuiltinToolIds, model: model.model, modelReason: model.reason,
      bindingIssue, bindingIssues, blockedReason: conversation.archived ? '此会话已归档，请取消归档后继续。' : bindingIssue || (!skipModel ? model.reason : ''),
      snapshotNotice, configurationChanged,
      warnings: bindings.filter(binding => !binding.canUse).map(binding => `${binding.name ?? binding.type ?? '资源'}：${binding.reason}`) }
  }

  function captureSkillContexts(configuration: AssistantRuntimeConfiguration, bindings: RuntimeBinding[], memberId: string, assistant: Assistant) {
    const used: SkillContextSnapshot[] = []
    const visited = new Set<string>()
    function visit(id: string) {
      const canonicalId = canonicalBindingId(id)
      if (visited.has(canonicalId)) return
      visited.add(canonicalId)
      const skill = state.resources.find(item => item.id === canonicalId && item.type === '技能')
      if (!skill || !runtimeBinding(canonicalId, memberId, configuration, assistant).canUse) return
      configuration.skills ??= {}
      configuration.skills[canonicalId] ??= JSON.parse(JSON.stringify({ id: canonicalId, instructions: skill.skillInstructions ?? '',
        dependencyIds: (skill.dependencyIds ?? []).map(canonicalBindingId), skillSlug: skill.skillSlug,
        skillFiles: skill.skillFiles, skillMetadata: runtimeSkillMetadata(skill) })) as SkillContextSnapshot
      const context = configuration.skills[canonicalId]!
      used.push(context)
      context.dependencyIds.forEach(visit)
    }
    bindings.filter(binding => binding.canUse && binding.type === '技能').forEach(binding => visit(binding.id))
    return used
  }

  function createConversation(assistantId: string, title = '新建会话', directory: WorkspaceDirectory = {}, etDrawingLaunchId?: string) {
    const etDrawing = etDrawingLaunchId ? getEtDrawingLaunch(etDrawingLaunchId) : undefined
    const assistant = visibleAssistants.value.find(item => item.id === resolveAssistantId(assistantId))
    const resolvedDirectory = resolveConversationDirectory(directory)
    if (!assistant || conversationAssistantIssue(assistantId) || !resolvedDirectory || (etDrawingLaunchId && !etDrawing)) return
    const id = makeId('chat')
    state.conversations.push({
      id, userId: currentUser.value.id, title,
      assistantId: assistant.id,
      directory: { ...directory },
      assistantLabel: assistant.name,
      directoryLabel: { label: resolvedDirectory.label, path: resolvedDirectory.path },
      ...(etDrawing ? { etDrawing: { ...etDrawing } } : {}),
      messages: [], createdAt: nowIso(), updatedAt: nowIso(),
    })
    if (etDrawing) etDrawingLaunch.value = undefined
    return id
  }

  function renameConversation(id: string, name: string) {
    const conversation = personalConversations.value.find(item => item.id === id)
    const title = name.trim()
    if (!conversation?.messages.length || !title) return false
    conversation.title = title
    return true
  }

  function setConversationArchived(id: string, archived: boolean, stop = false) {
    const conversation = personalConversations.value.find(item => item.id === id)
    if (!conversation) return false
    if (archived) {
      if (pendingConversations.has(id)) {
        if (!stop) return false
        stopConversationReply(id)
      }
      conversation.pinned = false
      conversation.unread = undefined
      if (stop) {
        const last = conversation.messages.at(-1)
        if (last?.interaction || last?.automationRequest) {
          delete last.interaction
          delete last.automationRequest
        }
      }
    }
    conversation.archived = archived
    return true
  }

  function forkConversation(id: string) {
    const source = personalConversations.value.find(item => item.id === id)
    if (!source) return
    const issues = conversationBindingIssues(source)
    if (issues.assistant || issues.directory || issues.context) return
    // Only completed replies are branch points. A pending user turn stays with the source.
    let end = source.messages.length
    while (end && source.messages[end - 1]?.role !== 'assistant') end--
    if (!end) return
    const base = (source.title || '未命名').replace(/ \(\d+\)$/, '')
    const titles = new Set(personalConversations.value.map(chat => chat.title))
    let number = 1
    while (titles.has(base + ' (' + number + ')')) number++
    const createdAt = nowIso()
    const branch: Conversation = JSON.parse(JSON.stringify({
      ...source, id: makeId('chat'), title: base + ' (' + number + ')', archived: false, pinned: false,
      unread: undefined, createdAt, updatedAt: createdAt, messages: source.messages.slice(0, end),
    }))
    for (const [index, message] of branch.messages.entries()) {
      // File is immutable and can be shared, while the branch owns its own attachment list.
      const attachments = source.messages[index]?.attachments
      if (attachments) message.attachments = attachments.map(item => ({ ...item }))
      // New artifact keys isolate future saves. Replaying history consumes no quota or scheduled jobs.
      message.id = makeId('message')
      delete message.estimatedTokens
      delete message.automationTaskId
      delete message.automationRequest
      delete message.interaction
      delete message.runningChildren
    }
    state.conversations.push(branch)
    return branch.id
  }

  function setConversationModel(id: string, modelId: string) {
    const conversation = personalConversations.value.find(item => item.id === id)
    if (!conversation || conversation.archived || pendingConversations.has(id)) return
    if (modelId && !availableComposerModels.value.some(item => item.id === modelId)) return
    conversation.modelId = modelId || undefined
  }

  function effectiveConversationPermission(permission = defaultConversationPermission) {
    return permission === 'full-access' && currentUser.value.role !== 'admin' ? defaultConversationPermission : permission
  }

  function setConversationPermission(id: string, permission: ConversationPermission) {
    const conversation = personalConversations.value.find(item => item.id === id)
    if (!conversation || conversation.archived || pendingConversations.has(id) || !Object.hasOwn(conversationPermissions, permission)
      || effectiveConversationPermission(permission) !== permission) return false
    conversation.permission = permission
    return true
  }

  function stopConversationReply(id: string) {
    const conversation = personalConversations.value.find(item => item.id === id)
    if (conversation) pendingConversations.get(id)?.controller.abort()
  }

  async function sendConversationMessage(
    id: string, text: string, references: string[] = [], automationReply?: () => AutomationReply,
    options: {
      attachments?: ConversationAttachment[]
      review?: 'accept' | 'decline'
      extensionReply?: (prompt: string) => Pick<Message, 'text' | 'artifactName' | 'artifactContent'> | undefined
    } = {},
  ) {
    const conversation = personalConversations.value.find(item => item.id === id)
    const initialText = text.trim()
    const attachments = options.attachments ?? []
    if (!conversation || (!initialText && !attachments.length) || pendingConversations.has(id)) return
    if (conversation.archived) throw new Error('请取消归档后继续会话。')
    if (conversation.etDrawing && !canUseEtDrawingContext(conversation.etDrawing)) throw new Error('当前账号已无法使用会话中的图纸上下文。')
    const interaction = conversation.messages.at(-1)?.interaction
    if (interaction === 'approval' && !options.review) throw new Error('请先处理当前审批。')
    if (options.review && interaction !== 'approval') throw new Error('审批状态已变化。')
    const issue = attachmentIssue(attachments)
    if (issue) throw new Error(issue)
    const runtime = conversationRuntime(id, conversation.modelId, Math.max(1, Array.from(initialText).length), !!automationReply)
    if (!runtime || runtime.blockedReason || !runtime.configuration || !runtime.assistant) throw new Error(runtime?.blockedReason || '当前会话不可用。')
    conversation.assistantConfiguration = runtime.configuration
    const configuration = conversation.assistantConfiguration
    const permission = effectiveConversationPermission(conversation.permission)
    const pendingMessage = newMessage('user', initialText, { references: directoryReferences(conversation, references),
      ...(attachments.length ? { attachments: attachments.map(file => ({ ...file })) } : {}),
      model: automationReply ? undefined : runtime.model, execution: { state: 'pending', permission } })
    // 本轮沿用发送时的助理设置，实际执行时另行复核扩展和目录权限。
    const disabledExtensionToolIds = [...(runtime.assistant.disabledExtensionToolIds ?? [])]
    const cadSessionKey = cadKey(id)
    const initialDrawing = cadDrawings.get(cadSessionKey)
    // Freeze the selected entities for this request. Validate the host and source file again at execution.
    const cadSnapshot = initialDrawing && { ...initialDrawing, selection: [...initialDrawing.selection] }
    const execution = new AbortController()
    if (options.review === 'accept') pendingMessage.runningChildren = 2
    pendingConversations.set(id, { controller: execution, resourceIds: runtime.bindings.map(binding => binding.id),
      enabledBuiltinToolIds: runtime.enabledBuiltinToolIds })
    conversation.messages.push(pendingMessage)
    const userMessage = conversation.messages[conversation.messages.length - 1]!
    if (conversation.messages.length === 1 && conversation.title === '新建会话') {
      conversation.title = (initialText || attachments[0]?.name || '新建会话').replace(/\s+/g, ' ').slice(0, 24)
    }
    conversation.updatedAt = nowIso()
    let openedCad = false
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(resolve, options.review === 'accept' ? 4500 : 550)
        execution.signal.addEventListener('abort', () => {
          clearTimeout(timeout)
          reject(new DOMException('已停止本轮处理。', 'AbortError'))
        }, { once: true })
      })
      if (conversation.userId !== currentUser.value.id) throw new Error('账号已切换，本轮未继续执行。')
      // In the prototype, steering appends text to the running turn before the simulated response.
      const content = userMessage.text
      const desired = Math.max(1, Array.from(content).length)
      const latest = conversationRuntime(id, conversation.modelId, desired, !!automationReply)
      if (!latest || latest.blockedReason || !latest.assistant || !latest.configuration) throw new Error(latest?.blockedReason || '当前会话不可用。')
      const directory = resolveConversationDirectory(conversation.directory)!
      const allowedFiles = directory.files.filter(file => references.includes(file.id))
      const model = automationReply ? undefined : latest.model
      const usedSkills = automationReply ? [] : captureSkillContexts(configuration, latest.bindings, conversation.userId, latest.assistant)
      const resourceIds = latest.bindings.filter(binding => binding.canUse).map(binding => binding.id)
      // 回复只列出明确引用的资源，默认可调用不表示这轮实际使用了所有工具。
      const referenced = new Set([...configuration.resourceIds, ...latest.assistant.resourceIds])
      const resourceNames = latest.bindings.filter(binding => binding.canUse && binding.name && referenced.has(binding.id)).map(binding => binding.name!)
      if (model) resourceNames.unshift(model.name)
      const context = { instructions: configuration.instructions, skills: usedSkills }
      userMessage.model = model
      userMessage.references = allowedFiles.map(file => file.id)
      userMessage.estimatedTokens = model ? desired : undefined
      userMessage.execution = { state: 'complete', permission, warnings: latest.warnings, resourceIds,
        contextMarker: contextMarker(context), skillMarkers: Object.fromEntries(usedSkills.map(skill => [skill.id, contextMarker(skill)])) }
      if (options.review) {
        conversation.messages.push(newMessage('assistant', options.review === 'accept'
          ? '已完成模拟复核。签字页齐全，附件索引中仍有两条记录需要补充版本后缀。' : '已取消本次复核。', { model }))
      } else if (automationReply) {
        const { text: result, ...details } = automationReply()
        conversation.messages.push(newMessage('assistant', result, details))
      } else {
        const host = cadHost(latest.assistant)
        const useWorkbenchDrawing = conversation.etDrawing && !initialDrawing && !/\.dxf|CAD 图纸/i.test(content)
        const cad = options.extensionReply?.(content) ?? (useWorkbenchDrawing ? undefined : cadReply({
          prompt: content, host, disabledExtensionToolIds, current: host === 'local' ? cadSnapshot : undefined,
          files: directory.files, references: userMessage.references,
          canWrite: permission !== 'read-only' && canSaveConversationArtifact(conversation),
          open: drawing => {
            if (initialDrawing !== cadDrawings.get(cadSessionKey)) return
            if (drawing !== cadSnapshot) cadDrawings.set(cadSessionKey, drawing)
            openedCad = true
          },
        }))
        const officeDocument = cad ?? (conversation.etDrawing ? draftEtDrawingReply(content, conversation.etDrawing)
          : draftOfficeDocument(content, [...allowedFiles, ...attachments]))
        const reply = officeDocument ?? draftReply(content, configuration.assistantName ?? latest.assistant.name,
          [...allowedFiles, ...attachments].map(file => file.name), resourceNames)
        conversation.messages.push(newMessage('assistant', reply.text, { artifactName: reply.artifactName, model,
          ...(officeDocument ? { artifactContent: officeDocument.artifactContent, references: allowedFiles.map(file => file.id) } : {}) }))
      }
      conversation.updatedAt = nowIso()
      conversation.unread = 'done'
      if (latest.assistant.scope === 'organization') useAdminUsageStore().record({ userId: conversation.userId, targetId: latest.assistant.id,
        kind: 'assistant', operation: '助理请求', status: '成功', modelId: model?.id, metering: automationReply ? 'not-called' : 'uncollected',
        inputTokens: 0, outputTokens: 0, priced: false, source: '原型操作', note: '已记录模拟回复与本轮可用资源；Token 未接入真实计量。' })
    } catch (error) {
      const reason = error instanceof Error ? error.message : '本轮执行失败。'
      if (!conversation.archived) conversation.unread = execution.signal.aborted ? 'done' : 'failed'
      userMessage.estimatedTokens = undefined
      userMessage.execution = { state: 'blocked', reason, permission }
      conversation.updatedAt = nowIso()
      throw error
    } finally {
      delete userMessage.runningChildren
      pendingConversations.delete(id)
    }
    return openedCad
  }

  function directoryReferences(conversation: Conversation, references: string[]) {
    return resolveConversationDirectory(conversation.directory)?.files.filter(file => references.includes(file.id)).map(file => file.id) ?? []
  }

  function saveMessageFile(conversationId: string, messageId: string, options?: ArtifactSaveOptions): string | undefined {
    const conversation = personalConversations.value.find(item => item.id === conversationId)
    const message = conversation?.messages.find(item => item.id === messageId && item.role === 'assistant')
    if (!conversation || !message || !canSaveConversationArtifact(conversation)) return
    const directory = resolveConversationDirectory(conversation.directory)
    if (!directory?.canWrite) return
    const id = `artifact-${message.id}`
    if (!options && directory.files.some(file => file.id === id)) return id

    const name = options?.name.trim() ?? message.artifactName ?? '助理产物.md'
    const content = options?.content ?? message.artifactContent ?? message.text
    const folderId = options ? options.folderId : directory.folderId
    return writeOutputFile(directory, id, name, content, folderId, !!options)
  }

  function saveCadOutput(chatId: string | undefined, draftDirectory?: WorkspaceDirectory, draftPermission?: ConversationPermission, draftId?: string) {
    const chat = personalConversations.value.find(item => item.id === chatId)
    if (chatId ? !chat || !canSaveConversationArtifact(chat) : !draftDirectory || draftPermission === 'read-only') return
    const directory = resolveConversationDirectory(chat ? chat.directory : draftDirectory)
    const drawing = cadDrawings.get(cadKey(chatId ?? draftId))
    if (!directory?.canWrite || !drawing?.output || !currentCad(drawing, directory.files)
      || !activeSessionExtensions.value.some(item => item.id === cadExtensionId)) return
    const output = drawing.output
    const id = writeOutputFile(directory, makeId('cad'), output.name.trim(), output.content, directory.folderId, true)
    if (id) output.savedId = id
    return id
  }

  function writeOutputFile(directory: ResolvedWorkspaceDirectory, id: string, name: string, content: string,
    folderId: string | undefined, checkName: boolean) {
    const size = new Blob([content]).size
    if (!validWorkspaceEntryName(name) || !content.trim()
      || (folderId !== directory.folderId && !directory.folders.some(folder => folder.id === folderId))
      || size > 1024 * 1024) return

    if (directory.spaceId !== undefined) {
      return useSharedWorkspacesStore().saveArtifact(directory.spaceId, id,
        { name, folderId, content, size, type: 'text' }, directory.folderId) ? id : undefined
    }

    const existing = myFiles.value.find(file => file.id === id)
    if (existing && !directory.files.some(file => file.id === id)) return
    if (myFiles.value.reduce((total, file) => total + (file.id === id ? 0 : file.size), size) > 2 * 1024 * 1024) return

    if (checkName && workspaceDirectoryHasName(name, folderId, { kind: 'file', id })) return

    const values = { name, folderId, content, size, updatedAt: nowIso() }
    if (existing) Object.assign(existing, values)
    else state.files.push({ ...values, id, userId: currentUser.value.id, type: 'text', source: 'assistant' })
    return id
  }

  function canSaveConversationArtifact(conversation: Conversation) {
    return conversation.userId === currentUser.value.id && !conversation.archived
      && effectiveConversationPermission(conversation.permission) !== 'read-only'
      && !!resolveConversationDirectory(conversation.directory)?.canWrite
      && !conversationAssistantIssue(conversation.assistantId)
      && (!conversation.etDrawing || canUseEtDrawingContext(conversation.etDrawing))
  }

  function startEmployeeThread(employeeId: string) {
    const employee = visibleEmployees.value.find(item => item.id === employeeId)
    if (!employee) return ''
    const existing = employeeThreads.value.find(item => item.employeeId === employeeId)
    if (existing) return existing.id
    const id = makeId('thread')
    state.threads.push({
      id, userId: currentUser.value.id, employeeId, updatedAt: nowIso(),
      messages: [newMessage('assistant', `你好，我是${employee.name}。${employee.description}你可以向我咨询，或交办一项具体工作。`)],
    })
    return id
  }

  function recordTaskProgress(task: Task, text: string) {
    const thread = state.threads.find(item => item.id === task.threadId && item.userId === task.userId)
    if (!thread) return
    thread.messages.push(newMessage('assistant', text, { taskId: task.id }))
    thread.updatedAt = nowIso()
    task.updatedAt = nowIso()
  }

  function runTask(task: Task) {
    const timer = timers.get(task.id)
    if (timer) clearTimeout(timer)
    timers.set(task.id, setTimeout(() => {
      timers.delete(task.id)
      if (task.status !== '进行中') return
      task.status = '待补充'
      task.progress = 65
      task.detail = '已梳理需求并形成初稿。请补充交付范围或确认采用现有资料。'
      recordTaskProgress(task, `「${task.title}」已完成初步整理。请补充相关要求，或确认按现有资料完成。`)
    }, 4500))
  }

  function assignEmployeeTask(threadId: string, draft: EmployeeTaskDraft, proposalMessageId?: string): Task | undefined {
    const thread = employeeThreads.value.find(item => item.id === threadId)
    const title = draft.title.trim()
    const request = draft.request.trim()
    if (!thread || !title || !request) return
    const proposal = proposalMessageId ? thread.messages.find(message => message.id === proposalMessageId && message.taskProposal && !message.taskId) : undefined
    if (proposalMessageId && !proposal) return

    const createdAt = nowIso()
    const task: Task = reactive({
      id: makeId('task'), userId: thread.userId, employeeId: thread.employeeId, threadId,
      title, request, deliverable: draft.deliverable?.trim(), createdAt,
      status: '进行中', progress: 20, detail: '已受理，正在梳理交付要求和已有资料。', updatedAt: createdAt,
    })
    if (proposal) proposal.taskId = task.id
    thread.messages.push(newMessage('user', request, { taskId: task.id }))
    state.tasks.push(task)
    recordTaskProgress(task, '工作已受理。我会在这里同步进展。')
    runTask(task)
    return task
  }

  async function sendEmployeeMessage(threadId: string, text: string) {
    const thread = employeeThreads.value.find(item => item.id === threadId)
    const employee = visibleEmployees.value.find(item => item.id === thread?.employeeId)
    const content = text.trim()
    if (!thread || !employee || !content || pendingThreads.has(threadId)) return false
    pendingThreads.add(threadId)
    thread.messages.push(newMessage('user', content))
    thread.updatedAt = nowIso()
    try {
      await delay(450)
      const active = state.tasks.find(task => task.threadId === thread.id && task.status !== '已完成')
      const asksProgress = /进展|进度|完成了吗|做到哪/.test(content) && active
      const wantsWork = /^(请|麻烦|帮我|把|将)/.test(content)
        && /整理|汇总|核对|检查|准备|生成|列出|统计|跟进|起草|复核/.test(content)
        && !/[？?]$|怎么|如何/.test(content)
      const proposal = !asksProgress && wantsWork
        ? { title: content.replace(/^(请|麻烦)?(帮我)?\s*/, '').replace(/\s+/g, ' ').slice(0, 32), request: content }
        : undefined
      const consultation = employee.id === 'employee-service' && /工单|归类/.test(content)
        ? '可以先按设备使用、备件更换、上门服务和账号服务归类。处理状态单独记录，方便后续筛选未关闭工单。'
        : employee.description || '你可以告诉我目前遇到的具体问题。'
      const reply = asksProgress
        ? `「${active.title}」目前${active.status}。${active.detail}`
        : proposal
          ? '我可以接手这项工作。请核对要求和交付物，确认后可以跟进处理。'
          : consultation
      thread.messages.push(newMessage('assistant', reply, { taskProposal: proposal }))
      thread.updatedAt = nowIso()
      return true
    } finally {
      pendingThreads.delete(threadId)
    }
  }

  function completeTask(task: Task, supplement?: string) {
    const timer = timers.get(task.id)
    if (timer) clearTimeout(timer)
    timers.delete(task.id)
    task.status = '已完成'
    task.progress = 100
    task.detail = '已完成整理，交付结果可查看。'
    task.result = `交付结果 · ${task.title}\n\n1. 已核对工作目标和现有材料。\n2. 已整理处理结果与后续行动项。\n3. 建议确认需要继续跟进的事项。${supplement ? `\n\n补充要求：${supplement}` : ''}`
    recordTaskProgress(task, `「${task.title}」已完成，可以查看交付结果。`)
  }

  function supplementEmployeeTask(taskId: string, text: string) {
    const task = myTasks.value.find(item => item.id === taskId)
    const thread = employeeThreads.value.find(item => item.id === task?.threadId)
    if (!task || !thread || task.status !== '待补充' || !text.trim()) return
    thread.messages.push(newMessage('user', text.trim(), { taskId }))
    completeTask(task, text.trim())
  }

  function advanceEmployeeTask(taskId: string) {
    const task = myTasks.value.find(item => item.id === taskId)
    if (task && task.status !== '已完成') completeTask(task)
  }

  type LegacyBundle = AdminPlugin & { memberAuthorizationVersions?: Record<string, string> }
  let migratedBundleVersions = false
  for (const bundle of state.organizationPlugins as LegacyBundle[]) {
    const legacyVersions = bundle.memberAuthorizationVersions
    if (!legacyVersions) continue
    const [capabilityId] = bundle.capabilityIds
    if (capabilityId && bundle.authorizedVersion === undefined) {
      const versions = bundleAuthorizedMemberIds(capabilityId).map(id => legacyVersions[id] ?? bundle.version)
      // Keep the oldest effective grant version pending until an administrator upgrades the bundle's grants.
      bundle.authorizedVersion = versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0]
    }
    delete bundle.memberAuthorizationVersions
    migratedBundleVersions = true
  }
  if (migratedBundleVersions) persistState(state)

  watchEffect(() => {
    for (const bundle of state.organizationPlugins) {
      const [id] = bundle.capabilityIds
      if (bundle.authorizedVersion && bundle.authorizedVersion !== bundle.version && (!id || !bundleAuthorizedMemberIds(id).length)) {
        delete bundle.authorizedVersion
      }
    }
  })
  // Resume work interrupted by reloading the local prototype.
  state.tasks.filter(task => task.status === '进行中').forEach(runTask)

  // A change to the organization grant can affect parked tabs of another demo account.
  watch(() => state.users.filter(user => user.extensionEntrySettings).map(user => ({
    id: user.id, allowed: new Set(sessionExtensionDirectoryFor(user.id).filter(item => item.entryEnabled).map(item => item.id)),
  })), members => {
    for (const { id, allowed } of members) {
      for (const [key, value] of demoStorage) {
        if (!key.startsWith('ai-worker-conversation-sidebar:' + id + ':') || !value.includes('extension:')) continue
        const layout = readSidebarLayout(JSON.parse(value))
        if (layout) demoStorage.set(key, JSON.stringify(filterSidebarExtensions(layout, allowed)))
      }
      if (!allowed.has(cadExtensionId)) {
        for (const key of cadDrawings.keys()) if (JSON.parse(key)[0] === id) cadDrawings.delete(key)
      }
    }
  })

  return {
    purgeDeletedMemberData,
    assignmentMatches, memberInGrantScope, effectiveAssignmentMembers, runtimeBinding, extensionAvailableForMember, canUseKnowledgeEngine,
    matchingAssignments, modelQuota, modelSelectionStatus, modelSelectionForMember,
    setDefaultModel, testPersonalModel, authorizedModelConfig, testAuthorizedModel, modelRemovedForMember, removeMyModel,
    portalAssistantsFor, catalogResourcesFor, portalConnectorsFor, workbenchDirectoryFor, portalReferencesFor,
    portalConnectors, connectorApplications, myMcpConnections, importPersonalMcp, updatePersonalMcp, testPersonalMcp, connectorAccess,
    deletePersonalMcp, dismissSharedMcp,
    restoreDismissedMcp: (id: string, memberId: string, via: ResourceAssignmentSource) => restoreDismissedResource(id, memberId, via, 'MCP'),
    resolveConnectorId, connectorIsDiscoverable, saveMyConnectorCredential, setAssetDiscoverable, canonicalBindingId, assistantResourceIds, defaultCapabilityIds,
    assistantBindingExtension, extensionEntryEnabled,
    ...toRefs(state), currentUser, myAssistants, sharedAssistants, editableAssistants, organizationAssistants, memberGroupGrants, capabilityMemberIds, catalogResources, capabilityExtensions,
    cadDrawings, cadKey, cadHost, openCadDrawing, saveCadOutput,
    sessionExtensions, sessionExtensionDirectoryFor, activeSessionExtensions, setSessionExtensionEnabled,
    installedExtensions, slotOptions, organizationResourceIssues, optionalDeploymentIssues, memberDeploymentIssues, setImportedResourceEnabled, commitPluginChanges,
    bundleAuthorizedMemberIds, sourcePluginsFor, sourceBundleFor, bundleAuthorization, needsAuthorizationUpgrade, upgradeBundleAuthorization,
    agentResourceSuspended, resourceGrantSnapshot, resourceRemovalIssue, deleteOrganizationModel, setDirectoryResourceState,
    capabilitySuspended, capabilityRemovalIssue, capabilityDataSummary, removeCapabilityInstance, extensionInstances, extensionDirectoryItems,
    agentDirectories, canManageAssets, hasAdminPermission, canManageMcpServiceGrants, canDistributeResource, canDistributeEditors, canShareInPortal, canManagePackageAsset, canEditResourceConfiguration, resourceEditorIds,
    canDebugOrganizationAssistant, startOrganizationAssistantDebug, readOrganizationAssistantDebug, sendOrganizationAssistantDebug, endOrganizationAssistantDebug,
    preferredAssistantId, resolveAssistantId, assistantGrantDetails, assistantAuthorizedMemberCount, assistantDismissedForMember,
    dismissSharedAssistant, restoreDismissedAssistant, removeAssistant, visibleAssistants, myFiles, myFolders,
    sharingTarget, departmentContains, resourceAssignmentSubject, resourceAssignments, saveResourceAssignments, skillGrantImpact,
    canCopyAssistant, copyAssistant, canCopySkill, copySkill, deleteSkill, deleteKnowledgeLibrary, assistantOwner, skillOwner, skillCatalogAccess, modelUsage,
    dismissSharedSkill: (id: string) => dismissSharedResource(id, '技能'),
    dismissSharedKnowledgeLibrary: (id: string) => dismissSharedResource(id, '知识'),
    restoreDismissedSkill: (id: string, memberId: string, via: 'portal' | 'admin') => restoreDismissedResource(id, memberId, via, '技能'),
    restoreDismissedKnowledgeLibrary: (id: string, memberId: string, via: 'portal' | 'admin') => restoreDismissedResource(id, memberId, via, '知识'),
    legacyCapabilityRoles, capabilityGrantSources, resourceAccess, groupActionImpact, applyGroupAction,
    assistantBindableResources, organizationAssistantResources, organizationBindingIssue, visibleResources, availableComposerModels, resolveComposerModel, personalConversations, visibleEmployees, employeeThreads, myTasks, visibleWorkbenches,
    openableWorkbenches, workbenchNavigationItems, workbenchCatalogItems, workbenchDirectoryItems, workbenchEntryEnabled, setWorkbenchEntryEnabled,
    hasDemoWorkbenchShortcut, rememberWorkbenchShortcut,
    setCurrentUser, importPersonalSkill, commitImportedResources, savePersonalResource, saveOrganizationSkill, skillConfigurationRevision, assistantResourceBindings, assistantConfigurationRevision, createPersonalAssistant, createOrganizationAssistant, savePersonalAssistant, saveOrganizationAssistant,
    createWorkspaceFolder, renameWorkspaceEntry, moveWorkspaceEntry, deleteWorkspaceEntry, workspaceDirectoryHasName,
    canUseEtDrawingContext, prepareEtDrawingConversation, getEtDrawingLaunch,
    resolveConversationDirectory, writeWorkspaceTextFile, importWorkspaceTextProject, createWorkspaceTextProject, commitWorkspaceFiles,
    transferResourceOwnership, conversationRuntime, conversationAssistantIssue, conversationDirectoryIssue,
    createConversation, renameConversation, forkConversation, setConversationArchived, setConversationModel,
    effectiveConversationPermission, setConversationPermission, sendConversationMessage, stopConversationReply,
    saveMessageFile, canSaveConversationArtifact,
    startEmployeeThread, sendEmployeeMessage, assignEmployeeTask, supplementEmployeeTask, advanceEmployeeTask,
  }
})
