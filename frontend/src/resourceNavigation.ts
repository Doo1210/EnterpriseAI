import { BookOpen, Bot, Cable, Cpu, Layers3, LayoutGrid, Network, PanelsRightBottom, Plug, Puzzle, Server, Workflow, Wrench, type LucideIcon } from 'lucide-vue-next'
import type { LocationQueryRaw, RouteLocationRaw } from 'vue-router'
import { pluginMenuNames, pluginTypeLabel } from '@/extensionCatalog'
import type { AssetKind, AssetType } from '@/assetAccess'
import { mcpDirectoryExtension, resourceApplicationsEnabled } from '@/assetAccess'
import type { Resource, User } from '@/stores/platform'

export const resourceTypes = ['模型', '技能', '工具', 'MCP', '知识', '可调用服务'] as const satisfies readonly Resource['type'][]

export const resourceIcons = {
  助理: Bot,
  模型: Cpu,
  技能: Layers3,
  MCP: Cable,
  知识: BookOpen,
  工具: Wrench,
  可调用服务: Server,
  连接器: Plug,
  能力扩展: Puzzle,
  会话扩展: PanelsRightBottom,
  工作台: LayoutGrid,
} satisfies Record<AssetType | '助理', LucideIcon>

export const resourceTypeItems = resourceTypes.map(type => ({ type, label: pluginTypeLabel(type), icon: resourceIcons[type] }))
const assetNavigationTypes = ['模型', '技能', 'MCP', '知识', '工具', '连接器'] as const

type SearchableResource = Pick<Resource, 'id' | 'name' | 'description' | 'skillSlug' | 'toolIdentifier' | 'modelIdentifier'> & { type?: Resource['type'] }

export function matchesResourceSearch(item: SearchableResource, term: string) {
  const toolId = item.type === '工具' ? item.id : undefined
  return [item.name, item.description, item.skillSlug, item.toolIdentifier, item.modelIdentifier, toolId].join(' ').toLowerCase().includes(term)
}

type PortalResourceMenuItem = { label: string; icon: LucideIcon } & (
  { type: (typeof assetNavigationTypes)[number] } | { type: '能力扩展'; id: string }
)
export const capabilityExtensionIcons = new Map<string, LucideIcon>([
  [mcpDirectoryExtension.id, resourceIcons.MCP], ['knowledge', resourceIcons.知识], ['ontology', Network], ['workflow', Workflow],
])

export function extensionMenuIcon(id: string) {
  return capabilityExtensionIcons.get(id) ?? resourceIcons.能力扩展
}

export function portalResourceMenu(extensions: readonly { id: string; name: string; directoryName?: string }[], canOpenExtension: (id: string) => boolean) {
  const extensionItems = extensions.filter(item => item.id !== 'knowledge' && canOpenExtension(item.id))
    .map((item): PortalResourceMenuItem => ({
      type: '能力扩展', id: item.id, label: item.directoryName ?? item.name, icon: extensionMenuIcon(item.id),
    }))
  return assetNavigationTypes.flatMap((type): PortalResourceMenuItem[] => {
    if (type === 'MCP' && !canOpenExtension(mcpDirectoryExtension.id)) return []
    if (type === '知识' && !canOpenExtension('knowledge')) return []
    const item = { type, label: pluginTypeLabel(type), icon: resourceIcons[type] }
    return type === '工具' ? [...extensionItems, item] : [item]
  })
}

export function resourceLibraryMenu(...args: Parameters<typeof portalResourceMenu>) {
  return [
    ...portalResourceMenu(...args),
    { type: '扩展', label: pluginMenuNames.扩展, icon: resourceIcons.能力扩展 } as const,
  ]
}

const ownershipTabs = [{ label: '全部', value: '' }, { label: '我的', value: 'mine' }, { label: '共享', value: 'shared' }] as const
const discoveryTab = { label: '发现', value: 'discover' } as const
const availableTabs = [{ label: '我可用的', value: '' }, discoveryTab] as const
const legacyTabs = [{ label: '我的', value: '' }, discoveryTab] as const

export function assetCatalogTabs(type: AssetType) {
  switch (type) {
    case '模型':
    case 'MCP':
    case '知识':
    case '技能': return ownershipTabs
    case '工具':
    case '会话扩展': return []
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
  if (id === mcpDirectoryExtension.id) return resourceLibraryLocation({}, 'MCP')
  if (id === 'knowledge') return resourceLibraryLocation({}, '知识')
  if (id === 'ontology' || id === 'workflow') return { name: 'asset-knowledge-extension', params: { id } }
  return assetDetailLocation({ kind: 'extension', id }, query)
}

export function resourceTypeFromQuery(query: LocationQueryRaw) {
  return resourceTypes.find(type => type === query.type || pluginTypeLabel(type) === query.type) ?? resourceTypes[0]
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
    : asset.kind === 'extension' && query.tab === 'resource' ? 'resource'
    : asset.kind === 'connector' && query.type === 'MCP' ? assetCatalogTab('MCP', query) : isAssetDiscovery(query) ? 'discover' : ''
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
    case 'connector': return query.type === 'MCP' ? resourceLibraryLocation(query, 'MCP') : { name: 'asset-connectors', query: listQuery }
    case 'extension': return { name: 'asset-extensions', query: { ...listQuery, tab: query.tab === 'resource' ? 'resource' : listQuery.tab } }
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

export const memberAssetDirectories = { mcp: 'MCP', knowledge: '知识', ontology: '本体', workflow: '工作流' } as const
export type MemberAssetKind = keyof typeof memberAssetDirectories
export type MemberAssetDirectory = typeof memberAssetDirectories[MemberAssetKind]

export function memberResourceBreadcrumbs(member: Pick<User, 'id' | 'name'>, kind: 'assistant' | 'skill' | MemberAssetKind, query: LocationQueryRaw) {
  const { memberResourceOwner: _owner, memberResourceId: _resource, memberResourceAction: _action, ...listQuery } = query
  return [
    memberManagementBreadcrumb(query),
    { label: member.name + '的资源', to: { name: 'admin-member-resources', params: { id: member.id },
      query: { ...listQuery, memberResourceType: kind } } },
  ]
}
