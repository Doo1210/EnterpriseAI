import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { demoStorage } from '@/demoStorage'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { upgradeSampleAuthorization } from './upgradeSampleAuthorization'

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const platform = usePlatformStore()
const imports = usePluginPackageImportsStore()
const management = useResourceManagementStore()
const access = useAssetAccessStore()

const configured = platform.savePersonalAssistant({
  name: '停用后恢复', description: '', instructions: '', allowedUserIds: [],
  resourceIds: ['tool-file-read', 'connection-mcp-files', 'knowledge-design'],
})!
assert(configured)
const bindings = [...configured.resourceIds]
for (const id of ['tool-file-read', 'connection-mcp-files', 'knowledge', 'workbench-ao']) {
  const members = platform.bundleAuthorizedMemberIds(id)
  assert(members.length > 0)
  const grants = platform.resourceGrantSnapshot(id)
  const source = platform.sourceBundleFor(id)
  const visible = (member: string) => {
    if (id === 'tool-file-read') return platform.catalogResourcesFor(member, '工具').some(item => item.id === id)
    if (id === 'connection-mcp-files') return access.connectorDirectoryFor(member, false).some(item => item.id === id)
    if (id === 'knowledge') return access.extensionDirectoryFor(member).some(item => item.id === id)
    return platform.workbenchDirectoryFor(member).some(item => item.id === id)
  }
  const before = members.filter(visible)
  assert(before.length, id)
  assert(management.toggle(id, false), id)
  assert(platform.capabilitySuspended(id))
  assert.deepEqual(members.filter(visible), before)
  assert(!platform.users.some(user => !members.includes(user.id) && visible(user.id)))
  assert.equal(platform.resourceGrantSnapshot(id), grants)
  assert.deepEqual(platform.bundleAuthorizedMemberIds(id), members)
  assert(platform.sharingTarget(id))
  if (id === 'knowledge') {
    assert(access.extensionDirectory.some(item => item.id === id && item.suspended && !item.entryEnabled))
    assert(!access.canOpenExtension(id))
    assert(!access.libraryMenu.some(item => item.type === '知识'))
    const settings = JSON.stringify(platform.currentUser.extensionEntrySettings)
    access.setExtensionEntryEnabled(id, false)
    access.setExtensionEntryEnabled(id, true)
    assert.equal(JSON.stringify(platform.currentUser.extensionEntrySettings), settings)
    assert(!platform.assistantBindableResources.some(item => item.type === '知识'))
    assert(!platform.runtimeBinding('knowledge-design').canUse)
    assert(!platform.canUseKnowledgeEngine(before[0]))
    assert(!platform.catalogResourcesFor(before[0]!, '知识').length)
    assert(platform.installedExtensions.some(item => item.id === id))
  } else if (id === 'workbench-ao') {
    assert(platform.workbenchDirectoryItems.some(item => item.id === id && item.suspended && !item.canOpen))
    assert(!platform.workbenchEntryEnabled(id))
    assert(!platform.setWorkbenchEntryEnabled(id, true))
    assert(!platform.setWorkbenchEntryEnabled(id, false))
    assert(!platform.workbenchNavigationItems.some(item => item.id === id))
    assert(!platform.openableWorkbenches.some(item => item.id === id))
  } else {
    assert(!platform.runtimeBinding(id, before[0]).canUse)
    assert(!platform.assistantBindableResources.some(item => item.id === id))
    if (id === 'connection-mcp-files') {
      assert(!access.hasConnectorAccess('mcp-files'))
      assert(access.mcpDirectory.some(item => item.id === id && item.suspended))
      assert(access.connectorDirectory.some(item => item.id === id && item.suspended))
      assert.deepEqual(access.connectorTools(id), [])
    } else assert(platform.catalogResources.some(item => item.id === id && item.status === '停用'))
  }
  const saved = platform.savePersonalAssistant({ ...configured, instructions: '只修改人格' }, configured.id)
  assert.deepEqual(saved?.resourceIds, bindings)
  assert.match(platform.removeCapabilityInstance(id), new RegExp('已授权 ' + members.length + ' 人'))
  assert.equal(platform.sourceBundleFor(id), source)
  assert(management.toggle(id, true), id)
  assert(!platform.capabilitySuspended(id))
  if (id === 'knowledge') assert(access.canOpenExtension(id))
  if (id === 'workbench-ao') assert(platform.workbenchNavigationItems.some(item => item.id === id))
  assert(bindings.every(binding => platform.runtimeBinding(binding).canUse))
  assert.equal(platform.resourceGrantSnapshot(id), grants)
  assert.deepEqual(members.filter(visible), before)
  assert.deepEqual(platform.bundleAuthorizedMemberIds(id), members)
}
assert(platform.setWorkbenchEntryEnabled('workbench-ao', false))
assert(management.toggle('workbench-ao', false))
assert(management.toggle('workbench-ao', true))
assert(!platform.workbenchEntryEnabled('workbench-ao'), '原本关闭的入口不应被开启')
assert(platform.setWorkbenchEntryEnabled('workbench-ao', true))
assert(!management.remove('connection-mcp-files'))
assert(platform.capabilityRemovalIssue('connection-model-deepseek'))
assert(platform.capabilityRemovalIssue('ontology'))

const tool = 'tool-file-write'
platform.setCurrentUser('zhou')
assert.match(platform.removeCapabilityInstance(tool), /无权/)
platform.setCurrentUser('lin')
assert.equal(platform.capabilityRemovalIssue(tool), '')
// An authorization granted while the confirmation is open must block the submit.
assert(platform.saveResourceAssignments(tool, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin'))
assert.match(platform.removeCapabilityInstance(tool), /已授权 1 人/)
const recipient = platform.users.find(user => user.id === 'zhou')!
const previous = platform.resourceGrantSnapshot(tool)
recipient.status = 'disabled'
assert.equal(platform.bundleAuthorizedMemberIds(tool).length, 0)
assert.match(platform.removeCapabilityInstance(tool), /仍有授权记录/)
assert(!platform.revokeAllResourceGrants(tool, previous))
assert(platform.revokeAllResourceGrants(tool, platform.resourceGrantSnapshot(tool)))
recipient.status = 'active'
assert(!platform.resourceAccess(tool, recipient.id).hasUsePermission)

imports.retryInstallation('plugin-sample-ontology')
assert(platform.saveResourceAssignments('ontology', [], 'admin'))
upgradeSampleAuthorization(platform, 'knowledge')
assert(platform.saveResourceAssignments('knowledge', [], 'admin'))
const libraries = platform.resources.filter(item => item.type === '知识')
const records = platform.workbenches.find(item => item.id === 'workbench-inventory')!.records
assert(records.length)
for (const id of [tool, 'connection-business', 'ontology', 'workbench-inventory', 'knowledge']) {
  const source = platform.sourceBundleFor(id)!
  assert(source)
  const { version, loadStatus, enabled } = source
  const directory = JSON.stringify(platform.pluginDirectory)
  const count = platform.organizationPlugins.length
  assert.equal(platform.removeCapabilityInstance(id), '')
  assert(!platform.sharingTarget(id))
  assert(!platform.sourceBundleFor(id))
  assert.equal(platform.organizationPlugins.length, count)
  assert.equal(platform.organizationPlugins.find(item => item.id === source.id), source)
  assert.equal(source.version, version)
  assert.equal(source.enabled, enabled)
  assert.equal(source.loadStatus, loadStatus)
  assert.equal(source.removedCapability?.id, id)
  assert.equal(JSON.stringify(platform.pluginDirectory), directory)
  assert(platform.removeCapabilityInstance(id))
}
assert(!platform.agentDirectories.some(item => item.extensionId === 'ontology'))
assert.deepEqual(platform.resources.filter(item => item.type === '知识'), libraries)
const extension = platform.organizationPlugins.find(item => item.removedCapability?.id === 'ontology')!
imports.importPackage({ ...extension.packageManifests![extension.version]!, version: '2.0.0' })
assert.equal(platform.installedExtensions.filter(item => item.id === 'ontology').length, 1)
assert.deepEqual(platform.bundleAuthorizedMemberIds('ontology'), [])
const bundle = platform.organizationPlugins.find(item => item.removedCapability?.id === 'workbench-inventory')!
const feature = bundle.removedCapability!
imports.importPackage({
  format: 'ai-worker-plugin/v1', id: bundle.id, name: bundle.name, description: bundle.description,
  deliveryType: 'Bundle', version: '2.0.0', dependencies: [],
  features: [{ ...feature, description: bundle.description, requires: [], optional: [] }],
})
const registered = platform.workbenches.find(item => item.id === feature.id)!
assert.deepEqual(registered.records, records)
assert.equal(registered.status, 'disabled')
assert.deepEqual(platform.bundleAuthorizedMemberIds(feature.id), [])
assert(platform.capabilityDataSummary(feature.id).includes('业务记录'))
assert.equal(platform.removeCapabilityInstance(feature.id, true), '')
imports.importPackage({ ...platform.organizationPlugins.find(item => item.id === bundle.id)!.packageManifests!['2.0.0']!, version: '3.0.0' })
assert.deepEqual(platform.workbenches.find(item => item.id === feature.id)!.records, [])
assert(platform.extensionDirectoryItems('ontology', '').length)
assert.equal(platform.removeCapabilityInstance('ontology', true), '')
assert(!platform.extensionDirectoryItems('ontology', '').length)
assert(![...platform.extensionInstances.values()].some(item => item.extensionId === 'ontology'))

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const fresh = usePlatformStore()
assert(fresh.extensionDirectoryItems('ontology', '').length)
for (const id of ['tool-file-read', 'connection-demo-plm-engineering', 'workbench-ao']) {
  if (fresh.needsAuthorizationUpgrade(id)) {
    assert(!fresh.revokeAllResourceGrants(id, fresh.resourceGrantSnapshot(id)))
    upgradeSampleAuthorization(fresh, id)
  }
  assert(fresh.revokeAllResourceGrants(id, fresh.resourceGrantSnapshot(id)), id)
  assert(fresh.sharingTarget(id))
  assert.equal(fresh.resourceGrantSnapshot(id), '', id)
  assert.equal(fresh.removeCapabilityInstance(id), '')
  assert(!fresh.sharingTarget(id))
}
const personal = fresh.resources.filter(item => item.type === '知识' && item.scope !== 'organization')
assert(personal.length && fresh.capabilityDataSummary('knowledge').includes('企业知识库'))
assert(fresh.removeCapabilityInstance('knowledge', true))
upgradeSampleAuthorization(fresh, 'knowledge')
assert(fresh.revokeAllResourceGrants('knowledge', fresh.resourceGrantSnapshot('knowledge')))
assert.equal(fresh.removeCapabilityInstance('knowledge', true), '')
assert.deepEqual(fresh.resources.filter(item => item.type === '知识'), personal)
console.log('Capability lifecycle passed: portal suspension, grants, stale confirmation, retained plugins, optional data deletion.')
