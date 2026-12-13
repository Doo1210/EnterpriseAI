import { pluginIssues } from './adminDependencies'
import type { AdminPlugin } from './stores/organizationAdminData'
import { pluginDeliverySamples } from './stores/pluginPackageSamples'

export interface PluginGroup {
  id: string
  name: string
  parentId: string
  pluginIds: string[]
}

export interface PluginDirectory {
  groups: PluginGroup[]
  deliveries: {
    groupId: string
    name: string
    members: { id: string; deliveredVersion: string }[]
  }[]
}

// Older projects can reference the same installation. Keep both receipts, but
// show the plugin in only one directory until an administrator moves it.
export function initialPluginDirectory(): PluginDirectory {
  const seen = new Set<string>()
  const groups = pluginDeliverySamples.map(({ id, name, members }) => ({
    id, name: name.replace(/项目(交付)?包$/, ''), parentId: '',
    pluginIds: members.flatMap(member => {
      if (seen.has(member.id)) return []
      seen.add(member.id)
      return [member.id]
    }),
  }))
  const deliveries = pluginDeliverySamples.map(({ id, name, members }) => ({
    groupId: id, name, members: members.map(member => ({ ...member })),
  }))
  return { groups, deliveries }
}

export function groupPath(groups: PluginGroup[], id: string) {
  const path: PluginGroup[] = []
  let group = groups.find(item => item.id === id)
  while (group && !path.includes(group)) {
    path.unshift(group)
    const parent = group.parentId
    group = groups.find(item => item.id === parent)
  }
  return path
}

export function placePlugins(directory: PluginDirectory, ids: string[], target: string): PluginDirectory {
  if (target && !directory.groups.some(group => group.id === target)) throw new Error('目标插件包不存在。')
  const moving = new Set(ids)
  return { ...directory, groups: directory.groups.map(group => {
    const pluginIds = group.pluginIds.filter(id => !moving.has(id))
    if (group.id === target) pluginIds.push(...moving)
    return { ...group, pluginIds }
  }) }
}

export const installationStatuses = ['已安装', '待安装', '异常'] as const

export function pluginStatus(item: AdminPlugin, plugins: AdminPlugin[]) {
  if (item.pendingInstallation) return '待安装'
  return pluginIssues(item.id, plugins).length ? '异常' : '已安装'
}
