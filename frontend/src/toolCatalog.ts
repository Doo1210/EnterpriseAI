import { toolCategories, toolPresentation } from './toolPresentation'
import type { ExtensionCategory } from './extensionCatalog'
import type { Resource } from './stores/platform'
import { extensionOperations } from './stores/toolCatalogSample'

export const toolTabs = [
  { value: '', label: '全部' }, { value: 'builtin', label: '内置工具' },
  { value: 'extension', label: '扩展工具' }, { value: 'independent', label: '独立工具' },
] as const

interface ToolExtension {
  id: string
  name: string
  category: ExtensionCategory
  disabled: boolean
  entryEnabled?: boolean
  status?: string
}

export type CatalogTool = Resource & { extension?: ToolExtension }

export function extensionToolId(extensionId: string, identifier: string) {
  return `extension:${extensionId}:${identifier}`
}

// 仅用于展示和配置。自带工具不写入资源、授权或插件实例表。
export function extensionTools(extensions: ToolExtension[]): CatalogTool[] {
  const tools = new Map<string, CatalogTool>()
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

export function toolSection(tool: CatalogTool, admin = false) {
  const extension = tool.extension
  if (extension) return {
    key: 'extension:' + extension.id, title: extension.name + '的工具',
    order: toolCategories.length + (admin ? 1 : 0), source: 'extension', extension,
  }
  if (tool.builtInTool) {
    const title = toolPresentation(tool).category
    return { key: title, title, order: toolCategories.indexOf(title), source: 'builtin' }
  }
  return {
    key: 'independent', title: admin ? '独立工具' : '其他',
    order: toolCategories.length + (admin ? 0 : 1), source: 'independent',
  }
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
  return [...groups.values()].sort((a, b) => a.order - b.order)
}

export function memberTools(resources: Resource[], extensions: ToolExtension[]): CatalogTool[] {
  const tools = [...resources.filter(item => item.type === '工具'), ...extensionTools(extensions)]
  return groupTools([...new Map(tools.map(tool => [tool.id, tool])).values()], toolSection).flatMap(group => group.items)
}
