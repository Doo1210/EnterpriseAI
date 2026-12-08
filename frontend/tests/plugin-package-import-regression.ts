import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { pluginFeatureId, pluginImportExample, readPluginPackage } from '@/pluginPackage'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { useResourceManagementStore } from '@/stores/resourceManagement'

localStorage.setItem('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const platform = usePlatformStore()
const imports = usePluginPackageImportsStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const access = useAssetAccessStore()
const example = readPluginPackage(pluginImportExample)
const provider = readPluginPackage(JSON.stringify({ ...example, id: 'test-runtime', name: '验收运行底座', deliveryType: 'Plugin', features: [] }))
const pack = readPluginPackage(JSON.stringify({ ...example, dependencies: [{ id: provider.id, versions: ['1.0.0'] }] }))
const featureId = (key: string) => pluginFeatureId(pack.id, key)
const connector = featureId('project-api')
const tool = featureId('delivery-check')
const workbench = featureId('delivery-workbench')
const extension = featureId('delivery-extension')
const grant = [{ subject: 'member' as const, id: 'zhou', permission: 'use' as const }]

const cycle = { ...pack, features: pack.features.map(item => item.id === 'project-api' ? { ...item, requires: ['delivery-workbench'] } : item) }
assert.throws(() => readPluginPackage(JSON.stringify(cycle)), /交付项目 API.*交付检查工作台/)
assert(imports.importPackage(pack).pendingInstallation)
assert(!platform.sharingTarget(workbench))
assert.throws(() => imports.activateVersion(pack.id, pack.version), /test-runtime.*1\.0\.0/)

imports.importPackage(provider)
const write = localStorage.setItem
localStorage.setItem = () => { throw new Error('quota exceeded') }
try {
  assert.throws(() => imports.activateVersion(pack.id, pack.version), /原有数据已保留/)
  assert(!platform.sharingTarget(tool))
} finally {
  localStorage.setItem = write
}

assert(!imports.activateVersion(pack.id, pack.version).pendingInstallation)
assert.equal(platform.sharingTarget(connector)?.kind, 'connector')
assert.equal(platform.sharingTarget(tool)?.kind, 'tool')
assert.equal(platform.sharingTarget(workbench)?.kind, 'workbench')
assert.equal(platform.sharingTarget(extension)?.kind, 'extension')
assert.equal(imports.importPackage(pack).capabilityIds.length, 4)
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
assert.equal(imports.importPackage(incompatible).version, pack.version)
assert.throws(() => imports.activateVersion(incompatible.id, incompatible.version), /当前版本 1\.0\.0，需要 2\.0\.0/)
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(admin.setPluginEnabled(provider.id, false))
assert(!access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
assert(!platform.saveResourceAssignments(workbench, [...grant, { ...grant[0]!, id: 'chen' }], 'admin'))
assert(admin.setPluginEnabled(provider.id, true, { simulate: true }))
assert(access.hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))

const compatible = { ...pack, version: '1.1.0', features: pack.features.filter(item => item.id !== 'delivery-extension') }
imports.importPackage(compatible)
imports.activateVersion(compatible.id, compatible.version)
assert(!access.hasAccess({ kind: 'extension', id: extension }, 'zhou'))
imports.activateVersion(pack.id, pack.version)
assert(access.hasAccess({ kind: 'extension', id: extension }, 'zhou'))
await nextTick()
setActivePinia(createPinia())
assert(useAssetAccessStore().hasAccess({ kind: 'extension', id: extension }, 'zhou'))
assert(useAssetAccessStore().hasAccess({ kind: 'workbench', id: workbench }, 'zhou'))
console.log('Plugin manifest import passed: staged install, atomic registration, four catalogs, required and optional dependencies, grants, version switching and reload.')
