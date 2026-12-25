import type { ResourceGovernanceFields } from '@/resourceGovernance'
import type { ConnectorProvider, MemberConnectorAccount } from '@/connectorAccount'
import type { ModelProtocol, ModelProvider } from '@/modelConfiguration'
import type { AssetBinding, BusinessApiOperation } from '@/businessAssetPackage'
import type { McpCheck, McpConfiguration, McpImportMode } from '@/mcpConnection'
import type { BundlePluginEntry, PackagePluginDependency, PluginPackage } from '@/pluginPackage'
import { capabilityExtensionCatalog } from '@/assetAccess'
import type { PlatformState } from './platform'

export interface PackageDeployment {
  kind: 'plugin' | 'asset'
  packageId: string
  requiredIds?: string[]
  optionalIds?: string[]
  plugins?: PackagePluginDependency[]
  slots?: AssetBinding[]
}

export interface ImportedCapabilityExtension {
  directoryName?: string
  id: string
  name: string
  description: string
  kind: 'extension'
  type: '能力扩展' | '会话扩展'
  defaultEnabled: false
  enabled: boolean
  deployment: PackageDeployment
}

export interface OrganizationCapabilityFields extends ResourceGovernanceFields {
  deployment?: PackageDeployment
  discoverable?: boolean
  maintainerId?: string
  publisherIds?: string[]
  activeVersion?: string
  availableVersions?: string[]
  connectionId?: string | null
  versionSnapshots?: Record<string, CapabilityConfiguration>
  dependencyIds?: string[]
  releases?: { version: string; at: string; actor: string; notes: string }[]
}

interface CapabilityConfiguration {
  name: string
  description: string
  instructions: string
  resourceIds: string[]
  role?: string
}

type ConfigurableCapability = OrganizationCapabilityFields & CapabilityConfiguration

const sampleUpdates = new Set(['assistant-org-documents', 'employee-design', 'model-deepseek', 'skill-summary', 'mcp-files'])

export function capabilityVersions(item: OrganizationCapabilityFields & { id: string }, isDraft = false) {
  if (item.availableVersions !== undefined) return item.availableVersions
  if (isDraft) return []
  return sampleUpdates.has(item.id) ? ['1.0.0', '1.1.0'] : ['1.0.0']
}

export function activeCapabilityVersion(item: OrganizationCapabilityFields & { id: string }, isDraft = false) {
  return item.activeVersion ?? (item.availableVersions === undefined ? capabilityVersions(item, isDraft)[0] : undefined)
}

export function captureCapabilityVersion(item: ConfigurableCapability, version: string) {
  const { name, description, instructions, resourceIds, role } = item
  item.versionSnapshots ??= {}
  item.versionSnapshots[version] ??= { name, description, instructions, resourceIds: [...resourceIds], ...(role === undefined ? {} : { role }) }
}

export function activeConfiguration<T extends ConfigurableCapability & { id: string }>(item: T): T {
  const version = activeCapabilityVersion(item)
  const snapshot = version ? item.versionSnapshots?.[version] : undefined
  return snapshot ? { ...item, ...snapshot } : item
}

export interface AdminConnection extends ResourceGovernanceFields {
  // 仅标记预置演示数据，后续导入和新建的实例照常进入目录。
  connectorSample?: number | 'dependency'
  deployment?: PackageDeployment
  businessApiOperations?: BusinessApiOperation[]
  discoverable?: boolean
  id: string
  name: string
  description?: string
  type: '模型' | 'MCP' | '业务 API' | '业务系统' | '企业消息'
  endpoint: string
  mcpConfig?: McpConfiguration
  mcpImportMode?: McpImportMode
  modelProvider?: ModelProvider
  modelProtocol?: ModelProtocol
  status: '正常' | '待检测' | '异常' | '已停用'
  statusBeforeSuspension?: '正常' | '待检测' | '异常'
  lastCheckedAt?: string
  credentialMode?: 'environment' | 'organization' | 'member' | 'none' | 'oauth'
  credentialRef?: string
  memberCredentialRefs?: Record<string, string>
  accountProvider?: ConnectorProvider
  memberAccounts?: Record<string, MemberConnectorAccount>
  lastError?: string
  checks?: McpCheck[]
}

export type PluginDeliveryType = 'Plugin' | 'Bundle'
export const pluginPackageFeatureTypes = ['工作台', '连接器', '能力扩展', '会话扩展', '工具'] as const

export interface PluginManifest {
  source?: string
  dependencyIds: string[]
  capabilityIds: string[]
}

export interface AdminPlugin extends PluginManifest {
  id: string
  name: string
  description: string
  deliveryType?: PluginDeliveryType
  enabled: boolean
  version: string
  versions: string[]
  previousVersions?: string[]
  versionManifests?: Record<string, PluginManifest>
  packageManifests?: Record<string, PluginPackage>
  plugins?: BundlePluginEntry[]
  authorizedVersion?: string
  /** 实例移除后仍保留插件的类型与原标识，供来源查阅和升级校验。 */
  removedCapability?: { id: string; name: string; type: typeof pluginPackageFeatureTypes[number] }
  sourceFile?: string
  pendingInstallation?: boolean
  /** 首次安装时沿用门户演示目录的标识，待安装时不登记能力应用。 */
  presetExtensionId?: string
  loadStatus: '已加载' | '未加载' | '加载失败'
  lastError?: string
  checkedAt?: string
}

export function pluginManifest(plugin: AdminPlugin, version: string): PluginManifest {
  return version !== plugin.version ? plugin.versionManifests?.[version] ?? plugin : plugin
}

export function pluginPackageFeatureIds(state: Pick<PlatformState, 'workbenches' | 'resources' | 'organizationConnections'> & Partial<Pick<PlatformState, 'organizationExtensions'>>) {
  return new Set([
    ...state.workbenches.map(item => item.id),
    ...state.organizationConnections.filter(item => item.type !== '模型').map(item => item.id),
    ...capabilityExtensionCatalog.map(item => item.id),
    ...(state.organizationExtensions ?? []).map(item => item.id),
    ...state.resources.filter(item => item.type === '工具' && item.scope === 'organization').map(item => item.id),
  ])
}

const legacyAssistantPluginId = 'plugin-assistants'
const documentPluginDescription = '提供表格分析工具，汇总指标、异常与变化。'

export function migratePluginPackageContents(state: PlatformState) {
  let changed = false
  const validIds = pluginPackageFeatureIds(state)
  for (const plugin of state.organizationPlugins) {
    for (const manifest of [plugin, ...Object.values(plugin.versionManifests ?? {})]) {
      const featureIds = manifest.capabilityIds.filter(id => validIds.has(id))
      if (featureIds.length === manifest.capabilityIds.length) continue
      manifest.capabilityIds = featureIds
      changed = true
    }
  }
  const legacy = state.organizationPlugins.find(item => item.id === legacyAssistantPluginId)
  if (legacy && !legacy.capabilityIds.length && !Object.values(legacy.versionManifests ?? {}).some(manifest => manifest.capabilityIds.length)) {
    state.organizationPlugins = state.organizationPlugins.filter(item => item.id !== legacyAssistantPluginId)
    for (const plugin of state.organizationPlugins) {
      for (const manifest of [plugin, ...Object.values(plugin.versionManifests ?? {})]) {
        manifest.dependencyIds = manifest.dependencyIds.filter(id => id !== legacyAssistantPluginId)
      }
    }
    changed = true
  }
  const documents = state.organizationPlugins.find(item => item.id === 'plugin-documents')
  if (documents?.description === '提供文档总结与表格分析功能。') {
    documents.description = documentPluginDescription
    changed = true
  }
  return changed
}

export function makeAdminPlugins(): AdminPlugin[] {
  return [
    { id: 'plugin-workbenches', name: '业务工作台组件', description: '提供设计、外贸、物料及质量等预置工作台。', deliveryType: 'Bundle', source: '平台预置', enabled: true, version: '1.0.0', versions: ['1.0.0', '1.1.0'], dependencyIds: [],
      capabilityIds: [
        'workbench-design', 'workbench-trade', 'demo-workbench-material-reconciliation', 'demo-workbench-quality-followup', 'demo-workbench-engineering-change',
        // Include workbenches retained by older browser profiles during migration.
        'demo-mine-workbench-project-review', 'demo-mine-workbench-service-handover', 'demo-mine-workbench-document-archive',
      ], loadStatus: '已加载' },
    { id: 'plugin-documents', name: '文档工具组件', description: documentPluginDescription, deliveryType: 'Plugin', source: '平台预置', enabled: true, version: '1.0.0', versions: ['1.0.0', '1.1.0'], dependencyIds: [], capabilityIds: ['tool-sheet'], loadStatus: '已加载' },
  ]
}

export interface OrganizationDepartment {
  id: string
  name: string
  parentId?: string
  leaderId?: string
}

export function buildDepartmentTree(departments: OrganizationDepartment[]) {
  type Node = OrganizationDepartment & { children: Node[] }
  const nodes = new Map<string, Node>(departments.map(department => [department.id, { ...department, children: [] }]))
  const roots: Node[] = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export const organizationRoleLabels = {
  admin: '系统管理员',
  developer: '开发人员',
  operator: '运行运营人员',
  'platform-operator': '平台运维人员',
  member: '普通用户',
}

export interface AdminChange {
  id: string
  at: string
  actor: string
  target: string
  action: string
  before: string
  after: string
  description?: string
  targetId?: string
  targetType?: 'member' | 'role' | 'capability' | 'connection' | 'plugin' | 'department' | 'group'
  relatedIds?: string[]
}

export interface OrganizationGroup {
  id: string
  name: string
  description: string
  enabled: boolean
  memberIds: string[]
  capabilityIds: string[]
}

const defaultConnections: Record<string, string> = {
  'model-deepseek': 'connection-model-deepseek',
  'mcp-files': 'connection-mcp-files',
}

export function capabilityConnectionId(item: OrganizationCapabilityFields & { id: string }) {
  return item.connectionId === undefined ? defaultConnections[item.id] : item.connectionId ?? undefined
}

export function connectionIsReady(id: string | undefined, connections: AdminConnection[]) {
  return !id || connections.some(connection => connection.id === id && connection.status === '正常')
}

export function makeAdminConnections(): AdminConnection[] {
  const lastCheckedAt = '2026-11-11T09:30:00+08:00'
  return [
    { id: 'connection-model-deepseek', name: '企业模型网关', type: '模型', endpoint: 'https://model.example.com/v1', status: '正常', lastCheckedAt },
    { id: 'connection-mcp-files', name: '企业文档 MCP', type: 'MCP', endpoint: 'https://documents.example.com/mcp', status: '正常', lastCheckedAt },
    { id: 'connection-business', name: '项目系统（演示）', type: '业务系统', endpoint: 'https://projects.example.com/api', status: '待检测' },
  ]
}

export function makeAdminChanges(): AdminChange[] {
  return [
    { id: 'admin-sample-grant', at: '2026-11-11T10:15:00+08:00', actor: '林知远', target: '文档整理助理', action: '分配使用权', before: '林知远', after: '林知远、周可欣' },
    { id: 'admin-sample-connection', at: '2026-11-11T09:30:00+08:00', actor: '林知远', target: '企业模型网关', action: '模拟检测连接', before: '待检测', after: '正常' },
  ]
}
