<script setup lang="ts">
import { pluginTypeLabel } from '@/extensionCatalog'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { assetRequestStatus, capabilityExtensionDirectories, resourceApplicationsEnabled, type DiscoverableAsset } from '@/assetAccess'
import { connectorDetailSections, connectorIdentityFacts, hasKnowledgeContent, ownedResourceSections, publicResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { assetDetailListLocation, assetDetailLocation, capabilityExtensionLocation, isAssetDiscovery, memberResourceBreadcrumbs, resourceTypeFromQuery, type AssetDetailKind } from '@/resourceNavigation'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import SkillDetailView from './SkillDetailView.vue'
import { packageOrigin } from '@/assetImportDetail'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { isContentResource, resourceUnavailableReason } from '@/resourceAvailability'
import AssetRequestDialog from '@/components/AssetRequestDialog.vue'
import AssetDetailPage from '@/components/asset-details/AssetDetailPage.vue'
import ConnectorCredentialDialog from '@/components/ConnectorCredentialDialog.vue'
import ResourceEditorDialog from '@/components/ResourceEditorDialog.vue'
import KnowledgeLibraryEditor from '@/components/KnowledgeLibraryEditor.vue'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const access = useAssetAccessStore()
const memberSkillDetail = computed(() => route.name === 'admin-member-skill-detail')
const adminSkillEditor = computed(() => route.name === 'admin-skill-configuration')
const adminSkillDetail = computed(() => memberSkillDetail.value || adminSkillEditor.value || route.name === 'admin-skill-detail')
const kind = computed<AssetDetailKind>(() => adminSkillDetail.value ? 'resource' : route.params.kind as AssetDetailKind)
const id = computed(() => String(route.params.id))
const discover = computed(() => resourceApplicationsEnabled && !adminSkillDetail.value && route.query.preview !== '0'
  && (isAssetDiscovery(route.query) || route.query.preview === '1'))
watch([kind, id], () => {
  if (adminSkillDetail.value || (kind.value !== 'resource' && kind.value !== 'connector')) return
  const canonicalId = platform.resolveConnectorId(id.value)
  if (canonicalId && (kind.value !== 'connector' || canonicalId !== id.value)) void router.replace({ name: 'asset-detail',
    params: { kind: 'connector', id: canonicalId }, query: { ...route.query, type: kind.value === 'resource' ? 'MCP' : route.query.type } })
}, { immediate: true })
const member = computed(() => platform.currentUser)
const localKind = computed(() => kind.value === 'ontology' || kind.value === 'workflow' ? kind.value : undefined)
const directoryEntry = computed(() => {
  const category = localKind.value
  if (!category || !access.canOpenExtension(category)) return
  return platform.extensionDirectoryItems(category, '', discover.value, platform.currentUser.id).find(item => item.id === id.value)
})
const resource = computed(() => {
  if (memberSkillDetail.value) return organization.skillForResourceMember(id.value, route.params.memberId)
  if (adminSkillDetail.value) {
    const allowed = adminSkillEditor.value ? platform.canEditResourceConfiguration(id.value) : organization.canVisitAdmin('admin-skills')
    return allowed ? platform.resources.find(item => item.id === id.value && item.type === '技能' && item.scope === 'organization') : undefined
  }
  return kind.value === 'resource' && !discover.value ? platform.catalogResources.find(item => item.id === id.value) : undefined
})
const resourceMember = computed(() => memberSkillDetail.value ? organization.resourceMemberFor(route.params.memberId) : undefined)
const connector = computed(() => kind.value === 'connector' && !discover.value && access.hasConnectorAccess(id.value)
  ? access.connectors.find(item => item.id === id.value) : undefined)
const extension = computed(() => kind.value === 'extension' && !discover.value && access.hasAccess({ id: id.value, kind: 'extension' }, member.value.id)
  ? platform.capabilityExtensions.find(item => item.id === id.value) : undefined)
const importedExtension = computed(() => extension.value && 'deployment' in extension.value)
const listing = computed(() => discover.value ? access.discoveryEntries.find(({ asset }) => asset.id === id.value && asset.kind === kind.value) : undefined)
const asset = computed<DiscoverableAsset | undefined>(() => {
  if (resource.value) return { ...resource.value, kind: 'resource' }
  if (connector.value) return { ...connector.value, kind: 'connector', type: '连接器' }
  return extension.value ?? listing.value?.asset
})
const title = computed(() => directoryEntry.value?.name ?? asset.value?.name ?? '资产详情')
const directory = computed(() => localKind.value === 'ontology' ? '本体' : localKind.value === 'workflow' ? '工作流' : asset.value?.type)
const parent = computed(() => {
  if (resourceMember.value) return memberResourceBreadcrumbs(resourceMember.value, 'skill', route.query)
  if (adminSkillDetail.value && organization.isAdmin) {
    const origin = packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'skills', id.value)
    if (origin) return origin
  }
  if (adminSkillEditor.value && !organization.canVisitAdmin('admin-skills')) {
    return { label: '技能', to: assetDetailListLocation('resource', { ...route.query, type: '技能' }) }
  }
  if (adminSkillDetail.value) return { label: '技能', to: { name: 'admin-skills', query: { q: route.query.q, page: route.query.page } } }
  const label = kind.value === 'extension' ? '扩展'
    : directory.value ?? (kind.value === 'connector' ? '连接器' : resourceTypeFromQuery(route.query))
  const type = asset.value?.type ?? route.query.type
  return { label: pluginTypeLabel(label), to: assetDetailListLocation(kind.value, { ...route.query, type }) }
})
const request = computed(() => asset.value && access.latestRequest(asset.value))
const demo = computed(() => !!asset.value && access.usesDemoActivation(asset.value))
const canApply = computed(() => !!listing.value?.listed && !!asset.value && (demo.value ? access.canActivateDemo(asset.value) : access.canRequest(asset.value)))
const canEdit = computed(() => !!resource.value && platform.resourceAccess(resource.value.id).canEdit)
const credentialOpen = ref(false)
const editorOpen = ref(false)
const canBindCredential = computed(() => {
  const connection = connections.value[0]
  return connection?.credentialMode === 'member' && !connection.accountProvider && connection.memberAccounts?.[member.value.id]?.enabled !== false
})
const canConfigureOrganizationConnector = computed(() => !!connector.value?.connectionId && !connector.value.personal && organization.isAdmin)
const launch = computed(() => {
  if (kind.value === 'extension' && !importedExtension.value && access.canOpenExtension(id.value)) return capabilityExtensionLocation(id.value)
})
const description = computed(() => directoryEntry.value?.description ?? asset.value?.description)

const connections = computed(() => connector.value ? access.connectorConnections(connector.value.id) : [])

const references = computed(() => {
  if (discover.value) return []
  const target = connector.value ?? resource.value
  if (!target) return []
  return platform.portalReferencesFor(member.value.id, target.id, !!connector.value).map(item => ({
    ...item,
    to: item.target === 'resource' ? assetDetailLocation({ kind: 'resource', id: item.id, type: item.type }, {})
      : item.target === 'assistant' ? { name: 'personal-assistant-configuration', params: { id: item.id }, query: { scope: 'own' } }
        : { name: 'employee-contact', params: { id: item.id } },
  }))
})

const resourceNotice = computed(() => {
  const item = resource.value
  if (!item || memberSkillDetail.value || (item.type === '知识' && item.status !== '停用' && !hasKnowledgeContent(item) && platform.canUseKnowledgeEngine())) return ''
  if (adminSkillDetail.value) return resourceUnavailableReason(item) || platform.organizationResourceIssues(item.id).join('；')
  return resourceUnavailableReason(item)
})

const facts = computed(() => {
  if (directoryEntry.value) return [{ label: '类型', value: directory.value ?? '资源扩展' }, { label: '来源', value: discover.value ? '目录模板' : '平台内置' }]
  if (!asset.value) return []
  const type = { label: '类型', value: pluginTypeLabel(asset.value.type) }
  if (discover.value) {
    if (asset.value.kind === 'extension') return [type, { label: '开通状态', value: launch.value ? '可用' : canApply.value ? '可申请' : '由管理员分配' }]
    const status = launch.value || access.hasAccess(asset.value, member.value.id) ? '已获得'
      : request.value ? assetRequestStatus[request.value.status] : canApply.value ? '可申请' : '暂未开放'
    return [type, { label: '申请状态', value: status }]
  }
  if (resource.value) {
    const item = resource.value
    const rights = platform.resourceAccess(item.id)
    const owner = item.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === rights.ownerId)?.name ?? '成员'
    const editable = adminSkillDetail.value ? canEdit.value : rights.canEdit
    return [
      type,
      ...(isContentResource(item.type) ? [] : [{ label: '状态', value: item.status }]),
      adminSkillDetail.value ? { label: '归属', value: owner }
        : { label: '来源', value: item.scope === 'organization' ? '组织分配' : rights.isOwner ? '个人创建' : `${owner}共享` },
      { label: '我的权限', value: [rights.hasUsePermission ? '使用' : '', editable ? '编辑' : ''].filter(Boolean).join('、') || '查阅目录' },
      ...(item.type === '知识' ? [{ label: '文档数', value: `${sections.value.find(section => section.title === '知识文档')?.entries?.length ?? 0} 份` }] : []),
    ]
  }
  if (connector.value) return [...connectorIdentityFacts(connector.value),
    { label: '本人使用状态', value: platform.connectorAccess(connector.value.id).canBind ? '可用' : platform.connectorAccess(connector.value.id).reason },
    { label: '授权来源', value: platform.connectorAccess(connector.value.id).sources.join('、') || '无' }]
  return [type, { label: '我的入口', value: access.extensionEntryEnabled(id.value) ? '已启用' : '已停用' },
    ...(importedExtension.value ? [] : [{ label: '入口', value: extensionDirectory.value }])]
})

const extensionDirectory = computed(() => capabilityExtensionDirectories.find(item => item.id === id.value)?.directoryName ?? '知识')
const extensionUseCases: Record<string, string[]> = {
  knowledge: ['在「知识」查找有权使用的知识库及文档。', '为助理绑定相关知识，并查看答复引用。'],
  ontology: ['在「本体」查看业务对象类型、字段与关联。', '沿对象关系查询相关记录，追溯业务结论。'],
  workflow: ['在「工作流」查看触发条件、步骤、审批分支与输出。', '用目录模板梳理材料和交付要求。'],
}

const sections = computed<AssetDetailSection[]>(() => {
  if (directoryEntry.value) return discover.value ? directoryEntry.value.overview : [...directoryEntry.value.overview, ...directoryEntry.value.sections]
  const item = asset.value
  if (!item) return []
  if (discover.value && !listing.value?.listed) return [{ title: '开放情况', description: '当前目录已停止开放申请。可在本页查看已有申请结果。' }]
  if (item.kind === 'resource') return discover.value ? publicResourceSections(item) : ownedResourceSections(item)
  if (item.kind === 'connector') return connectorDetailSections({
    category: access.connectors.find(entry => entry.id === item.id)?.type,
    connection: connections.value[0], memberId: member.value.id,
    tools: discover.value ? undefined : access.connectorTools(item.id),
  })
  if (importedExtension.value) return []
  const extensionAccess = !demo.value ? '由管理员分配使用权，业务内容继续按现有资源权限查阅。'
    : item.id === 'knowledge' ? '知识目录默认开放，内容按组织和个人授权显示。'
      : '从发现页开通后在当前访问期间可用。刷新后可再次开通。'
  return [
    { title: '提供的能力', steps: extensionUseCases[item.id] ?? [] },
    { title: discover.value ? '开通条件' : '入口与权限', entries: [{ title: '目录入口', text: extensionDirectory.value }, { title: '使用范围', text: extensionAccess }] },
  ]
})

const viewKey = computed(() => [route.name, resourceMember.value?.id, kind.value, id.value, discover.value, member.value.id].join(':'))
const applyOpen = ref(false)
watch(viewKey, () => {
  applyOpen.value = false
  credentialOpen.value = false
  editorOpen.value = false
})
watch([viewKey, () => route.query.edit], ([, edit]) => {
  if (adminSkillDetail.value || resource.value?.type === '技能' || edit !== '1') return
  if (canEdit.value) editorOpen.value = true
  void router.replace({ query: { ...route.query, edit: undefined } })
}, { immediate: true })

function apply() {
  const item = asset.value
  if (!item || !canApply.value) return
  if (demo.value) {
    if (access.activateDemo(item)) ElMessage.success('已加入「我可用的」，现在可以打开。')
    return
  }
  applyOpen.value = true
}
</script>

<template>
  <SkillDetailView v-if="resource?.type === '技能'" :key="viewKey" :skill="resource" :parent="parent"
    :admin="adminSkillDetail" :member="memberSkillDetail" :notice="resourceNotice" />
  <AssetDetailPage v-else :key="viewKey" :title="title" :parent="parent" :directory="directory" :description="description"
    :sections="sections" :facts="facts" :references="references" :can-edit="canEdit" :discover="discover" :directory-entry="!!directoryEntry"
    :unavailable="resource?.type === '知识' && resource.status === '停用' ? '知识库已停用' : asset || directoryEntry ? undefined : '当前资产不可查看'"
    :notice="connector ? platform.connectorAccess(id).reason : resourceNotice"
    :rejected-note="discover && request?.status === 'rejected' ? request.note : undefined">
    <template v-if="canApply || launch || canEdit || canBindCredential || canConfigureOrganizationConnector" #actions>
      <el-button v-if="canApply" type="primary" @click="apply">{{ request?.status === 'rejected' ? '重新申请' : '申请使用' }}</el-button>
      <RouterLink v-if="launch" :to="launch" class="el-button el-button--primary">打开目录</RouterLink>
      <el-button v-if="canBindCredential" type="primary" @click="credentialOpen = true">{{ platform.connectorAccess(id).hasCredential ? '更新本人凭据' : '绑定本人凭据' }}</el-button>
      <el-button v-if="canEdit && resource?.type === '知识'" type="primary" @click="editorOpen = true">配置知识库</el-button>
      <el-button v-else-if="canEdit" type="primary" @click="editorOpen = true">{{ `编辑${directory}` }}</el-button>
      <RouterLink v-if="connector && canConfigureOrganizationConnector" :to="{ name: 'admin-connectors', params: { id: connector.connectionId } }" class="el-button">前往后台配置</RouterLink>
    </template>

    <AssetRequestDialog v-model="applyOpen" :asset="asset" />
    <KnowledgeLibraryEditor v-if="resource?.type === '知识' && canEdit" v-model="editorOpen" :resource-id="resource.id" via="portal" />
    <ResourceEditorDialog v-else-if="resource && canEdit" v-model="editorOpen" :type="resource.type" :resource-id="resource.id" />
    <ConnectorCredentialDialog v-model="credentialOpen" :resource-id="id" />
  </AssetDetailPage>
</template>
