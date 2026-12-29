import type { PlatformState } from '@/stores/platform'
import { personalConnectorIssue } from '@/connectorAccount'
import { activeConfiguration, activeCapabilityVersion, capabilityConnectionId, connectionIsReady, type AdminConnection, type AdminPlugin, type PackageDeployment } from '@/stores/organizationAdminData'
import { capabilityExtensionCatalog } from '@/assetAccess'
import { assistantExtensionInstances, hasKnowledgeContent } from '@/assetDetailContent'
import { boundSlotValue, supportsBusinessApiOperation, type BusinessApiOperation } from '@/businessAssetPackage'
import type { PackagePluginDependency } from '@/pluginPackage'

export interface CapabilityNode {
  id: string
  name: string
  enabled: boolean
  dependencies: string[]
  connectionId?: string
  connectionMissing?: boolean
  configurationIssues?: string[]
  deployment?: PackageDeployment
  businessApiOperation?: BusinessApiOperation
}

function slotIssues(deployment: PackageDeployment | undefined, resourceIds: string[]) {
  const issues: string[] = []
  for (const slot of deployment?.slots ?? []) {
    const value = boundSlotValue(slot, { resourceIds })
    if (!value) issues.push(`「${slot.name}」${slot.type === '现场参数' ? '未填写' : '未绑定'}`)
    else if (slot.type === '能力扩展' || slot.type === '工作台') resourceIds.push(value)
  }
  return issues
}

export function capabilityNodes(state: Pick<PlatformState, 'assistants' | 'employees' | 'workbenches' | 'resources'> & Partial<Pick<PlatformState, 'organizationConnections' | 'organizationExtensions' | 'disabledPresetExtensionIds' | 'directoryResourceStates' | 'clearedExtensionData'>>): CapabilityNode[] {
  return [
    ...state.assistants.filter(item => item.scope === 'organization').map(assistant => {
      const configuration = activeConfiguration(assistant)
      const dependencies = [...configuration.resourceIds]
      const configurationIssues = slotIssues(configuration.deployment, dependencies)
      if (configuration.deployment?.kind === 'asset') {
        for (const id of configuration.resourceIds) {
          const library = state.resources.find(item => item.id === id && item.type === '知识')
          if (!library) continue
          if (!hasKnowledgeContent(library)) configurationIssues.push(`「${library.name}」暂无资料`)
          dependencies.push('knowledge')
        }
      }
      return { ...configuration, configurationIssues, enabled: !assistant.suspended,
        dependencies: dependencies }
    }),
    ...[...assistantExtensionInstances.values()].filter(item => !state.clearedExtensionData?.includes(item.extensionId)
      && state.directoryResourceStates?.[item.id] !== '已删除').map(item => ({
      ...item, enabled: state.directoryResourceStates?.[item.id] !== '停用', dependencies: [item.extensionId], versionSnapshots: undefined,
    })),
    ...state.employees.map(item => ({ ...activeConfiguration(item), enabled: item.status === 'published', dependencies: activeConfiguration(item).resourceIds })),
    ...state.workbenches.map(item => ({ ...item, versionSnapshots: undefined, enabled: item.status === 'active', dependencies: item.dependencyIds ?? [] })),
    ...(state.organizationConnections ?? []).filter(item => item.type !== '模型').map(item => ({ ...item, versionSnapshots: undefined, connectionId: item.id, enabled: item.status === '正常', dependencies: [] as string[] })),
    ...state.resources.map(item => {
      const versioned = !['技能', '模型', '工具'].includes(item.type)
      const dependencies = [...((versioned && item.versionSnapshots?.[activeCapabilityVersion(item) ?? '']?.resourceIds) || item.dependencyIds || [])]
      const configurationIssues = slotIssues(item.deployment, dependencies)
      return { ...item, versionSnapshots: versioned ? item.versionSnapshots : undefined, configurationIssues,
        enabled: item.status === '可用', dependencies: dependencies }
    }),
    ...[...capabilityExtensionCatalog, ...(state.organizationExtensions ?? [])].map(item => ({
      ...item, enabled: 'enabled' in item ? item.enabled : !state.disabledPresetExtensionIds?.includes(item.id), dependencies: [] as string[], versionSnapshots: undefined,
    })),
  ].map(item => ({ id: item.id, name: item.versionSnapshots?.[activeCapabilityVersion(item) ?? '']?.name ?? item.name, enabled: item.enabled,
    deployment: 'deployment' in item ? item.deployment : undefined,
    configurationIssues: 'configurationIssues' in item ? item.configurationIssues : undefined,
    dependencies: [...new Set([...item.dependencies, ...('deployment' in item ? item.deployment?.requiredIds ?? [] : [])])],
    businessApiOperation: 'businessApiOperation' in item ? item.businessApiOperation : undefined,
    connectionId: capabilityConnectionId(item),
    connectionMissing: 'connectionId' in item && item.connectionId === null && 'type' in item && ['模型', 'MCP'].includes(String(item.type)) }))
}

export function pluginRequirementIssues(requirements: PackagePluginDependency[], plugins: AdminPlugin[], path = new Set<string>()): string[] {
  return requirements.flatMap(requirement => {
    const item = plugins.find(plugin => plugin.id === requirement.id)
    if (!item) return [`缺少插件「${requirement.id}」${requirement.versions?.length ? `（需要 ${requirement.versions.join(' 或 ')}）` : ''}`]
    if (requirement.versions?.length && !requirement.versions.includes(item.version)) {
      return [`「${item.name}」当前版本 ${item.version}，需要 ${requirement.versions.join(' 或 ')}`]
    }
    return pluginIssues(item.id, plugins, path)
  })
}

export function pluginIssues(id: string, plugins: AdminPlugin[], path = new Set<string>()): string[] {
  const item = plugins.find(plugin => plugin.id === id)
  if (!item) return [`缺少插件「${id}」`]
  if (path.has(id)) return [`${item.name}存在循环依赖`]
  if (item.pendingInstallation) return [`「${item.name}」尚未安装`]
  if (!item.enabled) return [`${item.name}已停用`]
  if (item.loadStatus !== '已加载') return [`${item.name}${item.loadStatus}：${item.lastError ?? '请检查加载结果'}`]
  const next = new Set(path).add(id)
  return pluginRequirementIssues(item.packageManifests?.[item.version]?.dependencies
    ?? item.dependencyIds.map(id => ({ id })), plugins, next)
}

export function connectionCredentialLabel(connection: AdminConnection, memberId?: string) {
  if (connection.credentialMode === 'oauth') return 'OAuth'
  if (connection.credentialMode === 'none') return '无需凭据'
  if (!connection.credentialMode || connection.credentialMode === 'environment') return '使用环境变量回退'
  if (connection.credentialMode === 'member') return memberId
    ? connection.memberCredentialRefs?.[memberId] ? '已绑定本人凭据' : '本人凭据缺失，调用将失败'
    : `${Object.keys(connection.memberCredentialRefs ?? {}).length} 位成员已绑定凭据`
  return connection.credentialRef ? '已配置凭据' : '凭据缺失，调用将失败'
}

export type DependencyMember = (id: string, memberId?: string) => string | undefined

export function dependencyIssues(id: string, nodes: CapabilityNode[], connections: AdminConnection[], plugins: AdminPlugin[], memberId?: string, path = new Set<string>(), checkEnabled = false, memberForDependency?: DependencyMember): string[] {
  const node = nodes.find(item => item.id === id)
  if (!node) return [`缺少功能或资源「${id}」`]
  if (path.has(id)) return [`${node.name}存在循环依赖`]
  const issues = [...(node.configurationIssues ?? [])]
  if (node.businessApiOperation && !node.connectionId) issues.push(`「${node.name}」未绑定业务 API 连接插件`)
  if (checkEnabled && !node.enabled && node.connectionId !== id) issues.push(`${node.name}已停用`)
  if (node.connectionMissing) issues.push(`${node.name}尚未关联连接`)
  if (node.connectionId) {
    const connection = connections.find(item => item.id === node.connectionId)
    if (!connectionIsReady(node.connectionId, connections)) issues.push(connection
      ? `「${connection.name}」${connection.lastError || connection.status}` : `缺少连接实例「${node.connectionId}」`)
    if (connection?.credentialMode === 'organization' && !connection.credentialRef) issues.push(`${connection.name}凭据缺失`)
    const personalIssue = connection && memberId && personalConnectorIssue(connection, memberId)
    if (personalIssue) issues.push(`「${connection.name}」${personalIssue}`)
    else if (connection?.credentialMode === 'member' && memberId && !connection.memberCredentialRefs?.[memberId]) issues.push(`${connection.name}缺少本人凭据`)
    if (connection && node.businessApiOperation && !supportsBusinessApiOperation(connection, node.businessApiOperation)) {
      issues.push(`「${connection.name}」缺少兼容操作「${node.businessApiOperation.id}」`)
    }
  }
  const provider = node.deployment?.kind === 'plugin' ? plugins.find(item => item.id === node.deployment?.packageId) : undefined
  if (node.deployment?.kind === 'plugin' && !provider?.capabilityIds.includes(id)) {
    issues.push(provider ? `「${provider.name}」当前版本未提供「${node.name}」` : `缺少提供「${node.name}」的插件「${node.deployment.packageId}」`)
  }
  if (node.deployment?.plugins?.length) issues.push(...pluginRequirementIssues(node.deployment.plugins, plugins))
  const connectionsIds = new Set([id, node.connectionId])
  for (const plugin of plugins.filter(item => item.capabilityIds.some(id => connectionsIds.has(id)))) issues.push(...pluginIssues(plugin.id, plugins))
  const next = new Set(path).add(id)
  for (const dependency of node.dependencies) {
    const dependencyMember = memberForDependency ? memberForDependency(dependency, memberId) : memberId
    issues.push(...dependencyIssues(dependency, nodes, connections, plugins, dependencyMember, next, true, memberForDependency))
  }
  return [...new Set(issues)]
}
