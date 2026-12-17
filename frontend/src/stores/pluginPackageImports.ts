import { defineStore } from 'pinia'
import { capabilityExtensionCatalog } from '@/assetAccess'
import { capabilityNodes, pluginIssues, pluginRequirementIssues, type CapabilityNode } from '@/adminDependencies'
import { comparePluginVersions, pluginFeatureId, type PackagePluginDependency, type PluginDelivery, type PluginPackage } from '@/pluginPackage'
import { groupPath, placePlugins, pluginStatus, type PluginDirectory, type PluginGroup } from '@/pluginDirectory'
import { useOrganizationAdminStore } from './organizationAdmin'
import type { AdminChange, AdminConnection, AdminPlugin, ImportedCapabilityExtension, PackageDeployment } from './organizationAdminData'
import { makeId, nowIso, usePlatformStore, type Resource, type Workbench } from './platform'

export const usePluginPackageImportsStore = defineStore('plugin-package-imports', () => {
  const platform = usePlatformStore()
  const admin = useOrganizationAdminStore()

  // Check the version constraints of existing consumers as well as the incoming plugin's own dependencies.
  function upgradeIssues(pack: PluginPackage, current: AdminPlugin, projected: AdminPlugin[], nodes: CapabilityNode[]) {
    const issues = pluginRequirementIssues(pack.dependencies, projected, new Set([pack.id]))
    function checkConsumer(name: string, dependencies?: PackagePluginDependency[]) {
      const versions = dependencies?.find(dep => dep.id === pack.id)?.versions
      if (versions?.includes(current.version) && !versions.includes(pack.version)) {
        issues.push(`「${name}」需要「${current.name}」v${versions.join(' 或 v')}，不兼容 v${pack.version}`)
      }
    }
    for (const plugin of projected) {
      if (plugin.id === pack.id || plugin.pendingInstallation) continue
      // A new plugin can wait. Only protect consumers that are already installed.
      if (plugin.dependencyIds.includes(pack.id) && admin.plugins.some(item => item.id === plugin.id && !item.pendingInstallation)) {
        checkConsumer(plugin.name, plugin.packageManifests?.[plugin.version]?.dependencies)
      }
    }
    for (const node of nodes) checkConsumer(node.name, node.deployment?.plugins)
    return [...new Set(issues)]
  }

  function dependencyIssues(pack: PluginPackage) {
    const current = admin.plugins.find(item => item.id === pack.id)
    if (current && !current.pendingInstallation && current.version !== pack.version) {
      return upgradeIssues(pack, current, admin.plugins, capabilityNodes(platform))
    }
    return pluginRequirementIssues(pack.dependencies, admin.plugins, new Set([pack.id]))
  }

  function ownsFeature(plugin: AdminPlugin | undefined, id: string) {
    return plugin?.capabilityIds.includes(id) || plugin?.presetExtensionId === id || plugin?.removedCapability?.id === id
  }

  function featureId(packageId: string, id: string) {
    const current = platform.organizationPlugins.find(item => item.id === packageId)
    return ownsFeature(current, id) ? id : pluginFeatureId(packageId, id)
  }

  function registrationIssue(pack: PluginPackage, reuse = false) {
    const plugins = platform.organizationPlugins
    const current = plugins.find(item => item.id === pack.id)
    if (plugins.some(item => item.id !== pack.id && item.name === pack.name)) return '插件名称已被其他交付件使用。'
    if (current && !reuse && !current.pendingInstallation) {
      try {
        if (comparePluginVersions(pack.version, current.version) < 0) {
          return `当前版本 v${current.version} 高于导入版本 v${pack.version}，不支持降级。`
        }
      } catch (error) { return (error as Error).message }
    }
    const installed = current?.version === pack.version ? current.packageManifests?.[pack.version] : undefined
    if (pack.features.length !== 1 && !installed) return '每个 Bundle 须声明一个能力应用实例。多个实例请分别交付为独立 Bundle。'
    if (installed && JSON.stringify(installed) !== JSON.stringify(pack)) return '相同插件版本的清单内容不同。请调整版本号。'
    const [feature] = pack.features
    if (current?.removedCapability && feature && (current.removedCapability.id !== featureId(pack.id, feature.id)
      || current.removedCapability.type !== feature.type)) return '升级须沿用原能力应用实例的标识和类型。'
    if (current?.capabilityIds.length && pack.features.length === 1 && feature
      && !current.capabilityIds.includes(featureId(pack.id, feature.id))) {
      return '升级须沿用已登记的能力应用实例标识。'
    }
    const catalogs = {
      工作台: platform.workbenches,
      工具: platform.resources.filter(item => item.type === '工具'),
      连接器: platform.organizationConnections,
      能力扩展: platform.capabilityExtensions,
      会话扩展: platform.sessionExtensions,
    }
    const names = new Set<string>()
    for (const feature of pack.features) {
      const id = featureId(pack.id, feature.id)
      if (feature.directoryName && admin.menuGroups[0]?.menus.some(menu => menu.id !== 'directory:' + id
        && menu.name.toLocaleLowerCase() === feature.directoryName!.toLocaleLowerCase())) {
        return 'Agent 资源中已有同名目录「' + feature.directoryName + '」，请调整目录名称。'
      }
      const name = feature.name.toLocaleLowerCase()
      const key = feature.type + ':' + name
      if (names.has(key) || catalogs[feature.type].some(item => item.id !== id && item.name.toLocaleLowerCase() === name)) {
        return `${feature.type}「${feature.name}」与已有名称冲突。请调整清单，已有资源保持原配置。`
      }
      names.add(key)
      for (const objects of Object.values(catalogs)) {
        const existing = objects.find(item => item.id === id)
        const deployment = existing && 'deployment' in existing ? existing.deployment : undefined
        const belongsToPackage = deployment ? deployment.kind === 'plugin' && deployment.packageId === pack.id : ownsFeature(current, id)
        if (existing && (!belongsToPackage || !catalogs[feature.type].some(item => item.id === id))) {
          return `功能「${feature.name}」的标识与已有对象类型或归属冲突。`
        }
      }
    }
    return ''
  }

  function plannedPlugin(pack: PluginPackage, install: boolean, sourceFile?: string): AdminPlugin {
    return {
      id: pack.id, name: pack.name, description: pack.description, deliveryType: pack.deliveryType,
      source: '插件清单', sourceFile,
      version: pack.version, versions: [pack.version], packageManifests: { [pack.version]: pack },
      plugins: pack.plugins,
      pendingInstallation: !install,
      dependencyIds: pack.dependencies.map(item => item.id),
      capabilityIds: install ? pack.features.map(item => featureId(pack.id, item.id)) : [],
      enabled: install, loadStatus: install ? '已加载' : '未加载',
    }
  }

  function prepare(pack: PluginPackage, install: boolean, sourceFile?: string) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件。')
    const issue = registrationIssue(pack)
    if (issue) throw new Error(issue)
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    const replacing = current && !current.pendingInstallation && current.version !== pack.version
    const next = plannedPlugin(pack, install, sourceFile ?? current?.sourceFile)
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
          case '会话扩展':
          case '能力扩展': {
            const saved = platform.organizationExtensions.find(item => item.id === id)
            if (!saved && capabilityExtensionCatalog.some(item => item.id === id)) break
            extensions.push({ ...identity, type: feature.type, kind: 'extension', defaultEnabled: false,
              enabled: saved?.enabled ?? false, directoryName: feature.directoryName })
            break
          }
        }
      }
    }
    const action = install ? (replacing ? '覆盖升级插件包' : '安装并登记插件包') : '保存待安装插件包'
    const change: AdminChange = {
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, target: next.name, targetId: next.id,
      targetType: 'plugin', action, before: install && current?.pendingInstallation ? '无' : current?.version ?? '无', after: pack.version,
      relatedIds: [...new Set([...(current?.capabilityIds ?? []), ...next.capabilityIds])],
    }
    return { plugin: next, workbenches, resources, connections, extensions, change }
  }

  type Registration = ReturnType<typeof prepare>
  function validateFeatures(batch: Registration[], existing = capabilityNodes(platform)) {
    const nodes = new Map(existing.map(item => [item.id, item]))
    for (const row of batch) {
      for (const node of capabilityNodes({ assistants: [], employees: [], workbenches: row.workbenches,
        resources: row.resources, organizationConnections: row.connections, organizationExtensions: row.extensions })) {
        nodes.set(node.id, node)
      }
    }
    const checked = new Set<string>()
    function visit(id: string, path: string[]) {
      if (path.includes(id)) throw new Error(`功能存在循环依赖：${[...path, id].map(key => nodes.get(key)?.name ?? key).join(' → ')}。`)
      const node = nodes.get(id)
      if (!node || checked.has(id)) return
      node.dependencies.forEach(dep => visit(dep, [...path, id]))
      checked.add(id)
    }
    batch.forEach(row => row.plugin.capabilityIds.forEach(id => visit(id, [])))
  }

  function commit(directory: PluginDirectory, batch: Registration[] = []) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权管理插件。')
    if (!platform.commitPluginChanges(directory, batch)) throw new Error('无法保存插件及组织功能，原有数据已保留。')
  }

  function register(pack: PluginPackage, install: boolean, sourceFile?: string, groupId = '') {
    const unresolved = dependencyIssues(pack)
    if (install && unresolved.length) throw new Error(unresolved.join('；'))
    const row = prepare(pack, install, sourceFile)
    validateFeatures([row])
    const next = row.plugin
    const directory = platform.organizationPlugins.some(item => item.id === next.id)
      ? platform.pluginDirectory : placePlugins(platform.pluginDirectory, [next.id], groupId)
    commit(directory, [row])
    return next
  }

  function importPackage(pack: PluginPackage, sourceFile?: string, groupId = '') {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件。')
    const issue = registrationIssue(pack)
    if (issue) throw new Error(issue)
    const current = platform.organizationPlugins.find(item => item.id === pack.id)
    if (current?.version === pack.version && !current.pendingInstallation) return current
    const blocked = dependencyIssues(pack).length > 0
    if (blocked && current?.pendingInstallation && current.version === pack.version) return current
    return register(pack, Boolean(current && !current.pendingInstallation) || !blocked, sourceFile, groupId)
  }

  function retryInstallation(id: string) {
    const current = platform.organizationPlugins.find(item => item.id === id)
    const pack = current?.packageManifests?.[current.version]
    if (!pack) throw new Error('请重新上传插件清单。')
    return register(pack, true)
  }

  function checkGroupName(groups: PluginGroup[], name: string, parentId: string, id?: string) {
    if (!name || name.length > 60 || name.includes('/')) throw new Error('请输入 1 至 60 个字符的插件包名称，不可包含 /。')
    if (parentId && !groups.some(item => item.id === parentId)) throw new Error('上级插件包不存在。')
    if (groups.some(item => item.parentId === parentId && item.name === name && item.id !== id)) throw new Error('当前位置已有同名插件包。')
  }

  function saveGroup(name: string, parentId: string, id?: string) {
    const directory = platform.pluginDirectory
    const groups = directory.groups.slice()
    name = name.trim()
    checkGroupName(groups, name, parentId, id)
    const groupId = id ?? makeId('plugin-group')
    if (id) {
      const index = groups.findIndex(item => item.id === id && item.parentId === parentId)
      if (index < 0) throw new Error('插件包已变化，请刷新后重试。')
      groups[index] = { ...groups[index]!, name }
    } else groups.push({ id: groupId, parentId, name, pluginIds: [] })
    commit({ ...directory, groups })
    return groupId
  }

  function dissolveGroup(id: string) {
    const directory = platform.pluginDirectory
    const group = directory.groups.find(item => item.id === id)
    if (!group) throw new Error('插件包不存在。')
    const groups = directory.groups.filter(item => item.id !== id)
    for (const child of groups.filter(item => item.parentId === id)) checkGroupName(groups, child.name, group.parentId)
    const next = groups.map(item => item.parentId === id ? { ...item, parentId: group.parentId } : item)
    commit(placePlugins({ ...directory, groups: next }, group.pluginIds, group.parentId))
  }

  function movePlugin(id: string, groupId: string) {
    if (!admin.plugins.some(item => item.id === id)) throw new Error('插件不存在。')
    commit(placePlugins(platform.pluginDirectory, [id], groupId))
  }

  function planDelivery(delivery: PluginDelivery, sourceFile?: string, upgrades: ReadonlySet<string> = new Set()) {
    const groups = platform.pluginDirectory.groups
    const existingGroupId = groups.find(group => !group.parentId && group.name === delivery.name)?.id
    const catalog = new Map(admin.plugins.map(item => [item.id, item]))
    const newIds = delivery.bundles.filter(pack => !catalog.has(pack.id)).map(pack => pack.id)
    if (newIds.length && !existingGroupId) checkGroupName(groups, delivery.name, '')

    // Evaluate the complete proposed catalog. A retained version must never be
    // shadowed by the file's version, even if it is listed before its consumers.
    const projected = new Map(catalog)
    const candidates = new Map(catalog)
    const entries = delivery.bundles.map(pack => {
      const current = catalog.get(pack.id)
      const difference = current ? comparePluginVersions(pack.version, current.version) : 0
      const issue = registrationIssue(pack, true)
      if (issue && difference <= 0) throw new Error(pack.name + ' · ' + issue)
      const selected = upgrades.has(pack.id)
      if (selected && (!current || current.pendingInstallation || difference <= 0)) {
        throw new Error(`「${pack.name}」只能升级已安装的插件，且目标版本须高于当前版本。`)
      }
      if (!current || (difference > 0 && !current.pendingInstallation && !issue)) {
        const candidate = plannedPlugin(pack, true, sourceFile)
        candidates.set(pack.id, candidate)
        if (!current || selected) projected.set(pack.id, candidate)
      }
      return { pack, current, difference, selected, issue }
    })
    const available = [...projected.values()]
    const combined = [...candidates.values()]
    const nodes = capabilityNodes(platform)
    const rows = entries.map(({ pack, current, difference, selected, issue }) => {
      const owner = current && groups.find(group => group.pluginIds.includes(pack.id))
      const currentGroup = owner ? groupPath(groups, owner.id).map(group => group.name).join(' / ') : ''
      const currentStatus = current && pluginStatus(current, admin.plugins)
      const base = { pack, current, currentGroup, currentStatus, selected, reason: '', canUpgrade: false }
      if (!current) {
        const reason = pluginRequirementIssues(pack.dependencies, available, new Set([pack.id])).join('；')
        return { ...base, relation: '新增', action: reason ? '待安装' : '新安装', reason }
      }
      if (current.pendingInstallation) {
        return { ...base, relation: '已有待安装', action: '保留待安装记录', reason: '依赖就绪后可在插件详情重试安装。' }
      }
      if (difference > 0) {
        const reason = issue || upgradeIssues(pack, current, available, nodes).join('；')
        // Two installed plugins can require each other's new versions. Let the user
        // stage each choice, but only allow submission of a compatible selection.
        const coordinated = reason && !issue && !upgradeIssues(pack, current, combined, nodes).length
        const relation = coordinated ? '需配套升级' : reason ? '升级受限' : '可升级'
        return { ...base, relation, action: selected ? '升级' : '保留当前版本', canUpgrade: !reason, reason }
      }
      const reason = pluginIssues(pack.id, available).join('；')
      if (difference < 0) return { ...base, relation: '当前版本更高', action: '保留当前版本', reason }
      return { ...base, relation: '版本一致', action: reason ? '保留异常记录' : '复用', reason }
    })
    const blocked = rows.some(row => row.selected && !row.canUpgrade)
    const batch = blocked ? [] : rows.filter(row => !row.current || row.selected)
      .map(row => prepare(row.pack, row.action !== '待安装', sourceFile))
    let error = blocked ? '所选升级存在依赖冲突，请调整处理方式。' : ''
    try { validateFeatures(batch, nodes) }
    catch (cause) {
      if (!upgrades.size) throw cause
      error = (cause as Error).message
    }
    return { name: delivery.name, batch, rows, newIds, existingGroupId, error }
  }

  function importDelivery(delivery: PluginDelivery, sourceFile: string, upgrades?: ReadonlySet<string>) {
    if (!admin.canManagePlatform) throw new Error('当前账号无权导入插件。')
    const { batch, rows, newIds, existingGroupId, error } = planDelivery(delivery, sourceFile, upgrades)
    if (error) throw new Error(error)
    const directory = platform.pluginDirectory
    if (!newIds.length) {
      // Upgrades change the installed plugins, never their directory membership.
      if (batch.length) commit(directory, batch)
      return { target: existingGroupId, rows }
    }
    const groups = directory.groups.slice()
    const target = existingGroupId ?? makeId('plugin-group')
    if (!existingGroupId) groups.push({ id: target, parentId: '', name: delivery.name, pluginIds: [] })
    const members = delivery.bundles.map(pack => ({ id: pack.id, deliveredVersion: pack.version }))
    const receipt = { name: delivery.name, groupId: target, members }
    const deliveries = directory.deliveries.some(item => item.groupId === target && item.name === delivery.name
      && JSON.stringify(item.members) === JSON.stringify(members))
      ? directory.deliveries : [receipt, ...directory.deliveries]
    commit(placePlugins({ groups, deliveries }, newIds, target), batch)
    return { target, rows }
  }

  function removalIssues(plugin: AdminPlugin) {
    if (plugin.pendingInstallation) return []
    const issues: string[] = []
    const requiredBy = admin.plugins.filter(item => item.dependencyIds.includes(plugin.id))
    if (requiredBy.length) issues.push('以下插件仍依赖当前版本：' + requiredBy.map(item => item.name).join('、') + '。')
    const affected = [...admin.affectedByPluginIds(plugin.id)].filter(id => !plugin.capabilityIds.includes(id))
    if (affected.length) issues.push(`仍有 ${affected.length} 项能力依赖此插件，请先解除引用。`)
    for (const id of plugin.capabilityIds) {
      const target = platform.sharingTarget(id)
      if (platform.resourceAssignments(id).length || platform.bundleAuthorizedMemberIds(id).length) issues.push('请先撤回对应能力应用的授权。')
      if (target?.kind === 'workbench' && target.item.records.length) issues.push('工作台仍有业务记录，暂不能卸载。')
      if (target?.kind === 'extension' && !platform.organizationExtensions.some(item => item.id === id)) issues.push('平台内置引擎无法独立移除。')
      if (platform.assistants.some(item => item.resourceIds.includes(id))) issues.push('助理仍在引用此能力，请先解除引用。')
    }
    return issues
  }

  function removePlugin(id: string) {
    const plugin = admin.plugins.find(item => item.id === id)
    if (!admin.canManagePlatform || !plugin) throw new Error('插件不存在或当前账号无权操作。')
    const issues = removalIssues(plugin)
    if (issues.length) throw new Error(issues.join(' '))
    const directory = placePlugins(platform.pluginDirectory, [id], '')
    const change: AdminChange = {
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, target: plugin.name, targetId: id,
      targetType: 'plugin', action: plugin.pendingInstallation ? '删除待安装记录' : '卸载插件',
      before: plugin.version, after: '无', relatedIds: plugin.capabilityIds,
    }
    if (!platform.commitPluginChanges(directory, [], { plugin, change })) throw new Error('保存失败，已保留原插件和能力应用。')
  }

  return { importPackage, retryInstallation, dependencyIssues, registrationIssue, featureId,
    saveGroup, dissolveGroup, movePlugin, planDelivery, importDelivery, removalIssues, removePlugin }
})
