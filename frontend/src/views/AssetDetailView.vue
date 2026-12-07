<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { assetRequestStatus, assetUsageGuidance, capabilityExtensionCatalog, capabilityExtensionDirectories, connectorCatalog, type DiscoverableAsset } from '@/assetAccess'
import { knowledgeDirectoryAssets, ownedResourceSections, publicResourceSections, skillResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { assetDetailListLocation, assetDetailLocation, capabilityExtensionLocation, isAssetDiscovery, resourceTypeFromQuery, type AssetDetailKind } from '@/resourceNavigation'
import { activeCapabilityVersion } from '@/stores/organizationAdminData'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore, type Assistant } from '@/stores/platform'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { resourceUnavailableReason } from '@/resourceAvailability'
import AssetRequestDialog from '@/components/AssetRequestDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import DetailFacts from '@/components/asset-details/DetailFacts.vue'
import DetailReferences from '@/components/asset-details/DetailReferences.vue'
import KnowledgeDetail from '@/components/asset-details/KnowledgeDetail.vue'
import OperationalDetail from '@/components/asset-details/OperationalDetail.vue'
import SkillDetail from '@/components/asset-details/SkillDetail.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ConnectorCredentialDialog from '@/components/ConnectorCredentialDialog.vue'
import ResourceEditorDialog from '@/components/ResourceEditorDialog.vue'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const access = useAssetAccessStore()
const adminSkillDetail = computed(() => route.name === 'admin-skill-detail')
const kind = computed<AssetDetailKind>(() => adminSkillDetail.value ? 'resource' : route.params.kind as AssetDetailKind)
const id = computed(() => String(route.params.id))
const discover = computed(() => !adminSkillDetail.value && route.query.preview !== '0'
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
  if (!category || !access.hasAccess({ id: category, kind: 'extension' }, member.value.id)) return
  return knowledgeDirectoryAssets[category].find(item => item.id === id.value && !!item.discover === discover.value)
})
const resource = computed(() => {
  if (adminSkillDetail.value) return organization.canVisitAdmin('admin-skills')
    ? platform.resources.find(item => item.id === id.value && item.type === '技能') : undefined
  return kind.value === 'resource' && !discover.value ? platform.catalogResources.find(item => item.id === id.value) : undefined
})
const workbench = computed(() => kind.value === 'workbench' && !discover.value ? platform.workbenchNavigationItems.find(item => item.id === id.value) : undefined)
const connector = computed(() => kind.value === 'connector' && !discover.value && access.hasConnectorAccess(id.value)
  ? access.connectors.find(item => item.id === id.value) : undefined)
const extension = computed(() => kind.value === 'extension' && !discover.value && access.hasAccess({ id: id.value, kind: 'extension' }, member.value.id)
  ? capabilityExtensionCatalog.find(item => item.id === id.value) : undefined)
const listing = computed(() => discover.value ? access.discoveryEntries.find(({ asset }) => asset.id === id.value && asset.kind === kind.value) : undefined)
const asset = computed<DiscoverableAsset | undefined>(() => {
  if (resource.value) return { ...resource.value, kind: 'resource' }
  if (workbench.value) return { ...workbench.value, kind: 'workbench', type: '工作台' }
  if (connector.value) return { ...connector.value, kind: 'connector', type: '连接器' }
  return extension.value ?? listing.value?.asset
})
const title = computed(() => directoryEntry.value?.name ?? asset.value?.name ?? '资产详情')
const directory = computed(() => localKind.value === 'ontology' ? '本体' : localKind.value === 'workflow' ? '工作流' : kind.value === 'connector' && route.query.type === 'MCP' ? 'MCP' : asset.value?.type)
const directoryNames = { workbench: '工作台', connector: '连接器', extension: '能力扩展' } as const
const directoryLabel = computed(() => adminSkillDetail.value ? '技能' : directory.value
  ?? (kind.value === 'workbench' || kind.value === 'connector' || kind.value === 'extension'
    ? directoryNames[kind.value] : resourceTypeFromQuery(route.query)))
const backLocation = computed(() => adminSkillDetail.value
  ? { name: 'admin-skills', query: { ownership: route.query.ownership ?? (resource.value?.scope === 'organization' ? 'organization' : 'personal'),
    q: route.query.q, page: route.query.page } }
  : assetDetailListLocation(kind.value, { ...route.query, type: route.query.type === 'MCP' ? 'MCP' : asset.value?.type ?? route.query.type }))
const request = computed(() => asset.value && access.latestRequest(asset.value))
const demo = computed(() => !!asset.value && access.usesDemoActivation(asset.value))
const canApply = computed(() => !!listing.value?.listed && !!asset.value && (demo.value ? access.canActivateDemo(asset.value) : access.canRequest(asset.value)))
const canReadOriginal = computed(() => !!resource.value && platform.resourceAccess(resource.value.id).canEdit)
const canEdit = computed(() => canReadOriginal.value && (!adminSkillDetail.value || resource.value?.scope === 'organization'))
const organizationSkillEditor = computed(() => resource.value?.type === '技能' && resource.value.scope === 'organization' && canEdit.value
  ? { name: 'admin-skill-configuration', params: { id: resource.value.id },
    query: { ...route.query, edit: undefined, from: adminSkillDetail.value ? 'detail' : 'portal' } }
  : undefined)
const canCopy = computed(() => !adminSkillDetail.value && !!resource.value && platform.canCopySkill(resource.value.id))
const permissionsOpen = ref(false)
const credentialOpen = ref(false)
const editorOpen = ref(false)
const canBindCredential = computed(() => !!connector.value && connections.value[0]?.credentialMode === 'member')
const launch = computed(() => {
  if (workbench.value?.canOpen) return { name: 'workbench', params: { id: id.value } }
  if (kind.value === 'extension' && asset.value && access.hasAccess(asset.value, member.value.id)) return capabilityExtensionLocation(id.value)
})
const description = computed(() => directoryEntry.value?.description ?? asset.value?.description)

const connections = computed(() => connector.value ? access.connectorConnections(connector.value.id) : [])
const connectionModes = { member: '成员本人身份', organization: '组织共享身份', none: '无需凭据', environment: '环境配置' } as const
const connectionFacts = computed(() => connections.value.map(item => {
  const name = item.id.startsWith('connection-demo-') || item.id === 'connection-business' ? item.name.replace(/（演示）$/, '') : item.name
  let state: string = item.status
  if (item.status === '正常') {
    if (item.credentialMode === 'member' && !item.memberCredentialRefs?.[member.value.id]) state = '需配置本人凭据'
    if (item.credentialMode === 'organization' && !item.credentialRef) state = '待管理员配置'
  }
  return [name, state, connectionModes[item.credentialMode ?? 'environment']]
}))

function assistantReference(item: Assistant, kind: string) {
  return {
    id: item.id, name: item.name, kind, to: {
      name: 'personal-assistant-configuration', params: { id: item.id },
      query: { scope: platform.myAssistants.some(candidate => candidate.id === item.id) ? 'own' : 'shared' },
    },
  }
}

const references = computed(() => {
  if (discover.value) return []
  if (connector.value) {
    const connectionIds = new Set(connections.value.map(item => item.id))
    return platform.visibleResources.filter(item => item.connectionId && connectionIds.has(item.connectionId)).map(item => ({
      id: item.id, name: item.name, kind: `关联${item.type}`, to: assetDetailLocation({ kind: 'resource', id: item.id, type: item.type }, {}),
    })).concat(platform.myAssistants.filter(item => item.resourceIds.some(id => connectionIds.has(platform.canonicalBindingId(id))))
      .map(item => assistantReference(item, '引用此连接器的助理')))
  }
  if (workbench.value?.canOpen) {
    const assistant = platform.visibleAssistants.find(item => item.id === workbench.value?.pairedAssistantId)
    return assistant ? [assistantReference(assistant, '配套助理')] : []
  }
  const itemId = resource.value?.id
  if (!itemId) return []
  return [
    ...platform.myAssistants.flatMap(item => {
      if (item.resourceIds.includes(itemId)) return [assistantReference(item, '引用此资产的助理')]
      if (item.disabledSkillIds?.includes(itemId)) return [assistantReference(item, '已关闭此技能的助理')]
      return []
    }),
    ...platform.visibleEmployees.filter(item => item.resourceIds.includes(itemId)).map(item => ({
      id: item.id, name: item.name, kind: '引用此资产的 AI 员工', to: { name: 'employee-contact', params: { id: item.id } },
    })),
  ]
})

const facts = computed(() => {
  if (directoryEntry.value) return [{ label: '类型', value: directory.value ?? '能力扩展' }, { label: '来源', value: discover.value ? '目录模板' : '平台内置' }]
  if (!asset.value) return []
  const type = { label: '类型', value: asset.value.type }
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
    const personalSource = item.skillImportedFromZip ? 'ZIP 导入' : '个人创建'
    const version = item.scope === 'organization' && !['技能', '模型', '工具'].includes(item.type) ? activeCapabilityVersion(item) : undefined
    return [
      type,
      { label: '状态', value: item.status },
      ...(item.type === '技能' ? [{ label: '归属人', value: owner }, { label: '技能标识', value: item.skillSlug ?? item.id },
        { label: '授权来源', value: rights.sources.join('、') || '无' }] : []),
      { label: '来源', value: item.scope === 'organization' ? '组织分配' : canEdit.value ? personalSource : `${owner}共享` },
      { label: '我的权限', value: [rights.hasUsePermission ? '使用' : '', rights.canEdit ? '编辑' : '', rights.canCopy ? '复制' : ''].filter(Boolean).join('、') || '查阅目录' },
      ...(version ? [{ label: '生效版本', value: version }] : []),
      ...(item.connectionId && item.type === 'MCP' ? [{ label: '接入方式', value: item.scope === 'organization' ? '组织连接' : '已配置连接' }] : []),
      ...(item.type === '知识' ? [{ label: '文档数', value: `${sections.value.find(section => section.title === '知识文档')?.entries?.length ?? 0} 份` }] : []),
    ]
  }
  if (workbench.value) {
    return [type, { label: '状态', value: workbench.value.canOpen ? '可用' : '审核中' }]
  }
  if (connector.value) return [type, { label: '接入类型', value: connector.value.type }, { label: '实例标识', value: connector.value.id },
    { label: '本人使用状态', value: platform.connectorAccess(connector.value.id).canBind ? '可用' : platform.connectorAccess(connector.value.id).reason },
    { label: '授权来源', value: platform.connectorAccess(connector.value.id).sources.join('、') || '无' }]
  return [type, { label: '状态', value: '可用' }, { label: '入口', value: extensionDirectory.value }]
})

const extensionDirectory = computed(() => capabilityExtensionDirectories.find(item => item.id === id.value)?.directoryName ?? '知识')
const workbenchUseCases: Record<string, string[]> = {
  'workbench-coding': ['在获授权的项目目录中查看文件、比较改动并协作修改。', '按项目保存草稿和对话，检查后再应用改动。'],
  'workbench-eid': ['查看设计资料与业务对象，结合当前内容核对设计要求。', '通过工作台内的助理提问和整理设计结论。'],
  'workbench-ao': ['导入或建立 AO 文件，策划工序顺序并编写工艺指令。', '检查工序内容和知识依据，保留复核记录。'],
  'workbench-project': ['按项目集中查看待办、任务和里程碑。', '收集项目想法并推进复核。'],
  'workbench-tender': ['根据行业、地区及时间搜索招标机会。', '复核筛选规则并形成机会报告。'],
  'workbench-design': ['按图纸类型和版本定位设计内容。', '核对图纸出入、评审标注及关联材料。'],
  'workbench-cost': ['核对工程量、单价和项目计价明细。', '记录调整依据并汇总造价结果。'],
  'workbench-design-studio': ['按任务维护界面方案和可复用组件。', '通过预览核对布局效果并导出。'],
  'workbench-trade': ['维护装箱货物和运输条件。', '检查余货并整理装箱单。'],
}
const workbenchStart: Record<string, string> = {
  'workbench-coding': '从标题栏选择仓库目录，在资源管理器选中文件后开始查看。需要修改时先预览差异，再按工作目录的权限保存。',
  'workbench-eid': '进入设计界面后按甲板和舱室定位模型，选择电气对象核对相关属性。',
  'workbench-ao': '先在「AO 文件」打开现有工艺文件，或新建工艺文件，再进入序列策划和工序编写。',
  'workbench-project': '先在工具栏切换项目，再按今日待办、任务、想法或复盘进入相应列表。',
}
const connectorOperations: Record<string, string[]> = {
  'demo-connector-erp-material': ['按物料编码读取规格、单位及启停状态'],
  'demo-connector-quality-results': ['按批次读取检验结论、异常项目和复核进度'],
  'demo-connector-project-notifications': ['订阅获授权的项目里程碑与交付提醒'],
  'demo-connector-supplier-directory': ['查询已授权供应商的档案和资质有效期'],
  'demo-connector-material-lookup': ['按物料编码查询规格、计量单位及替代料'],
  'demo-connector-department-bulletins': ['查看本部门已发布的公告'],
  'demo-connector-contract-archive': ['查询合同编号对应的版本、归档状态和日期'],
  'demo-connector-production-progress': ['按批次查询工序排期和完成进度'],
  'demo-connector-ticket-alerts': ['接收服务工单派发、待复核和结案提醒'],
}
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
  if (resource.value?.type === '技能') return skillResourceSections(resource.value, canReadOriginal.value)
  if (item.kind === 'resource') return discover.value ? publicResourceSections(item) : ownedResourceSections(item)
  if (item.kind === 'workbench') return [
    { title: '可办理事项', steps: workbenchUseCases[item.id] ?? [item.description, '围绕当前业务对象查看材料和处理进展，必要时在工作台内与助理协作。'] },
    ...(workbench.value?.canOpen && workbench.value.records.length ? [{ title: '业务记录', columns: ['名称', '类别', '状态'], rows: workbench.value.records.slice(0, 5).map(record => [record.title, record.category, record.status]) }] : []),
    ...(workbench.value?.canOpen ? [{ title: '开始办理', description: workbenchStart[item.id] ?? assetUsageGuidance.工作台 }] : [
      { title: '获取与使用', description: demo.value ? '申请后可在当前访问期间直接打开。' : '申请通过后，可从「我可用的」或工作区侧栏打开。' },
    ]),
  ]
  if (item.kind === 'connector') {
    const category = access.connectors.find(entry => entry.id === item.id)?.type
    const legacyId = connectorCatalog.find(entry => entry.connectionId === item.id)?.id
    const operations = connectorOperations[legacyId ?? item.id] ?? ['可用操作以组织登记和接口文档为准，连接授权不替代原业务系统权限。']
    return [
      { title: '支持范围', entries: [{ title: '接入类型', text: category ?? '按组织接入配置确定' }, { title: '常用操作', text: operations.join('、') }] },
      ...(!discover.value ? [{ title: '相关连接', ...(connectionFacts.value.length ? { columns: ['连接名称', '状态', '调用身份'], rows: connectionFacts.value } : { description: '当前没有可查看的连接。' }) }] : []),
      ...(!discover.value && connections.value[0] ? [{ title: '接入地址', description: connections.value[0].endpoint }] : []),
      { title: '开通与使用', steps: ['由管理员配置连接、完成检测并开放具体实例的使用权。', '需要成员身份时，通过「绑定本人凭据」补齐本人身份。', '在助理配置中绑定已就绪的实例；具体业务操作仍受原系统权限约束。'] },
    ]
  }
  const extensionAccess = !demo.value ? '由管理员分配使用权，业务内容继续按现有资源权限查阅。'
    : item.id === 'knowledge' ? '知识目录默认开放，内容按组织和个人授权显示。'
      : '从发现页开通后在当前访问期间可用。刷新后可再次开通。'
  return [
    { title: '提供的能力', steps: extensionUseCases[item.id] ?? [] },
    { title: discover.value ? '开通条件' : '入口与权限', entries: [{ title: '目录入口', text: extensionDirectory.value }, { title: '使用范围', text: extensionAccess }] },
  ]
})

const viewKey = computed(() => `${adminSkillDetail.value}:${kind.value}:${id.value}:${discover.value}:${member.value.id}`)
const applyOpen = ref(false)
watch(viewKey, () => {
  applyOpen.value = false
  permissionsOpen.value = false
  credentialOpen.value = false
  editorOpen.value = false
})
watch([viewKey, () => route.query.edit], ([, edit]) => {
  if (adminSkillDetail.value || edit !== '1') return
  if (organizationSkillEditor.value) {
    void router.replace(organizationSkillEditor.value)
    return
  }
  if (canEdit.value) editorOpen.value = true
  void router.replace({ query: { ...route.query, edit: undefined } })
}, { immediate: true })

function apply() {
  const item = asset.value
  if (!item || !canApply.value) return
  if (demo.value) {
    if (access.activateDemo(item)) {
      ElMessage.success('已加入「我可用的」，现在可以打开。')
      if (item.kind === 'workbench') void router.replace({ query: { ...route.query, preview: '0' } })
    }
    return
  }
  applyOpen.value = true
}
function copySkill() {
  const copy = platform.copySkill(id.value)
  if (!copy) return void ElMessage.error('复制权已失效或技能不可用，请刷新权限后重试。')
  ElMessage.success('已创建独立副本，可继续编辑')
  void router.push({ name: 'asset-detail', params: { kind: 'resource', id: copy.id }, query: { type: '技能', tab: 'mine', edit: '1' } })
}

</script>

<template>
  <section class="page-surface page-with-control-inset asset-detail-page" :aria-label="title">
    <PageHeader :title="title" :parent="{ label: directoryLabel, to: backLocation }">
      <template v-if="canApply || launch || canEdit || canCopy || canBindCredential || (connector?.connectionId && organization.canManagePlatform)" #actions>
        <el-button v-if="canApply" type="primary" @click="apply">{{ request?.status === 'rejected' ? '重新申请' : '申请使用' }}</el-button>
        <RouterLink v-if="launch" :to="launch" class="el-button el-button--primary">{{ kind === 'workbench' ? '打开工作台' : '打开目录' }}</RouterLink>
        <el-button v-if="canCopy" type="primary" @click="copySkill">复制为我的技能</el-button>
        <el-button v-if="canBindCredential" type="primary" @click="credentialOpen = true">{{ platform.connectorAccess(id).hasCredential ? '更新本人凭据' : '绑定本人凭据' }}</el-button>
        <el-button v-if="!adminSkillDetail && resource?.type === '技能' && platform.canDistributeEditors(resource.id, 'portal')" @click="permissionsOpen = true">权限分配</el-button>
        <RouterLink v-if="organizationSkillEditor" :to="organizationSkillEditor" class="el-button el-button--primary">维护配置</RouterLink>
        <el-button v-else-if="canEdit" type="primary" @click="editorOpen = true">{{ resource?.type === '技能' && !platform.resourceAccess(resource.id).isOwner ? '维护配置' : `编辑${directory}` }}</el-button>
        <RouterLink v-if="connector?.connectionId && organization.canManagePlatform" :to="{ name: 'admin-connectors', params: { id: connector.connectionId } }" class="el-button">前往后台配置</RouterLink>
      </template>
    </PageHeader>

    <div v-if="asset || directoryEntry" class="page-body asset-detail-content">
      <p v-if="resource && resourceUnavailableReason(resource)" class="asset-detail-message">{{ resourceUnavailableReason(resource) }}</p>
      <p v-if="connector && platform.connectorAccess(id).reason" class="asset-detail-message">{{ platform.connectorAccess(id).reason }}</p>
      <p v-if="discover && request?.status === 'rejected' && request.note" class="asset-detail-message"><strong>未通过原因</strong> {{ request.note }}</p>
      <div class="asset-detail-layout">
        <div class="asset-detail-main">
          <KnowledgeDetail v-if="directory === '知识'" :key="viewKey" :description="description" :sections="sections" :discover="discover" />
          <SkillDetail v-else-if="directory === '技能'" :key="viewKey" :title="title" :description="description" :sections="sections" :discover="discover" />
          <OperationalDetail v-else :key="viewKey" :category="directory" :description="description" :sections="sections" :discover="discover" />
        </div>
        <aside class="asset-detail-rail" aria-label="资产信息与配置引用">
          <DetailFacts title="资产信息" :facts="facts" />
          <DetailReferences :references="references" :discover="discover && !directoryEntry" />
        </aside>
      </div>
    </div>
    <el-empty v-else description="当前资产不可查看" :image-size="80" />

    <AssetRequestDialog v-model="applyOpen" :asset="asset" />
    <ResourceEditorDialog v-if="resource && canEdit && !organizationSkillEditor" v-model="editorOpen" :type="resource.type" :resource-id="resource.id" />
    <ResourcePermissionDialog v-model:open="permissionsOpen" :resource-id="id" via="portal" />
    <ConnectorCredentialDialog v-model="credentialOpen" :resource-id="id" />
  </section>
</template>

<style scoped>
.asset-detail-page { container-name: asset-detail; background: var(--surface); }
.asset-detail-content { display: grid; gap: 14px; padding-bottom: 24px; }
.asset-detail-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(220px, 23cqi, 272px); align-items: start; gap: clamp(14px, 1.8cqi, 24px); }
.asset-detail-main { min-width: 0; container: asset-detail-main / inline-size; }
.asset-detail-rail { display: grid; min-width: 0; gap: 12px; }
.asset-detail-message { margin: 0; padding: 10px 12px; border-radius: var(--radius-surface); background: #fff7e8; color: #815218; overflow-wrap: anywhere; }
@container asset-detail (max-width: 830px) {
  .asset-detail-layout { grid-template-columns: minmax(0, 1fr); }
}
</style>
