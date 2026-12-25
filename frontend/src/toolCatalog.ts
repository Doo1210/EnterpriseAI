import { toolCategories, toolPresentation } from './toolPresentation'
import { organizationUseGrant } from './resourceCard'
import { dshTools, type DshTool } from './dshTools'
import type { ExtensionCategory } from './extensionCatalog'
import type { Resource } from './stores/platform'
import { extensionOperations } from './stores/toolCatalogSample'

export const toolTabs = [
  { value: '', label: '全部' }, { value: 'extension', label: '扩展工具' },
  { value: 'independent', label: '独立工具' }, { value: 'builtin', label: '内置工具' },
] as const
export type ToolTab = typeof toolTabs[number]['value']
const sourceOrder = new Map<string, number>(toolTabs.map(({ value }, index) => [value, index]))

interface ToolExtension {
  id: string
  name: string
  category: ExtensionCategory
  disabled: boolean
  entryEnabled?: boolean
  status?: string
}

type PluginTool = Resource & { extension?: ToolExtension; debugVersion?: string; debugLabel?: string }
export type CatalogTool = PluginTool | (DshTool & { extension?: never; risk?: never })

// 门户与后台「查看资源」只为插件提供的工具展示授权和成员版本。
export function memberToolCardInfo(tool: CatalogTool, versionFor: (item: { id: string }) => string | undefined) {
  if (tool.builtInTool) return {}
  if (tool.debugVersion) return { currentVersion: tool.debugVersion }
  return { grant: organizationUseGrant, currentVersion: versionFor(tool.extension ?? tool) }
}

export function extensionToolId(extensionId: string, identifier: string) {
  return `extension:${extensionId}:${identifier}`
}

// 仅用于展示和配置。自带工具不写入资源、授权或插件实例表。
export function extensionTools(extensions: ToolExtension[]): PluginTool[] {
  const tools = new Map<string, PluginTool>()
  for (const extension of extensions) {
    if (!Object.hasOwn(extensionOperations, extension.id)) continue
    for (const [toolIdentifier, name, description, risk = '常规'] of extensionOperations[extension.id]) {
      const id = extensionToolId(extension.id, toolIdentifier)
      tools.set(id, {
        id, type: '工具', toolIdentifier, name, description, risk, extension,
        scope: 'organization', ownerId: 'org', allowedUserIds: [],
        status: extension.status === '已停用' ? '停用' : extension.disabled ? '未连接' : '可用',
        unavailableReason: extension.disabled ? '所属扩展' + (extension.status || '暂不可用') + '。' : undefined,
      })
    }
  }
  return [...tools.values()]
}

export function toolSection(tool: CatalogTool) {
  if ('purpose' in tool) return {
    key: 'dsh:' + tool.purpose, title: tool.purpose, order: tool.order, source: 'builtin',
  }
  const extension = tool.extension
  if (extension) return {
    key: 'extension:' + extension.id, title: extension.name + '的工具',
    order: 0, source: 'extension', extension,
  }
  if (tool.builtInTool) {
    const title = toolPresentation(tool).category
    return { key: title, title, order: toolCategories.indexOf(title), source: 'builtin' }
  }
  return { key: 'independent', title: '独立工具', order: 0, source: 'independent' }
}

export type ToolSection = ReturnType<typeof toolSection>

// 先分节再分页，跨页的节保留标题并使用完整的匹配数。
export function groupTools<T>(items: T[], sectionOf: (item: T) => ToolSection) {
  const groups = new Map<string, ToolSection & { items: T[] }>()
  for (const item of items) {
    const section = sectionOf(item)
    const group = groups.get(section.key)
    if (group) group.items.push(item)
    else groups.set(section.key, { ...section, items: [item] })
  }
  // 「全部」按页签排列来源，来源内部保留各自的分节顺序。失效引用排在末尾。
  const rank = (section: ToolSection) => sourceOrder.get(section.source) ?? toolTabs.length
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.order - b.order)
}

// 目录用 dsh 实际调用名替代旧的模拟内置工具。助理绑定和会话仍使用各自的运行数据。
export function catalogTools(resources: Resource[], extensions: ToolExtension[]): CatalogTool[] {
  const plugins = resources.filter(item => item.type === '工具' && !item.builtInTool)
  const tools = [...dshTools, ...plugins, ...extensionTools(extensions)]
  return [...new Map(tools.map(tool => [tool.id, tool])).values()]
}

export function memberTools(resources: Resource[], extensions: ToolExtension[]): CatalogTool[] {
  return groupTools(catalogTools(resources, extensions), toolSection).flatMap(group => group.items)
}

export function matchesTool(tool: CatalogTool, term: string, tab = '') {
  if (tab && toolSection(tool).source !== tab) return false
  const labels = 'purpose' in tool ? [tool.purpose, tool.condition, '内置工具'] : [tool.extension?.name]
  return !term || [tool.name, tool.description, tool.toolIdentifier, tool.id, ...labels]
    .some(value => value?.toLowerCase().includes(term))
}
