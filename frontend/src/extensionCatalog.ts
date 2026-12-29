import type { usePlatformStore } from './stores/platform'

// 展示名与包清单、授权记录、路由中的类型标识分开维护。
export const pluginMenuNames = {
  工具: '工具插件',
  连接器: '连接插件',
  扩展: '交互插件',
} as const

export const extensionCategories = [
  { value: 'workbench', label: '工作台', kind: '工作台', permission: 'workbench' },
  { value: 'resource', label: '资源扩展', kind: '能力扩展', permission: 'extension' },
  { value: 'session', label: '会话扩展', kind: '会话扩展', permission: 'session-extension' },
] as const
export type ExtensionCategory = typeof extensionCategories[number]

export function extensionTabs(categories: readonly ExtensionCategory[] = extensionCategories) {
  return [{ value: '', label: '全部' }, ...categories]
}

export function pluginTypeLabel(type: string) {
  if (type === '工具' || type === '连接器' || type === '扩展') return pluginMenuNames[type]
  return extensionCategories.find(category => category.kind === type)?.label ?? type
}

export function pluginTypeKey(type: unknown) {
  if (type === pluginMenuNames.工具) return '工具'
  if (type === pluginMenuNames.连接器) return '连接器'
  return extensionCategories.find(category => category.label === type)?.kind ?? type
}

// 工具菜单和企业助理取组织侧实例，扩展管理页再按可管理的类型过滤。
export function organizationExtensions(platform: ReturnType<typeof usePlatformStore>,
  categories: readonly ExtensionCategory[] = extensionCategories) {
  return categories.flatMap((category): {
    id: string; name: string; description: string; category: ExtensionCategory; disabled: boolean; status?: string
  }[] => {
    const entries = category.kind === '工作台' ? platform.workbenches
      : category.kind === '会话扩展' ? platform.sessionExtensions : platform.installedExtensions
    return entries.map(item => {
      const disabled = 'enabled' in item ? !item.enabled : item.status !== 'active'
      return { ...item, category, disabled, status: disabled ? '已停用' : undefined }
    })
  })
}
