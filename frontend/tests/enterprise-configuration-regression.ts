import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { demoStorage } from '@/demoStorage'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import type { ManagementPermission } from '@/stores/organizationRoles'

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const store = usePlatformStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const source = 'role-resource'
const group = store.users.filter(user => admin.managementRoleFor(user)?.id === source)
const person = group[0]!
const changeMenus = (managementPermissions: ManagementPermission[]) =>
  admin.saveRole({ ...admin.roles.find(item => item.id === source)!, managementPermissions }, source)

// 企业配置只取决于菜单。覆盖旧维护人、无使用授权、资产包导入及菜单撤回。
const enterprise = store.assistants.filter(item => item.scope === 'organization')
const skills = store.resources.filter(item => item.scope === 'organization' && item.type === '技能')
const review = enterprise.find(item => item.id === 'sample-assistant-service-review')!
const portalOnly = store.assistants.find(item => item.id === 'assistant-customer-writing')!
const summary = skills.find(item => item.id === 'skill-summary')!
const library = 'knowledge-design'
const connection = store.organizationConnections.find(item => item.id === 'connection-mcp-files')!
const model = management.models.find(item => item.id === 'model-deepseek')!
const modelDraft = { name: model.name, description: '企业配置测试', connectionId: 'connection-model-deepseek',
  modelIdentifier: model.modelIdentifier, modelCapabilities: ['chat'] as ['chat'] }
const reviewDraft = { ...review, allowedUserIds: [], instructions: '核对回访记录', resourceIds: [summary.id, library, connection.id] }
const libraryDraft = { name: '设计交付规范', description: '目录维护', documents: [{ title: '复核', text: '按清单检查。' }] }
const mcpDraft = { name: '文件服务验收', type: 'MCP' as const, endpoint: connection.endpoint, credentialMode: 'none' as const }
assert(store.sharedAssistants.includes(portalOnly))
assert(admin.assistantForResourceMember(portalOnly.id, 'lin') === portalOnly)
assert(!store.canEditResourceConfiguration(portalOnly.id))
assert(!admin.saveKnowledgeLibrary(libraryDraft, 'knowledge-writing', 'admin'))
assert(!management.saveConnector(mcpDraft, 'personal-mcp-demo-notes-zhou'))
assert(!store.organizationAssistantResources.some(item => item.id === 'knowledge-writing'))
const ownSkill = store.resources.find(item => item.id === 'skill-weekly')!
assert(store.resourceAccess(ownSkill.id).canEdit)
assert(!store.saveOrganizationSkill({ ...ownSkill, name: '不允许后台代改' }, ownSkill.id))
for (const user of [store.currentUser, ...group]) {
  store.setCurrentUser(user.id)
  assert.deepEqual(store.organizationAssistants, enterprise)
  assert([...enterprise, ...skills].every(item => store.canEditResourceConfiguration(item.id)))
  assert(!store.organizationAssistants.includes(portalOnly))
  assert(!store.saveOrganizationAssistant(reviewDraft, portalOnly.id))
}
store.setCurrentUser(person.id)
assert(!store.resourceAccess(library).hasUsePermission && !store.connectorAccess(connection.id).hasUsePermission)
assert(!store.visibleAssistants.includes(review))
const previousGrants = store.resourceAssignments(review.id)
assert(store.saveOrganizationAssistant(reviewDraft, review.id))
assert.deepEqual(store.resourceAssignments(review.id), previousGrants)
assert(store.saveOrganizationSkill({ ...summary, description: '按菜单编辑' }, summary.id))
assert(admin.saveKnowledgeLibrary(libraryDraft, library))
assert(!admin.saveKnowledgeLibrary(libraryDraft, library, 'portal'))
assert(management.savePublicModel(modelDraft, model.id))
assert(!store.runtimeBinding(library).canUse && !store.runtimeBinding(connection.id).canUse)
assert(!store.visibleAssistants.includes(review))

// 企业助理的开关不依赖配置者的门户授权，也不改变其他助理或直接分配使用权。
const tool = 'tool-sheet'
const connector = 'connection-demo-mes-production'
const capabilities = [tool, connector]
const configured = { ...reviewDraft, resourceIds: [...reviewDraft.resourceIds, ...capabilities] }
const other = enterprise.find(item => item.id !== review.id)!
const otherIds = [...other.resourceIds]
assert(!store.resourceAccess(tool).hasUsePermission && !store.connectorAccess(connector).hasUsePermission)
for (const id of capabilities) {
  assert(!store.assistantBindableResources.some(item => item.id === id))
  assert(store.organizationAssistantResources.some(item => item.id === id && item.status === '可用'))
}
assert(store.saveOrganizationAssistant(configured, review.id))
assert.deepEqual(review.resourceIds, configured.resourceIds)
assert.deepEqual(other.resourceIds, otherIds)
assert.deepEqual(store.resourceAssignments(review.id), previousGrants)
assert(!store.resourceAccess(tool).hasUsePermission && !store.connectorAccess(connector).hasUsePermission)
store.setCurrentUser('lin')
assert(admin.setCapabilityEnabled(tool, false))
assert(admin.setConnectionEnabled(connector, false))
for (const id of capabilities) {
  assert(store.organizationAssistantResources.find(item => item.id === id)?.unavailableReason)
  assert(!store.saveOrganizationAssistant({ ...reviewDraft, resourceIds: [id] }, other.id))
}
assert(store.saveOrganizationAssistant({ ...configured, instructions: '保留已停用的引用' }, review.id))
assert.deepEqual(review.resourceIds, configured.resourceIds)
assert(store.saveOrganizationAssistant(reviewDraft, review.id))
assert.deepEqual(review.resourceIds, reviewDraft.resourceIds)
assert(admin.setCapabilityEnabled(tool, true))
assert(admin.setConnectionEnabled(connector, true))
for (const menu of ['tool', 'connector'] as const) {
  assert(changeMenus(['assistant', menu]))
  store.setCurrentUser(person.id)
  const selected = menu === 'tool' ? tool : connector
  assert(store.organizationAssistantResources.some(item => item.id === selected))
  assert(store.organizationAssistantResources.every(item => menu === 'tool'
    ? item.type === '工具' : item.type === '连接器' && item.connectorType !== 'MCP'))
  assert(!store.saveOrganizationAssistant(configured, review.id))
  assert(store.saveOrganizationAssistant({ ...reviewDraft, resourceIds: [...reviewDraft.resourceIds, selected] }, review.id))
  assert(store.saveOrganizationAssistant(reviewDraft, review.id))
  store.setCurrentUser('lin')
}
console.log('Enterprise tool and connector switches passed for independent menus, grants, suspension and removal.')
assert(changeMenus(['assistant']))
store.setCurrentUser(person.id)
assert(!store.organizationAssistantResources.length)
assert(!store.saveOrganizationAssistant({ ...reviewDraft, disabledBuiltinToolIds: ['dsh:web_search'] }, review.id))
const rounds = enterprise.find(item => item.name === '设备点检记录助理')!
assert(!store.saveOrganizationAssistant({ ...rounds, allowedUserIds: [], assetBindings: { maintenance: connector } }, rounds.id))
assert(store.saveOrganizationAssistant({ ...reviewDraft, instructions: '只改人格，保留引用' }, review.id))
assert(!store.saveOrganizationAssistant({ ...reviewDraft, resourceIds: [...reviewDraft.resourceIds, 'demo-skill-incident-summary'] }, review.id))
assert(!store.saveOrganizationSkill(summary, summary.id))
assert(!admin.saveKnowledgeLibrary(libraryDraft, library))
assert(!management.savePublicModel(modelDraft, model.id))
assert(!management.saveConnector(mcpDraft, connection.id))
const mcpEdit = { ...mcpDraft, mcpConfig: { transport: 'http' as const, headers: [{ key: 'Region', value: 'east', secret: false }] } }
assert(!admin.updateMcpConnection(connection.id, mcpEdit))
store.setCurrentUser('lin')
assert(changeMenus(['mcp']))
store.setCurrentUser(person.id)
assert(management.saveConnector(mcpDraft, connection.id))
assert.equal(connection.name, mcpDraft.name)
const authorized = JSON.stringify(store.resourceAssignments(connection.id))
assert(admin.updateMcpConnection(connection.id, mcpEdit))
assert.equal(connection.mcpConfig?.transport, 'http')
assert.equal(connection.status, '正常')
assert.equal(JSON.stringify(store.resourceAssignments(connection.id)), authorized)
assert(!admin.updateMcpConnection('personal-mcp-demo-notes-zhou', mcpEdit))
assert(!admin.updateMcpConnection('connection-model-deepseek', mcpEdit))
assert(!admin.setConnectionEnabled(connection.id, false))
assert(!admin.saveConnection({ ...mcpDraft, type: '业务系统' }, connection.id))
assert(!admin.saveConnection(mcpDraft, 'connection-model-deepseek'))
assert(!store.saveOrganizationAssistant(reviewDraft, review.id))
assert(!store.organizationAssistants.length)
store.setCurrentUser('lin')
for (const item of enterprise) {
  const revision = store.assistantConfigurationRevision(item)
  const instructions = item.instructions + '\n核对本轮输入。'
  const grants = JSON.stringify(store.resourceAssignments(item.id))
  assert(store.saveOrganizationAssistant({ ...item, allowedUserIds: [], instructions }, item.id, revision), item.name)
  assert.equal(item.instructions, instructions.trim())
  assert.equal(JSON.stringify(store.resourceAssignments(item.id)), grants)
}
console.log('Saved and checked all ' + enterprise.length + ' seeded organization assistants.')
console.log('Enterprise configuration passed for all five catalogs, restricted roles, portal isolation and revoked menus.')
