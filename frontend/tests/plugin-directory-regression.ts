import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { groupPath, installationStatuses, pluginStatus } from '@/pluginDirectory'
import { comparePluginVersions, readPluginDelivery, pluginDeliveryExample, pluginImportExample } from '@/pluginPackage'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
const testPinia = createPinia()
setActivePinia(testPinia)
const state = usePlatformStore()
const admin = useOrganizationAdminStore()
const imports = usePluginPackageImportsStore()
const where = (id: string) => state.pluginDirectory.groups.find(group => group.pluginIds.includes(id))?.id
const get = (id: string) => state.organizationPlugins.find(item => item.id === id)!
const status = (id: string) => pluginStatus(get(id), state.organizationPlugins)
const installations = (id: string) => admin.visibleChanges.filter(change =>
  change.targetType === 'plugin' && change.targetId === id && change.action === '安装并登记插件包')
for (const plugin of admin.plugins) {
  const records = installations(plugin.id)
  assert.equal(records.length, plugin.pendingInstallation ? 0 : 1, plugin.id)
  if (plugin.pendingInstallation) continue
  const first = records[0]!
  assert.equal(first.before, '无')
  assert.equal(first.after, plugin.previousVersions?.[0] ?? plugin.version, plugin.id)
  assert.deepEqual(first.relatedIds, plugin.capabilityIds)
  assert(first.actor && Number.isFinite(Date.parse(first.at)))
}
assert.deepEqual(installationStatuses, ['已安装', '待安装', '异常'])
assert.deepEqual(state.installedExtensions.map(item => item.id), ['knowledge'])
for (const id of ['ontology', 'workflow']) {
  const bundle = 'plugin-sample-' + id
  assert.equal(status(bundle), '待安装')
  assert.equal(get(bundle).packageManifests?.[get(bundle).version]?.features[0]?.type, '能力扩展')
  assert.deepEqual(get(bundle).capabilityIds, [])
  assert.equal(state.sourceBundleFor(id), undefined)
  assert(!admin.canVisitAdmin('admin-agent-directory', id))
  imports.retryInstallation(bundle)
  assert.equal(status(bundle), '已安装')
  assert.equal(state.sourceBundleFor(id)?.id, bundle)
  assert.equal(state.installedExtensions.filter(item => item.id === id).length, 1)
  assert.equal(installations(bundle).length, 1)
  assert(admin.canVisitAdmin('admin-agent-directory', id))
}
const packing = 'plugin-sample-packing-check'
const drawing = 'plugin-sample-drawing-compare'
const receiving = 'plugin-sample-receiving'
const equipment = 'plugin-sample-inspection-equipment'
const measurement = 'plugin-sample-measurement-check'
assert.deepEqual([packing, drawing, receiving, equipment, measurement].map(status), ['待安装', '异常', '待安装', '异常', '待安装'])
assert.deepEqual([packing, drawing, receiving, equipment, measurement].map(where),
  [undefined, undefined, 'procurement', 'quality-followup', 'quality-followup'])
assert.throws(() => imports.retryInstallation(receiving), /ERP.*1\.3\.1/)
assert.throws(() => imports.retryInstallation(measurement), /设备通信模块/)
assert.equal(installations(receiving).length, 0)
assert.equal(installations(measurement).length, 0)
assert(admin.checkPlugin(equipment))
assert.equal(status(equipment), '已安装')
assert.equal(installations(equipment).length, 1)
assert.equal(status(measurement), '待安装')
for (const id of [packing, measurement]) {
  assert.equal(get(id).capabilityIds.length, 0)
  imports.retryInstallation(id)
  assert.equal(status(id), '已安装')
  assert.deepEqual(installations(id).map(change => [change.before, change.after]), [['无', get(id).version]])
  assert.equal(state.resources.filter(item => item.deployment?.packageId === id).length, 1)
}
assert.equal(where(measurement), 'quality-followup')
imports.removePlugin(receiving)
imports.removePlugin(drawing)
const erp = 'plugin-sample-erp-material'
assert.equal(state.pluginDirectory.groups.filter(group => group.pluginIds.includes(erp)).length, 1)
assert.equal(state.pluginDirectory.deliveries.filter(row => row.members.some(entry => entry.id === erp)).length, 2)
const groupId = imports.saveGroup('试用', '')
const child = imports.saveGroup('接入', groupId)
const nested = imports.saveGroup('验收', child)
assert.throws(() => imports.saveGroup('试用', ''), /同名/)
imports.movePlugin(erp, child)
imports.saveGroup('接入检查', groupId, child)
assert.deepEqual(groupPath(state.pluginDirectory.groups, nested).map(item => item.name), ['试用', '接入检查', '验收'])
imports.dissolveGroup(child)
assert.equal(where(erp), groupId)
assert.equal(state.pluginDirectory.groups.find(item => item.id === nested)?.parentId, groupId)
assert(get(erp))

const delivery = readPluginDelivery(pluginDeliveryExample)
const single = readPluginDelivery(pluginImportExample)
assert('bundles' in delivery && 'id' in single)
assert.throws(() => readPluginDelivery('{"name":"空包","bundles":[]}'), /没有插件/)
assert.throws(() => readPluginDelivery(JSON.stringify({ ...delivery, bundles: [...delivery.bundles, delivery.bundles[0]] })), /重复/)
const [workbench, tool] = delivery.bundles
assert(workbench && tool)
const nestedNamesake = imports.saveGroup(delivery.name, groupId)
assert.equal(imports.planDelivery(delivery).existingGroupId, undefined)
assert.throws(() => imports.planDelivery({ ...delivery, name: '不合法/包名' }), /不可包含/)
const before = JSON.stringify([state.organizationPlugins, state.pluginDirectory])
const write = demoStorage.set
demoStorage.set = () => { throw new Error('quota exceeded') }
try {
  assert.throws(() => imports.importDelivery(delivery, 'contracts.json'), /原有数据已保留/)
  assert.throws(() => imports.movePlugin(erp, ''), /原有数据已保留/)
} finally { demoStorage.set = write }
assert.equal(JSON.stringify([state.organizationPlugins, state.pluginDirectory]), before)
assert(!state.workbenches.some(w => w.deployment?.packageId === workbench.id))
const result = imports.importDelivery(delivery, 'contracts.json')
assert.notEqual(result.target, nestedNamesake)
assert.equal(state.pluginDirectory.groups.find(group => group.id === result.target)?.parentId, '')
assert.equal(imports.planDelivery(delivery).existingGroupId, result.target)
assert.equal(result.rows.filter(row => row.action === '新安装').length, 2)
assert.equal(where(workbench.id), result.target)
assert.equal(where(tool.id), result.target)
assert.equal(status(workbench.id), '已安装')
assert.equal(status(tool.id), '已安装')
assert.equal(imports.planDelivery(delivery).batch.length, 0)
const changed = { ...workbench, version: '2.0.0' }
assert.equal(imports.planDelivery({ ...delivery, bundles: [changed] }).rows[0]?.action, '保留当前版本')
assert.throws(() => imports.planDelivery({ ...delivery, bundles: [{ ...tool, description: '同版本冲突' }] }), /相同插件版本/)
const repeated = imports.importDelivery(delivery, 'again.json')
assert.equal(repeated.target, result.target)
assert.equal(state.pluginDirectory.groups.filter(group => !group.parentId && group.name === delivery.name).length, 1)
assert.equal(state.pluginDirectory.deliveries.filter(receipt => receipt.groupId === result.target).length, 1)
assert.equal(where(tool.id), result.target)
const duplicate = { name: '另一份合同清单', bundles: [tool, changed] }
const existingPlan = imports.planDelivery(duplicate)
assert.deepEqual(existingPlan.newIds, [])
assert.deepEqual(existingPlan.rows.map(row => row.currentGroup), ['合同管理', '合同管理'])
assert.deepEqual(existingPlan.rows.map(row => row.currentStatus), ['已安装', '已安装'])
const priorDirectory = JSON.stringify(state.pluginDirectory)
const priorChanges = state.organizationChanges.length
assert.equal(imports.importDelivery(duplicate, 'no-changes.json').target, undefined)
assert.equal(state.organizationChanges.length, priorChanges)
assert.equal(get(workbench.id).version, workbench.version)
assert.equal(JSON.stringify(state.pluginDirectory), priorDirectory)
const upgradedOnly = imports.importDelivery(duplicate, 'upgrade-only.json', new Set([workbench.id]))
assert.equal(upgradedOnly.target, undefined)
assert.deepEqual(upgradedOnly.rows.map(row => row.action), ['复用', '升级'])
assert.equal(get(workbench.id).version, changed.version)
assert.deepEqual(installations(workbench.id).map(change => change.after), [workbench.version])
assert.deepEqual(installations(tool.id).map(change => change.after), [tool.version])
assert.equal(state.organizationChanges.length, priorChanges + 1)
assert.equal(JSON.stringify(state.pluginDirectory), priorDirectory)
const toolInstance = get(tool.id).capabilityIds[0]!
assert.throws(() => imports.removePlugin(tool.id), /依赖/)
admin.checkPlugin(tool.id, true)
assert.equal(status(tool.id), '异常')
assert.equal(status(workbench.id), '异常')
assert.deepEqual(imports.planDelivery(duplicate).rows.map(row => row.currentStatus), ['异常', '异常'])
admin.checkPlugin(tool.id)
assert.equal(status(workbench.id), '已安装')
imports.removePlugin(workbench.id)
imports.removePlugin(tool.id)
assert(!state.sharingTarget(toolInstance))
assert(!where(tool.id))
assert(state.organizationChanges.some(change => change.targetId === tool.id && change.action === '卸载插件'))
const waiting = { ...workbench, dependencies: [{ id: single.id }] }
const pendingGroup = imports.importDelivery({ name: '待验证', bundles: [waiting] }, 'waiting.json').target
assert.equal(state.pluginDirectory.groups.find(group => group.id === pendingGroup)?.parentId, '')
assert.equal(status(waiting.id), '待安装')
assert.equal(where(waiting.id), pendingGroup)
const pendingOnly = { name: '另一份待安装清单', bundles: [waiting] }
assert.equal(imports.planDelivery(pendingOnly).rows[0]?.currentStatus, '待安装')
assert.equal(imports.importDelivery(pendingOnly, 'duplicate-pending.json').target, undefined)
assert(!state.pluginDirectory.groups.some(item => item.name === pendingOnly.name))
imports.importPackage(single, 'single.json', nested)
assert.equal(where(single.id), nested)
imports.retryInstallation(waiting.id)
assert.equal(status(waiting.id), '已安装')
assert.equal(where(waiting.id), pendingGroup)
imports.importPackage({ ...single, version: '1.0.1' })
assert.equal(where(single.id), nested)

await nextTick()
assert(!usePlatformStore(createPinia()).organizationPlugins.some(item => item.id === tool.id))
setActivePinia(testPinia)

// Mixed delivery, deliberately listing the consumer before its provider.
assert.equal(comparePluginVersions('1.10.0', '1.9.99'), 1)
assert.equal(comparePluginVersions('1.2.10', '1.2.9'), 1)
assert.equal(comparePluginVersions('10.0.0', '11.0.0'), -1)
const original = { ...tool, version: '1.9.0' }
const upgrade = { ...tool, version: '1.10.0' }
const upgradedIds = new Set([tool.id])
imports.importPackage(original, 'original.json', nested)
const registeredTool = get(tool.id).capabilityIds[0]!
const resource = state.resources.find(item => item.id === registeredTool)!
resource.name = '归档工具（本地配置）'
resource.status = '可用'
assert(state.saveResourceAssignments(registeredTool, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin'))
const dependent = { ...workbench, id: 'contract-summary', name: '合同统计插件',
  features: [{ ...workbench.features[0]!, name: '合同统计' }], dependencies: [{ id: tool.id, versions: [upgrade.version] }] }
const extra = { ...tool, id: 'contract-audit', name: '合同核对插件', features: [{ ...tool.features[0]!, name: '合同核对' }] }
const mixed = { name: '合同协作', bundles: [dependent, waiting, upgrade, single, extra] }
const preview = imports.planDelivery(mixed)
assert.deepEqual(preview.newIds, [dependent.id, extra.id])
assert.equal(preview.rows[2]?.currentGroup, '试用 / 验收')
assert.equal(imports.planDelivery(mixed, '', upgradedIds).newIds.length, 2)
assert.deepEqual(preview.rows.map(row => row.relation), ['新增', '版本一致', '可升级', '当前版本更高', '新增'])
assert.deepEqual(preview.rows.map(row => row.action), ['待安装', '复用', '保留当前版本', '保留当前版本', '新安装'])
assert.match(preview.rows[0]!.reason, /1\.9\.0.*1\.10\.0/)
assert.equal(imports.planDelivery(mixed, '', upgradedIds).rows[0]?.action, '新安装')
assert.equal(get(tool.id).version, original.version)
assert.throws(() => imports.importDelivery(mixed, 'mixed.json', new Set([single.id])), /高于当前版本/)
const incompatible = { ...upgrade, dependencies: [{ id: 'not-installed' }] }
const blockedDelivery = { ...mixed, bundles: [incompatible, dependent, extra] }
assert.equal(imports.planDelivery(blockedDelivery).rows[0]?.canUpgrade, false)
assert.throws(() => imports.importDelivery(blockedDelivery, 'blocked.json', upgradedIds), /依赖冲突/)
assert(!get(extra.id))
demoStorage.set = () => { throw new Error('quota exceeded') }
try {
  assert.throws(() => imports.importDelivery(mixed, 'mixed.json', upgradedIds), /原有数据已保留/)
} finally { demoStorage.set = write }
assert.equal(get(tool.id).version, original.version)
assert(!get(extra.id))
const committed = imports.importDelivery(mixed, 'mixed.json', upgradedIds)
assert.deepEqual(committed.rows.map(row => row.action), ['新安装', '复用', '升级', '保留当前版本', '新安装'])
assert.equal(get(tool.id).version, upgrade.version)
assert.equal(get(tool.id).authorizedVersion, original.version)
assert.equal(get(single.id).version, '1.0.1')
assert.equal(status(dependent.id), '已安装')
assert.equal(where(dependent.id), committed.target)
assert.deepEqual(state.pluginDirectory.groups.find(group => group.id === committed.target)?.pluginIds, [dependent.id, extra.id])
assert.equal(where(tool.id), nested)
assert.equal(where(single.id), nested)
assert.equal(where(waiting.id), pendingGroup)
assert.equal(get(tool.id).capabilityIds[0], registeredTool)
assert.equal(state.resources.find(item => item.id === registeredTool)?.name, resource.name)
assert.deepEqual(state.bundleAuthorizedMemberIds(registeredTool), ['zhou'])
assert(state.organizationChanges.some(item => item.targetId === tool.id && item.before === original.version && item.after === upgrade.version))
assert.throws(() => imports.importPackage(original), /不支持降级/)
const later = { ...tool, version: '1.11.0' }
assert.throws(() => imports.importPackage(later), /合同统计插件.*1\.10\.0.*1\.11\.0/)
const unaffected = { ...extra, id: 'independent-check', name: '印章核验插件', features: [{ ...tool.features[0]!, name: '印章核验' }] }
const limit = { name: '依赖保护', bundles: [later, unaffected] }
const limited = imports.planDelivery(limit)
assert(!limited.rows[0]?.canUpgrade)
assert.match(limited.rows[0]!.reason, /合同统计插件.*1\.10\.0/)
assert.throws(() => imports.importDelivery(limit, 'limit.json', upgradedIds), /依赖冲突/)
imports.importDelivery(limit, 'limit.json')
assert.equal(status(unaffected.id), '已安装')
assert.equal(status(dependent.id), '已安装')
assert.equal(get(tool.id).version, upgrade.version)
assert.equal(where(tool.id), nested)
// Updated consumers are checked against their new manifests in the same transaction.
const replacement = { ...dependent, version: '2.0.0', dependencies: [{ id: tool.id, versions: [later.version] }] }
const together = { name: '合同协作', bundles: [replacement, later] }
const pair = new Set([tool.id, dependent.id])
assert.deepEqual(imports.planDelivery(together).rows.map(row => row.relation), ['需配套升级', '需配套升级'])
assert.match(imports.planDelivery(together, '', upgradedIds).error, /依赖冲突/)
assert.equal(imports.planDelivery(together, '', pair).error, '')
const asset = state.resources.find(item => item.id === get(extra.id).capabilityIds[0])!
asset.deployment = { kind: 'asset', packageId: 'business-test', plugins: [{ id: tool.id, versions: [upgrade.version] }] }
assert.match(imports.planDelivery(together, '', pair).rows[1]!.reason, /合同核对.*1\.10\.0/)
assert.throws(() => imports.importPackage(later), /合同核对/)
console.log('Plugin versions passed: opt-in upgrades, dependency projections, downgrade prevention, atomic failure, grants and original locations.')
await nextTick()
setActivePinia(createPinia())
const after = usePlatformStore()
const again = usePluginPackageImportsStore()
assert(!after.organizationPlugins.some(item => item.id === receiving || item.id === drawing))
for (const id of [packing, equipment, measurement]) {
  const sample = after.organizationPlugins.find(item => item.id === id)!
  assert.equal(pluginStatus(sample, after.organizationPlugins), '已安装')
}
assert(!after.pluginDirectory.groups.some(group => group.name === duplicate.name || group.name === pendingOnly.name))
assert.equal(after.organizationPlugins.find(item => item.id === tool.id)?.version, upgrade.version)
assert.equal(after.organizationPlugins.find(item => item.id === tool.id)?.authorizedVersion, original.version)
assert(after.pluginDirectory.groups.find(group => group.id === groupId)?.pluginIds.includes(erp))
assert(after.pluginDirectory.groups.find(group => group.id === nested)?.pluginIds.includes(single.id))
after.setCurrentUser('zhou')
assert.throws(() => again.importDelivery(mixed, 'unauthorized.json'), /无权/)
assert.throws(() => again.movePlugin(erp, ''), /无权/)
assert.throws(() => again.removePlugin(erp), /无权/)
assert.throws(() => again.saveGroup('无权', ''), /无权/)
console.log('Plugin directory passed: grouping, history, three statuses, atomic import, dependency order, recovery, uninstall and snapshot restoration.')
