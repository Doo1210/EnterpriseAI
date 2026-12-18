import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { pluginFeatureId, pluginImportExample, readPluginPackage } from '@/pluginPackage'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { useResourceManagementStore } from '@/stores/resourceManagement'

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const platform = usePlatformStore()
const imports = usePluginPackageImportsStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const access = useAssetAccessStore()
const sample = readPluginPackage(pluginImportExample)
assert.equal(sample.features.length, 1)
assert(sample.plugins?.some(entry => entry.requires.length > 0))
const example = readPluginPackage(JSON.stringify({ ...sample, plugins: undefined, features: [
  { id: 'project-api', type: '连接器', name: '交付项目 API', description: '配置项目服务连接。' },
  { id: 'delivery-check', type: '工具', name: '交付清单检查工具', description: '检查交付清单。', requires: ['project-api'] },
  { id: 'delivery-workbench', type: '工作台', name: '交付检查工作台', description: '查看交付检查记录。', requires: ['delivery-check'], optional: ['delivery-extension'] },
  { id: 'delivery-extension', type: '能力扩展', name: '交付资料扩展', description: '管理交付资料。' },
] }))
assert.deepEqual(readPluginPackage(JSON.stringify(example).replace('能力扩展', '资源扩展')), example)
const [connectorFeature, toolFeature, workbenchFeature, extensionFeature] = example.features
const provider = { ...example, id: 'test-runtime', name: '交付项目 API 插件', features: [connectorFeature!] }
const connector = pluginFeatureId(provider.id, connectorFeature!.id)
const toolBundle = { ...example, id: 'delivery-tool', name: '交付清单检查工具插件', features: [{ ...toolFeature!, requires: [connector] }] }
const tool = pluginFeatureId(toolBundle.id, toolFeature!.id)
const extensionBundle = { ...example, id: 'delivery-extension', name: '交付资料扩展插件', features: [extensionFeature!] }
const extension = pluginFeatureId(extensionBundle.id, extensionFeature!.id)
const pack = {
  ...sample,
  dependencies: [{ id: provider.id, versions: ['1.0.0'] }],
  features: [{ ...workbenchFeature!, requires: [tool], optional: [extension] }],
}
const workbench = pluginFeatureId(pack.id, workbenchFeature!.id)
const grant = [{ subject: 'member' as const, id: 'zhou', permission: 'use' as const }]

const cycle = { ...example, features: example.features.map(item => item.id === 'project-api' ? { ...item, requires: ['delivery-workbench'] } : item) }
assert.throws(() => readPluginPackage(JSON.stringify(cycle)), /交付项目 API.*交付检查工作台/)
assert.throws(() => imports.importPackage(example), /一个能力应用实例/)
assert(!admin.plugins.some(item => item.id === example.id))
assert(imports.importPackage(pack).pendingInstallation)
assert(!platform.sharingTarget(workbench))
assert.throws(() => imports.retryInstallation(pack.id), /test-runtime.*1\.0\.0/)

imports.importPackage(provider)
imports.importPackage(toolBundle)
imports.importPackage(extensionBundle)
const write = demoStorage.set
demoStorage.set = () => { throw new Error('quota exceeded') }
try {
  assert.throws(() => imports.retryInstallation(pack.id), /原有数据已保留/)
  assert(!platform.sharingTarget(workbench))
} finally {
  demoStorage.set = write
}

assert(!imports.retryInstallation(pack.id).pendingInstallation)
const firstInstallation = admin.visibleChanges.find(item => item.targetId === pack.id && item.action === '安装并登记插件包')
assert.equal(firstInstallation?.before, '无')
assert.equal(firstInstallation?.after, pack.version)
assert.equal(platform.sharingTarget(connector)?.kind, 'connector')
assert.equal(platform.sharingTarget(tool)?.kind, 'tool')
assert.equal(platform.sharingTarget(workbench)?.kind, 'workbench')
assert.equal(platform.sharingTarget(extension)?.kind, 'extension')
for (const [id, bundle] of [[connector, provider], [tool, toolBundle], [workbench, pack], [extension, extensionBundle]] as const) {
  assert.deepEqual(management.sourcePluginsFor(id).map(item => item.id), [bundle.id])
  assert.equal(management.sourceBundleFor(id)?.version, bundle.version)
}
assert.deepEqual(imports.importPackage(pack).capabilityIds, [workbench])
assert(!management.toggle(workbench, true))
assert.match(platform.organizationResourceIssues(workbench, 'enable').join('；'), /交付清单检查工具.*交付项目 API/)
assert.match(platform.organizationResourceIssues(connector, 'enable').join('；'), /缺少有效的目标地址/)
assert(!platform.saveResourceAssignments(connector, grant, 'admin'))
assert(admin.saveConnection({ name: '交付项目 API', endpoint: 'https://delivery.example.com/api', type: '业务 API', credentialMode: 'none' }, connector))
assert(admin.setConnectionEnabled(connector, true))
assert.match(platform.organizationResourceIssues(tool, 'enable').join('；'), /交付项目 API.*待检测/)
assert(admin.testConnection(connector))
assert(management.toggle(tool, true))
assert(management.toggle(workbench, true))
assert.match(platform.optionalDeploymentIssues(workbench).join('；'), /交付资料扩展.*停用/)
assert(platform.saveResourceAssignments(workbench, grant, 'admin'))
assert.match(platform.memberDeploymentIssues(workbench, 'zhou').join('；'), /交付清单检查工具/)
assert(!access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(platform.saveResourceAssignments(tool, grant, 'admin'))
assert(platform.saveResourceAssignments(connector, grant, 'admin'))
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(management.toggle(extension, true))
assert(platform.saveResourceAssignments(extension, grant, 'admin'))
assert(access.hasAccess({ kind: 'extension', id: extension }, 'zhou'))

const incompatible = { ...pack, version: '2.0.0', dependencies: [{ id: provider.id, versions: ['2.0.0'] }] }
assert.throws(() => imports.importPackage(incompatible), /当前版本 1\.0\.0，需要 2\.0\.0/)
assert.equal(admin.plugins.find(item => item.id === pack.id)?.version, pack.version)
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(admin.setPluginEnabled(provider.id, false))
assert(!access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(!platform.saveResourceAssignments(workbench, [...grant, { ...grant[0]!, id: 'chen' }], 'admin'))
assert(admin.setPluginEnabled(provider.id, true, { simulate: true }))
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))

const rekeyed = { ...pack, version: '1.1.0', features: [{ ...pack.features[0]!, id: 'another-workbench' }] }
assert.throws(() => imports.importPackage(rekeyed), /沿用已登记的能力应用实例标识/)
assert.equal(management.sourceBundleFor(workbench)?.version, pack.version)
const compatible = { ...pack, version: '1.1.0',
  plugins: [...sample.plugins!, { id: 'notification', name: '结果通知', requires: ['delivery-rules'] }],
}
const updated = imports.importPackage(compatible, '交付检查功能包-1.1.0.json')
assert.equal(updated.version, compatible.version)
assert.equal(updated.sourceFile, '交付检查功能包-1.1.0.json')
assert.deepEqual(Object.keys(updated.packageManifests ?? {}), [compatible.version])
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert.equal(admin.connections.find(item => item.id === connector)?.endpoint, 'https://delivery.example.com/api')
assert(access.hasAccess({ kind: 'extension', id: extension }, 'zhou'))
assert.equal(management.sourceBundleFor(extension)?.version, extensionBundle.version)
assert.equal(management.sourceBundleFor(workbench)?.version, compatible.version)
assert.equal(imports.importPackage(compatible).version, compatible.version)
assert.equal(platform.workbenches.filter(item => item.id === workbench).length, 1)
const upgradedBundle = management.sourceBundleFor(workbench)!
assert.deepEqual(management.bundleAuthorization(workbench, upgradedBundle), { authorizedVersion: pack.version, pendingMemberIds: ['zhou'] })
assert.equal(management.portalCardVersion({ id: workbench }), pack.version)
const expanded = [...grant, { ...grant[0]!, id: 'lin' }]
assert(platform.needsAuthorizationUpgrade(workbench))
assert(!platform.saveResourceAssignments(workbench, expanded, 'admin'))
assert(!admin.setCapabilityMembers(workbench, ['zhou', 'lin']))
assert(!admin.canAssignGroups(workbench))
assert.deepEqual(platform.bundleAuthorizedMemberIds(workbench), ['zhou'])
assert(!platform.upgradeBundleAuthorization(workbench, pack.id, compatible.version, ['lin', 'zhou']))

const seeded = admin.plugins.find(item => item.id === 'plugin-documents')!
const seededTool = platform.resources.find(item => item.id === 'tool-sheet')!
assert.deepEqual(management.sourcePluginsFor(seededTool.id).map(item => item.id), [seeded.id])
const seededUpdate = readPluginPackage(JSON.stringify({ ...example, id: seeded.id, name: seeded.name, version: '1.2.0',
  features: [{ id: seededTool.id, name: seededTool.name, description: seededTool.description, type: '工具' }],
}))
assert.deepEqual(imports.importPackage(seededUpdate).capabilityIds, [seededTool.id])
assert.equal(platform.resources.filter(item => item.id === seededTool.id).length, 1)
assert.deepEqual(management.sourcePluginsFor(seededTool.id).map(item => item.id), [seeded.id])

await nextTick()
const storedPluginData = JSON.parse(demoStorage.get('ai-worker-platform-prototype-v2')!) as {
  organizationPlugins: (AdminPlugin & { memberAuthorizationVersions?: Record<string, string> })[]
}
const legacyBundle = storedPluginData.organizationPlugins.find(item => item.id === pack.id)!
assert.equal(legacyBundle.authorizedVersion, pack.version)
delete legacyBundle.authorizedVersion
legacyBundle.memberAuthorizationVersions = { zhou: pack.version, lin: compatible.version, song: '0.9.0' }
demoStorage.set('ai-worker-platform-prototype-v2', JSON.stringify(storedPluginData))
setActivePinia(createPinia())
assert.equal(useOrganizationAdminStore().plugins.find(item => item.id === pack.id)?.version, compatible.version)
const restoredPlatform = usePlatformStore()
const restoredManagement = useResourceManagementStore()
const restoredBundle = restoredManagement.sourceBundleFor(workbench)!
assert.equal(restoredBundle.id, pack.id)
assert.deepEqual(restoredManagement.bundleAuthorization(workbench, restoredBundle), { authorizedVersion: pack.version, pendingMemberIds: ['zhou'] })
assert(!('memberAuthorizationVersions' in restoredBundle))
assert(!restoredPlatform.upgradeBundleAuthorization(workbench, pack.id, pack.version, ['zhou']))
restoredPlatform.setCurrentUser('zhou')
assert(!restoredPlatform.upgradeBundleAuthorization(workbench, pack.id, compatible.version, ['zhou']))
restoredPlatform.setCurrentUser('lin')
assert(restoredPlatform.upgradeBundleAuthorization(workbench, pack.id, compatible.version, ['zhou']))
assert.equal(restoredManagement.portalCardVersion({ id: workbench }), compatible.version)
assert.deepEqual(restoredManagement.bundleAuthorization(workbench, restoredManagement.sourceBundleFor(workbench)!),
  { authorizedVersion: compatible.version, pendingMemberIds: [] })
assert.deepEqual(restoredPlatform.organizationChanges.find(item => item.action === '升级授权版本')?.relatedIds, [pack.id, 'zhou'])
assert(!restoredPlatform.needsAuthorizationUpgrade(workbench))
assert(restoredPlatform.saveResourceAssignments(workbench, expanded, 'admin'))
assert.deepEqual(restoredPlatform.bundleAuthorizedMemberIds(workbench), ['lin', 'zhou'])
assert(!restoredPlatform.upgradeBundleAuthorization(workbench, pack.id, compatible.version, ['lin', 'zhou']))
assert(useAssetAccessStore().hasAccess({ kind: 'extension', id: extension }, 'zhou'))
assert(useAssetAccessStore().hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))

const nextVersion = '1.2.0'
usePluginPackageImportsStore().importPackage({ ...compatible, version: nextVersion })
const nextBundle = restoredManagement.sourceBundleFor(workbench)!
assert.equal(restoredManagement.bundleAuthorization(workbench, nextBundle).authorizedVersion, compatible.version)
assert(!restoredPlatform.saveResourceAssignments(workbench, [], 'admin'))
assert(restoredPlatform.upgradeBundleAuthorization(workbench, pack.id, nextVersion, ['lin', 'zhou']))
assert(restoredPlatform.saveResourceAssignments(workbench, [], 'admin'))
await nextTick()
assert.equal(restoredManagement.sourceBundleFor(workbench)?.authorizedVersion, nextVersion)
assert(restoredPlatform.saveResourceAssignments(workbench, grant, 'admin'))
assert.deepEqual(restoredManagement.bundleAuthorization(workbench, restoredManagement.sourceBundleFor(workbench)!), { authorizedVersion: nextVersion, pendingMemberIds: [] })
console.log('Plugin manifest import passed: deferred installation, atomic registration, four catalogs, dependency checks, direct replacement, stable grants and snapshot restoration.')
