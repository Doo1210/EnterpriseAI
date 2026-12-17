import type { LucideIcon } from 'lucide-vue-next'
import type { Pinia } from 'pinia'
import { capabilityExtensionDirectories, mcpDirectoryExtension } from '@/assetAccess'
import { connectionModes, connectorDetailSections, connectorIdentityFacts, knowledgeDocumentsFor, ownedResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { mcpTransportLabels } from '@/mcpConnection'
import { modelConfigForDisplay, type ReadonlyModelConfig } from '@/modelAccess'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import { libraryCardStatus, organizationUseGrant, type ResourceCardInfo, type ResourceCardKind } from '@/resourceCard'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { effectivePermissionLabels, grantSummaryLabels } from '@/resourceGovernance'
import { resourceIcons, resourceLibraryMenu, type MemberAssetDirectory } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { capabilityConnectionId } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { toolCategories, toolPresentation } from '@/toolPresentation'

export interface MemberResourceSection {
  type: ResourceCardKind
  label: string
  icon: LucideIcon
  id?: string
}

export interface ResourceSummary extends ResourceCardInfo {
  id: string
  name: string
  description: string
  owned?: boolean
  organizationAssistant?: boolean
  assistantIconId?: string
  reason?: string
  status?: string
  model?: Pick<Resource, 'id' | 'name' | 'description' | 'modelIdentifier' | 'modelCategory' | 'modelCapabilities'>
    & { config: ReadonlyModelConfig }
  tool?: Resource
  skillSlug?: string
  categoryLabel?: string
  facts?: { label: string; value: string }[]
  sections?: AssetDetailSection[]
}

// 菜单统计未筛选的目录，打开分类时才生成卡片和详情。
function directory<T extends { id: string }>(items: T[], card: (item: T) => ResourceSummary) {
  return {
    count: items.length,
    entries: () => items.map(card),
    entry(id: string) {
      const item = items.find(item => item.id === id)
      return item && card(item)
    },
  }
}

const emptyDirectory = { count: 0, entries: (): ResourceSummary[] => [] }

export function useMemberResourceCatalog(pinia?: Pinia) {
  const platform = usePlatformStore(pinia)
  const organization = useOrganizationAdminStore(pinia)
  const management = useResourceManagementStore(pinia)
  const access = useAssetAccessStore(pinia)

  function sectionsFor(memberId: string): MemberResourceSection[] {
    if (!organization.resourceMemberFor(memberId)) return []
    const sections: MemberResourceSection[] = [
      { type: '助理', label: '助理', icon: resourceIcons.助理 },
      ...resourceLibraryMenu(platform.capabilityExtensions, id => access.canOpenExtension(id, memberId)),
    ]
    return sections.filter(item => organization.canInspectResource(item.type))
  }

  function directoryFor(memberId: string, section: MemberResourceSection): {
    count: number; entries: (search?: string) => ResourceSummary[]; entry?: (id: string) => ResourceSummary | undefined
  } {
    const user = organization.resourceMemberFor(memberId)
    if (!user || !organization.canInspectResource(section.type)) return emptyDirectory
    const { type, id: extensionId } = section
    const inactive = user.status === 'disabled'
    const sourcesFor = (id: string) => [...new Set(platform.capabilityGrantSources(id, memberId))].join('、')
    if (type === '助理') {
      const { owned, shared } = platform.portalAssistantsFor(memberId)
      const modelIssue = inactive ? '' : platform.modelSelectionForMember(memberId).reason
      return directory([...owned, ...shared], item => {
        const personal = item.scope !== 'organization' && item.userId === memberId
        return { id: item.id, name: item.name, description: item.description, owned: personal,
          reason: inactive ? '账号已停用。' : platform.conversationAssistantIssue(item.id, memberId) || modelIssue,
          sourceLabel: personal ? '自有' : sourcesFor(item.id),
          organizationAssistant: item.scope === 'organization', assistantIconId: item.icon,
          authorizedCount: personal ? platform.assistantAuthorizedMemberCount(item.id) : undefined,
          grant: personal ? undefined : platform.assistantGrantDetails(item, memberId) }
      })
    }

    if (type === '模型' || type === '技能' || type === '工具' || type === '知识') {
      if (type === '知识' && !access.canOpenExtension('knowledge', memberId)) return emptyDirectory
      // A disabled account cannot sign in, but its own assistants, skills and models remain manageable.
      const resources = inactive ? platform.resources.filter(item => item.type === type && item.scope !== 'organization'
        && item.ownerId === memberId && (type === '技能' || (type === '模型' && isPortalModel(item))))
        : platform.catalogResourcesFor(memberId, type)
      if (type === '工具') {
        resources.sort((a, b) => toolCategories.indexOf(toolPresentation(a).category) - toolCategories.indexOf(toolPresentation(b).category))
      }
      return directory(resources, item => {
        const rights = platform.resourceAccess(item.id, memberId)
        const owned = item.scope !== 'organization' && (inactive ? item.ownerId === memberId : rights.isOwner)
        const reason = inactive ? '账号已停用。'
          : resourceUnavailableReason(item) || (isConversationModel(item) ? platform.modelQuota(item.id, memberId).reason : '')
        const owner = item.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === rights.ownerId)?.name ?? '成员'
        const row: ResourceSummary = {
          id: item.id, name: item.name, description: item.description, owned, reason,
          status: libraryCardStatus(item),
          sourceLabel: owned ? '自有' : sourcesFor(item.id),
          authorizedCount: platform.capabilityMemberIds(item.id, item.allowedUserIds)
            .filter(id => item.scope === 'organization' || id !== rights.ownerId).length,
        }
        if (item.type === '技能') return { ...row, skillSlug: item.skillSlug,
          grant: owned ? undefined : { authorizationLabel: `${owner} 授权`, permissions: effectivePermissionLabels(rights) } }
        if (item.type === '模型') {
          const { id, name, description, modelIdentifier, modelCategory, modelCapabilities } = item
          const connectionId = item.scope === 'organization' ? capabilityConnectionId(item) : undefined
          const connection = connectionId ? platform.organizationConnections.find(link => link.type === '模型' && link.id === connectionId) : undefined
          const model = { id, name, description, modelIdentifier, modelCategory, modelCapabilities, config: modelConfigForDisplay(item, connection) }
          return { ...row, model, grant: owned ? undefined : organizationUseGrant,
            status: item.status === '可用' && reason && !inactive ? '额度不足' : item.status }
        }
        if (item.type === '工具') return { ...row, tool: item, grant: organizationUseGrant, currentVersion: management.portalCardVersion(item) }
        return { ...row, metadata: `${knowledgeDocumentsFor(item).length} 份资料`,
          grant: owned ? undefined : { authorizationLabel: `${owner} 授权`, permissions: grantSummaryLabels('knowledge', rights).slice(-1) },
          facts: [{ label: '类型', value: '知识' }, { label: '文档数', value: `${knowledgeDocumentsFor(item).length} 份` }],
          sections: ownedResourceSections({ ...item, kind: 'resource' }) }
      })
    }

    function capabilityInfo(id: string) {
      return {
        grant: organizationUseGrant,
        sourceLabel: sourcesFor(id),
        authorizedCount: platform.bundleAuthorizedMemberIds(id).length,
      }
    }

    if (type === '会话扩展') {
      return directory(platform.sessionExtensionDirectoryFor(memberId), item => ({
        id: item.id, name: item.name, description: item.description, ...capabilityInfo(item.id),
        currentVersion: management.portalCardVersion(item), metadata: item.entryEnabled ? '个人入口已开启' : '个人入口已关闭',
        status: item.suspended ? '已停用' : !item.available ? '暂不可用' : undefined,
      }))
    }
    if (type === '工作台') {
      return directory(platform.workbenchDirectoryFor(memberId), item => {
        const entry = platform.workbenchEntryEnabled(item.id, memberId) ? '已开启' : '已关闭'
        return { id: item.id, name: item.name, description: item.description, ...capabilityInfo(item.id),
          currentVersion: management.portalCardVersion(item), metadata: `个人入口${entry}`, status: item.suspended ? '已停用' : item.canOpen ? undefined : '审核中' }
      })
    }
    if (type === 'MCP' || type === '连接器') {
      return directory(access.connectorDirectoryFor(memberId, type === 'MCP'), item => {
        const connection = item.personal && !item.owned ? undefined
          : (item.personal ? platform.personalMcpConnections : platform.organizationConnections).find(candidate => candidate.id === item.id)
        const card = { id: item.id, name: item.name, description: item.description, owned: item.owned, grant: item.grant,
          sourceLabel: item.owned ? '自有' : sourcesFor(item.id),
          reason: item.unavailableReason, status: item.unavailableReason ? connection?.status : undefined }
        if (type === '连接器') return { ...card, categoryLabel: item.categoryLabel, currentVersion: management.portalCardVersion(item) }
        const config = connection?.mcpConfig
        const rights = platform.connectorAccess(item.id, memberId)
        const credential = connection?.credentialMode === 'none' ? '无需凭据' : rights.hasCredential ? '已配置' : '未配置'
        const facts = connectorIdentityFacts(item)
        if (connection) {
          if (item.type === 'MCP') facts.push({ label: '连接方式', value: mcpTransportLabels[config?.transport ?? 'http'] })
          if (config?.transport === 'stdio' && item.owned) {
            facts.push({ label: '环境变量名', value: config.envKeys.join('、') || '无' })
          }
          const identity = item.personal && connection.credentialMode === 'organization'
            ? '服务归属人身份' : connectionModes[connection.credentialMode ?? 'environment']
          facts.push({ label: '调用身份', value: identity }, { label: '凭据', value: credential }, { label: '连接状态', value: connection.status })
          if (connection.lastCheckedAt && connection.checks?.[0]) facts.push({ label: '最近检测', value: connection.checks[0].message })
        }
        return { ...card, metadata: `${item.tools.length} 个工具`,
          authorizedCount: item.authorizedCount ?? (item.personal ? access.personalMcpRecipientCount(item.id, item.ownerId)
            : platform.capabilityMemberIds(item.id).length),
          facts,
          sections: connectorDetailSections({ category: item.type, personal: item.personal, connection, memberId, tools: item.tools }) }
      })
    }
    if (extensionId && !access.canOpenExtension(extensionId, memberId)) return emptyDirectory
    if (extensionId === 'ontology' || extensionId === 'workflow') {
      const items = platform.extensionDirectoryItems(extensionId, '', false, memberId)
      const card = (item: typeof items[number]) => ({
        id: item.id, name: item.name, description: item.description, metadata: item.summary,
        grant: organizationUseGrant, sourceLabel: sourcesFor(extensionId),
        sections: [...item.overview, ...item.sections],
      })
      return {
        ...directory(items, card),
        entries: (search = '') => (search ? platform.extensionDirectoryItems(extensionId, search, false, memberId) : items).map(card),
      }
    }
    const extensions = access.extensionDirectoryFor(memberId).filter(item => !extensionId || item.id === extensionId)
    return directory(extensions, item => {
      const builtin = item.id === mcpDirectoryExtension.id
      const entry = item.entryEnabled ? '已开启' : '已关闭'
      return { id: item.id, name: item.name, description: item.description, metadata: `个人入口${entry}`,
        currentVersion: management.portalCardVersion(item), status: item.suspended ? '已停用' : undefined,
        ...(builtin ? { sourceLabel: '平台默认' } : capabilityInfo(item.id)) }
    })
  }

  // 详情直链与列表按同一成员、入口开关和有效授权取数。
  function detailFor(memberId: string, type: MemberAssetDirectory, id: string) {
    const extension = capabilityExtensionDirectories.find(item => item.directoryName === type)
    const section = sectionsFor(memberId).find(item => extension ? item.id === extension.id : item.type === type)
    return section && directoryFor(memberId, section).entry?.(id)
  }

  return { sectionsFor, directoryFor, detailFor }
}
