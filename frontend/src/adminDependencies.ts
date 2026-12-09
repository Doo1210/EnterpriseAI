import type { PlatformState } from '@/stores/platform'
import { activeConfiguration, activeCapabilityVersion, capabilityConnectionId, connectionIsReady, type AdminConnection, type AdminPlugin, type PackageDeployment } from '@/stores/organizationAdminData'
import { capabilityExtensionCatalog } from '@/assetAccess'
import { supportsBusinessApiOperation, type BusinessApiOperation } from '@/businessAssetPackage'
import type { PackagePluginDependency } from '@/pluginPackage'

export interface CapabilityNode {
  id: string
  name: string
  enabled: boolean
  dependencies: string[]
  connectionId?: string
  connectionMissing?: boolean
  deployment?: PackageDeployment
  businessApiOperation?: BusinessApiOperation
}

export function capabilityNodes(state: Pick<PlatformState, 'assistants' | 'employees' | 'workbenches' | 'resources'> & Partial<Pick<PlatformState, 'organizationConnections' | 'organizationExtensions'>>): CapabilityNode[] {
  return [
    ...state.assistants.filter(item => item.scope === 'organization').map(assistant => {
      const configuration = activeConfiguration(assistant)
      return { ...configuration, enabled: assistant.enabled !== false, dependencies: configuration.resourceIds }
    }),
    ...state.employees.map(item => ({ ...activeConfiguration(item), enabled: item.status === 'published', dependencies: activeConfiguration(item).resourceIds })),
    ...state.workbenches.map(item => ({ ...item, versionSnapshots: undefined, enabled: item.status === 'active', dependencies: item.dependencyIds ?? [] })),
    ...(state.organizationConnections ?? []).filter(item => item.type !== '模型').map(item => ({ ...item, versionSnapshots: undefined, connectionId: item.id, enabled: item.status === '正常', dependencies: [] as string[] })),
    ...state.resources.map(item => ({ ...item,
      ...(['技能', '模型', '工具'].includes(item.type) ? { versionSnapshots: undefined } : {}),
      enabled: item.status === '可用', dependencies: !['技能', '模型', '工具'].includes(item.type)
        ? item.versionSnapshots?.[activeCapabilityVersion(item) ?? '']?.resourceIds ?? item.dependencyIds ?? [] : item.dependencyIds ?? [] })),
    ...[...capabilityExtensionCatalog, ...(state.organizationExtensions ?? [])].map(item => ({
      ...item, enabled: 'enabled' in item ? item.enabled : true, dependencies: [] as string[], versionSnapshots: undefined,
    })),
  ].map(item => ({ id: item.id, name: item.versionSnapshots?.[activeCapabilityVersion(item) ?? '']?.name ?? item.name, enabled: item.enabled,
    deployment: 'deployment' in item ? item.deployment : undefined,
    dependencies: [...new Set([...item.dependencies, ...('deployment' in item ? item.deployment?.requiredIds ?? [] : [])])],
    businessApiOperation: 'businessApiOperation' in item ? item.businessApiOperation : undefined,
    connectionId: capabilityConnectionId(item),
    connectionMissing: 'connectionId' in item && item.connectionId === null && 'type' in item && ['模型', 'MCP'].includes(String(item.type)) }))
}

export function pluginRequirementIssues(requirements: PackagePluginDependency[], plugins: AdminPlugin[], path = new Set<string>()): string[] {
  return requirements.flatMap(requirement => {
    const item = plugins.find(plugin => plugin.id === requirement.id)
    if (!item) return [`缺少插件包「${requirement.id}」${requirement.versions?.length ? `（需要 ${requirement.versions.join(' 或 ')}）` : ''}`]
    if (requirement.versions?.length && !requirement.versions.includes(item.version)) {
      return [`「${item.name}」当前版本 ${item.version}，需要 ${requirement.versions.join(' 或 ')}`]
    }
    return pluginIssues(item.id, plugins, path)
  })
}

export function pluginIssues(id: string, plugins: AdminPlugin[], path = new Set<string>()): string[] {
  const item = plugins.find(plugin => plugin.id === id)
  if (!item) return [`缺少插件包「${id}」`]
  if (path.has(id)) return [`${item.name}存在循环依赖`]
  if (item.pendingInstallation) return [`「${item.name}」尚未安装`]
  if (!item.enabled) return [`${item.name}已停用`]
  if (item.loadStatus !== '已加载') return [`${item.name}${item.loadStatus}：${item.lastError ?? '请检查加载结果'}`]
  const next = new Set(path).add(id)
  return pluginRequirementIssues(item.packageManifests?.[item.version]?.dependencies
    ?? item.dependencyIds.map(id => ({ id })), plugins, next)
}

export function connectionCredentialLabel(connection: AdminConnection, memberId?: string) {
  if (connection.credentialMode === 'none') return '无需凭据'
  if (!connection.credentialMode || connection.credentialMode === 'environment') return '使用环境变量回退（演示）'
  if (connection.credentialMode === 'member') return memberId
    ? connection.memberCredentialRefs?.[memberId] ? '已绑定本人凭据（演示）' : '本人凭据缺失，调用将失败'
    : `${Object.keys(connection.memberCredentialRefs ?? {}).length} 位成员已绑定凭据（演示）`
  return connection.credentialRef ? '已配置凭据（演示）' : '凭据缺失，调用将失败'
}

export type DependencyMember = (id: string, memberId?: string) => string | undefined

export function dependencyIssues(id: string, nodes: CapabilityNode[], connections: AdminConnection[], plugins: AdminPlugin[], memberId?: string, path = new Set<string>(), checkEnabled = false, memberForDependency?: DependencyMember): string[] {
  const node = nodes.find(item => item.id === id)
  if (!node) return [`缺少功能或资源「${id}」`]
  if (path.has(id)) return [`${node.name}存在循环依赖`]
  const issues: string[] = []
  if (checkEnabled && !node.enabled && node.connectionId !== id) issues.push(`${node.name}已停用`)
  if (node.connectionMissing) issues.push(`${node.name}尚未关联连接`)
  if (node.connectionId) {
    const connection = connections.find(item => item.id === node.connectionId)
    if (!connectionIsReady(node.connectionId, connections)) issues.push(connection
      ? `「${connection.name}」${connection.lastError || connection.status}` : `缺少连接实例「${node.connectionId}」`)
    if (connection?.credentialMode === 'organization' && !connection.credentialRef) issues.push(`${connection.name}凭据缺失`)
    if (connection?.credentialMode === 'member' && memberId && !connection.memberCredentialRefs?.[memberId]) issues.push(`${connection.name}缺少本人凭据`)
    if (connection && node.businessApiOperation && !supportsBusinessApiOperation(connection, node.businessApiOperation)) {
      issues.push(`「${connection.name}」缺少兼容操作「${node.businessApiOperation.id}」`)
    }
  }
  const provider = node.deployment?.kind === 'plugin' ? plugins.find(item => item.id === node.deployment?.packageId) : undefined
  if (node.deployment?.kind === 'plugin' && !provider?.capabilityIds.includes(id)) {
    issues.push(provider ? `「${provider.name}」当前版本未提供「${node.name}」` : `缺少提供「${node.name}」的插件包「${node.deployment.packageId}」`)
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
