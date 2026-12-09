import { BookOpen, Cable, Cpu, Layers3, LayoutGrid, Network, Plug, Puzzle, Server, Workflow, Wrench, type LucideIcon } from 'lucide-vue-next'
import type { LocationQueryRaw, RouteLocationRaw } from 'vue-router'
import type { AssetKind, AssetType } from '@/assetAccess'
import { resourceApplicationsEnabled } from '@/assetAccess'
import type { Resource, User } from '@/stores/platform'

export const resourceTypes = ['模型', '技能', '工具', 'MCP', '知识', '可调用服务'] as const satisfies readonly Resource['type'][]

const resourceIcons = {
  模型: Cpu,
  技能: Layers3,
  MCP: Cable,
  知识: BookOpen,
  工具: Wrench,
  可调用服务: Server,
  连接器: Plug,
} satisfies Record<Resource['type'], LucideIcon>

export const resourceTypeItems = resourceTypes.map(type => ({ type, label: type, icon: resourceIcons[type] }))
export const assetNavigationItems = (['模型', '技能', 'MCP', '知识', '工具'] as const)
  .map(type => ({ type, label: type, icon: resourceIcons[type] }))
export const assetTypeIcons = new Map<AssetType, LucideIcon>([
  ...resourceTypeItems.map(({ type, icon }) => [type, icon] as const),
  ['工作台', LayoutGrid], ['连接器', Plug], ['能力扩展', Puzzle],
])
export const capabilityExtensionIcons = new Map<string, LucideIcon>([
  ['knowledge', BookOpen], ['ontology', Network], ['workflow', Workflow],
])

const ownershipTabs = [{ label: '全部', value: '' }, { label: '我的', value: 'mine' }, { label: '共享', value: 'shared' }] as const
const discoveryTab = { label: '发现', value: 'discover' } as const
const availableTabs = [{ label: '我可用的', value: '' }, discoveryTab] as const
const legacyTabs = [{ label: '我的', value: '' }, discoveryTab] as const

export function assetCatalogTabs(type: AssetType) {
  switch (type) {
    case '模型':
    case '技能': return ownershipTabs
    case '工具':
    case 'MCP':
    case '知识': return []
    case '工作台':
    case '连接器':
    case '能力扩展': return resourceApplicationsEnabled ? availableTabs : []
    default: return resourceApplicationsEnabled ? legacyTabs : []
  }
}

export function assetCatalogTab(type: AssetType, query: LocationQueryRaw) {
  return assetCatalogTabs(type).find(option => option.value === query.tab)?.value ?? ''
}

export function capabilityExtensionLocation(id: string, query: LocationQueryRaw = {}): RouteLocationRaw {
  if (id === 'knowledge') return resourceLibraryLocation({}, '知识')
  if (id === 'ontology' || id === 'workflow') return { name: 'asset-knowledge-extension', params: { id } }
  return assetDetailLocation({ kind: 'extension', id }, query)
}

export function resourceTypeFromQuery(query: LocationQueryRaw) {
  return resourceTypes.find(type => type === query.type) ?? resourceTypes[0]
}

export function isAssetDiscovery(query: LocationQueryRaw) {
  return resourceApplicationsEnabled && query.tab === 'discover'
}

export type AssetDetailKind = Exclude<AssetKind, 'workbench'> | 'ontology' | 'workflow'

export function resourceInfoLocation(type: '模型' | '工具', id: string, query: LocationQueryRaw) {
  const location = resourceLibraryLocation({ ...query, type }, type)
  return { ...location, query: { ...location.query, [type === '模型' ? 'model' : 'tool']: id } }
}

export function assetDetailLocation(asset: { kind: AssetDetailKind; id: string; type?: AssetType }, query: LocationQueryRaw, preview?: boolean): RouteLocationRaw {
  if (asset.kind === 'resource' && (asset.type === '模型' || asset.type === '工具')) return resourceInfoLocation(asset.type, asset.id, query)
  const tab = asset.kind === 'resource' && asset.type
    ? assetCatalogTab(asset.type, query)
    : isAssetDiscovery(query) ? 'discover' : ''
  return {
    name: 'asset-detail', params: { kind: asset.kind, id: asset.id },
    query: {
      type: asset.kind === 'resource' ? asset.type : query.type === 'MCP' ? 'MCP' : undefined,
      tab: tab || undefined,
      preview: resourceApplicationsEnabled ? (preview === true && tab !== 'discover' ? '1' : preview === false && tab === 'discover' ? '0' : undefined) : undefined,
      q: typeof query.q === 'string' ? query.q : undefined,
    },
  }
}

export function assetDetailListLocation(kind: AssetDetailKind, query: LocationQueryRaw): RouteLocationRaw {
  const listQuery = { tab: isAssetDiscovery(query) ? 'discover' : undefined, q: typeof query.q === 'string' ? query.q : undefined }
  switch (kind) {
    case 'connector': return query.type === 'MCP' ? resourceLibraryLocation({ ...listQuery, type: 'MCP' }, 'MCP') : { name: 'asset-connectors', query: listQuery }
    case 'extension': return { name: 'asset-extensions', query: listQuery }
    case 'ontology':
    case 'workflow': return { name: 'asset-knowledge-extension', params: { id: kind }, query: listQuery }
    default: return resourceLibraryLocation(query, resourceTypeFromQuery(query))
  }
}

export function resourceLibraryLocation(query: LocationQueryRaw, type: Resource['type']) {
  const sameType = type === resourceTypeFromQuery(query)
  return {
    path: '/work/resources',
    query: {
      type: type === resourceTypes[0] ? undefined : type,
      tab: sameType ? assetCatalogTab(type, query) || undefined : undefined,
      q: sameType && typeof query.q === 'string' ? query.q : undefined,
    },
  }
}

export function memberManagementBreadcrumb(query: LocationQueryRaw) {
  const listQuery = Object.fromEntries(Object.entries(query).filter(([key]) => !key.startsWith('memberResource')))
  return { label: '用户管理', to: { name: 'admin-members', query: listQuery } }
}

export function memberResourceBreadcrumbs(member: Pick<User, 'id' | 'name'>, kind: 'assistant' | 'skill', query: LocationQueryRaw) {
  const { memberResourceOwner: _owner, memberResourceId: _resource, memberResourceAction: _action, ...listQuery } = query
  return [
    memberManagementBreadcrumb(query),
    { label: member.name + '的资源', to: { name: 'admin-member-resources', params: { id: member.id },
      query: { ...listQuery, memberResourceType: kind } } },
  ]
}
