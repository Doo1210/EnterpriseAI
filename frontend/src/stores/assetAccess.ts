import { organizationUseGrant } from '@/resourceCard'
import { extensionCategories, type ExtensionCategory } from '@/extensionCatalog'
import { resourceLibraryMenu } from '@/resourceNavigation'
import { grantSummaryLabels } from '@/resourceGovernance'
import { computed, reactive } from 'vue'
import { mcpImportLabel } from '@/mcpConnection'
import { defineStore } from 'pinia'
import { isAssetDiscoverable, isDemoWorkbench, mcpDirectoryExtension, resourceApplicationsEnabled, type AssetAccessRequest, type DiscoverableAsset } from '@/assetAccess'
import { connectorOperations, mcpOperations, type ConnectorTool } from '@/connectorTools'
import { assistantDraftKey, readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'
import { makeId, nowIso, usePlatformStore, type AssistantDraft } from './platform'
import { useOrganizationAdminStore } from './organizationAdmin'
import { importedMcpTools, mcpExample } from './mcpCatalogSample'
import { capabilityNodes, dependencyIssues } from '@/adminDependencies'

const connectorLabels = { '业务系统': '业务系统', '业务 API': '业务接口', '企业消息': '企业消息', MCP: '企业服务' } as const
const enterpriseServiceNames = new Map([
  ['企业文档 MCP', '企业文档服务'],
  ['业务资料 MCP 网关', '企业业务资料服务'],
])
const withoutProtocol = (value: string) => value.replace(/[（(]\s*MCP\s*[）)]|MCP/gi, '').replace(/ {2,}/g, ' ').trim()

type AssetReference = Pick<DiscoverableAsset, 'id' | 'kind'>
const assetKey = (asset: AssetReference) => `${asset.kind}:${asset.id}`

export const useAssetAccessStore = defineStore('asset-access', () => {
  const platform = usePlatformStore()
  const organization = useOrganizationAdminStore()
  const demoExtensionsByMember = reactive(new Map<string, Set<string>>())
  const connectors = computed(() => platform.portalConnectors.filter(item => item.personal || !platform.capabilitySuspended(item.id)))
  const portalExtensions = computed(() => [mcpDirectoryExtension, ...platform.capabilityExtensions])
  function canonicalAsset(asset: AssetReference): AssetReference {
    const id = asset.kind === 'connector' || asset.kind === 'resource' ? platform.resolveConnectorId(asset.id) : undefined
    return id ? { id, kind: 'connector' } : asset
  }
  const keyFor = (asset: AssetReference) => assetKey(canonicalAsset(asset))
  function isMcpAsset(asset: AssetReference) {
    return asset.kind === 'connector' && connectors.value.some(item => item.id === canonicalAsset(asset).id && item.type === 'MCP')
  }
  const capabilities = computed(() => new Map(organization.capabilities.map(item => [item.id, item])))
  const discoverableAssets = computed<DiscoverableAsset[]>(() => [
    ...platform.resources.flatMap((resource): DiscoverableAsset[] => {
      if (resource.type === '工具' || resource.type === 'MCP' || resource.type === '模型' || !isAssetDiscoverable(resource)) return []
      const capability = capabilities.value.get(resource.id)
      if (resource.status !== '可用' || dependencyIssues(resource.id, capabilityNodes(platform), platform.organizationConnections, platform.organizationPlugins).length) return []
      if (!capability && !(resource.type === '技能' && resource.discoverable === true)) return []
      return [{ id: resource.id, kind: 'resource', type: resource.type, name: resource.name, description: resource.description }]
    }),
    ...platform.workbenchCatalogItems.flatMap((workbench): DiscoverableAsset[] => {
      if (workbench.status !== 'active' || !isAssetDiscoverable(workbench) || !capabilities.value.get(workbench.id)?.ready) return []
      return [{ id: workbench.id, kind: 'workbench', type: '工作台', name: workbench.name, description: workbench.description }]
    }),
    ...connectors.value.filter(item => platform.connectorIsDiscoverable(item.id) && platform.connectorAccess(item.id).ready).map((item): DiscoverableAsset => ({ id: item.id, kind: 'connector', type: '连接器', name: item.name, description: item.description })),
    ...platform.capabilityExtensions.filter(item => !platform.organizationResourceIssues(item.id).length),
  ])
  const listedAssets = computed(() => new Map(discoverableAssets.value.map(asset => [keyFor(asset), asset])))
  const myRequests = computed(() => {
    const latest = new Map<string, AssetAccessRequest>()
    for (const request of platform.assetAccessRequests) {
      if (request.asset.kind === 'extension' || request.memberId !== platform.currentUser.id) continue
      const key = keyFor(request.asset)
      if (!latest.has(key)) latest.set(key, request)
    }
    return latest
  })
  const discoveryEntries = computed(() => resourceApplicationsEnabled ? [
    ...discoverableAssets.value.map(asset => ({ asset, listed: true })),
    ...[...myRequests.value.values()].flatMap(request => {
      if (request.asset.type === '工具' || request.asset.type === '模型' || isDemoWorkbench(request.asset)) return []
      if (request.asset.kind === 'workbench' && !platform.workbenchCatalogItems.some(item => item.id === request.asset.id)) return []
      if (listedAssets.value.has(keyFor(request.asset)) || request.status === 'approved' || hasAccess(request.asset, request.memberId)) return []
      const canonical = canonicalAsset(request.asset)
      const connector = canonical.kind === 'connector' && connectors.value.find(item => item.id === canonical.id)
      return [{ asset: { ...request.asset, ...canonical, type: connector ? '连接器' as const : request.asset.type, name: connector ? connector.name : request.asset.name, description: '' }, listed: false }]
    }),
  ] : [])

  function connectionsForConnector(connectorId: string) {
    const id = platform.resolveConnectorId(connectorId)
    return platform.organizationConnections.filter(item => item.id === id && item.type !== '模型')
  }

  function hasConnectorAccess(connectorId: string) {
    const id = platform.resolveConnectorId(connectorId)
    return !!id && !platform.capabilitySuspended(id) && platform.connectorAccess(id).hasUsePermission
  }

  function connectorConnections(connectorId: string) {
    if (!hasConnectorAccess(connectorId)) return []
    const personal = platform.myMcpConnections.find(item => item.id === connectorId)
    return personal ? [personal] : connectionsForConnector(connectorId)
  }

  function connectorTools(connectorId: string, via: 'portal' | 'admin' = 'portal'): ConnectorTool[] {
    const id = platform.resolveConnectorId(connectorId)
    if (!id || (via === 'admin' ? !organization.canVisitAdmin('admin-mcp') || !connectionsForConnector(id).length
      : !hasConnectorAccess(id))) return []
    return registeredTools(id)
  }

  function mcpService(id: string) {
    return platform.personalMcpConnections.find(item => item.id === id)
      ?? platform.organizationConnections.find(item => item.id === id && item.type === 'MCP')
  }

  function mcpToolNotice(id: string) {
    const service = mcpService(id)
    const check = service?.lastCheckedAt && service.checks?.[0]
    if (!check) return ''
    if (check.issue === 'authorization') return '待授权'
    if (check.issue === 'list') return '工具列表获取失败'
    if (check.issue === 'connect') return '连接失败'
    if (check.tools === 'stale') {
      const previous = service?.checks?.find(item => item.status === '正常' && item.tools !== 'stale')
      return '刷新失败，沿用上次清单' + (previous ? '（' + new Date(previous.at).toLocaleString('zh-CN') + '）' : '')
    }
    return ''
  }

  function mcpToolLabel(id: string, count: number) {
    const notice = mcpToolNotice(id)
    return notice && !count ? notice : `${count} 个工具` + (notice ? ' · 刷新失败' : '')
  }

  function registeredTools(id: string): ConnectorTool[] {
    const service = mcpService(id)
    const check = service?.lastCheckedAt && service.checks?.[0]
    if (check && (check.issue || check.tools === 'empty')) return []
    const tools = [...(mcpExample(id)?.tools ?? connectorOperations[id] ?? []), ...platform.resources.flatMap(resource =>
      resource.type === 'MCP' && platform.resolveConnectorId(resource.id) === id ? mcpOperations[resource.id] ?? [] : [],
    )]
    if (!tools.length && check && check.status === '正常') return importedMcpTools
    return [...new Map(tools.map(tool => [tool[0], tool])).values()]
  }

  function connectorDirectoryFor(memberId: string, mcpOnly: boolean) {
    if (mcpOnly && !canOpenExtension(mcpDirectoryExtension.id, memberId)) return []
    const items = memberId === platform.currentUser.id ? platform.portalConnectors : platform.portalConnectorsFor(memberId)
    return items.flatMap(item => {
      if (mcpOnly ? item.type !== 'MCP' : item.personal) return []
      const suspended = !item.personal && platform.capabilitySuspended(item.id)
      const rights = platform.connectorAccess(item.id, memberId)
      if (!rights.hasUsePermission) return []
      const owned = item.personal && item.ownerId === memberId
      const summary = mcpOnly ? {} : {
        name: enterpriseServiceNames.get(item.name) || withoutProtocol(item.name) || '企业服务',
        description: item.type === 'MCP' ? item.description.replace(/MCP/gi, '企业服务') : withoutProtocol(item.description),
      }
      const grant = owned ? undefined : item.personal
        ? { authorizationLabel: rights.sources[0]!, permissions: grantSummaryLabels('connector', rights) }
        : organizationUseGrant
      return [{ ...item, ...summary, suspended, owned, grant, categoryLabel: connectorLabels[item.type],
        importLabel: mcpOnly && owned ? mcpImportLabel(mcpService(item.id)) : '',
        authorizedCount: owned ? personalMcpRecipientCount(item.id, item.ownerId) : undefined,
        unavailableReason: mcpOnly ? rights.reason : rights.reason.replace(/MCP/gi, '企业服务'), tools: registeredTools(item.id) }]
    })
  }

  function personalMcpRecipientCount(id: string, ownerId: string) {
    return platform.users.filter(user => user.id !== ownerId && platform.connectorAccess(id, user.id).hasUsePermission).length
  }

  function hasAccess(asset: AssetReference, memberId: string) {
    const canonical = canonicalAsset(asset)
    if (platform.capabilitySuspended(canonical.id)) return false
    if (canonical.kind === 'connector') return platform.connectorAccess(canonical.id, memberId).hasUsePermission
    if (canonical.kind === 'resource') return platform.resourceAccess(canonical.id, memberId).hasUsePermission
    if (canonical.kind === 'workbench') return (capabilities.value.get(canonical.id)?.memberIds.includes(memberId) ?? false)
      && !platform.organizationResourceIssues(canonical.id).length && !platform.memberDeploymentIssues(canonical.id, memberId).length
    if (canonical.id === mcpDirectoryExtension.id) {
      return platform.users.some(member => member.id === memberId && member.status !== 'disabled')
    }
    return platform.extensionAvailableForMember(canonical.id, memberId) && hasExtensionGrant(canonical, memberId)
  }

  function hasExtensionGrant(asset: AssetReference, memberId: string) {
    return platform.matchingAssignments(asset.id, memberId).length > 0
      || (usesDemoActivation(asset) && demoExtensionsByMember.get(memberId)?.has(asset.id) === true)
  }

  const extensionEntryEnabled = platform.extensionEntryEnabled

  function canOpenExtension(id: string, memberId = platform.currentUser.id) {
    return extensionEntryEnabled(id, memberId) && hasAccess({ kind: 'extension', id }, memberId)
  }

  function extensionDirectoryFor(memberId: string) {
    return portalExtensions.value.flatMap(item => {
      const suspended = platform.capabilitySuspended(item.id)
      if (suspended ? !hasExtensionGrant(item, memberId) : !hasAccess(item, memberId)) return []
      return [{ ...item, suspended, entryEnabled: extensionEntryEnabled(item.id, memberId) }]
    })
  }

  // The portal and user inspection share membership, ordering and effective entry states.
  function extensionCatalogFor(memberId: string, categories: readonly ExtensionCategory[] = extensionCategories) {
    return categories.flatMap((category): {
      category: ExtensionCategory; id: string; name: string; description: string
      entryEnabled: boolean; disabled: boolean; status?: string; pending?: boolean
    }[] => {
      switch (category.kind) {
        case '能力扩展': return extensionDirectoryFor(memberId).map(item => ({
          ...item, category, disabled: item.suspended, status: item.suspended ? '已停用' : undefined,
        }))
        case '会话扩展': return platform.sessionExtensionDirectoryFor(memberId).map(item => ({
          ...item, category, disabled: !item.available,
          status: item.suspended ? '已停用' : !item.available ? '暂不可用' : undefined,
        }))
        case '工作台': return platform.workbenchDirectoryFor(memberId).map(item => ({
          ...item, category, disabled: !item.canOpen, entryEnabled: platform.workbenchEntryEnabled(item.id, memberId),
          pending: !item.canOpen && !item.suspended, status: item.suspended ? '已停用' : item.canOpen ? undefined : '审核中',
        }))
      }
    })
  }

  const mcpDirectory = computed(() => connectorDirectoryFor(platform.currentUser.id, true))
  const connectorDirectory = computed(() => connectorDirectoryFor(platform.currentUser.id, false))
  const extensionDirectory = computed(() => extensionDirectoryFor(platform.currentUser.id))
  const libraryMenu = computed(() => resourceLibraryMenu(platform.capabilityExtensions, canOpenExtension))

  function extensionAssistantChanges(id: string) {
    const keep = (binding: string) => platform.assistantBindingExtension(binding) !== id
    return platform.myAssistants.flatMap(assistant => {
      const key = assistantDraftKey(platform.currentUser.id, assistant.id)
      const draft = readConfigurationDraft<AssistantDraft>(key)
      const savedIds = assistant.resourceIds.filter(keep)
      const draftIds = draft?.fields.resourceIds.filter(keep)
      if (savedIds.length === assistant.resourceIds.length && draftIds?.length === draft?.fields.resourceIds.length) return []
      return [{ assistant, savedIds, key, draft, draftIds }]
    })
  }

  function affectedAssistantCount(id: string) {
    return extensionAssistantChanges(id).length
  }

  function setExtensionEntryEnabled(id: string, enabled: boolean) {
    const member = platform.currentUser
    if (!hasAccess({ kind: 'extension', id }, member.id) || extensionEntryEnabled(id) === enabled) return
    if (!enabled) {
      for (const { assistant, savedIds, key, draft, draftIds } of extensionAssistantChanges(id)) {
        const previousRevision = platform.assistantConfigurationRevision(assistant)
        if (savedIds.length !== assistant.resourceIds.length) {
          assistant.resourceIds = savedIds
          assistant.versionSnapshots = undefined
        }
        if (draft && draftIds) {
          // 只跟进本次清理产生的版本变化，保留草稿原有的冲突和其他未保存内容。
          if (draft.revision === previousRevision) draft.revision = platform.assistantConfigurationRevision(assistant)
          draft.fields.resourceIds = draftIds
          saveConfigurationDraft(key, draft)
        }
      }
    }
    member.extensionEntrySettings = { ...member.extensionEntrySettings, [id]: enabled }
  }

  function latestRequest(asset: AssetReference) {
    return resourceApplicationsEnabled ? myRequests.value.get(keyFor(asset)) : undefined
  }

  function usesDemoActivation(asset: AssetReference) {
    if (!resourceApplicationsEnabled) return false
    if (asset.kind === 'extension') {
      const target = platform.sharingTarget(asset.id)
      return target?.kind === 'extension' && target.item.grants === undefined
    }
    return isDemoWorkbench(asset) && platform.workbenches.find(item => item.id === asset.id)?.grants === undefined
  }

  function canRequest(asset: AssetReference) {
    return resourceApplicationsEnabled && asset.kind !== 'extension' && !usesDemoActivation(asset) && listedAssets.value.has(keyFor(asset)) && platform.currentUser.status !== 'disabled'
      && !hasAccess(asset, platform.currentUser.id) && latestRequest(asset)?.status !== 'pending'
  }

  function canActivateDemo(asset: AssetReference) {
    if (!usesDemoActivation(asset) || !listedAssets.value.has(keyFor(asset)) || platform.currentUser.status === 'disabled') return false
    return asset.kind === 'extension'
      ? !hasAccess(asset, platform.currentUser.id)
      : !platform.workbenchDirectoryItems.some(item => item.id === asset.id)
  }

  function activateDemo(asset: AssetReference) {
    if (!canActivateDemo(asset)) return false
    if (asset.kind === 'extension') {
      const memberId = platform.currentUser.id
      const active = demoExtensionsByMember.get(memberId) ?? []
      demoExtensionsByMember.set(memberId, new Set([...active, asset.id]))
    } else {
      platform.rememberWorkbenchShortcut(asset.id)
      platform.setWorkbenchEntryEnabled(asset.id, true)
    }
    return true
  }

  function submitRequest(asset: AssetReference, purpose: string) {
    if (!resourceApplicationsEnabled) return false
    const current = listedAssets.value.get(keyFor(asset))
    const reason = purpose.trim()
    if (!current || !canRequest(current) || !reason || reason.length > 300) return false
    const { id, kind, type, name } = current
    platform.assetAccessRequests.unshift({
      id: makeId('asset-request'), asset: { id, kind, type, name }, memberId: platform.currentUser.id,
      purpose: reason, submittedAt: nowIso(), status: 'pending',
    })
    if (kind === 'workbench') platform.rememberWorkbenchShortcut(id)
    return true
  }

  function canReview(request: AssetAccessRequest) {
    if (request.asset.kind === 'extension' || request.asset.type === '模型') return false
    if (organization.isAdmin) return true
    const target = canonicalAsset(request.asset)
    if (!organization.canVisitAdmin('admin-asset-requests') || target.kind === 'connector') return false
    const member = platform.users.find(user => user.id === request.memberId)
    return !!member && organization.canManageMember(member) && organization.canAssignCapability(target.id)
  }

  const reviewQueue = computed(() => resourceApplicationsEnabled ? platform.assetAccessRequests.filter(canReview) : [])

  function reviewRequest(id: string, decision: 'approved' | 'rejected', note: string) {
    if (!resourceApplicationsEnabled) return '当前暂未开放资源申请。请从资源目录办理授权。'
    const request = platform.assetAccessRequests.find(item => item.id === id)
    if (!request || request.status !== 'pending' || !canReview(request)) return '当前申请已处理或超出审核权限。'
    if (decision === 'approved' && request.asset.type === '工具') return '工具使用权统一在「能力与资源 → 工具」分配。'
    const reason = note.trim()
    if (decision === 'rejected' && !reason) return '请填写未通过原因。'
    if (reason.length > 300) return '审核说明不能超过 300 字。'
    if (decision === 'approved') {
      const member = platform.users.find(user => user.id === request.memberId)
      if (!member || member.status === 'disabled') return '申请人已不可用，请拒绝此申请。'
      if (!listedAssets.value.has(keyFor(request.asset))) {
        return '该资产已停止开放申请或暂不可用。'
      }
      const canonical = canonicalAsset(request.asset)
      if (canonical.kind === 'connector' && !hasAccess(canonical, member.id)) {
        if (!platform.saveResourceAssignments(canonical.id, [...platform.resourceAssignments(canonical.id),
          { subject: 'member', id: member.id, permission: 'use' }], 'admin') || !hasAccess(canonical, member.id)) return '连接器授权未成功。'
      }
      if ((canonical.kind === 'resource' || canonical.kind === 'workbench') && !hasAccess(request.asset, member.id)) {
        if (canonical.kind === 'resource' && platform.sharingTarget(canonical.id)) {
          if (!platform.saveResourceAssignments(canonical.id, [...platform.resourceAssignments(canonical.id),
            { subject: 'member', id: member.id, permission: 'use' }], 'admin')) return '授权未成功，请检查资产权限。'
        } else {
          const capabilityIds = [...organization.directCapabilityIds(member.id), canonical.id]
          if (!organization.setMembersCapabilities([{ memberId: member.id, capabilityIds }])) return '授权未成功，请检查人员和资产权限。'
        }
        if (!hasAccess(request.asset, member.id)) return '授权尚未生效，请检查资产权限后重试。'
      }
    }
    Object.assign(request, { status: decision, reviewedAt: nowIso(), reviewerId: platform.currentUser.id, note: reason })
    return ''
  }

  return { canonicalAsset, isMcpAsset, connectors, usesDemoActivation, discoveryEntries, reviewQueue, latestRequest,
    libraryMenu, extensionCatalogFor, mcpDirectory, connectorDirectory, extensionDirectory,
    portalExtensions, connectorDirectoryFor, personalMcpRecipientCount, extensionDirectoryFor, hasAccess, extensionEntryEnabled, canOpenExtension, setExtensionEntryEnabled, affectedAssistantCount,
    hasConnectorAccess, connectorConnections, connectorTools, mcpToolLabel, mcpToolNotice, canRequest, canActivateDemo, activateDemo, submitRequest, reviewRequest }
})
