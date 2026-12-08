import { defineStore } from 'pinia'
import { capabilityNodes, pluginRequirementIssues } from '@/adminDependencies'
import { pluginFeatureId, type PluginPackage } from '@/pluginPackage'
import { useOrganizationAdminStore } from './organizationAdmin'
import type { AdminConnection, AdminPlugin, ImportedCapabilityExtension, PackageDeployment } from './organizationAdminData'
import { makeId, nowIso, usePlatformStore, type Resource, type Workbench } from './platform'

export const usePluginPackageImportsStore = defineStore('plugin-package-imports', () => {
  const platform = usePlatformStore()
  const admin = useOrganizationAdminStore()

  function dependencyIssues(pack: PluginPackage) {
    return pluginRequirementIssues(pack.dependencies, platform.organizationPlugins, new Set([pack.id]))
  }

  function registrationIssue(pack: PluginPackage) {
    const plugins = platform.organizationPlugins
    const current = plugins.find(item => item.id === pack.id)
    if (current && !current.packageManifests) return '插件标识已由其他登记记录使用。'
    if (current && current.deliveryType !== pack.deliveryType) return '新版本的交付类型与已登记交付件不同。'
    if (plugins.some(item => item.id !== pack.id && item.name === pack.name)) return '插件名称已被其他交付件使用。'
    const catalogs = {
      工作台: platform.workbenches,
      工具: platform.resources.filter(item => item.type === '工具'),
      连接器: platform.organizationConnections,
      能力扩展: platform.capabilityExtensions,
    }
    const names = new Set<string>()
    for (const feature of pack.features) {
      const id = pluginFeatureId(pack.id, feature.id)
      const name = feature.name.toLocaleLowerCase()
      const key = feature.type + ':' + name
      if (names.has(key) || catalogs[feature.type].some(item => item.id !== id && item.name.toLocaleLowerCase() === name)) {
        return `${feature.type}「${feature.name}」与已有名称冲突。请调整清单，已有资源保持原配置。`
      }
      names.add(key)
      for (const objects of Object.values(catalogs)) {
        const existing = objects.find(item => item.id === id)
        if (existing && (!('deployment' in existing) || existing.deployment?.kind !== 'plugin'
          || existing.deployment.packageId !== pack.id || !catalogs[feature.type].some(item => item.id === id))) {
          return `功能「${feature.name}」的标识与已有对象类型或归属冲突。`
        }
      }
    }
    return ''
  }

  function register(pack: PluginPackage, activate: boolean) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件包。')
    const issue = registrationIssue(pack)
    if (issue) throw new Error(issue)
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    const unresolved = dependencyIssues(pack)
    if (activate && unresolved.length) throw new Error(unresolved.join('；'))
    const initialPending = !activate && (!current || current.pendingInstallation)
    const next: AdminPlugin = {
      id: pack.id, name: current?.name ?? pack.name, description: activate ? pack.description : current?.description ?? pack.description,
      deliveryType: pack.deliveryType, source: '插件清单',
      version: activate ? pack.version : current?.version ?? pack.version,
      versions: [...new Set([...(current?.versions ?? []), pack.version])],
      packageManifests: { ...current?.packageManifests, [pack.version]: pack },
      previousVersions: activate && current && !current.pendingInstallation && current.version !== pack.version
        ? [...new Set([...(current.previousVersions ?? []), current.version])] : current?.previousVersions,
      pendingInstallation: initialPending,
      dependencyIds: activate || !current ? pack.dependencies.map(item => item.id) : current.dependencyIds,
      capabilityIds: activate ? pack.features.map(item => pluginFeatureId(pack.id, item.id)) : current?.capabilityIds ?? [],
      enabled: activate ? current && !current.pendingInstallation ? current.enabled : true : current?.enabled ?? false,
      loadStatus: '未加载',
    }
    next.loadStatus = activate ? next.enabled ? '已加载' : '未加载' : current?.loadStatus ?? '未加载'
    const workbenches: Workbench[] = []
    const resources: Resource[] = []
    const connections: AdminConnection[] = []
    const extensions: ImportedCapabilityExtension[] = []
    if (activate) {
      const ownIds = new Set(pack.features.map(item => item.id))
      const resolve = (ref: string) => ownIds.has(ref) ? pluginFeatureId(pack.id, ref) : ref
      for (const feature of pack.features) {
        const id = pluginFeatureId(pack.id, feature.id)
        const deployment: PackageDeployment = {
          kind: 'plugin', packageId: pack.id, requiredIds: feature.requires.map(resolve), optionalIds: feature.optional.map(resolve),
        }
        const identity = { id, name: feature.name, description: feature.description, deployment }
        switch (feature.type) {
          case '工作台': {
            const saved = platform.workbenches.find(item => item.id === id)
            workbenches.push(saved ? { ...saved, deployment } : { ...identity, status: 'disabled', grants: [], allowedUserIds: [], records: [], icon: 'package', color: '#4477ad' })
            break
          }
          case '工具': {
            const saved = platform.resources.find(item => item.id === id)
            resources.push(saved ? { ...saved, deployment } : { ...identity, type: '工具', scope: 'organization', ownerId: 'org', status: '停用', allowedUserIds: [], grants: [], risk: '常规' })
            break
          }
          case '连接器': {
            const saved = platform.organizationConnections.find(item => item.id === id)
            connections.push(saved ? { ...saved, deployment } : { id, name: feature.name, deployment, type: '业务 API', status: '已停用', endpoint: '', grants: [] })
            break
          }
          case '能力扩展': {
            const saved = platform.organizationExtensions.find(item => item.id === id)
            extensions.push(saved ? { ...saved, deployment } : { ...identity, type: '能力扩展', kind: 'extension', defaultEnabled: false, enabled: false })
            break
          }
        }
      }
      const updatedNodes = new Map(capabilityNodes(platform).map(item => [item.id, item]))
      for (const node of capabilityNodes({ assistants: [], employees: [], workbenches, resources,
        organizationConnections: connections, organizationExtensions: extensions })) {
        updatedNodes.set(node.id, node)
      }
      const checked = new Set<string>()
      function preflight(id: string, path: string[]) {
        if (path.includes(id)) throw new Error(`功能存在循环依赖：${[...path, id].map(key => updatedNodes.get(key)?.name ?? key).join(' → ')}。`)
        if (checked.has(id)) return
        const node = updatedNodes.get(id)
        if (!node) return
        node.dependencies.forEach(dependency => preflight(dependency, [...path, id]))
        checked.add(id)
      }
      next.capabilityIds.forEach(id => preflight(id, []))
    }
    const action = activate ? current && !current.pendingInstallation ? '切换插件版本' : '登记插件包功能' : initialPending ? '暂存待安装插件包' : '导入插件候选版本'
    const saved = platform.commitPluginRegistration(next, { workbenches, resources, connections, extensions }, {
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, target: next.name, targetId: next.id,
      targetType: 'plugin', action, before: current?.version ?? '无', after: pack.version,
      relatedIds: [...new Set([...(current?.capabilityIds ?? []), ...next.capabilityIds])],
    })
    if (!saved) throw new Error('无法保存插件包及组织功能，原有数据已保留。')
    return next
  }

  function importPackage(pack: PluginPackage) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件包。')
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    const registered = current?.packageManifests?.[pack.version]
    if (registered) {
      if (JSON.stringify(registered) !== JSON.stringify(pack)) throw new Error('相同插件版本的清单内容不同。请调整版本号。')
      return current!
    }
    return register(pack, !current && !dependencyIssues(pack).length)
  }

  function activateVersion(id: string, version: string) {
    const pack = platform.organizationPlugins.find(item => item.id === id)?.packageManifests?.[version]
    if (!pack) throw new Error('该版本的插件清单不存在。')
    return register(pack, true)
  }

  return { importPackage, activateVersion, dependencyIssues, registrationIssue }
})
