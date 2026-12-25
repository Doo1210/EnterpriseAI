import { demoStorage as storage } from '@/demoStorage'
import { upgradeSampleAuthorization } from './upgradeSampleAuthorization'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { capabilityExtensionCatalog, defaultWorkbenchIds, demoWorkbenchIds } from '@/assetAccess'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { usePlatformStore } from '@/stores/platform'
import { capabilityResponsibilities, useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { activeConfiguration, migratePluginPackageContents, pluginManifest, pluginPackageFeatureTypes, type OrganizationDepartment } from '@/stores/organizationAdminData'
import { addPluginPackageSamples, pluginDeliverySamples } from '@/stores/pluginPackageSamples'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { addPluginUpgradeSamples } from '@/stores/pluginUpgradeSample'
import { upgradeSampleOrganizationDepartments } from '@/stores/organizationDepartmentSample'
import { useAdminRuntimeStore } from '@/stores/adminRuntime'
import { useAdminOverviewStore } from '@/stores/adminOverview'
import { hasMeasuredUsage, isWorkbenchAccess, meteringState, useAdminUsageStore, type AdminUsageRecord } from '@/stores/adminUsage'
import { adminRunMenus, runKinds } from '@/adminRunRoutes'
import { adminCapabilityLink, adminConnectionLocation, resourceLifecycle } from '@/adminCatalogs'
import { assistantCatalogSampleIds } from '@/stores/assistantCatalogSample'
import { capabilityNodes, dependencyIssues, pluginIssues } from '@/adminDependencies'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { assetDiscoverySampleVersion, makeAssetDiscoverySamples } from '@/stores/assetDiscoverySample'
import { addResourceCatalogSamples } from '@/stores/resourceCatalogSample'
import { makeSampleState } from '@/stores/sample'
import { toolCatalogSamplePrefix } from '@/stores/toolCatalogSample'
import { AO_WORKBENCH_ID, COST_WORKBENCH_ID, linBusinessWorkbenchIds } from '@/stores/workbenchScenarios'
import { TENDER_WORKBENCH_ID } from '@/stores/tenderSample'

setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const runtime = useAdminRuntimeStore()
const overview = useAdminOverviewStore()
const modelConnection = 'connection-model-deepseek'
const get = (id: string) => admin.capabilities.find(item => item.id === id)!

assert(admin.canVisitAdmin('admin-member-resources'))
assert(platform.organizationDepartments.every(department => platform.users
  .filter(user => user.departmentId === department.id && user.status !== 'disabled').length >= 2))

const debugAssistantId = 'test-organization-assistant-debug'
const sampleDebugAssistant = platform.assistants.find(item => item.id === 'assistant-org-documents')!
platform.assistants.push({ ...sampleDebugAssistant, id: debugAssistantId, allowedUserIds: [], grants: [], editorIds: [] })
const portalConversationsBeforeDebug = platform.conversations.length
const filesBeforeDebug = platform.files.length
assert(!platform.visibleAssistants.some(item => item.id === debugAssistantId))
assert.equal(platform.startOrganizationAssistantDebug(platform.preferredAssistantId), undefined)
const firstDebugDirectory = platform.startOrganizationAssistantDebug(debugAssistantId)!
const firstDebugWorkspace = platform.readOrganizationAssistantDebug(firstDebugDirectory)?.directory
assert.equal(firstDebugWorkspace?.path, firstDebugDirectory)
assert.deepEqual(firstDebugWorkspace?.files, [])
const debugAttachment = { name: '仅本次调试.md', content: '临时会议记录' }
assert(platform.sendOrganizationAssistantDebug(firstDebugDirectory, '请整理一份会议纪要', undefined, { attachments: [debugAttachment] }))
const debugFile = firstDebugWorkspace!.files[0]!
assert.equal(debugFile.name, debugAttachment.name)
assert.equal(debugFile.folderId, firstDebugDirectory)
assert.equal(firstDebugWorkspace?.canWrite, false)
assert.equal(platform.readOrganizationAssistantDebug(firstDebugDirectory)?.messages.length, 2)
const defaultDebugModel = platform.readOrganizationAssistantDebug(firstDebugDirectory)?.defaultSelection.model
const otherDebugModel = platform.availableComposerModels.find(model => model.id !== defaultDebugModel?.id)!
assert(defaultDebugModel && otherDebugModel)
assert(platform.sendOrganizationAssistantDebug(firstDebugDirectory, '请用另一个模型继续验证', otherDebugModel.id, { references: [debugFile.id] }))
const debugMessages = platform.readOrganizationAssistantDebug(firstDebugDirectory)?.messages
assert.equal(debugMessages?.[1]?.model?.id, defaultDebugModel.id)
assert(debugMessages?.at(-1)?.text.includes(debugAttachment.name))
assert.equal(debugMessages?.at(-1)?.model?.id, otherDebugModel.id)
assert.equal(platform.readOrganizationAssistantDebug(firstDebugDirectory)?.defaultSelection.model?.id, defaultDebugModel.id)
assert(!platform.sendOrganizationAssistantDebug(firstDebugDirectory, '拦截无效选模', 'missing-model'))
assert.equal(debugMessages?.length, 4)
platform.endOrganizationAssistantDebug(firstDebugDirectory)
assert.equal(platform.readOrganizationAssistantDebug(firstDebugDirectory), undefined)
assert(!platform.sendOrganizationAssistantDebug(firstDebugDirectory, '继续旧会话'))
const secondDebugDirectory = platform.startOrganizationAssistantDebug(debugAssistantId)!
assert.notEqual(firstDebugDirectory, secondDebugDirectory)
const secondDebugWorkspace = platform.readOrganizationAssistantDebug(secondDebugDirectory)?.directory
assert.equal(secondDebugWorkspace?.path, secondDebugDirectory)
assert.notEqual(firstDebugWorkspace?.files, secondDebugWorkspace?.files)
assert.deepEqual(secondDebugWorkspace?.files, [])
assert(!platform.sendOrganizationAssistantDebug(secondDebugDirectory, '引用旧附件', undefined, { references: [debugFile.id] }))
assert(!platform.sendOrganizationAssistantDebug(secondDebugDirectory, '引用个人文件', undefined, { references: [platform.myFiles[0]!.id] }))
assert.deepEqual(platform.readOrganizationAssistantDebug(secondDebugDirectory)?.messages, [])
assert.equal(platform.conversations.length, portalConversationsBeforeDebug)
assert.equal(platform.files.length, filesBeforeDebug)
platform.setCurrentUser('zhou')
assert.equal(platform.readOrganizationAssistantDebug(secondDebugDirectory), undefined)
assert.equal(platform.startOrganizationAssistantDebug(debugAssistantId), undefined)
platform.setCurrentUser('lin')
assert.equal(platform.readOrganizationAssistantDebug(secondDebugDirectory), undefined)
platform.assistants.splice(platform.assistants.findIndex(item => item.id === debugAssistantId), 1)

const financeOwner = 'sample-user-finance-1'
const financeRecipient = 'sample-user-finance-2'
const financeAssistant = platform.assistants.find(item => item.id === 'sample-catalog-assistant-finance-reconciliation')!
const financeSkill = platform.resources.find(item => item.id === 'sample-catalog-skill-finance-reconciliation')!
const financePersonalModel = platform.resources.find(item => item.id === 'sample-catalog-personal-model-finance-reconciliation')!
const financePublicModel = platform.resources.find(item => item.id === 'sample-catalog-model-finance-analysis')!
assert(platform.capabilityMemberIds(financeAssistant.id, financeAssistant.allowedUserIds).includes(financeRecipient))
assert.equal(admin.assistantForResourceMember(financeAssistant.id, financeOwner)?.id, financeAssistant.id)
assert.equal(admin.assistantForResourceMember(financeAssistant.id, financeRecipient)?.id, financeAssistant.id)
assert.equal(admin.assistantForResourceMember(financeAssistant.id, 'zhou'), undefined)
assert(platform.resourceAccess(financeSkill.id, financeRecipient).hasUsePermission)
assert(platform.resourceAccess(financePublicModel.id, financeRecipient).hasUsePermission)
assert(!platform.resourceAccess(financePersonalModel.id, financeRecipient).hasUsePermission)
assert(!platform.resourceAccess(financePublicModel.id, 'zhou').hasUsePermission)

const demoAssistants = platform.assistants.filter(item => item.id.startsWith('sample-catalog-assistant-'))
const demoSkills = platform.resources.filter(item => item.id.startsWith('sample-catalog-skill-') && item.status === '可用')
const demoPersonalModels = platform.resources.filter(item => item.id.startsWith('sample-catalog-personal-model-'))
const officeModel = platform.resources.find(item => item.id === 'sample-catalog-model-office-collaboration')!
const demoCoverage = [
  ['owned assistants', new Set(demoAssistants.map(item => item.userId))],
  ['owned skills', new Set(demoSkills.map(item => item.ownerId))],
  ['personal models', new Set(demoPersonalModels.map(item => item.ownerId))],
  ['received assistants', new Set(demoAssistants.flatMap(item => platform.capabilityMemberIds(item.id, item.allowedUserIds).filter(id => id !== item.userId)))],
  ['received skills', new Set(demoSkills.flatMap(item => platform.capabilityMemberIds(item.id, item.allowedUserIds).filter(id => id !== item.ownerId)))],
  ['granted public models', new Set(platform.capabilityMemberIds(officeModel.id, officeModel.allowedUserIds))],
] as const
for (const [label, ids] of demoCoverage) {
  assert.deepEqual(platform.users.filter(user => !ids.has(user.id)).map(user => user.name), [], `Demo users missing ${label}`)
}

const catalogBeforeCoverage = makeSampleState()
catalogBeforeCoverage.resourceCatalogSampleVersion = 1
catalogBeforeCoverage.assistants = catalogBeforeCoverage.assistants.filter(item => !item.id.startsWith('sample-catalog-assistant-workspace-'))
catalogBeforeCoverage.resources = catalogBeforeCoverage.resources.filter(item =>
  !item.id.startsWith('sample-catalog-personal-model-workspace-') && !item.id.startsWith('sample-catalog-skill-workspace-')
  && item.id !== officeModel.id && item.id !== 'sample-catalog-skill-archived-inspection')
const savedFinanceSkill = catalogBeforeCoverage.resources.find(item => item.id === financeSkill.id)!
savedFinanceSkill.name = '保留的对账配置'
savedFinanceSkill.allowedUserIds = []
catalogBeforeCoverage.users.push({
  id: 'custom-user-example', name: '自建用户', role: 'member', title: '', initials: '自',
  department: '财务部', departmentId: 'department-finance',
})
assert(addResourceCatalogSamples(catalogBeforeCoverage))
assert.equal(catalogBeforeCoverage.resources.find(item => item.id === financeSkill.id)?.name, '保留的对账配置')
assert.deepEqual(savedFinanceSkill.allowedUserIds, [])
assert(!catalogBeforeCoverage.resources.some(item => item.id === 'sample-catalog-skill-archived-inspection'))
const upgradedOfficeModel = catalogBeforeCoverage.resources.find(item => item.id === officeModel.id)!
assert(upgradedOfficeModel.allowedUserIds.includes(financeOwner))
assert(!upgradedOfficeModel.allowedUserIds.includes('custom-user-example'))
assert(catalogBeforeCoverage.assistants.some(item => item.id === 'sample-catalog-assistant-workspace-sample-user-finance-3'))
assert(!addResourceCatalogSamples(catalogBeforeCoverage))

const demoToolPrefix = 'sample-catalog-tool-'
const demoToolMembers = platform.resources.filter(item => item.type === '工具' && item.id.startsWith(demoToolPrefix))
  .map(item => ({ id: item.id, members: new Set(platform.capabilityMemberIds(item.id, item.allowedUserIds)) }))
assert.equal(demoToolMembers.length, 9)
const demoToolAccess = (userId: string) => demoToolMembers.filter(item => item.members.has(userId)).map(item => item.id)
for (const user of platform.users) {
  const grantedTools = demoToolAccess(user.id)
  assert.equal(grantedTools.length, 3, `${user.name} should see a shared, department-specific and individual tool`)
  assert(grantedTools.length < demoToolMembers.length, `${user.name} should also see tools without access`)
}
assert(demoToolAccess(financeOwner).includes(`${demoToolPrefix}budget-ledger-check`))
assert(!demoToolAccess('zhou').includes(`${demoToolPrefix}budget-ledger-check`))
assert.notDeepEqual(demoToolAccess(financeOwner), demoToolAccess(financeRecipient), 'Colleagues should have different tool grants')

const catalogBeforeTools = makeSampleState()
catalogBeforeTools.resourceCatalogSampleVersion = 2
catalogBeforeTools.resources = catalogBeforeTools.resources.filter(item => !item.id.startsWith(demoToolPrefix) && item.id !== officeModel.id)
const revokedReadTool = catalogBeforeTools.resources.find(item => item.id === 'tool-file-read')!
revokedReadTool.defaultAccess = false
revokedReadTool.grants = []
catalogBeforeTools.users.push(catalogBeforeCoverage.users.find(user => user.id === 'custom-user-example')!)
catalogBeforeTools.users.find(user => user.id === financeRecipient)!.status = 'disabled'
assert(addResourceCatalogSamples(catalogBeforeTools))
assert(!catalogBeforeTools.resources.some(item => item.id === officeModel.id), 'The tool upgrade must not recreate a deleted model')
assert.equal(revokedReadTool.defaultAccess, false)
assert.deepEqual(revokedReadTool.grants, [])
const upgradedTools = catalogBeforeTools.resources.filter(item => item.id.startsWith(demoToolPrefix))
assert.equal(upgradedTools.length, demoToolMembers.length)
assert(upgradedTools.every(item => !item.defaultAccess
  && item.grants?.every(grant => grant.subject === 'member' && !['custom-user-example', financeRecipient].includes(grant.id))))
assert(!addResourceCatalogSamples(catalogBeforeTools))

assert.equal(admin.adminHome, '/admin/members')
assert(admin.canVisitAdmin('admin-extensions'))
assert(!admin.canVisitAdmin('admin-overview') && !admin.canVisitAdmin('admin-connections'))
assert.deepEqual(adminConnectionLocation({ id: modelConnection, type: '模型' }), { name: 'admin-models', params: { id: '' }, query: { modelConnection } })
assert.deepEqual(adminConnectionLocation({ id: 'connection-business', type: '业务系统' }), { name: 'admin-connectors', params: { id: 'connection-business' } })
assert.equal(adminCapabilityLink(get('assistant-org-et-design')).name, 'admin-assistants')
assert.equal(adminCapabilityLink(get(AO_WORKBENCH_ID)).name, 'admin-workbenches')
const sampleAssistants = admin.capabilities.filter(item => assistantCatalogSampleIds.has(item.id))
assert.equal(sampleAssistants.length, 8)
assert(sampleAssistants.every(item => item.type === '组织助理'))
assert(sampleAssistants.some(item => item.enabled && item.ready && item.memberIds.length))
assert(sampleAssistants.some(item => item.enabled && !item.ready && item.issues.some(issue => issue.includes('待检测'))))
assert(sampleAssistants.every(item => item.enabled))
assert(admin.setCapabilityEnabled('assistant-org-documents', false))
assert(!get('assistant-org-documents').enabled)
assert.equal(resourceLifecycle(get('assistant-org-documents')), '已停用')
assert(useResourceManagementStore().toggle('assistant-org-documents', true))
assert(get('assistant-org-documents').enabled)
assert.equal(get('sample-assistant-project-delivery').pairedId, 'demo-workbench-delivery-checklist')
assert.equal(get('demo-workbench-ticket-review').pairedId, 'sample-assistant-service-review')
const catalogRuns = runtime.records.filter(item => item.id.startsWith('run-catalog-'))
assert.equal(catalogRuns.length, 94)
assert(catalogRuns.every(item => get(item.targetId).memberIds.includes(item.userId)))
const configs = platform.assistants.filter(item => assistantCatalogSampleIds.has(item.id)).map(item => activeConfiguration(item))
assert.equal(new Set(configs.map(item => item.instructions)).size, 8)
assert(configs.every(item => item.instructions.includes('工作步骤') && item.resourceIds.every(id => get(id))))
const deliveryConfig = configs.find(item => item.id === 'sample-assistant-project-delivery')!
assert.deepEqual(new Set(deliveryConfig.resourceIds.map(id => get(id).type)), new Set(['模型', '技能', '工具', '知识']))
const bilingualConfig = configs.find(item => item.id === 'sample-assistant-bilingual-reply')!
assert.deepEqual(bilingualConfig.resourceIds.map(id => get(id).type), ['模型', '技能'])
assert(catalogRuns.every(item => configs.find(config => config.id === item.targetId)?.resourceIds.includes(item.modelId ?? '')))

assert(admin.testConnection(modelConnection, true))
assert(!get('assistant-org-documents').ready, 'A failed model connection must invalidate its assistant dependents')
assert(platform.visibleResources.find(item => item.id === 'model-deepseek')?.status === '未连接')
const issues = overview.snapshot('7d', '').details.issues
assert(issues.some(item => item.id === modelConnection && item.related?.some(capability => capability.id === 'assistant-org-documents')))
assert(!issues.some(item => item.id === 'assistant-org-documents'), 'Affected assistants must not be counted again as independent incidents')
assert(admin.testConnection(modelConnection))
assert(get('assistant-org-documents').ready, 'Restoring the same connection must clear transitive dependency issues')

assert(!admin.plugins.some(item => item.id === 'plugin-assistants'))
const documentPlugin = admin.plugins.find(item => item.id === 'plugin-documents')!
const documentVersion = { ...documentPlugin, version: '1.2.0' }
assert(!admin.savePlugin({ ...documentVersion, capabilityIds: ['assistant-org-documents'] }, documentPlugin.id))
assert(!admin.savePlugin({ ...documentVersion, capabilityIds: ['skill-summary'] }, documentPlugin.id))
assert(admin.savePlugin({ ...documentVersion, capabilityIds: ['tool-sheet'] }, documentPlugin.id))
assert.deepEqual(documentPlugin.versionManifests?.['1.2.0']?.capabilityIds, ['tool-sheet'])

const legacyPluginState = makeSampleState()
const legacyDocumentPlugin = legacyPluginState.organizationPlugins.find(item => item.id === 'plugin-documents')!
const legacyPluginAssistant = legacyPluginState.assistants.find(item => item.id === 'assistant-org-documents')!
const savedAssistantContents = JSON.stringify(legacyPluginAssistant)
const legacyAssistantPluginId = 'plugin-assistants'
legacyPluginState.organizationPlugins.push({
  ...legacyDocumentPlugin, id: legacyAssistantPluginId, name: '助理运行组件', capabilityIds: [legacyPluginAssistant.id],
})
legacyDocumentPlugin.capabilityIds.push('skill-summary')
legacyDocumentPlugin.dependencyIds.push(legacyAssistantPluginId)
legacyDocumentPlugin.versionManifests = {
  '1.1.0': { dependencyIds: [legacyAssistantPluginId], capabilityIds: [legacyPluginAssistant.id, 'tool-sheet'] },
}
assert(migratePluginPackageContents(legacyPluginState))
assert(!legacyPluginState.organizationPlugins.some(item => item.id === legacyAssistantPluginId))
assert.deepEqual(legacyDocumentPlugin.capabilityIds, ['tool-sheet'])
assert.deepEqual(legacyDocumentPlugin.dependencyIds, [])
assert.deepEqual(legacyDocumentPlugin.versionManifests['1.1.0'], { dependencyIds: [], capabilityIds: ['tool-sheet'] })
assert.equal(JSON.stringify(legacyPluginState.assistants.find(item => item.id === legacyPluginAssistant.id)), savedAssistantContents)
assert(!migratePluginPackageContents(legacyPluginState))

// An organization MCP imported with Agent resources has no corresponding plugin installation.
const assetMcpIds = new Set(platform.businessAssetImports.flatMap(receipt =>
  (receipt.mcps ?? []).filter(entry => !entry.reused).map(entry => entry.id)))
const exampleFeatureTypes = new Map<string, string>([
  ...platform.workbenches.map(item => [item.id, '工作台'] as const),
  ...platform.organizationConnections.filter(item => item.type !== '模型' && !assetMcpIds.has(item.id)).map(item => [item.id, '连接器'] as const),
  ...platform.installedExtensions.map(item => [item.id, '能力扩展'] as const),
  ...platform.sessionExtensions.map(item => [item.id, '会话扩展'] as const),
  ...platform.resources.filter(item => item.type === '工具' && item.scope === 'organization').map(item => [item.id, '工具'] as const),
])
const registeredPlugins = admin.plugins.filter(item => !item.pendingInstallation)
const pendingPlugins = admin.plugins.filter(item => item.pendingInstallation)
assert.equal(registeredPlugins.length, exampleFeatureTypes.size)
assert(admin.plugins.every(item => item.deliveryType === 'Bundle' && item.plugins?.some(entry => entry.requires.length > 0)))
assert(registeredPlugins.every(item => item.capabilityIds.length === 1 && exampleFeatureTypes.has(item.capabilityIds[0]!)))
assert(pendingPlugins.length >= 3 && pendingPlugins.every(item =>
  !item.capabilityIds.length && item.packageManifests?.[item.version]?.features.length === 1))
assert.deepEqual(new Set(registeredPlugins.map(item => exampleFeatureTypes.get(item.capabilityIds[0]!))), new Set(pluginPackageFeatureTypes))
assert.equal(pluginDeliverySamples.length, 5)
for (const project of pluginDeliverySamples) {
  assert(project.members.length >= 3)
  assert.equal(new Set(project.members.map(member => member.id)).size, project.members.length)
  assert(project.members.every(member => admin.plugins.find(item => item.id === member.id)?.versions.includes(member.deliveredVersion)))
}
assert.equal(pluginDeliverySamples.filter(project => project.members.some(member => member.id === 'plugin-sample-erp-material')).length, 2)
const management = useResourceManagementStore()
assert(assetMcpIds.size > 0)
for (const id of assetMcpIds) {
  assert(platform.organizationConnections.some(item => item.id === id && item.type === 'MCP' && item.deployment?.kind === 'asset'))
  assert.equal(management.sourcePluginsFor(id).length, 0)
}
for (const [id, type] of exampleFeatureTypes) {
  const sources = management.sourcePluginsFor(id)
  assert.equal(sources.length, 1, `${type} ${id} should have one sample source package`)
}
assert(management.tools.every(item => item.scope === 'organization'))
const bundlesWithUpgradeHistory = new Set(platform.organizationChanges.filter(item => item.action === '覆盖升级插件包').map(item => item.targetId))
assert.equal(bundlesWithUpgradeHistory.size, 28)
for (const bundleId of bundlesWithUpgradeHistory) {
  const bundle = admin.plugins.find(item => item.id === bundleId)!
  const history = platform.organizationChanges.filter(item => item.targetId === bundleId).sort((a, b) => a.at.localeCompare(b.at))
  assert(history.length >= 3 && history[0]?.before === '无')
  assert(history.slice(1).every((item, index) => item.before === history[index]!.after))
  assert.equal(history.at(-1)?.after, bundle.version)
  assert(history.every(item => bundle.versions.includes(item.after)))
}
const pendingUpgrades = admin.plugins.filter(bundle => bundle.capabilityIds[0] && management.bundleAuthorization(bundle.capabilityIds[0], bundle).pendingMemberIds.length)
assert.equal(pendingUpgrades.length, 24)
assert(pendingUpgrades.some(bundle => bundle.capabilityIds.includes('connection-demo-erp-procurement')))

const beforeUpgradeSamples = makeSampleState()
const customizedBundle = beforeUpgradeSamples.organizationPlugins.find(item => item.id === 'plugin-sample-knowledge')!
customizedBundle.version = '3.0.0'
customizedBundle.versions.push('3.0.0')
customizedBundle.authorizedVersion = '2.0.0'
const customizedBundleContents = JSON.stringify(customizedBundle)
const originalResources = JSON.stringify(beforeUpgradeSamples.resources)
assert(addPluginUpgradeSamples(beforeUpgradeSamples))
assert.equal(JSON.stringify(customizedBundle), customizedBundleContents)
assert.equal(JSON.stringify(beforeUpgradeSamples.resources), originalResources)
assert(!beforeUpgradeSamples.organizationChanges.some(item => item.targetId === customizedBundle.id))
assert(!addPluginUpgradeSamples(beforeUpgradeSamples))

const beforeToolExpansion = makeSampleState()
beforeToolExpansion.resourceCatalogSampleVersion = 3
beforeToolExpansion.pluginPackageSampleVersion = 4
beforeToolExpansion.resources = beforeToolExpansion.resources.filter(item => !item.id.startsWith(toolCatalogSamplePrefix))
beforeToolExpansion.organizationPlugins = beforeToolExpansion.organizationPlugins.filter(item =>
  !item.capabilityIds.some(id => id.startsWith(toolCatalogSamplePrefix)))
const existingToolBundles = JSON.stringify(beforeToolExpansion.organizationPlugins)
assert(addResourceCatalogSamples(beforeToolExpansion))
assert(addPluginPackageSamples(beforeToolExpansion))
const addedTools = beforeToolExpansion.resources.filter(item => item.id.startsWith(toolCatalogSamplePrefix))
assert(addedTools.length >= 40)
for (const tool of addedTools) {
  assert(tool.toolCategory && tool.toolIdentifier)
  assert(!tool.defaultAccess && !tool.grants?.length && !tool.allowedUserIds.length)
  assert.equal(beforeToolExpansion.organizationPlugins.filter(item => item.capabilityIds.includes(tool.id)).length, 1)
}
assert.equal(JSON.stringify(beforeToolExpansion.organizationPlugins.filter(item =>
  !item.capabilityIds.some(id => id.startsWith(toolCatalogSamplePrefix)))), existingToolBundles)
assert(!addResourceCatalogSamples(beforeToolExpansion))
assert(!addPluginPackageSamples(beforeToolExpansion))
for (const plugin of admin.plugins) {
  for (const manifest of Object.values(plugin.versionManifests ?? {})) {
    assert(manifest.capabilityIds.every(id => management.sourcePluginsFor(id)[0]?.id === plugin.id))
  }
}
const engineeringExample = admin.plugins.find(item => item.id === 'plugin-sample-engineering-delivery')!
assert.deepEqual(engineeringExample.capabilityIds, ['workbench-eid'])
assert.equal(engineeringExample.version, '2.0.0')
assert.equal(pluginIssues(engineeringExample.id, admin.plugins).length, 0)
assert(pluginManifest(engineeringExample, '2.1.0').dependencyIds.every(id => !pluginIssues(id, admin.plugins).length))
assert(!admin.setPluginVersion(engineeringExample.id, '2.2.0', { simulate: true }))
assert.equal(engineeringExample.version, '2.0.0')

const existingExample = legacyPluginState.organizationPlugins.find(item => item.id === engineeringExample.id)!
existingExample.version = '1.9.0'
existingExample.enabled = false
existingExample.capabilityIds.push('knowledge', 'workbench-ao')
const legacyWorkbenchPlugin = legacyPluginState.organizationPlugins.find(item => item.id === 'plugin-workbenches')!
legacyWorkbenchPlugin.capabilityIds.push('workbench-coding')
const customizedPackage = legacyPluginState.organizationPlugins.find(item => item.id === 'plugin-sample-bid-data')!
customizedPackage.version = '1.3.0'
customizedPackage.versions.push('1.3.0')
customizedPackage.capabilityIds.push('tool-sheet')
const customizedFeatures = [...customizedPackage.capabilityIds]
legacyPluginState.organizationPlugins = legacyPluginState.organizationPlugins.filter(item => item.id !== 'plugin-sample-coding')
legacyPluginState.pluginPackageSampleVersion = 1
assert(addPluginPackageSamples(legacyPluginState))
assert.equal(legacyPluginState.organizationPlugins.length, exampleFeatureTypes.size + pendingPlugins.length)
assert.equal(existingExample.version, '1.9.0')
assert(!existingExample.enabled)
assert(!existingExample.capabilityIds.includes('knowledge') && !existingExample.capabilityIds.includes('workbench-ao'))
assert(!legacyWorkbenchPlugin.capabilityIds.includes('workbench-coding'))
assert.deepEqual(legacyPluginState.organizationPlugins.filter(item => item.capabilityIds.includes('workbench-coding')).map(item => item.id), ['plugin-sample-coding'])
assert.equal(customizedPackage.version, '1.3.0')
assert.deepEqual(customizedPackage.capabilityIds, customizedFeatures)
assert(!legacyDocumentPlugin.capabilityIds.includes('tool-sheet'))
assert(!addPluginPackageSamples(legacyPluginState))

assert(admin.checkPlugin('plugin-documents', true))
assert(!get('tool-sheet').ready && get('skill-summary').ready && get('assistant-org-documents').ready,
  'A tool plugin failure must not block unrelated skills or assistants')
assert(admin.checkPlugin('plugin-documents'))
assert(admin.setCapabilityMembers('workbench-design', ['lin', 'zhou']))
assert(platform.visibleWorkbenches.some(item => item.id === 'workbench-design'))
assert(admin.setPluginEnabled('plugin-workbenches', false))
assert(!platform.visibleWorkbenches.some(item => item.id === 'workbench-design'))
assert(admin.setPluginEnabled('plugin-workbenches', true))
assert(!get('workbench-design').ready, 'Re-enabling a plugin requires a load check')
assert(admin.checkPlugin('plugin-workbenches'))

const connection = admin.connections.find(item => item.id === modelConnection)!
const base = { name: connection.name, type: connection.type, endpoint: connection.endpoint }
assert(admin.saveConnection({ ...base, credentialMode: 'organization' }, modelConnection))
assert(admin.testConnection(modelConnection) && connection.status === '异常', 'Missing shared credentials cannot pass detection')
const fake = 'FAKE-ONLY-DO-NOT-PERSIST'
assert(admin.saveConnection({ ...base, credentialMode: 'organization', credentialValue: fake }, modelConnection))
await nextTick()
assert(!JSON.stringify(connection).includes(fake) && ![...storage.values()].some(value => value.includes(fake)), 'Credential input must never be persisted')
const reference = connection.credentialRef
assert(admin.saveConnection({ ...base, credentialMode: 'organization', credentialValue: '' }, modelConnection))
assert.equal(connection.credentialRef, reference, 'An empty credential field must preserve the saved reference')
assert(admin.saveConnection({ ...base, credentialMode: 'member', credentialMemberId: 'lin', credentialValue: 'fake-member' }, modelConnection))
assert(admin.testConnection(modelConnection))
assert(!admin.capabilityIssues('assistant-org-documents', 'lin').length)
assert(admin.capabilityIssues('assistant-org-documents', 'zhou').some(item => item.includes('本人凭据')), 'One member credential cannot authorize a different member')
assert(admin.saveConnection({ ...base, credentialMode: 'environment' }, modelConnection))
assert(admin.testConnection(modelConnection))

function updateUserRole(store: ReturnType<typeof useOrganizationAdminStore>, state: ReturnType<typeof usePlatformStore>, id: string, roleId: string) {
  const member = state.users.find(item => item.id === id)!
  return store.updateMember(id, { ...member, roleId })
}
assert.deepEqual(admin.roles.filter(role => role.builtin).map(role => role.name), ['系统管理员', '普通用户', '开发人员'])
assert(updateUserRole(admin, platform, 'zhou', 'role-developer'))
platform.setCurrentUser('zhou')
assert(admin.canOpenDevelopment && !admin.canOpenAdmin)
platform.setCurrentUser('lin')
assert(updateUserRole(admin, platform, 'zhou', 'role-member'))
assert(admin.saveRole({ name: '通用办公', description: '', kind: 'business', capabilityIds: ['assistant-org-documents', 'model-deepseek', 'skill-summary'] }))
const office = admin.roles.find(role => role.name === '通用办公')!
const officeRole = office.id
platform.organizationRoleAssignments.push({ memberId: 'zhou', roleId: officeRole, capabilityIds: [...office.capabilityIds], version: office.version })
const before = admin.directCapabilityIds('zhou')
assert(admin.setMembersCapabilities([{ memberId: 'zhou', capabilityIds: before.filter(id => id !== 'skill-summary') }]))
assert(get('skill-summary').memberIds.includes('zhou'), 'Revoking a direct grant must preserve a business-role grant')
const grantsBeforeInvalidSave = [...get('skill-summary').memberIds]
assert(!admin.setCapabilityPersonnel('skill-summary', { memberIds: [], maintainerId: 'missing-member', configuratorIds: [], publisherIds: [], includePair: false }))
assert.deepEqual(get('skill-summary').memberIds, grantsBeforeInvalidSave, 'Invalid personnel settings must not partially revoke existing grants')
assert(admin.setCapabilityPersonnel('skill-summary', { memberIds: platform.users.filter(member => admin.directCapabilityIds(member.id).includes('skill-summary')).map(member => member.id), maintainerId: 'lin', configuratorIds: [], publisherIds: ['lin'], includePair: false }))
assert(get('skill-summary').memberIds.includes('zhou'), 'Combined personnel saves must preserve business-role grants')
assert(admin.setRoleEnabled(officeRole, false))
assert(!get('skill-summary').memberIds.includes('zhou'))
assert(admin.setRoleEnabled(officeRole, true))
assert(get('skill-summary').memberIds.includes('zhou'))

assert(admin.saveRole({ name: '运行查看与能力目录', description: '', kind: 'management', capabilityIds: [], managementPermissions: ['runs', 'catalog'] }))
assert(updateUserRole(admin, platform, 'zhou', admin.roles.find(role => role.name === '运行查看与能力目录')!.id))
assert(admin.grantSources('zhou', 'skill-summary').includes('角色 · 通用办公'), 'Changing the backend role must preserve legacy resource grants')
platform.setCurrentUser('zhou')
assert(admin.canViewRuns && !admin.canManagePlatform && !admin.isAdmin)
assert(!admin.canVisitAdmin('admin-activity') && !admin.canVisitAdmin('admin-roles') && !admin.canVisitAdmin('admin-connections'))
assert(runKinds.every(kind => !admin.canVisitAdmin(adminRunMenus[kind].route)))
assert(admin.canVisitAdmin('admin-assistants') && admin.canVisitAdmin('admin-workbenches'))
assert(admin.canVisitAdmin('admin-extensions'))
assert(platform.canDistributeResource('knowledge'), 'Resource menu access includes authorization for that resource')
assert(!platform.canDistributeResource('ontology'), 'A pending extension is not registered for distribution')
assert(!admin.canVisitAdmin('admin-member-resources'), 'Catalog access alone does not allow viewing members’ resources')
assert(admin.canVisitAdmin('admin-models') && admin.testConnection(modelConnection))
assert(!admin.setCapabilityEnabled('assistant-org-documents', false))
assert(!admin.saveRole({ name: 'unauthorized', description: '', kind: 'business', capabilityIds: [] }))
platform.setCurrentUser('lin')
assert(admin.saveRole({ name: '平台接入运维', description: '', kind: 'management', capabilityIds: [], managementPermissions: ['platform', 'catalog'] }))
assert(updateUserRole(admin, platform, 'zhou', admin.roles.find(role => role.name === '平台接入运维')!.id))
platform.setCurrentUser('zhou')
assert(admin.canManagePlatform && !admin.canViewRuns)
assert(admin.canVisitAdmin('admin-assistants') && admin.canVisitAdmin('admin-workbenches'))
assert(runKinds.every(kind => !admin.canVisitAdmin(adminRunMenus[kind].route)) && runtime.records.length === 0)
assert(admin.canVisitAdmin('admin-plugins') && !admin.canVisitAdmin('admin-members'))
assert(admin.canVisitAdmin('admin-models') && admin.canVisitAdmin('admin-connectors'))
assert.equal(admin.adminHome, '/admin/plugins')
assert(!admin.setMembersCapabilities([{ memberId: 'song', capabilityIds: [] }]))
assert(!admin.visibleChanges.some(item => ['member', 'role'].includes(item.targetType ?? '')))
platform.setCurrentUser('lin')

const restrictedRole = { name: '运行值班', description: '', kind: 'management' as const, capabilityIds: [], managementPermissions: ['runs' as const] }
assert(admin.saveRole(restrictedRole))
const restrictedRoleId = admin.roles.find(role => role.name === restrictedRole.name)!.id
assert(updateUserRole(admin, platform, 'song', restrictedRoleId))
platform.setCurrentUser('song')
assert(!admin.canVisitAdmin('admin-overview') && !admin.canVisitAdmin('admin-assistants') && !admin.canVisitAdmin('admin-groups'))
assert(admin.canVisitAdmin('admin-changes'))
assert.equal(admin.adminHome, '/admin/changes')
assert(!admin.canVisitAdmin('admin-extensions'))
assert(!admin.checkPlugin('plugin-documents'))
platform.setCurrentUser('lin')
assert(admin.saveRole({ ...restrictedRole, managementPermissions: ['skill', 'members'] }, restrictedRoleId))
const song = platform.users.find(item => item.id === 'song')!
assert(!admin.updateMember('song', { ...song, name: '无效修改', roleId: restrictedRoleId, departmentId: 'missing-department' }))
assert.equal(song.name, '宋予安', 'An invalid department must leave the profile intact')
platform.setCurrentUser('song')
assert(!admin.canVisitAdmin('admin-assistants') && admin.canVisitAdmin('admin-skills'))
assert(admin.canVisitAdmin('admin-members') && !admin.canVisitAdmin('admin-asset-requests'))
assert(admin.canVisitAdmin('admin-member-resources') && admin.canInspectResource('技能') && !admin.canInspectResource('助理'))
assert(platform.canDistributeResource('skill-summary') && !platform.canDistributeResource('assistant-org-documents'))
assert(!platform.saveResourceAssignments('ontology', [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin'))
assert.equal(admin.adminHome, '/admin/members')
assert(admin.visibleMembers.some(member => member.id === 'zhou') && admin.visibleMembers.some(member => member.id === 'lin'))
assert.equal(admin.assistantForResourceMember('assistant-report', 'lin'), undefined)
assert(!admin.canManageMember(platform.users.find(member => member.id === 'zhou')!), 'User management must not grant management over another privileged account')
platform.setCurrentUser('lin')
assert(admin.saveRole({ ...restrictedRole, managementPermissions: ['members'] }, restrictedRoleId))
platform.setCurrentUser('song')
assert(admin.canVisitAdmin('admin-members') && !admin.canVisitAdmin('admin-member-resources'), 'User management alone does not grant resource catalog access')
platform.setCurrentUser('lin')
assert(updateUserRole(admin, platform, 'song', 'role-member'))
assert(!platform.organizationRoleAssignments.some(item => item.memberId === 'song' && item.roleId === restrictedRoleId))
assert(!updateUserRole(admin, platform, 'lin', 'role-member'), 'Editing the current account must protect its administrator role')

// Persisted member maintenance fields must not grant workbench administration.
const workbench = platform.workbenches.find(item => item.id === 'workbench-design')!
workbench.maintainerId = 'zhou'
workbench.publisherIds = ['zhou']
assert.equal(get(workbench.id).maintainerId, undefined)
assert.deepEqual(get(workbench.id).publisherIds, [])
assert.equal(capabilityResponsibilities(get(workbench.id), 'zhou'), '')
assert(!admin.setCapabilityMaintainer(workbench.id, 'zhou'))
assert(!admin.setCapabilityPublishers(workbench.id, ['zhou']))
assert(!admin.setCapabilityPersonnel(workbench.id, { memberIds: [], maintainerId: 'zhou', configuratorIds: [], publisherIds: ['zhou'], includePair: false }))
const storedName = workbench.name
const storedVersions = [...get(workbench.id).availableVersions]
platform.setCurrentUser('zhou')
assert(!admin.canConfigureCapability(workbench.id) && !admin.canPublishCapability(workbench.id))
assert(!admin.saveWorkbenchConfiguration(workbench.id, { name: 'unauthorized', description: '', dependencyIds: [] }))
assert(!admin.publishCapability(workbench.id))
assert.equal(workbench.name, storedName)
assert.deepEqual(get(workbench.id).availableVersions, storedVersions)
platform.setCurrentUser('lin')
assert(updateUserRole(admin, platform, 'zhou', 'role-member'))
platform.setCurrentUser('zhou')
assert(!admin.canOpenAdmin && !admin.canConfigureCapability(workbench.id) && !admin.canPublishCapability(workbench.id))
platform.setCurrentUser('lin')

assert(admin.canConfigureCapability(workbench.id) && !admin.canPublishCapability(workbench.id))
assert(admin.saveWorkbenchConfiguration(workbench.id, { name: '已保存的新名称', description: '立即生效的用途说明', dependencyIds: ['model-deepseek'] }))
assert.equal(get(workbench.id).name, '已保存的新名称', 'Saving workbench settings must take effect immediately')
assert.equal(platform.visibleWorkbenches.find(item => item.id === workbench.id)?.description, '立即生效的用途说明')
assert.deepEqual(capabilityNodes(platform).find(item => item.id === workbench.id)?.dependencies, ['model-deepseek'])
assert.deepEqual(get(workbench.id).availableVersions, [], 'Workbenches must not have configuration versions')
assert(!admin.publishCapability(workbench.id) && !admin.setCapabilityVersion(workbench.id, '1.0.0'))
assert(admin.testConnection(modelConnection, true))
assert(!get(workbench.id).ready, 'Saved dependencies must immediately affect workbench readiness')
assert(!admin.saveWorkbenchConfiguration(workbench.id, { name: '失败不应覆盖', description: '失败不应覆盖', dependencyIds: ['model-deepseek', 'mcp-files'] }))
assert.equal(workbench.name, '已保存的新名称', 'Invalid dependency changes must not partially update settings')
assert.deepEqual(workbench.dependencyIds, ['model-deepseek'])
assert(admin.testConnection(modelConnection))
assert(get(workbench.id).ready)
assert(admin.setCapabilityEnabled(workbench.id, false) && admin.setCapabilityEnabled(workbench.id, true))
assert.equal(workbench.activeVersion, undefined, 'Enabling a workbench must not create a configuration version')
const plugin = admin.plugins.find(item => item.id === 'plugin-workbenches')!
assert(admin.setPluginVersion(plugin.id, '1.1.0'))
assert.equal(workbench.name, '已保存的新名称', 'Plugin upgrades must preserve administrator settings')
assert(admin.checkPlugin(plugin.id))
assert(admin.setPluginVersion(plugin.id, '1.0.0') && admin.checkPlugin(plugin.id))

const snapshot = overview.snapshot('7d', '')
const scoped = runtime.inScope({ period: '7d' })
assert.equal(Number(snapshot.metrics.find(item => item.id === 'assistant')!.value.replaceAll(',', '')), scoped.filter(item => item.kind === 'assistant').length)
assert.equal(Number(snapshot.metrics.find(item => item.id === 'workbench')!.value.replaceAll(',', '')), scoped.filter(item => item.kind === 'workbench').length)
assert.equal(snapshot.runs.length, scoped.length, 'Overview and run details must use the same ledger')
assert.equal(runtime.records.filter(item => item.id.startsWith('run-v2-')).length, 900)
assert.equal(new Set(scoped.map(item => item.id)).size, scoped.length)
const workbenchActivity = runtime.inScope({ period: '7d', kind: 'workbench' })
const accesses = runtime.inScope({ period: '7d', kind: 'workbench', operation: 'access' })
const operations = runtime.inScope({ period: '7d', kind: 'workbench', operation: 'operation' })
assert(accesses.length > 20 && operations.length > 20)
assert.equal(accesses.length + operations.length, workbenchActivity.length)
assert(accesses.every(item => meteringState(item) === 'not-called'))
const measured = runtime.inScope({ period: '7d', metering: 'measured' })
assert(measured.every(item => hasMeasuredUsage(item) && !isWorkbenchAccess(item)))
for (const model of new Set(measured.map(item => item.modelId))) {
  const sameModel = { period: '7d', metering: 'measured', model }
  assert.equal(runKinds.reduce((total, kind) => total + runtime.inScope({ ...sameModel, kind }).length, 0),
    runtime.inScope(sameModel).length, 'Model drilldowns partition a single count by run kind')
}
assert.equal(runtime.totals(scoped).unpriced, scoped.filter(item => meteringState(item) === 'unpriced').length)
assert(dependencyIssues('a', [{ id: 'a', name: 'A', enabled: true, dependencies: ['b'] }, { id: 'b', name: 'B', enabled: true, dependencies: ['a'] }], [], []).some(item => item.includes('循环依赖')))
assert(capabilityNodes(platform).length > 0)
const resourceName = get('skill-summary').name
assert(admin.prepareCapabilityEdit('skill-summary'))
platform.resources.find(item => item.id === 'skill-summary')!.name = '新版文档总结'
assert.equal(get('skill-summary').name, resourceName)
assert(admin.publishCapability('skill-summary'))
assert(admin.setCapabilityVersion('skill-summary', get('skill-summary').availableVersions.at(-1)!))
assert.equal(platform.visibleResources.find(item => item.id === 'skill-summary')?.name, '新版文档总结')
await nextTick()
const legacy = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!)
legacy.workbenches.find((item: { id: string }) => item.id === AO_WORKBENCH_ID).name = 'AO 工艺文件编制智能助手'
const legacyWorkbench = legacy.workbenches.find((item: { id: string }) => item.id === workbench.id)
Object.assign(legacyWorkbench, {
  name: '旧的未生效草稿', description: '旧的未生效说明', activeVersion: '1.1.0', availableVersions: ['1.0.0', '1.1.0', '1.2.0'],
  versionSnapshots: { '1.1.0': { name: '沿用已生效配置', description: '保留已生效说明', instructions: '', resourceIds: ['mcp-files'] } },
  releases: [{ version: '1.2.0', at: '2026-11-25T00:00:00Z', actor: 'test', notes: '尚未启用' }],
})
delete legacy.organizationPlugins
legacy.organizationRoles.push(
  { id: 'role-operator', name: '运行运营人员', description: '', kind: 'management', systemRole: 'operator', builtin: true, enabled: true, capabilityIds: [], version: 1 },
  { id: 'role-department-admin', name: '组织管理员', description: '', kind: 'management', systemRole: 'department-admin', builtin: true, enabled: true, capabilityIds: [], version: 1 },
  { id: 'role-designer', name: '设计工程师', description: '设计图纸处理、资料核对与设计交付协作。', kind: 'business', enabled: true, capabilityIds: ['workbench-design', 'assistant-org-et-design', 'knowledge-design', 'employee-design'], version: 1 },
  { id: 'role-office', name: '通用办公', description: '使用组织文档助理、工作模型和文档总结能力。', kind: 'business', enabled: true, capabilityIds: ['assistant-org-documents', 'model-deepseek', 'skill-summary'], version: 1 },
)
legacy.users.find((member: { id: string }) => member.id === 'zhou').role = 'operator'
legacy.organizationRoleAssignments.push({ memberId: 'lin', roleId: 'role-office', capabilityIds: ['assistant-org-documents', 'model-deepseek', 'skill-summary'], version: 1 })
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(legacy))
setActivePinia(createPinia())
const migrated = usePlatformStore()
assert(migrated.organizationPlugins.length > 0)
assert(!migrated.organizationRoles.some(item => item.id === 'role-department-admin'))
assert(!migrated.organizationRoles.some(item => item.id === 'role-designer'))
assert.equal(migrated.organizationRoles.find(item => item.id === 'role-operator')?.builtin, undefined)
assert(useOrganizationAdminStore().memberRoles('zhou').some(item => item.id === 'role-operator'))
assert(useOrganizationAdminStore().memberRoles('zhou').some(item => item.id === officeRole), 'Existing resource role assignments must survive the role migration')
assert(useOrganizationAdminStore().memberRoles('lin').some(item => item.id === 'role-office'))
assert.equal(migrated.resources.find(item => item.id === 'skill-summary')?.name, '新版文档总结', 'Migration must preserve saved user edits')
const migratedWorkbench = migrated.workbenches.find(item => item.id === workbench.id)!
assert.equal(migratedWorkbench.name, '沿用已生效配置', 'Migration must retain the active settings instead of activating a legacy draft')
assert.equal(migratedWorkbench.description, '保留已生效说明')
assert.deepEqual(migratedWorkbench.dependencyIds, ['mcp-files'])
assert(['activeVersion', 'availableVersions', 'versionSnapshots', 'releases'].every(key => !(key in migratedWorkbench)))
assert.equal(migrated.workbenches.find(item => item.id === AO_WORKBENCH_ID)?.name, '工艺编制工作台')
assert(useOrganizationAdminStore().saveWorkbenchConfiguration(workbench.id, { name: '迁移后直接保存', description: '本轮保存的说明', dependencyIds: [] }))
assert(useOrganizationAdminStore().saveWorkbenchConfiguration(AO_WORKBENCH_ID, { name: '产线工艺工作台', description: '自定义工艺说明', dependencyIds: [] }))
await nextTick()
setActivePinia(createPinia())
const reloaded = usePlatformStore()
assert.equal(reloaded.organizationRoleAssignments.filter(item => item.memberId === 'zhou' && item.roleId === 'role-operator').length, 1)
const reloadedWorkbench = reloaded.workbenches.find(item => item.id === workbench.id)!
assert.equal(reloadedWorkbench.name, '迁移后直接保存')
assert.equal(reloadedWorkbench.description, '本轮保存的说明', 'Restoring the in-memory snapshot must preserve the administrator description')
assert.equal(reloaded.workbenches.find(item => item.id === AO_WORKBENCH_ID)?.name, '产线工艺工作台')

const expectedWorkbenchNavigationIds = [...defaultWorkbenchIds]
const expectedLinWorkbenchIds = [...expectedWorkbenchNavigationIds, ...linBusinessWorkbenchIds]
const previousWorkbenchSample = makeSampleState()
previousWorkbenchSample.assetDiscoverySampleVersion = 8
previousWorkbenchSample.organizationDirectGrants.lin = [...defaultWorkbenchIds, ...[...demoWorkbenchIds].filter(id => id !== COST_WORKBENCH_ID)]
for (const item of previousWorkbenchSample.workbenches.filter(item => demoWorkbenchIds.has(item.id))) {
  if (!item.allowedUserIds.includes('lin')) item.allowedUserIds.push('lin')
}
const explicitWorkbenchId = 'workbench-trade'
const auditedWorkbenchId = 'workbench-project'
const costWorkbench = previousWorkbenchSample.workbenches.find(item => item.id === COST_WORKBENCH_ID)!
costWorkbench.allowedUserIds = ['song']
costWorkbench.grants = [{ subject: 'member', id: 'song', permission: 'use' }]
previousWorkbenchSample.workbenches.find(item => item.id === explicitWorkbenchId)!.grants = [
  { subject: 'member', id: 'lin', permission: 'use' }, { subject: 'member', id: 'zhou', permission: 'use' },
]
previousWorkbenchSample.organizationChanges.unshift({
  id: 'previous-workbench-grant', at: '2026-12-08T00:00:00Z', actor: '林知远', action: '分配使用权',
  target: '项目管理工作台', targetId: auditedWorkbenchId, targetType: 'capability',
  before: '周可欣', after: '林知远、周可欣', relatedIds: ['lin', 'zhou'],
})
const legacyWorkbenches = new Map([
  ['demo-mine-workbench-project-review', '项目周会工作台'],
  ['demo-mine-workbench-service-handover', '服务交接工作台'],
  ['demo-mine-workbench-document-archive', '资料归档工作台'],
])
const legacyWorkbenchIds = [...legacyWorkbenches.keys()]
for (const [id, name] of legacyWorkbenches) {
  previousWorkbenchSample.workbenches.push({
    id, name, description: '保留的工作台配置', status: 'active', allowedUserIds: ['lin', 'song'], icon: 'clipboard-list', color: '#365a96',
    records: [{ id: `${id}-record`, title: '旧工作台记录', category: '归档', status: '已完成', updatedAt: '2026-12-08', detail: '历史记录' }],
  })
  previousWorkbenchSample.organizationDirectGrants.lin.push(id)
}
const groupedWorkbenchIds = [
  'workbench-design', 'workbench-trade', 'demo-workbench-material-reconciliation', 'demo-workbench-quality-followup', ...legacyWorkbenchIds,
]
const oldWorkbenchBundle = previousWorkbenchSample.organizationPlugins.find(item => item.id === 'plugin-workbenches')!
Object.assign(oldWorkbenchBundle, {
  name: '业务工作台组件', capabilityIds: groupedWorkbenchIds, plugins: undefined,
  versionManifests: { '1.1.0': { dependencyIds: [], capabilityIds: groupedWorkbenchIds } },
})
previousWorkbenchSample.organizationPlugins = previousWorkbenchSample.organizationPlugins.filter(item =>
  item.id === oldWorkbenchBundle.id || !item.capabilityIds.some(id => groupedWorkbenchIds.includes(id)))
previousWorkbenchSample.pluginPackageSampleVersion = 3
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(previousWorkbenchSample))
setActivePinia(createPinia())
const upgradedWorkbenchSample = usePlatformStore()
const splitWorkbenchBundles = useResourceManagementStore()
assert.equal(splitWorkbenchBundles.sourceBundleFor('workbench-design')?.id, oldWorkbenchBundle.id)
assert.notEqual(splitWorkbenchBundles.sourceBundleFor('workbench-design')?.name, oldWorkbenchBundle.name)
for (const id of groupedWorkbenchIds) {
  const bundle = splitWorkbenchBundles.sourceBundleFor(id)
  assert.deepEqual(bundle?.capabilityIds, [id])
  assert(bundle?.plugins?.some(plugin => plugin.requires.length))
}
const savedPrimaryBundle = splitWorkbenchBundles.sourceBundleFor('workbench-design')!
assert.equal(savedPrimaryBundle.version, oldWorkbenchBundle.version)
assert.deepEqual(savedPrimaryBundle.versionManifests?.['1.1.0']?.capabilityIds, ['workbench-design'])
const expectedMigratedLinWorkbenchIds = expectedLinWorkbenchIds.filter(id => id !== COST_WORKBENCH_ID)
assert.deepEqual(upgradedWorkbenchSample.workbenchDirectoryItems.map(item => item.id), expectedMigratedLinWorkbenchIds)
assert.deepEqual(upgradedWorkbenchSample.workbenchNavigationItems.map(item => item.id), expectedWorkbenchNavigationIds)
assert.deepEqual([...(upgradedWorkbenchSample.organizationDirectGrants.lin ?? [])].sort(), [...expectedMigratedLinWorkbenchIds].sort())
assert.deepEqual(upgradedWorkbenchSample.resourceAssignments(COST_WORKBENCH_ID), [{ subject: 'member', id: 'song', permission: 'use' }])
for (const id of legacyWorkbenchIds) {
  const workbench = upgradedWorkbenchSample.workbenches.find(item => item.id === id)
  assert.equal(workbench?.name, legacyWorkbenches.get(id))
  assert.equal(workbench?.description, '保留的工作台配置')
  assert.equal(workbench?.records[0].title, '旧工作台记录')
  assert.deepEqual(upgradedWorkbenchSample.resourceAssignments(id), [{ subject: 'member', id: 'song', permission: 'use' }])
}
assert.deepEqual(upgradedWorkbenchSample.resourceAssignments('workbench-design'), [{ subject: 'member', id: 'zhou', permission: 'use' }])
assert(useOrganizationAdminStore().setCapabilityMembers('workbench-design', ['lin', 'zhou']))
assert(upgradedWorkbenchSample.setWorkbenchEntryEnabled(expectedWorkbenchNavigationIds[0], false))
assert(upgradedWorkbenchSample.setWorkbenchEntryEnabled(explicitWorkbenchId, true))
upgradedWorkbenchSample.setCurrentUser('zhou')
assert(upgradedWorkbenchSample.workbenchDirectoryItems.some(item => item.id === explicitWorkbenchId))
assert(!upgradedWorkbenchSample.workbenchEntryEnabled(explicitWorkbenchId), 'Entry settings are personal even for a shared workbench')
upgradedWorkbenchSample.setCurrentUser('lin')
await nextTick()
setActivePinia(createPinia())
const persistedWorkbenchEntries = usePlatformStore()
assert.equal(JSON.stringify(persistedWorkbenchEntries.organizationPlugins), JSON.stringify(upgradedWorkbenchSample.organizationPlugins))
assert(persistedWorkbenchEntries.openableWorkbenches.some(item => item.id === 'workbench-design'), 'A new grant must survive sample migration and snapshot restoration')
assert(persistedWorkbenchEntries.workbenchDirectoryItems.some(item => item.id === expectedWorkbenchNavigationIds[0]))
assert(persistedWorkbenchEntries.openableWorkbenches.some(item => item.id === expectedWorkbenchNavigationIds[0]), 'An entry setting preserves use permission and existing business links')
assert.deepEqual(persistedWorkbenchEntries.workbenchNavigationItems.map(item => item.id), [...expectedWorkbenchNavigationIds.slice(1), explicitWorkbenchId])

storage.clear()
setActivePinia(createPinia())
const requestPlatform = usePlatformStore()
const requestAdmin = useOrganizationAdminStore()
const assetAccess = useAssetAccessStore()
const knowledge = { id: 'knowledge-design', kind: 'resource' } as const
const coding = { id: 'workbench-coding', kind: 'workbench' } as const
const connector = { id: 'connection-demo-project-notifications', kind: 'connector' } as const

assert(requestAdmin.saveRole({ name: '部门管理验收', description: '', kind: 'management', capabilityIds: [], managementPermissions: ['members'] }))
const departmentRoleId = requestAdmin.roles.find(role => role.name === '部门管理验收')!.id
assert(updateUserRole(requestAdmin, requestPlatform, 'zhou', departmentRoleId))
assert.deepEqual(requestPlatform.workbenchDirectoryItems.map(item => item.id), expectedLinWorkbenchIds)
assert.deepEqual(requestPlatform.workbenchNavigationItems.map(item => item.id), expectedWorkbenchNavigationIds)
const additionalWorkbenchId = 'demo-workbench-delivery-checklist'
assert(requestAdmin.setCapabilityMembers(additionalWorkbenchId, ['lin']))
assert(requestPlatform.workbenchDirectoryItems.some(item => item.id === additionalWorkbenchId))
assert(!requestPlatform.workbenchNavigationItems.some(item => item.id === additionalWorkbenchId))
assert(requestPlatform.setWorkbenchEntryEnabled(additionalWorkbenchId, true))
assert(requestPlatform.workbenchNavigationItems.some(item => item.id === additionalWorkbenchId))
assert(requestAdmin.setCapabilityMembers(additionalWorkbenchId, []))
assert(!requestPlatform.setWorkbenchEntryEnabled(additionalWorkbenchId, true))
assert(!requestPlatform.workbenchDirectoryItems.some(item => item.id === additionalWorkbenchId))
assert(!requestPlatform.workbenchNavigationItems.some(item => item.id === additionalWorkbenchId))
assert.equal(new Set(assetAccess.connectors.map(item => item.connectionId)).size, assetAccess.connectors.length)

const etWorkbench = { id: 'workbench-design', kind: 'workbench' } as const
requestPlatform.setCurrentUser('song')
for (const type of ['模型', '技能', '工具', '知识']) {
  const resources = requestPlatform.visibleResources.filter(item => item.type === type)
  assert(resources.length >= (type === '模型' ? 3 : 9))
  assert.deepEqual(new Set(resources.map(item => item.scope)), new Set(type === '模型' ? ['personal', 'organization'] : ['personal', 'shared', 'organization']))
}
assert(!requestPlatform.visibleResources.some(item => item.id === 'demo-mine-personal-model-lin'))
assert(!requestPlatform.openableWorkbenches.some(item => item.id === etWorkbench.id))
assert.deepEqual(assetAccess.discoveryEntries, [])
for (const candidate of [knowledge, coding, connector, etWorkbench]) {
  assert(!assetAccess.canRequest(candidate) && !assetAccess.submitRequest(candidate, '新申请'))
  assert(!assetAccess.activateDemo(candidate))
}
const codingRequest = { id: 'assignment-only-pending', asset: { ...coding, type: '工作台', name: 'AI Coding 工作台' },
  memberId: 'song', purpose: '旧申请', submittedAt: '2026-12-07T00:00:00Z', status: 'pending' } as const
requestPlatform.assetAccessRequests.unshift(codingRequest)
assert(!requestPlatform.workbenchNavigationItems.some(item => item.id === coding.id))
assert(!assetAccess.hasConnectorAccess(connector.id))
assert(!requestPlatform.visibleResources.some(item => item.id === knowledge.id))

requestPlatform.setCurrentUser('lin')
assert.deepEqual(assetAccess.reviewQueue, [])
assert.match(assetAccess.reviewRequest(codingRequest.id, 'approved', ''), /暂未开放/)
assert(!requestAdmin.setCapabilityDiscoverable(coding.id, true))
assert(requestAdmin.setMembersCapabilities([{ memberId: 'song', capabilityIds: [...requestAdmin.directCapabilityIds('song'), coding.id, knowledge.id] }]))
assert(requestPlatform.saveResourceAssignments(connector.id, [
  ...requestPlatform.resourceAssignments(connector.id), { subject: 'member', id: 'song', permission: 'use' },
], 'admin'))
requestPlatform.setCurrentUser('song')
assert(requestPlatform.workbenchNavigationItems.some(item => item.id === coding.id && item.canOpen))
assert(requestPlatform.visibleResources.some(item => item.id === knowledge.id))
assert(assetAccess.hasConnectorAccess(connector.id))
assert.equal(assetAccess.latestRequest(coding), undefined)
await nextTick()
setActivePinia(createPinia())
assert(usePlatformStore().workbenchNavigationItems.some(item => item.id === coding.id))
assert(!usePlatformStore().openableWorkbenches.some(item => item.id === etWorkbench.id))
assert(useAssetAccessStore().hasConnectorAccess(connector.id))
assert.equal(usePlatformStore().assetAccessRequests.find(request => request.id === codingRequest.id)?.status, 'pending')
assert(!useAssetAccessStore().hasConnectorAccess('demo-connector-quality-results'))
assert(!useAssetAccessStore().connectorConnections(connector.id).some(connection => connection.id === 'connection-demo-quality-results'))
usePlatformStore().setCurrentUser('lin')
assert.deepEqual(usePlatformStore().workbenchNavigationItems.map(item => item.id), expectedWorkbenchNavigationIds)
usePlatformStore().setCurrentUser('song')

const discoveryExamples = makeAssetDiscoverySamples()
const beforeDiscoveryUpgrade = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as ReturnType<typeof usePlatformStore>['$state']
delete (beforeDiscoveryUpgrade as Partial<typeof beforeDiscoveryUpgrade>).assetDiscoverySampleVersion
const preservedService = beforeDiscoveryUpgrade.resources.find(item => item.id === 'demo-service-drawing-check')!
preservedService.name = '自定义图纸校核服务'
preservedService.discoverable = false
beforeDiscoveryUpgrade.resources = beforeDiscoveryUpgrade.resources.filter(item => item.id === preservedService.id || !discoveryExamples.resources.some(example => example.id === item.id))
beforeDiscoveryUpgrade.workbenches = beforeDiscoveryUpgrade.workbenches.filter(item => !discoveryExamples.workbenches.some(example => example.id === item.id))
beforeDiscoveryUpgrade.organizationConnections = beforeDiscoveryUpgrade.organizationConnections.filter(item => !discoveryExamples.connections.some(example => example.id === item.id))
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeDiscoveryUpgrade))
setActivePinia(createPinia())
const upgradedDiscovery = usePlatformStore()
assert.equal(upgradedDiscovery.resources.find(item => item.id === preservedService.id)?.name, preservedService.name)
assert.equal(upgradedDiscovery.resources.find(item => item.id === preservedService.id)?.discoverable, false)
assert(discoveryExamples.resources.every(example => upgradedDiscovery.resources.filter(item => item.id === example.id).length === 1))
assert(discoveryExamples.workbenches.every(example => upgradedDiscovery.workbenches.some(item => item.id === example.id)))
assert(discoveryExamples.connections.every(example => upgradedDiscovery.organizationConnections.some(item => item.id === example.id)))
assert.equal(upgradedDiscovery.assetAccessRequests.find(item => item.id === codingRequest.id)?.status, 'pending')

const enterpriseExamples = makeAssetDiscoverySamples(10).connections.filter(item => item.type !== 'MCP')
assert.equal(enterpriseExamples.filter(item => !item.accountProvider).length, 3)
assert.equal(enterpriseExamples.filter(item => item.accountProvider).length, 8)
const beforeEnterpriseUpgrade = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeEnterpriseUpgrade.assetDiscoverySampleVersion = 10
const preservedConnector = beforeEnterpriseUpgrade.organizationConnections.find(item => item.id === 'connection-demo-qms-quality')!
preservedConnector.name = '企业质量生产连接'
preservedConnector.grants = []
beforeEnterpriseUpgrade.organizationConnections = beforeEnterpriseUpgrade.organizationConnections.filter(item =>
  item.id === preservedConnector.id || !enterpriseExamples.some(example => example.id === item.id))
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeEnterpriseUpgrade))
setActivePinia(createPinia())
const upgradedEnterprise = usePlatformStore()
assert.equal(upgradedEnterprise.organizationConnections.find(item => item.id === preservedConnector.id)?.name, preservedConnector.name)
assert(!upgradedEnterprise.connectorAccess(preservedConnector.id, 'lin').hasUsePermission)
assert(enterpriseExamples.every(example => upgradedEnterprise.organizationConnections.filter(item => item.id === example.id).length === 1))
assert(upgradedEnterprise.connectorAccess('connection-demo-erp-procurement', 'lin').canBind)
assert(!upgradedEnterprise.connectorAccess('connection-demo-erp-procurement', 'song').hasUsePermission)
assert.deepEqual(useAssetAccessStore().connectorTools('connection-demo-erp-procurement'), [])
upgradedEnterprise.setCurrentUser('lin')
assert(useAssetAccessStore().connectorTools('connection-demo-erp-procurement').some(([name]) => name === '查询采购订单'))
upgradedEnterprise.setCurrentUser('song')

const versionTwoExamples = makeAssetDiscoverySamples(1)
const beforeVersionTwo = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeVersionTwo.assetDiscoverySampleVersion = 1
beforeVersionTwo.resources = beforeVersionTwo.resources.filter(item => item.id !== 'demo-model-code-review' && item.id !== 'demo-model-long-document')
const preservedApproval = versionTwoExamples.approvals.find(request => request.memberId === 'song')!
const storedApproval = structuredClone(preservedApproval)
beforeVersionTwo.assetAccessRequests.push(storedApproval)
storedApproval.status = 'rejected'
storedApproval.note = '保留原审核结果'
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeVersionTwo))
setActivePinia(createPinia())
const upgradedVersionTwo = usePlatformStore()
assert(upgradedVersionTwo.resources.some(item => item.id === 'demo-model-code-review'))
assert(!upgradedVersionTwo.resources.some(item => item.id === 'demo-model-long-document'))
assert.equal(upgradedVersionTwo.assetAccessRequests.find(item => item.id === preservedApproval.id)?.note, '保留原审核结果')
assert(!useAssetAccessStore().hasConnectorAccess(preservedApproval.asset.id))

const beforeVersionThree = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeVersionThree.assetDiscoverySampleVersion = 2
const previousWorkbenchId = 'demo-mine-workbench-project-review'
beforeVersionThree.workbenches.push({ id: previousWorkbenchId, name: '已保存的项目周会工作台', description: '原有配置', status: 'active', allowedUserIds: ['song'], records: [], icon: 'clipboard-list', color: '#365a96' })
beforeVersionThree.organizationDirectGrants.song.push(previousWorkbenchId)
beforeVersionThree.resources = beforeVersionThree.resources.filter(item => item.id !== 'demo-expanded-archive-policy' && item.id !== 'demo-mine-assigned-knowledge-reference')
beforeVersionThree.organizationDirectGrants.song = beforeVersionThree.organizationDirectGrants.song.filter(id => id !== 'demo-mine-assigned-knowledge-reference')
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeVersionThree))
setActivePinia(createPinia())
const upgradedVersionThree = usePlatformStore()
assert(upgradedVersionThree.resources.some(item => item.id === 'demo-expanded-archive-policy'))
assert(useOrganizationAdminStore().directCapabilityIds('song').includes('demo-mine-assigned-knowledge-reference'))
assert(upgradedVersionThree.visibleWorkbenches.some(item => item.id === previousWorkbenchId))
assert(upgradedVersionThree.workbenchDirectoryItems.some(item => item.id === previousWorkbenchId), 'Existing formal grants remain visible in the workbench directory')
assert(!upgradedVersionThree.workbenches.some(item => item.id === 'demo-mine-workbench-document-archive'))

const beforeModelRename = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeModelRename.assetDiscoverySampleVersion = 3
const defaultModel = beforeModelRename.resources.find(item => item.id === 'model-deepseek')!
defaultModel.name = 'DeepSeek 工作模型'
defaultModel.versionSnapshots = {
  '1.0.0': { name: defaultModel.name, description: defaultModel.description, instructions: '', resourceIds: [] },
  '1.1.0': { name: '自定义备用模型', description: '自定义说明', instructions: '', resourceIds: [] },
}
beforeModelRename.resources.find(item => item.id === 'demo-mine-personal-model-song')!.name = '我的试验模型'
beforeModelRename.resources.find(item => item.id === 'demo-mine-shared-model')!.name = '服务材料归纳模型'
beforeModelRename.resources.find(item => item.id === 'demo-model-table-analysis')!.name = '数据表格推理模型'
beforeModelRename.resources = beforeModelRename.resources.filter(item => item.id !== 'demo-mine-assigned-model-kimi')
beforeModelRename.organizationDirectGrants.song = beforeModelRename.organizationDirectGrants.song.filter(id => id !== 'demo-mine-assigned-model-kimi')
beforeModelRename.assetAccessRequests.unshift({
  id: 'legacy-model-request', asset: { id: 'demo-model-table-analysis', kind: 'resource', type: '模型', name: '数据表格推理模型' },
  memberId: 'song', purpose: '用于材料审阅', submittedAt: '2026-11-30T09:30:00+08:00', status: 'pending',
})
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeModelRename))
setActivePinia(createPinia())
const renamedModels = usePlatformStore()
const renamedDefaultModel = renamedModels.resources.find(item => item.id === defaultModel.id)
assert.equal(renamedDefaultModel?.name, 'DeepSeek-V4.1-Flash-1017')
assert.equal(renamedDefaultModel?.versionSnapshots?.['1.0.0'].name, 'DeepSeek-V4.1-Flash-1017')
assert.equal(renamedDefaultModel?.versionSnapshots?.['1.1.0'].name, '自定义备用模型')
assert(renamedModels.visibleResources.some(item => item.name === '我的试验模型'))
assert(renamedModels.resources.some(item => item.name === 'GLM-5.3-Flash'))
assert(!renamedModels.visibleResources.some(item => item.name === 'GLM-5.3-Flash'), 'An old shared personal model remains private')
assert(renamedModels.visibleResources.some(item => item.name === 'Kimi-K3.1-Pro'))
assert(useOrganizationAdminStore().directCapabilityIds('song').includes('demo-mine-assigned-model-kimi'))
assert(!useAssetAccessStore().discoveryEntries.some(({ asset }) => asset.id === 'demo-model-table-analysis'))
assert.equal(renamedModels.assetAccessRequests.find(item => item.asset.id === 'demo-model-table-analysis')?.asset.name, 'Qwen3.6-35B-A3B')
assert.deepEqual(renamedDefaultModel?.allowedUserIds, defaultModel.allowedUserIds)

const beforeModelRepair = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeModelRepair.assetDiscoverySampleVersion = 4
beforeModelRepair.resources.find(item => item.id === 'model-deepseek')!.versionSnapshots!['1.0.0'].name = 'DeepSeek 工作模型'
beforeModelRepair.resources.find(item => item.id === 'demo-mine-assigned-model')!.name = '项目材料摘要模型'
delete beforeModelRepair.resources.find(item => item.id === 'demo-mine-assigned-model')!.modelIdentifier
beforeModelRepair.resources.find(item => item.id === 'model-deepseek')!.modelIdentifier = 'provider/Keep-Exact:V2'
beforeModelRepair.resources.find(item => item.id === 'demo-model-visual-document')!.name = 'DeepSeek-V4-Flash-Vision-Exp'
beforeModelRepair.resources.find(item => item.id === 'demo-expanded-meeting-minutes')!.name = 'MiMo-V2.6-Flash-RL'
const missingModelIds = ['demo-expanded-specification-review', 'demo-expanded-operations-assistant', 'demo-mine-assigned-model-kimi']
beforeModelRepair.resources = beforeModelRepair.resources.filter(item => !missingModelIds.includes(item.id))
beforeModelRepair.organizationDirectGrants.song = beforeModelRepair.organizationDirectGrants.song.filter(id => id !== 'demo-mine-assigned-model-kimi')
const pendingModelRequest = beforeModelRepair.assetAccessRequests.find(item => item.id === 'legacy-model-request')!
pendingModelRequest.asset.name = '数据表格推理模型'
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeModelRepair))
setActivePinia(createPinia())
const repairedModels = usePlatformStore()
assert.equal(repairedModels.assetDiscoverySampleVersion, assetDiscoverySampleVersion)
assert.equal(repairedModels.resources.find(item => item.id === 'demo-mine-assigned-model')?.modelIdentifier, 'qwen3.8-27b')
assert.equal(repairedModels.resources.find(item => item.id === 'model-deepseek')?.modelIdentifier, 'provider/Keep-Exact:V2')
assert.equal(repairedModels.resources.find(item => item.id === 'model-deepseek')?.versionSnapshots?.['1.0.0'].name, 'DeepSeek-V4.1-Flash-1017')
assert(repairedModels.visibleResources.some(item => item.name === 'Qwen3.8-27B'))
assert(repairedModels.visibleResources.some(item => item.name === 'Kimi-K3.1-Pro'))
assert(repairedModels.visibleResources.some(item => item.name === '我的试验模型'))
for (const name of ['Qwen3.8-27B-FP8', 'MiniMax-M3.1-Flash', 'Kimi-K3', 'MiniMax-M3']) {
  assert(repairedModels.resources.some(item => item.type === '模型' && item.name === name))
}
assert(!repairedModels.resources.some(item => item.id === 'demo-model-long-document'))
assert.deepEqual(repairedModels.assetAccessRequests.find(item => item.id === pendingModelRequest.id), {
  ...pendingModelRequest, asset: { ...pendingModelRequest.asset, name: 'Qwen3.6-35B-A3B' },
})
setActivePinia(createPinia())
assert(missingModelIds.every(id => usePlatformStore().resources.filter(item => item.id === id).length === 1))

const beforeResourceBackfill = JSON.parse(storage.get('ai-worker-platform-prototype-v2')!) as typeof beforeDiscoveryUpgrade
beforeResourceBackfill.assetDiscoverySampleVersion = 5
beforeResourceBackfill.resourceCatalogSampleVersion = 0
beforeResourceBackfill.assistants = beforeResourceBackfill.assistants.filter(item => item.id !== financeAssistant.id)
beforeResourceBackfill.resources = beforeResourceBackfill.resources.filter(item => item.id !== financePublicModel.id)
const editedFinanceSkill = beforeResourceBackfill.resources.find(item => item.id === financeSkill.id)!
editedFinanceSkill.name = '财务差异记录（已修改）'
editedFinanceSkill.allowedUserIds = []
const expandedResourceIds = new Set(makeAssetDiscoverySamples(5).resources.map(item => item.id))
const preservedKnowledge = beforeResourceBackfill.resources.find(item => item.id === 'demo-expanded-archive-policy')!
preservedKnowledge.name = '本部门档案制度'
preservedKnowledge.discoverable = false
beforeResourceBackfill.resources = beforeResourceBackfill.resources.filter(item => item.id === preservedKnowledge.id || !expandedResourceIds.has(item.id))
const missingKnowledgeGrant = 'demo-mine-assigned-knowledge-reference'
beforeResourceBackfill.organizationDirectGrants.song = beforeResourceBackfill.organizationDirectGrants.song.filter(id => id !== missingKnowledgeGrant)
storage.set('ai-worker-platform-prototype-v2', JSON.stringify(beforeResourceBackfill))
setActivePinia(createPinia())
const backfilledResources = usePlatformStore()
assert(backfilledResources.assistants.some(item => item.id === financeAssistant.id))
assert(backfilledResources.resources.some(item => item.id === financePublicModel.id))
assert.equal(backfilledResources.resources.find(item => item.id === financeSkill.id)?.name, editedFinanceSkill.name)
assert(!backfilledResources.resourceAccess(financeSkill.id, financeRecipient).hasUsePermission)
assert(backfilledResources.resourceCatalogSampleVersion >= 1)
assert([...expandedResourceIds].every(id => backfilledResources.resources.filter(item => item.id === id).length === 1))
assert.equal(backfilledResources.resources.find(item => item.id === preservedKnowledge.id)?.name, preservedKnowledge.name)
assert(!useAssetAccessStore().discoveryEntries.some(({ asset }) => asset.id === preservedKnowledge.id))
assert(useOrganizationAdminStore().directCapabilityIds('song').includes(missingKnowledgeGrant))
for (const type of ['技能', '工具', '知识'] as const) {
  assert(backfilledResources.visibleResources.filter(item => item.type === type).length >= 10)
}
assert.deepEqual(useAssetAccessStore().discoveryEntries, [])

const extensionAccess = useAssetAccessStore()
const [knowledgeEngine, ontology, workflow] = capabilityExtensionCatalog
backfilledResources.setCurrentUser('song')
assert(extensionAccess.hasAccess(knowledgeEngine, 'song'))
assert(extensionAccess.canOpenExtension(knowledgeEngine.id))
assert(!extensionAccess.activateDemo(knowledgeEngine))
for (const [{ id, kind, type, name }, status] of [[ontology, 'approved'], [workflow, 'pending']] as const) {
  backfilledResources.assetAccessRequests.push({
    id: `legacy-${id}-request`, asset: { id, kind, type, name }, memberId: 'song',
    purpose: '历史记录', submittedAt: '2026-11-30T00:00:00Z', status,
  })
}
for (const extension of [ontology, workflow]) {
  assert(!extensionAccess.hasAccess(extension, 'song'))
  assert(!extensionAccess.canActivateDemo(extension) && !extensionAccess.activateDemo(extension))
  extensionAccess.setExtensionEntryEnabled(extension.id, true)
  assert(!extensionAccess.extensionEntryEnabled(extension.id), 'A switch cannot grant access to an extension')
}
backfilledResources.setCurrentUser('lin')
for (const extension of [ontology, workflow]) {
  assert(extensionAccess.hasAccess(extension, 'lin'))
  assert(!extensionAccess.canOpenExtension(extension.id))
  extensionAccess.setExtensionEntryEnabled(extension.id, true)
  assert(extensionAccess.canOpenExtension(extension.id))
}
extensionAccess.setExtensionEntryEnabled(knowledgeEngine.id, false)
assert(!extensionAccess.canOpenExtension(knowledgeEngine.id))
assert(backfilledResources.canUseKnowledgeEngine(), 'Closing the portal entry keeps the knowledge engine available to assistants')
backfilledResources.setCurrentUser('song')
assert(extensionAccess.canOpenExtension(knowledgeEngine.id))
assert(!extensionAccess.canOpenExtension(workflow.id))
backfilledResources.setCurrentUser('lin')
assert.deepEqual(extensionAccess.reviewQueue, [])
assert.match(extensionAccess.reviewRequest('legacy-workflow-request', 'approved', ''), /暂未开放/)
await nextTick()
setActivePinia(createPinia())
assert(useAssetAccessStore().hasAccess(knowledgeEngine, 'song'))
assert(!useAssetAccessStore().hasAccess(ontology, 'song'))
assert(!useAssetAccessStore().canOpenExtension(knowledgeEngine.id))
assert(useAssetAccessStore().canOpenExtension(ontology.id))
assert(useAssetAccessStore().canOpenExtension(workflow.id))
useAssetAccessStore().setExtensionEntryEnabled(knowledgeEngine.id, true)
useAssetAccessStore().setExtensionEntryEnabled(ontology.id, false)
useAssetAccessStore().setExtensionEntryEnabled(workflow.id, false)
assert(!useAssetAccessStore().hasAccess(workflow, 'song'))
assert(!useOrganizationAdminStore().canVisitAdmin('admin-scenario-runs'))
assert.equal(usePlatformStore().assetAccessRequests.find(item => item.id === 'legacy-workflow-request')?.status, 'pending')

const usageKey = 'ai-worker-admin-usage-v1'
const legacyRun: AdminUsageRecord = { id: 'legacy-runtime-access', userId: 'lin', targetId: AO_WORKBENCH_ID,
  kind: 'workbench', operation: '打开工作台', status: '成功', at: Date.now() - 1000,
  priced: false, inputTokens: 0, outputTokens: 0, source: '原型操作' }
storage.set(usageKey, JSON.stringify({ initialized: true, records: [legacyRun] }))
setActivePinia(createPinia())
useOrganizationAdminStore()
const migratedRuns = useAdminUsageStore().records
assert.equal(migratedRuns.filter(item => item.id.startsWith('run-v2-')).length, 900)
assert.deepEqual(migratedRuns.find(item => item.id === legacyRun.id), legacyRun)
await nextTick()
setActivePinia(createPinia())
useOrganizationAdminStore()
assert.equal(JSON.stringify(useAdminUsageStore().records), JSON.stringify(migratedRuns), 'Seeded records preserve IDs and times within a demo')

const platformKey = 'ai-worker-platform-prototype-v2'
const seedBeforeRetirement = storage.get(platformKey)!
const legacyAvailability = JSON.parse(seedBeforeRetirement)
const tender = legacyAvailability.assistants.find((item: { id: string }) => item.id === 'assistant-org-tender-review')
tender.enabled = false
const legacyAssistant = { id: 'legacy-disabled-assistant', userId: 'lin', name: '旧停用助理',
  description: '', instructions: '保留旧配置', resourceIds: [], allowedUserIds: ['zhou'], enabled: false }
legacyAvailability.assistants.push(legacyAssistant, { ...legacyAssistant, id: 'legacy-enabled-assistant', enabled: true })
legacyAvailability.conversations.push({ id: 'retired-assistant-conversation', assistantId: legacyAssistant.id, userId: 'lin',
  title: '旧会话', createdAt: '2026-12-07T00:00:00.000Z', updatedAt: '2026-12-07T00:00:00.000Z',
  messages: [{ id: 'retired-assistant-message', role: 'user', text: '保留旧消息', createdAt: '2026-12-07T00:00:00.000Z' }] })
storage.set(platformKey, JSON.stringify(legacyAvailability))
setActivePinia(createPinia())
const retirement = usePlatformStore()
retirement.setCurrentUser('lin')
assert(!retirement.assistants.some(item => item.id === legacyAssistant.id || item.id === tender.id))
assert(!Object.hasOwn(retirement.assistants.find(item => item.id === 'legacy-enabled-assistant')!, 'enabled'))
assert.equal(retirement.retiredAssistants?.find(item => item.id === legacyAssistant.id)?.instructions, '保留旧配置')
assert.equal(retirement.retiredAssistants?.find(item => item.id === legacyAssistant.id)?.allowedUserIds?.[0], 'zhou')
assert.equal(retirement.personalConversations.find(item => item.id === 'retired-assistant-conversation')?.assistantLabel, legacyAssistant.name)
assert.match(retirement.conversationRuntime('retired-assistant-conversation')!.bindingIssue, /已删除或不存在/)
await nextTick()
setActivePinia(createPinia())
const reloadedRetirement = usePlatformStore()
assert(!reloadedRetirement.assistants.some(item => item.id === tender.id))
assert.equal(reloadedRetirement.retiredAssistants?.filter(item => item.id === legacyAssistant.id).length, 1)
storage.set(platformKey, seedBeforeRetirement)

const beforeAssistantCatalog = JSON.parse(storage.get(platformKey)!)
delete beforeAssistantCatalog.assistantCatalogSampleVersion
beforeAssistantCatalog.assistants = beforeAssistantCatalog.assistants.filter((item: { id: string }) => !assistantCatalogSampleIds.has(item.id))
const savedAssistant = beforeAssistantCatalog.assistants.find((item: { id: string }) => item.id === 'assistant-org-documents')
savedAssistant.name = '保留已有助理名称'
beforeAssistantCatalog.workbenches.find((item: { id: string }) => item.id === 'demo-workbench-delivery-checklist').pairedAssistantId = null
storage.set(platformKey, JSON.stringify(beforeAssistantCatalog))
storage.set(usageKey, JSON.stringify({ version: 2, records: [legacyRun] }))
setActivePinia(createPinia())
const upgradedPlatform = usePlatformStore()
const upgradedAdmin = useOrganizationAdminStore()
assert.equal(upgradedPlatform.assistants.find(item => item.id === savedAssistant.id)?.name, '保留已有助理名称')
assert.equal(upgradedAdmin.capabilities.find(item => item.id === 'demo-workbench-delivery-checklist')?.pairedId, undefined)
assert.equal(upgradedPlatform.assistants.filter(item => assistantCatalogSampleIds.has(item.id)).length, 8)
assert.deepEqual(upgradedAdmin.grantSources('lin', 'sample-assistant-project-delivery'), ['直接分配'])
assert.deepEqual(useAdminUsageStore().records.find(item => item.id === legacyRun.id), legacyRun)
assert.equal(useAdminUsageStore().records.filter(item => item.id.startsWith('run-v2-')).length, 0)
const upgradedCount = useAdminUsageStore().records.length
await nextTick()
setActivePinia(createPinia())
useOrganizationAdminStore()
assert.equal(useAdminUsageStore().records.length, upgradedCount)
assert.equal(usePlatformStore().assistants.filter(item => assistantCatalogSampleIds.has(item.id)).length, 8)

const priorSamples = JSON.parse(storage.get(platformKey)!)
priorSamples.assistantCatalogSampleVersion = 1
const priorDelivery = priorSamples.assistants.find((item: { id: string }) => item.id === deliveryConfig.id)
priorDelivery.instructions = '管理员已保存的自定义提示词'
priorDelivery.resourceIds = ['model-deepseek', 'demo-knowledge-project-templates', 'demo-skill-project-handover']
const priorBilingual = priorSamples.assistants.find((item: { id: string }) => item.id === bilingualConfig.id)
priorBilingual.instructions = '保留编号、日期和专有名词，明确需要客户反馈的事项。'
priorBilingual.resourceIds = ['model-deepseek']
priorBilingual.availableVersions = ['1.0.0']
priorBilingual.activeVersion = '1.0.0'
priorBilingual.versionSnapshots = {
  '1.0.0': { name: priorBilingual.name, description: priorBilingual.description, instructions: priorBilingual.instructions,
    resourceIds: ['model-deepseek', 'demo-expanded-delivery-notice'] },
}
storage.set(platformKey, JSON.stringify(priorSamples))
setActivePinia(createPinia())
const configuredPlatform = usePlatformStore()
const configuredAdmin = useOrganizationAdminStore()
const configuredDelivery = configuredPlatform.assistants.find(item => item.id === deliveryConfig.id)!
const configuredBilingual = configuredPlatform.assistants.find(item => item.id === bilingualConfig.id)!
assert.equal(configuredDelivery.instructions, priorDelivery.instructions)
assert.deepEqual(configuredDelivery.resourceIds, deliveryConfig.resourceIds)
assert.deepEqual(configuredBilingual.resourceIds, ['model-deepseek'])
assert.deepEqual(activeConfiguration(configuredBilingual).resourceIds, bilingualConfig.resourceIds)
assert.equal(activeConfiguration(configuredBilingual).instructions, bilingualConfig.instructions)
configuredBilingual.instructions = '下一版双语通知提示词'
assert(configuredAdmin.publishCapability(configuredBilingual.id))
assert.equal(activeConfiguration(configuredBilingual).instructions, bilingualConfig.instructions)
assert(configuredAdmin.setCapabilityVersion(configuredBilingual.id, '1.1.0'))
assert.equal(activeConfiguration(configuredBilingual).instructions, '下一版双语通知提示词')
assert.deepEqual(activeConfiguration(configuredBilingual).resourceIds, ['model-deepseek'])

const groupAssistant = 'assistant-org-tender-review'
const groupDraft = { name: '招投标专项组', description: '', enabled: true, memberIds: ['song', 'zhou', 'lin'] }
configuredPlatform.setCurrentUser('lin')
const groupId = configuredAdmin.saveGroup(groupDraft)!
assert(groupId)
assert.equal(configuredAdmin.saveGroup(groupDraft), undefined, 'Group names must be unique')
assert(!configuredAdmin.setCapabilityGroups(groupAssistant, [groupId, 'missing-group']))
assert.deepEqual(configuredAdmin.groupsForCapability(groupAssistant), [])
assert.deepEqual(configuredAdmin.previewCapabilityGroups(groupAssistant, [groupId])?.added, ['song'])
assert(configuredAdmin.setCapabilityGroups(groupAssistant, [groupId]))
assert.deepEqual(configuredAdmin.grantSources('song', groupAssistant), ['分组 · 招投标专项组'])
assert.deepEqual(configuredAdmin.grantSources('zhou', groupAssistant), ['直接分配', '分组 · 招投标专项组'])
assert(!configuredAdmin.directCapabilityIds('song').includes(groupAssistant))
assert(configuredAdmin.visibleChanges.some(change => change.targetId === groupId && change.relatedIds?.includes(groupAssistant)))
configuredPlatform.setCurrentUser('song')
assert(configuredPlatform.sharedAssistants.some(item => item.id === groupAssistant))
const groupConversation = configuredPlatform.createConversation(groupAssistant)!
await configuredPlatform.sendConversationMessage(groupConversation, '核对投标材料准备情况')
assert.equal(configuredPlatform.personalConversations.find(item => item.id === groupConversation)?.messages.length, 2)
assert(!configuredAdmin.canVisitAdmin('admin-groups'))
assert(!configuredAdmin.setCapabilityGroups(groupAssistant, []))
assert.equal(configuredAdmin.saveGroup({ ...groupDraft, enabled: false }, groupId), undefined)
configuredPlatform.setCurrentUser('lin')
assert.deepEqual(configuredAdmin.previewGroupUpdate(groupId, { ...groupDraft, enabled: false })[0]?.removed, ['song'])
assert.deepEqual(configuredAdmin.previewGroupUpdate(groupId, { ...groupDraft, enabled: false })[0]?.retained, ['lin', 'zhou'])
assert(configuredAdmin.saveGroup({ ...groupDraft, enabled: false }, groupId))
assert(configuredAdmin.grantSources('zhou', groupAssistant).includes('直接分配'))
configuredPlatform.setCurrentUser('song')
assert(!configuredPlatform.sharedAssistants.some(item => item.id === groupAssistant))
await assert.rejects(configuredPlatform.sendConversationMessage(groupConversation, '撤权后发送'), /无法使用此会话的助理/)
assert.equal(configuredPlatform.personalConversations.find(item => item.id === groupConversation)?.messages.length, 2)
await nextTick()
setActivePinia(createPinia())
const groupedPlatform = usePlatformStore()
const groupedAdmin = useOrganizationAdminStore()
assert(!groupedPlatform.sharedAssistants.some(item => item.id === groupAssistant))
assert(!groupedAdmin.directCapabilityIds('song').includes(groupAssistant))
groupedPlatform.setCurrentUser('lin')
assert(groupedAdmin.saveGroup(groupDraft, groupId))
assert.deepEqual(groupedAdmin.grantSources('song', groupAssistant), ['分组 · 招投标专项组'])
assert(groupedAdmin.saveGroup({ ...groupDraft, memberIds: ['lin', 'zhou'] }, groupId))
assert.deepEqual(groupedAdmin.grantSources('song', groupAssistant), [])
assert(groupedAdmin.setCapabilityGroups(groupAssistant, []))
assert.deepEqual(groupedAdmin.grantSources('zhou', groupAssistant), ['直接分配'])
assert(groupedAdmin.saveGroup(groupDraft, groupId))
assert.deepEqual(groupedAdmin.previewCapabilityGroups(TENDER_WORKBENCH_ID, [groupId])?.added, ['song'])
assert(groupedAdmin.setCapabilityGroups(TENDER_WORKBENCH_ID, [groupId]))
const tenderWorkbench = { kind: 'workbench' as const, id: TENDER_WORKBENCH_ID }
groupedPlatform.setCurrentUser('song')
assert(!groupedAdmin.directCapabilityIds('song').includes(TENDER_WORKBENCH_ID))
assert(useAssetAccessStore().hasAccess(tenderWorkbench, 'song'))
assert(groupedPlatform.setWorkbenchEntryEnabled(TENDER_WORKBENCH_ID, true))
assert(groupedPlatform.workbenchNavigationItems.some(item => item.id === TENDER_WORKBENCH_ID && item.canOpen))
assert(groupedPlatform.openableWorkbenches.some(item => item.id === TENDER_WORKBENCH_ID))
groupedPlatform.setCurrentUser('lin')
assert(updateUserRole(groupedAdmin, groupedPlatform, 'zhou', departmentRoleId))
groupedPlatform.setCurrentUser('zhou')
assert(groupedAdmin.canVisitAdmin('admin-members') && !groupedAdmin.canVisitAdmin('admin-asset-requests'))
assert(!groupedAdmin.canVisitAdmin('admin-groups'))
assert(!groupedAdmin.setCapabilityGroups(TENDER_WORKBENCH_ID, []))
assert.equal(groupedAdmin.saveGroup({ ...groupDraft, enabled: false }, groupId), undefined)
assert(!updateUserRole(groupedAdmin, groupedPlatform, 'song', 'role-admin'), 'User managers cannot change a user’s backend role')
assert(!groupedAdmin.canVisitAdmin('admin-assistants') && !groupedAdmin.canVisitAdmin('admin-workbenches'))
assert(!groupedAdmin.canEditCapabilityMembers(groupAssistant) && !groupedAdmin.canViewCapabilities)
assert(!groupedAdmin.setCapabilityMembers(TENDER_WORKBENCH_ID, ['song']), 'Workbench grants require the workbench menu')
assert(!groupedAdmin.setCapabilityMembers(groupAssistant, ['song']), 'User management alone does not authorize resource grants')
assert(!groupedAdmin.directCapabilityIds('song').includes(groupAssistant))
assert(groupedAdmin.directCapabilityIds('zhou').includes(groupAssistant), 'Rejected edits preserve existing grants')
groupedPlatform.setCurrentUser('lin')
assert(groupedAdmin.setCapabilityMembers(groupAssistant, ['zhou', 'song']))
assert(groupedAdmin.saveGroup({ ...groupDraft, enabled: false }, groupId))
groupedPlatform.setCurrentUser('song')
assert(!useAssetAccessStore().hasAccess(tenderWorkbench, 'song'))
assert(!groupedPlatform.workbenchNavigationItems.some(item => item.id === TENDER_WORKBENCH_ID))
assert(!groupedPlatform.workbenchDirectoryItems.some(item => item.id === TENDER_WORKBENCH_ID))
assert(!groupedPlatform.openableWorkbenches.some(item => item.id === TENDER_WORKBENCH_ID))
assert(groupedPlatform.sharedAssistants.some(item => item.id === groupAssistant), 'Direct grants survive a group being disabled')
groupedPlatform.setCurrentUser('zhou')
assert(groupedPlatform.workbenchDirectoryItems.some(item => item.id === TENDER_WORKBENCH_ID && item.canOpen))
groupedPlatform.setCurrentUser('lin')
assert(groupedAdmin.saveGroup(groupDraft, groupId))
assert(groupedAdmin.setCapabilityGroups(groupAssistant, [groupId]))
const newUser = { name: '许研', loginName: 'xu.yan', password: 'Manual-8', departmentId: 'department-product', roleId: 'role-member' }
const userCount = groupedPlatform.users.length
assert.equal(groupedAdmin.createMember({ ...newUser, password: '' }), undefined)
assert.equal(groupedAdmin.createMember({ ...newUser, password: '1234567' }), undefined)
assert.equal(groupedAdmin.createMember({ ...newUser, loginName: ' ' }), undefined, 'New users require a login name')
assert.equal(groupedAdmin.createMember({ ...newUser, roleId: '' }), undefined, 'Role selection is required')
assert.equal(groupedAdmin.createMember({ ...newUser, groupIds: [groupId, 'missing-group'] }), undefined)
assert.equal(groupedPlatform.users.length, userCount, 'Invalid creation must not leave a partial user')
const newUserId = groupedAdmin.createMember(newUser)!
assert(newUserId)
assert(!JSON.stringify([groupedPlatform.users, groupedAdmin.changes]).includes(newUser.password))
assert.deepEqual(groupedAdmin.memberRoles(newUserId).map(role => role.id), ['role-member'])
assert(!groupedPlatform.organizationGroups.some(group => group.memberIds.includes(newUserId)))
assert.equal(groupedAdmin.createMember({ ...newUser, loginName: 'XU.YAN' }), undefined, 'Login names must be unique')
const memberWithGroup = groupedAdmin.createMember({ ...newUser, name: '严希', loginName: 'yan.xi', groupIds: [groupId] })!
assert.deepEqual(groupedAdmin.grantSources(memberWithGroup, groupAssistant), ['分组 · 招投标专项组'])
groupedPlatform.setCurrentUser(memberWithGroup)
assert(groupedPlatform.sharedAssistants.some(item => item.id === groupAssistant))
groupedPlatform.setCurrentUser('zhou')
const localUser = { ...newUser, name: '陈林', loginName: 'chen.lin', departmentId: 'department-service' }
assert.equal(groupedAdmin.createMember({ ...localUser, roleId: 'role-admin' }), undefined)
assert.equal(groupedAdmin.createMember({ ...localUser, groupIds: [groupId] }), undefined)
assert(groupedAdmin.createMember(localUser))

await nextTick()
const legacyDepartments = JSON.parse(storage.get(platformKey)!)
delete legacyDepartments.organizationDepartmentSampleVersion
delete legacyDepartments.organizationUserSampleVersion
legacyDepartments.users = legacyDepartments.users.filter((member: { id: string }) => !member.id.startsWith('sample-user-'))
legacyDepartments.organizationDepartments = [
  { id: 'department-delivery', name: '产品与交付', leaderId: 'lin' },
  { id: 'department-design', name: '设计与研究部', parentId: 'department-delivery' },
  { id: 'department-service', name: '客户服务' },
  { id: 'custom-finance', name: '财务部' },
  { id: 'custom-empty-department', name: '自建空部门' },
]
legacyDepartments.users.find((member: { id: string }) => member.id === 'lin').department = '产品与交付'
delete legacyDepartments.users.find((member: { id: string }) => member.id === 'lin').departmentId
storage.set(platformKey, JSON.stringify(legacyDepartments))
setActivePinia(createPinia())
const upgradedDepartments = usePlatformStore()
assert(upgradedDepartments.organizationDepartments.some(department => department.id === 'department-hq' && department.name === '企业总部'))
assert(upgradedDepartments.organizationDepartments.some(department => department.id === 'department-design' && department.name === '设计与研究部'))
assert.equal(upgradedDepartments.organizationDepartments.filter(department => department.name === '财务部').length, 1)
assert(upgradedDepartments.users.some(member => member.id === 'lin' && member.departmentId === 'department-delivery' && member.department === '产品与交付中心'))
assert(upgradedDepartments.organizationGroups.some(group => group.id === groupId && group.memberIds.includes(memberWithGroup)))
assert(upgradedDepartments.users.filter(member => member.departmentId === 'custom-finance').length >= 2)
assert(upgradedDepartments.users.some(member => member.departmentId === 'department-design' && member.department === '设计与研究部'))
assert(!upgradedDepartments.users.some(member => member.departmentId === 'custom-empty-department'))
assert.equal(JSON.parse(storage.get(platformKey)!).organizationUserSampleVersion, 1)
const customHierarchy: OrganizationDepartment[] = [
  { id: 'department-delivery', name: '产品与交付' },
  { id: 'custom-headquarters', name: '企业总部', parentId: 'department-delivery' },
  { id: 'custom-delivery', name: '产品与交付中心' },
]
upgradeSampleOrganizationDepartments(customHierarchy)
assert.equal(customHierarchy.find(department => department.id === 'department-delivery')?.parentId, undefined)
assert.equal(customHierarchy.find(department => department.id === 'custom-headquarters')?.parentId, 'department-delivery')
assert.equal(customHierarchy.filter(department => department.name === '产品与交付中心').length, 1)

const resourceAdmin = useOrganizationAdminStore()
const modelDraft = { name: '  公共模型接入验收  ', description: '  验证版本及接入状态  ', type: '模型' as const }
upgradedDepartments.setCurrentUser('song')
assert.equal(resourceAdmin.createOrganizationResource(modelDraft), undefined, 'Only the system administrator can register an organization resource')
upgradedDepartments.setCurrentUser('lin')
const resourceId = resourceAdmin.createOrganizationResource(modelDraft)!
assert(resourceId)
const resourceCapability = () => resourceAdmin.capabilities.find(item => item.id === resourceId)!
assert.equal(resourceCapability().name, '公共模型接入验收')
assert.equal(resourceLifecycle(resourceCapability()), '待发布')
assert(!resourceAdmin.setCapabilityEnabled(resourceId, true))
assert(resourceAdmin.publishCapability(resourceId))
assert.equal(resourceLifecycle(resourceCapability()), '待启用')
assert(!resourceAdmin.setCapabilityEnabled(resourceId, true), 'A published model still requires a compatible, ready connection')
assert(!resourceAdmin.setCapabilityConnection(resourceId, 'connection-mcp-files'))
assert(resourceAdmin.setCapabilityConnection(resourceId, modelConnection))
assert(resourceAdmin.setCapabilityEnabled(resourceId, true))
assert.equal(resourceLifecycle(resourceCapability()), '已启用')
assert.equal(resourceCapability().version, '1.0.0')
assert(resourceAdmin.setCapabilityMembers(resourceId, ['song']))
upgradedDepartments.setCurrentUser('song')
assert(upgradedDepartments.availableComposerModels.some(item => item.id === resourceId))
upgradedDepartments.setCurrentUser('lin')
assert(resourceAdmin.visibleChanges.some(item => item.targetId === resourceId && item.action === '新增组织资源'))
assert(resourceAdmin.setCapabilityEnabled(resourceId, false))
assert.equal(resourceLifecycle(resourceCapability()), '已停用')
storage.clear()
setActivePinia(createPinia())
const governancePlatform = usePlatformStore()
const governanceAdmin = useOrganizationAdminStore()
const governance = useResourceManagementStore()
const accessUnderGovernance = useAssetAccessStore()
const manifest = JSON.stringify({ resources: [
  { key: 'review-assistant', type: '助理', name: '交付审查助理', instructions: '先检查交付材料。', resourceIds: ['review-skill'] },
  { key: 'review-skill', type: '技能', name: '交付检查技能', instructions: '核对材料清单。' },
] })
assert.equal(governance.importPackage(manifest, true), 2)
const reviewAssistant = governancePlatform.assistants.find(item => item.packageKey === 'review-assistant')!
const reviewSkill = governance.skills.find(item => item.packageKey === 'review-skill')!
assert.deepEqual(reviewAssistant.resourceIds, [reviewSkill.id])
assert.equal(reviewSkill.ownerId, 'lin')
assert.equal(governance.importPackage(manifest, false), 0)
assert.throws(() => governance.importPackage(manifest.replace('"review-skill"]', '"missing"]'), true))
assert.equal(governance.skills.filter(item => item.packageKey === 'review-skill').length, 1)
const cohort = governanceAdmin.saveGroup({ name: '交付试点组', description: '', enabled: true, memberIds: ['song'] })!
assert(cohort)
const service = governancePlatform.users.find(item => item.id === 'song')!
const department = governancePlatform.organizationDepartments.find(item => item.id === service.departmentId)!
const parent = department.parentId!
assert(parent)
const inherited = { id: parent, subject: 'department', permission: 'use' } as const
const pilot = { id: cohort, subject: 'group', permission: 'copy' } as const
assert(!governancePlatform.saveResourceAssignments(reviewAssistant.id, [pilot], 'admin'))
assert(governancePlatform.saveResourceAssignments(reviewSkill.id, [inherited, pilot], 'admin'))
reviewAssistant.modelSelection = 'specified'
reviewAssistant.modelId = 'model-deepseek'
const originalSkillGrants = JSON.parse(JSON.stringify(governancePlatform.resourceAssignments(reviewSkill.id)))
assert(governancePlatform.saveResourceAssignments(reviewAssistant.id, [inherited], 'admin'))
assert.deepEqual(governancePlatform.resourceAssignments(reviewSkill.id), originalSkillGrants)
assert(governance.transfer([reviewAssistant.id], 'zhou', true))
assert.equal(reviewAssistant.userId, 'zhou')
assert(governancePlatform.resourceAssignments(reviewAssistant.id).some(item => item.subject === 'member' && item.id === 'lin'))
assert.throws(() => governance.importPackage(manifest.replace('交付审查助理', '交付复核助理'), true), /先移交/)
assert.equal(reviewAssistant.name, '交付审查助理')
assert(governance.transfer([reviewAssistant.id], 'lin', false))
assert.equal(governance.importPackage(manifest.replace('交付审查助理', '交付复核助理'), true), 2)
assert(governance.transfer([reviewAssistant.id], 'zhou', false))
assert.equal(reviewAssistant.name, '交付复核助理')
assert.equal(reviewAssistant.userId, 'zhou')
assert(governancePlatform.resourceAssignments(reviewAssistant.id).some(item => item.subject === 'department' && item.id === parent))
assert(governance.grantsForGroup(cohort).some(item => item.id === reviewSkill.id))
governancePlatform.setCurrentUser('song')
assert(governancePlatform.sharedAssistants.some(item => item.id === reviewAssistant.id))
const conversationId = governancePlatform.createConversation(reviewAssistant.id)!
const conversation = governancePlatform.personalConversations.find(item => item.id === conversationId)!
assert(conversation)
await governancePlatform.sendConversationMessage(conversation.id, '开始检查')
assert.equal(conversation.assistantConfiguration?.instructions, '先检查交付材料。')
const copy = governancePlatform.copySkill(reviewSkill.id)!
assert(copy && copy.id !== reviewSkill.id && !copy.packageKey)
assert.equal(copy.skillInstructions, reviewSkill.skillInstructions)
assert(!governancePlatform.saveResourceAssignments(reviewSkill.id, [inherited], 'portal'))
governancePlatform.setCurrentUser('lin')
assert(governanceAdmin.saveGroup({ name: '交付试点组', description: '', enabled: false, memberIds: ['song'] }, cohort))
governancePlatform.setCurrentUser('song')
assert(governancePlatform.visibleResources.some(item => item.id === reviewSkill.id))
assert(!governancePlatform.canCopySkill(reviewSkill.id))
service.departmentId = undefined
assert(!governancePlatform.visibleResources.some(item => item.id === reviewSkill.id))
await assert.rejects(governancePlatform.sendConversationMessage(conversation.id, '继续检查'), /无法使用此会话的助理/)
assert.equal(conversation.messages.length, 2)
service.departmentId = department.id
governancePlatform.setCurrentUser('lin')

assert(governance.savePublicModel({ name: '额度验收模型', description: '', connectionId: modelConnection, modelCapabilities: ['chat'] }))
const quotaModel = governance.models.find(item => item.name === '额度验收模型')!
assert(governancePlatform.saveResourceAssignments(quotaModel.id, [{ subject: 'member', id: 'song', permission: 'use', quota: 1, period: 'day' }], 'admin'))
governancePlatform.setCurrentUser('song')
const quotaConversation = governancePlatform.createConversation('default')!
governancePlatform.setConversationModel(quotaConversation, quotaModel.id)
await governancePlatform.sendConversationMessage(quotaConversation, '测')
assert(!governancePlatform.availableComposerModels.some(item => item.id === quotaModel.id))
await assert.rejects(governancePlatform.sendConversationMessage(quotaConversation, '再测'), /额度不足/)
const privateModel = governancePlatform.savePersonalResource({ name: '宋的自接模型', type: '模型', description: '', status: '未连接',
  allowedUserIds: ['lin'], modelCapabilities: ['chat'] })!
assert(privateModel && !privateModel.allowedUserIds.length)
governancePlatform.setCurrentUser('lin')
assert(!governancePlatform.visibleResources.some(item => item.id === privateModel.id))
assert(!governancePlatform.saveResourceAssignments(privateModel.id, [inherited], 'admin'))
assert(!governance.transfer([privateModel.id], 'lin', true))
assert(governance.toggle(privateModel.id, false))
governancePlatform.setCurrentUser('song')
assert.equal(governancePlatform.savePersonalResource({ ...privateModel, status: '可用' }, privateModel.id)?.status, '停用')
governancePlatform.setCurrentUser('lin')
assert(governance.toggle(privateModel.id, true))
assert.equal(privateModel.status, '未连接')

assert(governance.saveConnector({ name: '示例连接器', type: 'MCP', endpoint: 'https://service.example.com/mcp', credentialMode: 'organization', credentialValue: 'fake-test-key' }))
const demoConnection = governance.connectors.find(item => item.name === '示例连接器')!
assert(demoConnection.credentialRef && !JSON.stringify(demoConnection).includes('fake-test-key'))
assert(!governancePlatform.saveResourceAssignments(demoConnection.id, [inherited], 'admin'))
assert(governanceAdmin.testConnection(demoConnection.id))
assert(governancePlatform.saveResourceAssignments(demoConnection.id, [inherited], 'admin'))
assert(governance.installPlugin({ kind: 'workbench', name: '验证工作台插件', version: '1.0.0', file: 'validation.tgz' }))
const installed = governancePlatform.workbenches.find(item => item.name === '验证工作台插件')!
assert(installed)
assert(governance.installPlugin({ kind: 'workbench', name: '验证工作台插件', version: '1.1.0', file: 'validation-update.tgz', targetId: installed.id }))
assert.equal(governance.pluginFor(installed.id)?.version, '1.1.0')
assert(governancePlatform.saveResourceAssignments(installed.id, [inherited], 'admin'))
assert(governance.toggle(installed.id, true))
governancePlatform.setCurrentUser('song')
assert(accessUnderGovernance.hasConnectorAccess(demoConnection.id))
assert(governancePlatform.assistantBindableResources.some(item => item.id === demoConnection.id))
assert(governancePlatform.setWorkbenchEntryEnabled(installed.id, true))
assert(governancePlatform.workbenchNavigationItems.some(item => item.id === installed.id))
assert(governancePlatform.visibleResources.some(item => item.id === 'tool-file-read'))
assert(!governancePlatform.visibleResources.some(item => item.id === 'tool-external-network'))
governancePlatform.setCurrentUser('lin')
assert(governance.toggle(installed.id, false) && governance.toggle(demoConnection.id, false))
assert(governancePlatform.capabilityMemberIds(installed.id, installed.allowedUserIds).includes('song'))
assert(governancePlatform.connectorAccess(demoConnection.id, 'song').hasUsePermission)
assert(governance.toggle(installed.id, true) && governance.toggle(demoConnection.id, true))
assert(governanceAdmin.testConnection(demoConnection.id))
const networkTool = { id: 'tool-external-network', kind: 'resource' } as const
const memberToolGrant = { subject: 'member', id: 'song', permission: 'use' } as const
const readTool = 'tool-file-read'
assert(!governancePlatform.setAssetDiscoverable(networkTool.id, true))
assert(!accessUnderGovernance.canRequest(networkTool))
assert(!accessUnderGovernance.submitRequest(networkTool, '旧入口不得提交工具申请'))
governancePlatform.assetAccessRequests.push({ id: 'old-tool-request', asset: { ...networkTool, type: '工具', name: '联网访问' },
  memberId: 'song', purpose: '旧数据', status: 'pending', submittedAt: new Date().toISOString() })
assert(!accessUnderGovernance.reviewQueue.some(item => item.id === 'old-tool-request'))
assert(accessUnderGovernance.reviewRequest('old-tool-request', 'approved', '').length > 0)
assert(!governancePlatform.resourceAccess(networkTool.id, 'song').hasUsePermission)
const toolGroup = governanceAdmin.saveGroup({ name: '工具试点组', description: '', enabled: true, memberIds: ['song'] })!
assert(toolGroup)
const groupToolGrant = { id: toolGroup, subject: 'group', permission: 'use' } as const
assert(governancePlatform.saveResourceAssignments(networkTool.id, [memberToolGrant, inherited, groupToolGrant], 'admin'))
assert.deepEqual(governancePlatform.resourceAccess(networkTool.id, 'song').sources, [
  '直接分配', `部门 · ${governancePlatform.organizationDepartments.find(item => item.id === parent)!.name}`, '分组 · 工具试点组',
])
assert(!governancePlatform.saveResourceAssignments(networkTool.id, [], 'admin', { expectedGrants: '[]' }))
governancePlatform.setCurrentUser('song')
assert(governancePlatform.visibleResources.some(item => item.id === 'tool-external-network'))
assert(!governancePlatform.saveResourceAssignments(networkTool.id, [], 'portal'))
governancePlatform.setCurrentUser('lin')
assert(governancePlatform.saveResourceAssignments(networkTool.id, [groupToolGrant], 'admin'))
assert.deepEqual(governancePlatform.resourceAccess(networkTool.id, 'song').sources, ['分组 · 工具试点组'])
assert(governancePlatform.saveResourceAssignments(networkTool.id, [memberToolGrant], 'admin'))
assert(governance.toggle(networkTool.id, false))
assert(governancePlatform.resourceAccess(networkTool.id, 'song').hasUsePermission)
assert(!governancePlatform.resourceAccess(networkTool.id, 'song').canUse)
assert(governance.toggle(networkTool.id, true))
assert(governancePlatform.resourceAccess(networkTool.id, 'song').canUse)
assert(governancePlatform.resourceAssignments(readTool).some(grant => grant.subject === 'everyone'))
upgradeSampleAuthorization(governancePlatform, readTool)
assert(governancePlatform.saveResourceAssignments(readTool, [], 'admin'))
assert(!governancePlatform.resourceAccess(readTool, 'song').hasUsePermission)
assert(!governancePlatform.saveResourceAssignments(readTool, [{ subject: 'everyone', id: '*', permission: 'use' }], 'admin'))
const legacyTool = governancePlatform.resources.find(item => item.type === '工具' && item.ownerId === 'lin')!
assert(governancePlatform.resourceAssignments(legacyTool.id).some(grant => grant.subject === 'member' && grant.id === 'lin'))
assert(governancePlatform.saveResourceAssignments(legacyTool.id, [], 'admin'))
assert(!governancePlatform.resourceAccess(legacyTool.id, 'lin').hasUsePermission)
governancePlatform.setCurrentUser('song')
await nextTick()
setActivePinia(createPinia())
const persistedGovernance = usePlatformStore()
assert(persistedGovernance.workbenchNavigationItems.some(item => item.id === installed.id))
assert(persistedGovernance.resourceAssignments(reviewAssistant.id).some(item => item.subject === 'department'))

// Portal phases 1–2: source-preserving access, complete copies, stale forms and real approvals.
storage.clear()
setActivePinia(createPinia())
const skillsPlatform = usePlatformStore()
const skillsAdmin = useOrganizationAdminStore()
const skillsGovernance = useResourceManagementStore()
const skillsAccess = useAssetAccessStore()
skillsPlatform.setCurrentUser('lin')
const skillDraft = { name: '技能闭环验收', type: '技能' as const, description: '核对交付物', status: '可用' as const,
  allowedUserIds: [], skillSlug: 'delivery-review', skillInstructions: '第一步：检查清单。\n第二步：输出差异。' }
const originalSkill = skillsPlatform.savePersonalResource(skillDraft)!
assert(originalSkill && skillsPlatform.resourceAccess(originalSkill.id).canEdit)
assert(skillsAccess.hasAccess({ id: originalSkill.id, kind: 'resource' }, 'lin'), 'Owner access does not require an admin catalog row')
assert(!skillsPlatform.savePersonalResource({ ...skillDraft, name: '重复标识' }), 'Slugs are unique per owner')
originalSkill.skillFiles = [{ name: 'references/checks.md', content: '附件原文\n必须保留。' }]
assert.equal(skillsGovernance.importPackage(JSON.stringify({ resources: [{ key: 'files-skill', type: '技能', name: '附件与扩展字段',
  instructions: '保留完整资料', skillFiles: originalSkill.skillFiles, vendorOptions: { mode: 'reference' } }] }), false), 1)
const importedFilesSkill = skillsPlatform.resources.find(item => item.packageKey === 'files-skill')!
assert.deepEqual(importedFilesSkill.skillFiles, originalSkill.skillFiles)
assert.deepEqual(importedFilesSkill.skillMetadata, { vendorOptions: { mode: 'reference' } })
assert(skillsPlatform.saveResourceAssignments(importedFilesSkill.id, [{ subject: 'member', id: 'song', permission: 'use' }], 'portal'))
originalSkill.dependencyIds = [importedFilesSkill.id]
Object.assign(originalSkill, { extensionPayload: { custom: ['preserve-me'] } })
const staleSkillDraft = JSON.parse(JSON.stringify(originalSkill))
const recipientGrant = { subject: 'member' as const, id: 'song', permission: 'use' as const }
assert(skillsPlatform.saveResourceAssignments(originalSkill.id, [recipientGrant], 'portal'))
skillsPlatform.setCurrentUser('song')
assert(skillsPlatform.resourceAccess(originalSkill.id).canUse)
assert(!skillsPlatform.resourceAccess(originalSkill.id).canEdit && !skillsPlatform.canCopySkill(originalSkill.id))
const usageView = skillsPlatform.visibleResources.find(item => item.id === originalSkill.id)!
assert(usageView && usageView.skillInstructions === undefined && usageView.skillFiles === undefined)
assert(!('extensionPayload' in usageView), 'Unknown package content must not leak through the usage projection')
assert(!skillsPlatform.copySkill(originalSkill.id))
assert(!skillsPlatform.savePersonalResource(skillDraft, originalSkill.id))
assert(!skillsPlatform.saveResourceAssignments(originalSkill.id, [], 'portal'))
const skillRecipientAssistant = skillsPlatform.savePersonalAssistant({ name: '技能接收者助理', description: '', instructions: '',
  resourceIds: [originalSkill.id], allowedUserIds: [] })!
assert(skillRecipientAssistant && skillsPlatform.assistantResourceBindings(skillRecipientAssistant.id)[0]?.status === '可用')
skillsPlatform.setCurrentUser('lin')
assert(skillsPlatform.saveResourceAssignments(originalSkill.id, [{ ...recipientGrant, permission: 'copy' }], 'portal'))
assert(skillsPlatform.savePersonalResource({ ...staleSkillDraft, skillInstructions: '原件更新后的正文' }, originalSkill.id))
assert.equal(skillsPlatform.resourceAssignments(originalSkill.id)[0]?.permission, 'copy', 'Stale configuration cannot overwrite new permission changes')
skillsPlatform.setCurrentUser('song')
const independentSkill = skillsPlatform.copySkill(originalSkill.id)!
assert(independentSkill && independentSkill.id !== originalSkill.id && independentSkill.ownerId === 'song')
assert.deepEqual(independentSkill.skillFiles, originalSkill.skillFiles)
assert.deepEqual((independentSkill as unknown as { extensionPayload: unknown }).extensionPayload, { custom: ['preserve-me'] })
assert.deepEqual(skillsPlatform.resourceAssignments(independentSkill.id), [])
independentSkill.skillFiles![0]!.content = '副本附件'
assert.equal(originalSkill.skillFiles[0]?.content, '附件原文\n必须保留。')
assert(skillsPlatform.savePersonalResource({ ...independentSkill, skillInstructions: '副本独立正文' }, independentSkill.id))
skillsPlatform.setCurrentUser('lin')
assert.equal(originalSkill.skillInstructions, '原件更新后的正文')
assert(skillsPlatform.saveResourceAssignments(originalSkill.id, [recipientGrant], 'portal'))
skillsPlatform.setCurrentUser('song')
assert(!skillsPlatform.canCopySkill(originalSkill.id) && skillsPlatform.resourceAccess(originalSkill.id).canUse)
assert(skillsPlatform.resourceAccess(independentSkill.id).canEdit)
skillsPlatform.setCurrentUser('lin')
assert(skillsPlatform.saveResourceAssignments(importedFilesSkill.id, [], 'portal'))
skillsPlatform.setCurrentUser('song')
assert(!skillsPlatform.resourceAccess(independentSkill.id).canUse, 'Copies must recheck their own dependency entitlements')
assert(skillsPlatform.visibleResources.find(item => item.id === independentSkill.id)?.unavailableReason?.includes('未授权'))
skillsPlatform.setCurrentUser('lin')
assert(skillsPlatform.saveResourceAssignments(importedFilesSkill.id, [{ subject: 'member', id: 'song', permission: 'use' }], 'portal'))
skillsPlatform.setCurrentUser('song')
const staleRecipient = { ...independentSkill }
skillsPlatform.setCurrentUser('lin')
assert(skillsPlatform.saveResourceAssignments(originalSkill.id, [], 'portal'))
skillsPlatform.setCurrentUser('song')
assert(!skillsPlatform.visibleResources.some(item => item.id === originalSkill.id))
assert(!skillsPlatform.copySkill(originalSkill.id))
assert.equal(independentSkill.skillInstructions, '副本独立正文')
assert.equal(skillsPlatform.assistantResourceBindings(skillRecipientAssistant.id)[0]?.status, '未授权')
assert(!skillsPlatform.assistantBindableResources.some(item => item.id === originalSkill.id))
assert(!skillsPlatform.savePersonalAssistant({ name: '越权绑定', description: '', instructions: '', resourceIds: [originalSkill.id], allowedUserIds: [] }))
skillsPlatform.setCurrentUser('lin')
assert(skillsPlatform.saveResourceAssignments(originalSkill.id, [{ ...recipientGrant, permission: 'copy' }], 'portal'))
assert(!skillsGovernance.toggle(originalSkill.id, false))
assert.equal(skillsPlatform.savePersonalResource({ ...originalSkill, status: '停用' }, originalSkill.id)?.status, '可用')
skillsPlatform.setCurrentUser('song')
assert(skillsPlatform.visibleResources.some(item => item.id === originalSkill.id && item.status === '可用'))
assert(skillsPlatform.canCopySkill(originalSkill.id) && skillsPlatform.resourceAccess(originalSkill.id).canUse)
assert.equal(skillsPlatform.assistantResourceBindings(skillRecipientAssistant.id)[0]?.status, '可用')
assert(skillsPlatform.resourceAccess(independentSkill.id).canUse)
skillsPlatform.setCurrentUser('lin')
assert(skillsGovernance.transfer([independentSkill.id], 'zhou', true))
skillsPlatform.setCurrentUser('song')
assert(!skillsPlatform.savePersonalResource(staleRecipient, independentSkill.id), 'The former owner cannot save a previously open form')
skillsPlatform.setCurrentUser('lin')

const legacySkill = skillsPlatform.resources.find(item => item.id === 'skill-summary')!
assert(skillsAdmin.saveRole({ name: '存量技能授权', kind: 'business', description: '', capabilityIds: [legacySkill.id], managementPermissions: [] }))
const legacyRole = skillsAdmin.roles.find(item => item.name === '存量技能授权')!
const legacyRoleId = legacyRole.id
assert(skillsAdmin.setCapabilityMembers(legacySkill.id, []))
skillsPlatform.organizationRoleAssignments.push({ memberId: 'zhou', roleId: legacyRoleId, capabilityIds: [legacySkill.id], version: legacyRole.version })
assert(!skillsPlatform.resourceAssignments(legacySkill.id).some(grant => grant.subject === 'member' && grant.id === 'zhou'), 'Role-only membership must not become a direct grant')
assert(skillsPlatform.saveResourceAssignments(legacySkill.id, skillsPlatform.resourceAssignments(legacySkill.id), 'admin'))
assert(skillsPlatform.resourceAccess(legacySkill.id, 'zhou').hasUsePermission)
assert(skillsAdmin.grantSources('zhou', legacySkill.id).includes('角色 · 存量技能授权'))
assert(skillsAdmin.setRoleEnabled(legacyRoleId, false))
assert(!skillsPlatform.resourceAccess(legacySkill.id, 'zhou').hasUsePermission, 'Disabling the original role removes its access after permission-modal migration')

const discoverySkill = skillsPlatform.resources.find(item => item.type === '技能' && item.scope === 'organization'
  && item.discoverable && !skillsAccess.hasAccess({ kind: 'resource', id: item.id }, 'song'))!
assert(discoverySkill)
assert(!skillsAccess.canRequest({ kind: 'resource', id: discoverySkill.id }))
assert(skillsPlatform.saveResourceAssignments(discoverySkill.id, [...skillsPlatform.resourceAssignments(discoverySkill.id),
  { subject: 'member', id: 'song', permission: 'use' }], 'admin'))
skillsPlatform.assetAccessRequests.push({ id: 'legacy-skill-approved', asset: {
  id: discoverySkill.id, kind: 'resource', type: '技能', name: discoverySkill.name,
}, memberId: 'song', purpose: '历史审批', status: 'approved', submittedAt: '2026-12-07T00:00:00Z' })
assert(skillsPlatform.resourceAccess(discoverySkill.id, 'song').hasUsePermission)
assert(!skillsPlatform.resourceAccess(discoverySkill.id, 'song').canCopy, 'A direct usage grant does not include copy permission')
assert(skillsPlatform.saveResourceAssignments(discoverySkill.id, skillsPlatform.resourceAssignments(discoverySkill.id).filter(grant => !(grant.subject === 'member' && grant.id === 'song')), 'admin'))
assert(!skillsAccess.hasAccess({ kind: 'resource', id: discoverySkill.id }, 'song'), 'An old approved request never reinstates revoked access')
await nextTick()
const persistedSkillCount = skillsPlatform.resources.length
setActivePinia(createPinia())
const restoredSkills = usePlatformStore()
useOrganizationAdminStore()
assert.equal(restoredSkills.resources.length, persistedSkillCount)
assert(!restoredSkills.resourceAccess(legacySkill.id, 'zhou').hasUsePermission)
assert(!restoredSkills.resourceAccess(discoverySkill.id, 'song').hasUsePermission)
assert.equal(restoredSkills.resources.find(item => item.id === independentSkill.id)?.skillInstructions, '副本独立正文')
assert.equal(restoredSkills.resources.find(item => item.id === independentSkill.id)?.ownerId, 'zhou')

const managedExtensionAccess = useAssetAccessStore()
const extensionAdmin = useOrganizationAdminStore()
restoredSkills.setCurrentUser('song')
assert(!managedExtensionAccess.activateDemo(ontology))
restoredSkills.setCurrentUser('lin')
const extensionGroupDraft = { name: '能力扩展试用组', description: '', enabled: true, memberIds: ['song'] }
const extensionGroup = extensionAdmin.saveGroup(extensionGroupDraft)!
assert(extensionGroup)
const extensionGrants = [
  { subject: 'member', id: financeRecipient, permission: 'use' },
  { subject: 'department', id: 'department-customer', permission: 'use' },
  { subject: 'group', id: extensionGroup, permission: 'use' },
] as const
assert(!restoredSkills.saveResourceAssignments(ontology.id, [...extensionGrants], 'portal'))
assert(!restoredSkills.saveResourceAssignments(ontology.id, [...extensionGrants], 'admin'))
usePluginPackageImportsStore().retryInstallation('plugin-sample-ontology')
assert(!restoredSkills.saveResourceAssignments(ontology.id, [{ ...extensionGrants[0], permission: 'copy' }], 'admin'))
assert(restoredSkills.saveResourceAssignments(ontology.id, [...extensionGrants], 'admin'))
assert(managedExtensionAccess.hasAccess(ontology, 'song'))
assert(managedExtensionAccess.hasAccess(ontology, 'zhou'), 'Department grants cover subordinate departments')
assert.deepEqual(restoredSkills.capabilityGrantSources(ontology.id, 'song'), ['部门 · 市场与客户中心', '分组 · 能力扩展试用组'])
assert(!managedExtensionAccess.hasAccess(ontology, financeOwner))
assert(useResourceManagementStore().grantsForGroup(extensionGroup).some(item => item.id === ontology.id))
assert(extensionAdmin.saveGroup({ ...extensionGroupDraft, enabled: false }, extensionGroup))
assert(managedExtensionAccess.hasAccess(ontology, 'song'), 'A valid department grant survives group suspension')
assert(restoredSkills.saveResourceAssignments(ontology.id, [extensionGrants[0]], 'admin'))
assert(!restoredSkills.saveResourceAssignments(ontology.id, [...extensionGrants], 'admin', { expectedGrants: JSON.stringify(extensionGrants) }))
assert(!managedExtensionAccess.hasAccess(ontology, 'song'), 'Revoked access stays unavailable')
restoredSkills.setCurrentUser('song')
assert(!managedExtensionAccess.activateDemo(ontology) && !managedExtensionAccess.submitRequest(ontology, '使用本体引擎'))
restoredSkills.setCurrentUser('lin')
assert.deepEqual(restoredSkills.resourceAssignments(knowledgeEngine.id), [{ subject: 'everyone', id: '*', permission: 'use' }])
upgradeSampleAuthorization(restoredSkills, knowledgeEngine.id)
assert(restoredSkills.saveResourceAssignments(knowledgeEngine.id, [], 'admin'))
assert(!managedExtensionAccess.hasAccess(knowledgeEngine, 'song'))
assert(restoredSkills.organizationChanges.some(item => item.targetId === ontology.id && item.action === '更新资源使用权限'))
await nextTick()
setActivePinia(createPinia())
const persistedExtensionAccess = useAssetAccessStore()
assert(persistedExtensionAccess.hasAccess(ontology, financeRecipient))
assert(!persistedExtensionAccess.hasAccess(ontology, 'song'))
assert(!persistedExtensionAccess.hasAccess(knowledgeEngine, 'song'))
assert(!persistedExtensionAccess.canActivateDemo(workflow), 'Unassigned extensions cannot be activated')

console.log('Admin regression checks passed, including portal phases 1–2: access sources, skill creation, usage-only projection, complete independent copies, stale forms, ownership transfer, revocation, disablement, direct assignment and in-memory snapshots.')
await import('./portal-assets-regression')
await import('./assistant-sharing-runtime-regression')
await import('./personal-automations-regression')
await import('./organization-import-regression')
await import('./business-asset-import-regression')
await import('./plugin-package-import-regression')
await import('./plugin-directory-regression')
await import('./capability-removal-regression')
await import('./knowledge-mcp-regression')
await import('./grant-members-regression')
await import('./edit-protection-regression')
await import('./member-resources-regression')
await import('./enterprise-configuration-regression')
await import('./theme-colors-regression')
await import('./role-permissions-regression')
await import('./workspace-transfer-regression')
await import('./conversation-attachments-regression')
await import('./agent-resource-lifecycle-regression')
await import('./connector-accounts-regression')
