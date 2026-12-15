import type { LucideIcon } from 'lucide-vue-next'
import type { Pinia } from 'pinia'
import { capabilityExtensionDirectories, mcpDirectoryExtension } from '@/assetAccess'
import { connectionModes, connectorDetailSections, connectorIdentityFacts, connectorToolSection, knowledgeDirectoryItems, knowledgeDocumentsFor, ownedResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { mcpTransportLabels } from '@/mcpConnection'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import { libraryCardStatus, organizationUseGrant, type ResourceCardInfo, type ResourceCardKind } from '@/resourceCard'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { effectivePermissionLabels, formatEffectivePermissions, grantSummaryLabels, managedPermissionLabels } from '@/resourceGovernance'
import { resourceIcons, resourceLibraryMenu, type MemberAssetDirectory } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { toolCategories, toolPresentation, toolUsage } from '@/toolPresentation'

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
  authorization?: string
  model?: Resource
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

  function authorizationSummary(id: string, memberId: string, labels: string[]) {
    const permissions = formatEffectivePermissions(labels)
    const sources = [...new Set(platform.capabilityGrantSources(id, memberId))]
    return [permissions, ...sources].filter(Boolean).join(' · ')
  }

  function directoryFor(memberId: string, section: MemberResourceSection): {
    count: number; entries: (search?: string) => ResourceSummary[]; entry?: (id: string) => ResourceSummary | undefined
  } {
    const user = organization.resourceMemberFor(memberId)
    if (!user || !organization.canInspectResource(section.type)) return emptyDirectory
    const { type, id: extensionId } = section
    const inactive = user.status === 'disabled'
    if (type === '助理') {
      const { owned, shared } = platform.portalAssistantsFor(memberId)
      return directory([...owned, ...shared], item => {
        const personal = item.scope !== 'organization' && item.userId === memberId
        return { id: item.id, name: item.name, description: item.description, owned: personal,
          reason: inactive ? '账号已停用。' : undefined,
          authorization: personal ? '自有' : authorizationSummary(item.id, memberId, [managedPermissionLabels.use]),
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
        const permissions = effectivePermissionLabels(rights)
        const owner = item.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === rights.ownerId)?.name ?? '成员'
        const row: ResourceSummary = {
          id: item.id, name: item.name, description: item.description, owned, reason,
          status: libraryCardStatus(item),
          authorization: owned ? '自有' : authorizationSummary(item.id, memberId, permissions),
          authorizedCount: platform.capabilityMemberIds(item.id, item.allowedUserIds)
            .filter(id => item.scope === 'organization' || id !== rights.ownerId).length,
        }
        if (item.type === '技能') return { ...row, skillSlug: item.skillSlug, grant: owned ? undefined : platform.skillCatalogAccess(item, memberId).grant }
        if (item.type === '模型') return { ...row, model: item, grant: owned ? undefined : organizationUseGrant,
          status: item.status === '可用' && reason && !inactive ? '额度不足' : item.status }
        if (item.type === '工具') {
          const usage = toolUsage(item)
          return { ...row, tool: item, grant: organizationUseGrant, currentVersion: management.portalCardVersion(item),
            facts: [{ label: '调用名', value: item.toolIdentifier?.trim() || item.id }, { label: '风险', value: item.risk ?? '常规' },
              { label: '操作范围', value: usage.scope }, { label: '使用限制', value: usage.limit }] }
        }
        return { ...row, metadata: `${knowledgeDocumentsFor(item).length} 份资料`,
          grant: owned ? undefined : { authorizationLabel: `${owner} 授权`, permissions: grantSummaryLabels('knowledge', rights).slice(-1) },
          facts: [{ label: '归属', value: owner }, { label: '文档数', value: `${knowledgeDocumentsFor(item).length} 份` }],
          sections: ownedResourceSections({ ...item, kind: 'resource' }) }
      })
    }

    function capabilityInfo(id: string) {
      return {
        grant: organizationUseGrant,
        authorization: authorizationSummary(id, memberId, [managedPermissionLabels.use]),
        authorizedCount: platform.bundleAuthorizedMemberIds(id).length,
      }
    }

    if (type === '工作台') {
      return directory(platform.workbenchDirectoryFor(memberId), item => {
        const plugin = management.pluginFor(item.id)
        const entry = platform.workbenchEntryEnabled(item.id, memberId) ? '已开启' : '已关闭'
        return { id: item.id, name: item.name, description: item.description, ...capabilityInfo(item.id),
          currentVersion: management.portalCardVersion(item), metadata: `个人入口${entry}`, status: item.canOpen ? undefined : '审核中',
          facts: [{ label: '个人入口', value: entry },
            { label: '插件状态', value: plugin?.loadStatus ?? '未关联插件' }] }
      })
    }
    if (type === 'MCP' || type === '连接器') {
      return directory(access.connectorDirectoryFor(memberId, type === 'MCP'), item => {
        const connection = item.personal && !item.owned ? undefined
          : (item.personal ? platform.personalMcpConnections : platform.organizationConnections).find(candidate => candidate.id === item.id)
        const config = connection?.mcpConfig
        const rights = platform.connectorAccess(item.id, memberId)
        const credential = connection?.credentialMode === 'none' ? '无需凭据' : rights.hasCredential ? '已配置' : '未配置'
        const facts = type === 'MCP' ? connectorIdentityFacts(item)
          : [{ label: '实例标识', value: item.id }, { label: '接入类型', value: item.type }]
        if (connection) {
          if (item.type === 'MCP') facts.push({ label: '连接方式', value: mcpTransportLabels[config?.transport ?? 'http'] })
          if (type === '连接器') {
            if (config?.transport === 'stdio') facts.push({ label: '启动程序', value: config.command })
            else facts.push({ label: '接入地址', value: connection.endpoint || '—' })
          }
          if (config?.transport === 'stdio' && (type === '连接器' || item.owned)) {
            facts.push({ label: '环境变量名', value: config.envKeys.join('、') || '无' })
          }
          const identity = item.personal && connection.credentialMode === 'organization'
            ? '服务归属人身份' : connectionModes[connection.credentialMode ?? 'environment']
          facts.push({ label: '调用身份', value: identity }, { label: '凭据', value: credential }, { label: '连接状态', value: connection.status })
          if (connection.lastCheckedAt && connection.checks?.[0]) facts.push({ label: '最近检测', value: connection.checks[0].message })
        }
        return { id: item.id, name: item.name, description: item.description, owned: item.owned, grant: item.grant,
          categoryLabel: type === '连接器' ? item.categoryLabel : undefined,
          metadata: type === 'MCP' ? `${item.tools.length} 个工具` : undefined, reason: item.unavailableReason,
          currentVersion: type === '连接器' ? management.portalCardVersion(item) : undefined,
          authorization: item.personal ? rights.sources.join('、') : authorizationSummary(item.id, memberId, [managedPermissionLabels.use]),
          authorizedCount: item.authorizedCount ?? (item.personal ? access.personalMcpRecipientCount(item.id, item.ownerId)
            : platform.capabilityMemberIds(item.id).length),
          status: item.unavailableReason ? connection?.status : undefined,
          facts,
          sections: type === 'MCP' ? connectorDetailSections({ category: item.type, personal: item.personal,
            connection, memberId, tools: item.tools }) : [connectorToolSection(item.tools)] }
      })
    }
    if (extensionId && !access.canOpenExtension(extensionId, memberId)) return emptyDirectory
    if (extensionId === 'ontology' || extensionId === 'workflow') {
      const items = knowledgeDirectoryItems(extensionId, '')
      const card = (item: typeof items[number]) => ({
        id: item.id, name: item.name, description: item.description, metadata: item.summary,
        authorization: authorizationSummary(extensionId, memberId, [managedPermissionLabels.use]),
        sections: [...item.overview, ...item.sections],
      })
      return {
        ...directory(items, card),
        entries: (search = '') => (search ? knowledgeDirectoryItems(extensionId, search) : items).map(card),
      }
    }
    const extensions = access.extensionDirectoryFor(memberId).filter(item => !extensionId || item.id === extensionId)
    return directory(extensions, item => {
      const builtin = item.id === mcpDirectoryExtension.id
      const entry = item.entryEnabled ? '已开启' : '已关闭'
      return { id: item.id, name: item.name, description: item.description, metadata: `个人入口${entry}`,
        currentVersion: management.portalCardVersion(item),
        ...(builtin ? { authorization: '平台默认' } : capabilityInfo(item.id)),
        facts: [{ label: '个人入口', value: entry }, { label: '默认状态', value: item.defaultEnabled ? '默认启用' : '默认停用' }] }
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
