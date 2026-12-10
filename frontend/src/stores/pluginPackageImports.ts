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

  function featureId(packageId: string, id: string) {
    const current = platform.organizationPlugins.find(item => item.id === packageId)
    return current?.capabilityIds.includes(id) ? id : pluginFeatureId(packageId, id)
  }

  function registrationIssue(pack: PluginPackage) {
    const plugins = platform.organizationPlugins
    const current = plugins.find(item => item.id === pack.id)
    if (plugins.some(item => item.id !== pack.id && item.name === pack.name)) return '插件名称已被其他交付件使用。'
    const sameVersion = current?.version === pack.version
    const installed = sameVersion ? current.packageManifests?.[pack.version] : undefined
    if (pack.features.length !== 1 && !installed) return '每个 Bundle 须声明一个能力应用实例。多个实例请分别交付为独立 Bundle。'
    if (sameVersion) {
      if (installed && JSON.stringify(installed) !== JSON.stringify(pack)) return '相同插件版本的清单内容不同。请调整版本号。'
      if (!installed && current.loadStatus === '已加载') return '当前版本已安装，请选用不同版本的插件包。'
    }
    const [feature] = pack.features
    if (current?.capabilityIds.length && pack.features.length === 1 && feature
      && !current.capabilityIds.includes(featureId(pack.id, feature.id))) {
      return '升级须沿用已登记的能力应用实例标识。'
    }
    const catalogs = {
      工作台: platform.workbenches,
      工具: platform.resources.filter(item => item.type === '工具'),
      连接器: platform.organizationConnections,
      能力扩展: platform.capabilityExtensions,
    }
    const names = new Set<string>()
    for (const feature of pack.features) {
      const id = featureId(pack.id, feature.id)
      const name = feature.name.toLocaleLowerCase()
      const key = feature.type + ':' + name
      if (names.has(key) || catalogs[feature.type].some(item => item.id !== id && item.name.toLocaleLowerCase() === name)) {
        return `${feature.type}「${feature.name}」与已有名称冲突。请调整清单，已有资源保持原配置。`
      }
      names.add(key)
      for (const objects of Object.values(catalogs)) {
        const existing = objects.find(item => item.id === id)
        const deployment = existing && 'deployment' in existing ? existing.deployment : undefined
        const belongsToPackage = deployment ? deployment.kind === 'plugin' && deployment.packageId === pack.id : current?.capabilityIds.includes(id)
        if (existing && (!belongsToPackage || !catalogs[feature.type].some(item => item.id === id))) {
          return `功能「${feature.name}」的标识与已有对象类型或归属冲突。`
        }
      }
    }
    return ''
  }

  function register(pack: PluginPackage, install: boolean, sourceFile?: string) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件包。')
    const issue = registrationIssue(pack)
    if (issue) throw new Error(issue)
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    const unresolved = dependencyIssues(pack)
    if (install && unresolved.length) throw new Error(unresolved.join('；'))
    const replacing = current && !current.pendingInstallation && current.version !== pack.version
    const next: AdminPlugin = {
      id: pack.id, name: pack.name, description: pack.description, deliveryType: pack.deliveryType,
      source: '插件清单', sourceFile: sourceFile ?? current?.sourceFile,
      version: pack.version, versions: [pack.version], packageManifests: { [pack.version]: pack },
      plugins: pack.plugins,
      pendingInstallation: !install,
      dependencyIds: pack.dependencies.map(item => item.id),
      capabilityIds: install ? pack.features.map(item => featureId(pack.id, item.id)) : [],
      enabled: install, loadStatus: install ? '已加载' : '未加载',
    }
    const workbenches: Workbench[] = []
    const resources: Resource[] = []
    const connections: AdminConnection[] = []
    const extensions: ImportedCapabilityExtension[] = []
    if (install) {
      const ownIds = new Set(pack.features.map(item => item.id))
      const resolve = (ref: string) => ownIds.has(ref) ? featureId(pack.id, ref) : ref
      for (const feature of pack.features) {
        const id = featureId(pack.id, feature.id)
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
            if (!saved && platform.capabilityExtensions.some(item => item.id === id)) break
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
    const action = install ? (replacing ? '覆盖升级插件包' : '安装并登记插件包') : '保存待安装插件包'
    const saved = platform.commitPluginRegistration(next, { workbenches, resources, connections, extensions }, {
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, target: next.name, targetId: next.id,
      targetType: 'plugin', action, before: install && current?.pendingInstallation ? '无' : current?.version ?? '无', after: pack.version,
      relatedIds: [...new Set([...(current?.capabilityIds ?? []), ...next.capabilityIds])],
    })
    if (!saved) throw new Error('无法保存插件包及组织功能，原有数据已保留。')
    return next
  }

  function importPackage(pack: PluginPackage, sourceFile?: string) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件包。')
    const issue = registrationIssue(pack)
    if (issue) throw new Error(issue)
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    if (current?.version === pack.version && current.enabled && current.loadStatus === '已加载') return current
    const blocked = dependencyIssues(pack).length > 0
    if (blocked && current?.pendingInstallation && current.version === pack.version) return current
    return register(pack, Boolean(current && !current.pendingInstallation) || !blocked, sourceFile)
  }

  function retryInstallation(id: string) {
    const current = platform.organizationPlugins.find(item => item.id === id)
    const pack = current?.packageManifests?.[current.version]
    if (!pack) throw new Error('请重新导入插件包清单。')
    return register(pack, true)
  }

  return { importPackage, retryInstallation, dependencyIssues, registrationIssue, featureId }
})
