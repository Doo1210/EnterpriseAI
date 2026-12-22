import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { knowledgeDocumentsFor } from '@/assetDetailContent'
import { mcpEditJson, parseMcpImport } from '@/mcpConnection'
import { grantSummaryLabels, managedGrantLevels, type ResourceGrant } from '@/resourceGovernance'
import { makeSampleState } from '@/stores/sample'
import { makeMcpSamples } from '@/stores/mcpCatalogSample'
import { usePlatformStore } from '@/stores/platform'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const key = 'ai-worker-platform-prototype-v2'
// 仅补齐新版个人演示服务，已删除的旧样例不会重新出现。
const upgrade = makeMcpSamples(12)
assert.equal(upgrade.connections.length, 0)
assert.deepEqual(upgrade.personalMcpConnections.filter(service => service.ownerId === 'lin')
  .map(service => [service.mcpImportMode, service.mcpConfig?.transport]),
  [['manual', 'http'], ['manual', 'sse'], ['manual', 'stdio'], ['paste', 'http']])
assert(!JSON.stringify(upgrade).includes('demo-only'))
const tickets = upgrade.personalMcpConnections.filter(service => service.mcpConfig?.transport === 'sse')
assert.equal(new Set(tickets.map(service => service.credentialRef)).size, 3)
assert.notEqual(tickets[0]?.mcpConfig, tickets[1]?.mcpConfig)
assert.equal(makeMcpSamples(13).personalMcpConnections.length, 0)

const old = makeSampleState()
old.assetDiscoverySampleVersion = 11
old.pluginPackageSampleVersion = 5
old.organizationPlugins = old.organizationPlugins.filter(item => !item.capabilityIds.some(id => id.startsWith('connection-demo-mcp-')))
const organizationMcp = 'connection-demo-mcp-project-calendar'
old.organizationConnections = old.organizationConnections.filter(item => !item.id.startsWith('connection-demo-mcp-') || item.id === organizationMcp)
old.organizationConnections.find(item => item.id === organizationMcp)!.grants = []
old.personalMcpConnections = [{ id: 'local-saved', name: '工作笔记 MCP', ownerId: 'lin', type: 'MCP',
  endpoint: 'https://saved.example.org/mcp', status: '已停用', credentialMode: 'none' }]
demoStorage.set(key, JSON.stringify(old))
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const access = useAssetAccessStore()
assert.deepEqual(managedGrantLevels('knowledge'), ['use', 'edit'])
assert.deepEqual(managedGrantLevels('connector'), ['use'])
assert.equal(platform.organizationConnections.filter(item => item.id.startsWith('connection-demo-mcp-')).length, 6)
assert.equal(platform.organizationPlugins.filter(item => item.capabilityIds.some(id => id.startsWith('connection-demo-mcp-'))).length, 6)
assert(!platform.connectorAccess(organizationMcp).hasUsePermission)
assert.equal(platform.myMcpConnections.length, 8)
assert.equal(platform.myMcpConnections[0]?.status, '待检测')
assert(!platform.runtimeBinding('local-saved').canUse)
assert(platform.updatePersonalMcp('local-saved', { name: '工作笔记 MCP', endpoint: 'https://saved.example.org/mcp',
  mcpConfig: { transport: 'http' }, credentialMode: 'none' }))
assert(platform.runtimeBinding('local-saved').canUse)
assert(!('setPersonalMcpEnabled' in platform))
assert.equal(new Set(platform.myMcpConnections.map(item => item.name)).size, 8)

const library = 'demo-mine-personal-knowledge-lin'
const item = platform.resources.find(resource => resource.id === library)!
const use = { subject: 'member', id: 'zhou', permission: 'use' } as const
const rates = platform.myMcpConnections.find(item => item.name === '汇率查询 MCP')!
const ratesId = rates.id
assert(platform.saveResourceAssignments(ratesId, [use], 'portal'))
const linked = platform.myAssistants[0]!
linked.resourceIds.push(ratesId)
const replacement = parseMcpImport('{"mcp_servers":{"currency":{"type":"sse","url":"https://currency.example.com/sse"}}}', rates)
assert(platform.updatePersonalMcp(ratesId, { ...replacement, name: '差旅汇率 MCP' }))
assert.equal(rates.mcpImportMode, 'paste')
assert.equal(JSON.parse(mcpEditJson(rates)).mcp_servers.currency.type, 'sse')
assert.equal(rates.id, ratesId)
assert(linked.resourceIds.includes(ratesId))
assert(platform.runtimeBinding(ratesId, 'zhou').canUse)
assert.equal(access.connectorDirectoryFor('zhou', true).find(item => item.id === ratesId)?.name, '差旅汇率 MCP')
assert(!JSON.stringify(access.connectorDirectoryFor('zhou', true)).includes('currency.example.com'))
assert(platform.saveResourceAssignments(ratesId, [], 'portal'))
linked.resourceIds = linked.resourceIds.filter(id => id !== ratesId)

const edit = { ...use, permission: 'edit' } as const
const copy = { ...use, permission: 'copy' } as const
const department: ResourceGrant = { subject: 'department', id: 'department-service', permission: 'use',
  departmentPolicy: { permissions: ['use'], members: [{ id: 'zhou', permissions: ['edit'] }] } }
assert(!platform.saveResourceAssignments(library, [copy], 'portal'))
assert(!platform.saveResourceAssignments(library, [edit], 'admin'))
assert(!platform.saveResourceAssignments(library, [{ ...department, departmentPolicy: { permissions: ['copy'] } }], 'portal'))
assert(platform.saveResourceAssignments(library, [use, department], 'portal'))
assert(platform.resourceAccess(library, 'zhou').canEdit)
assert.deepEqual(grantSummaryLabels('knowledge', platform.resourceAccess(library, 'zhou')), ['可使用', '可编辑'])
assert(platform.resourceAccess(library, 'song').canUse && !platform.resourceAccess(library, 'song').canEdit)
assert(!platform.resourceAccess(library, 'zhou').canCopy)
assert(platform.saveResourceAssignments(library, [use], 'portal'))
assert(!platform.resourceAccess(library, 'zhou').canEdit && platform.resourceAccess(library, 'zhou').canUse)
assert(platform.saveResourceAssignments(library, [edit], 'portal'))
const groupId = admin.saveGroup({ name: '知识编辑组', description: '', memberIds: ['zhou', 'song'], enabled: true })!
assert(groupId)
assert(platform.saveResourceAssignments('knowledge-design', [{ subject: 'group', id: groupId, permission: 'edit' }], 'admin'))
assert(platform.resourceAccess('knowledge-design', 'zhou').canEdit)
assert(!platform.saveResourceAssignments('knowledge-design', [copy], 'admin'))
const mcp = platform.myMcpConnections.find(connection => connection.name === '表格分析 MCP')!
assert(mcp && access.connectorTools(mcp.id).length >= 2)
assert(!platform.saveResourceAssignments(mcp.id, [copy], 'portal'))
assert(!platform.saveResourceAssignments(mcp.id, [edit], 'portal'))
assert(!platform.saveResourceAssignments(mcp.id, [department], 'portal'))
assert(!platform.saveResourceAssignments(mcp.id, [use], 'admin'))
assert(!platform.saveResourceAssignments(organizationMcp, [edit], 'admin'))
assert(platform.saveResourceAssignments(mcp.id, [{ subject: 'group', id: groupId, permission: 'use' }], 'portal'))
assert(platform.runtimeBinding(mcp.id, 'song').canUse)
assert(platform.saveResourceAssignments(mcp.id, [use], 'portal'))
assert(!platform.connectorAccess(mcp.id, 'song').hasUsePermission)
const ownerAssistant = platform.myAssistants[0]!
ownerAssistant.resourceIds.push(mcp.id)
const savedGrants = JSON.stringify(mcp.grants)
const edited = { name: '表格核对 MCP', endpoint: 'https://updated.example.com/mcp', mcpConfig: { transport: 'http' },
  credentialMode: 'organization', credentialValue: 'demo-only-token' } as const
assert(!platform.updatePersonalMcp(mcp.id, { ...edited, name: '待办清单 MCP' }))
assert(!platform.updatePersonalMcp(mcp.id, { ...edited, endpoint: '无效地址' }))
assert(!platform.updatePersonalMcp(mcp.id, { ...edited, credentialMode: 'member' }))
assert.equal(mcp.name, '表格分析 MCP')
assert(platform.updatePersonalMcp(mcp.id, edited))
assert.equal(mcp.name, edited.name)
assert.equal(mcp.status, '正常')
assert.equal(mcp.mcpConfig?.transport, 'http')
assert(mcp.credentialRef && !JSON.stringify(mcp).includes(edited.credentialValue))
const oldToken = mcp.credentialRef
const same = { ...edited, credentialValue: '' }
assert(platform.updatePersonalMcp(mcp.id, same))
assert.equal(mcp.credentialRef, oldToken)
assert(!platform.updatePersonalMcp(mcp.id, { ...same, endpoint: 'https://changed.example.com/mcp' }))
assert.equal(mcp.credentialRef, oldToken)
assert.equal(mcp.endpoint, edited.endpoint)
assert.equal(mcp.status, '正常')
assert(platform.runtimeBinding(mcp.id, 'zhou').canUse)
assert(platform.updatePersonalMcp(mcp.id, { name: edited.name, endpoint: '', credentialMode: 'none',
  mcpConfig: { transport: 'stdio', command: 'demo', args: ['--serve'], envKeys: ['DEMO'] } }))
assert.equal(mcp.status, '正常')
assert(platform.runtimeBinding(mcp.id, 'zhou').canUse)
assert(ownerAssistant.resourceIds.includes(mcp.id))
assert.equal(JSON.stringify(mcp.grants), savedGrants)
platform.setCurrentUser('zhou')
assert(!platform.updatePersonalMcp(mcp.id, edited))
assert(!platform.canShareInPortal(library) && !platform.canShareInPortal(mcp.id))
assert(!platform.saveResourceAssignments(library, [], 'portal'))
assert(!platform.saveResourceAssignments(mcp.id, [], 'portal'))
assert(!platform.savePersonalResource({ ...item, allowedUserIds: [] }, library))
const draft = { name: item.name, description: '修改用途', documents: knowledgeDocumentsFor(item) }
assert.equal(admin.saveKnowledgeLibrary(draft, library, 'portal'), library)
assert(platform.resourceAccess(library).canUse, 'A description change should not invalidate the index')
draft.documents = [{ title: '交接记录', text: '核对项目进度' }]
assert.equal(admin.saveKnowledgeLibrary(draft, library, 'portal'), library)
assert(platform.runtimeBinding(library).canUse, 'An authorized editor can update documents without interrupting use')
assert.deepEqual(knowledgeDocumentsFor(item).map(doc => doc.title), ['交接记录'])
assert(!Object.hasOwn(item, 'knowledgeIndexStatus'))
assert.equal(item.ownerId, 'lin')
assert(!('setKnowledgeLibraryEnabled' in admin))
assert(!admin.setCapabilityEnabled('knowledge-design', false))
assert.equal(admin.saveKnowledgeLibrary({ ...draft, name: '设计交付规范' }, 'knowledge-design', 'portal'), 'knowledge-design')
assert(platform.runtimeBinding(mcp.id).canUse)
assert(platform.portalConnectors.some(connection => connection.id === mcp.id && connection.ownerId === 'lin'))
assert(!platform.myMcpConnections.some(connection => connection.id === mcp.id))
assert.deepEqual(access.connectorConnections(mcp.id), [])
assert(access.connectorTools(mcp.id).length >= 2)
assert(!platform.testPersonalMcp(mcp.id))
assert(!platform.saveMyConnectorCredential(mcp.id, 'test'))
await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
assert(restored.resourceAccess(library).canEdit && restored.runtimeBinding(mcp.id).canUse)
assert.equal(restored.myMcpConnections.length, 7)
restored.setCurrentUser('lin')
assert(restored.saveResourceAssignments(library, [use], 'portal'))
assert(!useOrganizationAdminStore().setConnectionEnabled(mcp.id, false))
assert(restored.runtimeBinding(mcp.id, 'zhou').canUse)
assert(restored.saveResourceAssignments(mcp.id, [], 'portal'))
assert(!restored.runtimeBinding(mcp.id, 'zhou').canUse)
restored.setCurrentUser('zhou')
assert(!useOrganizationAdminStore().saveKnowledgeLibrary(draft, library, 'portal'))
assert(!('buildKnowledgeIndex' in useOrganizationAdminStore()))
assert(!restored.portalConnectors.some(connection => connection.id === mcp.id))
assert.deepEqual(useAssetAccessStore().connectorTools(mcp.id), [])
restored.setCurrentUser('lin')
assert(restored.saveResourceAssignments(library, [], 'portal'))
assert(!restored.resourceAccess(library, 'zhou').hasUsePermission)
const management = useResourceManagementStore()
const enterprise = 'knowledge-design'
const enterpriseName = restored.sharingTarget(enterprise)!.item.name
assert(!management.remove(enterprise))
assert(!management.remove(enterprise, enterpriseName + ' '))
assert(!management.remove(library, item.name))
assert(!restored.deleteKnowledgeLibrary(enterprise, 'portal', enterpriseName))
assert(!restored.dismissSharedKnowledgeLibrary(library))
assert(restored.saveResourceAssignments(library, [use, department], 'portal'))
restored.setCurrentUser('zhou')
assert(restored.resourceAccess(library).canEdit)
assert(!restored.deleteKnowledgeLibrary(library, 'portal', item.name))
assert(!restored.deleteKnowledgeLibrary(enterprise, 'admin', enterpriseName))
assert(!management.remove(enterprise, enterpriseName))
for (const id of [library, enterprise]) {
  assert(restored.resourceAccess(id).canEdit)
  assert(restored.dismissSharedKnowledgeLibrary(id))
  assert(!restored.dismissSharedKnowledgeLibrary(id))
  assert(!restored.resourceAccess(id).canEdit)
  assert.equal(restored.runtimeBinding(id).status, '未授权')
  assert(!restored.catalogResources.some(resource => resource.id === id))
  assert(!restored.capabilityMemberIds(id).includes('zhou'))
  assert.deepEqual(restored.capabilityGrantSources(id, 'zhou'), [])
  assert(restored.runtimeBinding(id, 'song').canUse)
  assert(!useOrganizationAdminStore().saveKnowledgeLibrary(draft, id, 'portal'))
}
restored.setCurrentUser('lin')
assert(restored.runtimeBinding(library).canUse)
assert(restored.restoreDismissedKnowledgeLibrary(library, 'zhou', 'portal'))
assert(restored.resourceAccess(library, 'zhou').canEdit)
assert(restored.restoreDismissedKnowledgeLibrary(enterprise, 'zhou', 'admin'))
assert(restored.resourceAccess(enterprise, 'zhou').canEdit)
const latest = 'AI  交接库 · V2'
assert.equal(useOrganizationAdminStore().saveKnowledgeLibrary({ ...draft, name: latest }, library, 'portal'), library)
for (const wrong of ['', item.name, latest.toLowerCase(), latest.replace('  ', ' '), latest.replace('·', '.')]) {
  assert(!restored.deleteKnowledgeLibrary(library, 'portal', wrong))
  assert(restored.runtimeBinding(library, 'zhou').canUse)
}
assert(restored.deleteKnowledgeLibrary(library, 'portal', latest))
assert(!restored.deleteKnowledgeLibrary(library, 'portal', latest))
assert(!management.remove(enterprise, enterpriseName))
assert(restored.saveResourceAssignments(enterprise, [], 'admin'))
assert(management.remove(enterprise, enterpriseName))
for (const id of [library, enterprise]) {
  assert.equal(restored.runtimeBinding(id, 'zhou').status, '已删除')
  assert(!restored.sharingTarget(id))
  assert.deepEqual(restored.resourceAssignments(id), [])
  assert(!restored.organizationGroups.some(group => group.capabilityIds.includes(id)))
  assert(!Object.values(restored.organizationDirectGrants).some(ids => ids.includes(id)))
}
console.log('Knowledge library deletion, name checks, shared removal and scoped restoration passed.')

const sharedGroup: ResourceGrant = { subject: 'group', id: groupId, permission: 'use' }
const sharedMcp = [mcp.id, organizationMcp]
assert(restored.saveResourceAssignments(mcp.id, [use, sharedGroup], 'portal'))
assert(restored.saveResourceAssignments(organizationMcp, [use, sharedGroup], 'admin-mcp'))
assert(!restored.dismissSharedMcp(mcp.id))
assert(!restored.deletePersonalMcp(organizationMcp))
assert(!restored.dismissSharedMcp('knowledge-design'))
const directory = useAssetAccessStore()
restored.setCurrentUser('zhou')
for (const id of sharedMcp) {
  assert(restored.runtimeBinding(id).canUse)
  assert(!restored.deletePersonalMcp(id))
  assert(restored.dismissSharedMcp(id))
  assert(!restored.dismissSharedMcp(id))
  assert(!restored.restoreDismissedMcp(id, 'zhou', 'portal'))
  assert.equal(restored.runtimeBinding(id).status, '未授权')
  assert.deepEqual(restored.capabilityGrantSources(id, 'zhou'), [])
  assert(!directory.mcpDirectory.some(service => service.id === id))
  assert(!directory.connectorDirectory.some(service => service.id === id))
  assert.deepEqual(directory.connectorTools(id), [])
  assert(restored.runtimeBinding(id, 'song').canUse)
}
restored.setCurrentUser('lin')
assert(restored.runtimeBinding(mcp.id).canUse)
assert.equal(directory.personalMcpRecipientCount(mcp.id, 'lin'), 1)
assert(!restored.capabilityMemberIds(organizationMcp).includes('zhou'))
assert(!management.remove(organizationMcp))
assert(restored.restoreDismissedMcp(mcp.id, 'zhou', 'portal'))
assert(restored.restoreDismissedMcp(organizationMcp, 'zhou', 'admin-mcp'))
assert(sharedMcp.every(id => restored.runtimeBinding(id, 'zhou').canUse))
restored.setCurrentUser('zhou')
assert(restored.dismissSharedMcp(mcp.id))
restored.setCurrentUser('lin')
assert(restored.saveResourceAssignments(mcp.id, [sharedGroup], 'portal'))
assert(!restored.runtimeBinding(mcp.id, 'zhou').canUse)
assert(restored.saveResourceAssignments(mcp.id, [], 'portal'))
assert(restored.saveResourceAssignments(mcp.id, [use, sharedGroup], 'portal'))
assert(restored.runtimeBinding(mcp.id, 'zhou').canUse)
assert(!restored.updatePersonalMcp(mcp.id, same))
const keptService = restored.myMcpConnections.find(service => service.id === mcp.id)!
assert.equal(keptService.mcpConfig?.transport, 'stdio')
assert.equal(keptService.status, '正常')
// 模拟已分享的服务离线，接收人仍能移除。
keptService.status = '异常'
assert(!restored.runtimeBinding(mcp.id, 'zhou').canUse)
restored.setCurrentUser('zhou')
assert(restored.dismissSharedMcp(mcp.id))
restored.setCurrentUser('lin')
assert(restored.deletePersonalMcp(mcp.id))
assert(!restored.deletePersonalMcp(mcp.id))
assert(!restored.sharingTarget(mcp.id))
assert(!restored.organizationGroups.some(group => group.capabilityIds.includes(mcp.id)))
assert(!restored.users.some(user => user.removedMcpIds?.includes(mcp.id)))
for (const memberId of ['lin', 'song', 'zhou']) {
  assert.equal(restored.runtimeBinding(mcp.id, memberId).status, '已删除')
  assert(!directory.connectorDirectoryFor(memberId, true).some(service => service.id === mcp.id))
}
console.log('MCP deletion, member-only removal across grants, restoration and reauthorization passed.')
console.log('Knowledge and MCP grants passed, including migration, scope, editing, indexing, credential isolation and revocation.')
