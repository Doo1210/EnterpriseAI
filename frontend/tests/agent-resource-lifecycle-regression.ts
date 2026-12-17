import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { demoStorage } from '@/demoStorage'
import { libraryCardStatus, resourceBindingState } from '@/resourceCard'

demoStorage.set('ai-worker-platform-prototype-v2', '')
setActivePinia(createPinia())
const platform = usePlatformStore()
const management = useResourceManagementStore()
const imports = usePluginPackageImportsStore()
const assistant = 'assistant-org-documents'
const model = 'model-deepseek'
const skill = 'skill-summary'
const knowledge = 'knowledge-design'
const mcp = 'connection-mcp-files'
const conversation = platform.createConversation(assistant)!
assert(conversation)
platform.setConversationModel(conversation, model)
assert.equal(platform.conversations.find(item => item.id === conversation)?.modelId, model)
const member = 'zhou'
const before = platform.assistants.find(item => item.id === assistant)!.resourceIds.slice()
const use = { subject: 'member', id: member, permission: 'use' } as const
assert(platform.saveResourceAssignments(knowledge, [{ ...use, permission: 'edit' }], 'admin'))
assert(platform.saveResourceAssignments(skill, [{ ...use, permission: 'copy' }], 'admin'))
assert(platform.saveResourceAssignments(model, [{ ...use, quota: 8000, period: 'month' }, { ...use, id: 'lin' }], 'admin'))
assert(platform.saveResourceAssignments(mcp, [use], 'admin-mcp'))
assert(platform.resourceAccess(skill, member).canCopy)
assert(platform.resourceAccess(knowledge, member).canEdit)
const ids = [assistant, model, skill, knowledge, mcp]
for (const id of ids) {
  const effective = platform.bundleAuthorizedMemberIds(id)
  const snapshot = platform.resourceGrantSnapshot(id)
  assert(effective.includes(member), id)
  assert(management.toggle(id, false), id)
  assert.equal(platform.resourceGrantSnapshot(id), snapshot)
  assert.deepEqual(platform.bundleAuthorizedMemberIds(id), effective)
  assert(platform.agentResourceSuspended(id))
  assert.match(platform.resourceRemovalIssue(id), /逐人或批量撤回授权并保存/)
  const target = platform.sharingTarget(id)!
  const confirmed = id === assistant || id === knowledge ? target.item.name : undefined
  assert(!management.remove(id, confirmed))
  assert(platform.sharingTarget(id))
  assert(!platform.saveResourceAssignments(id, [...platform.resourceAssignments(id), { ...use, id: 'song' }], id === mcp ? 'admin-mcp' : 'admin'))
  if (target.kind === 'assistant') {
    assert.equal(resourceBindingState(target.item).current, '已停用')
    assert.match(platform.conversationAssistantIssue(id, member), /已停用/)
    assert.match(platform.conversationRuntime(conversation)!.blockedReason!, /已停用/)
    assert(!platform.createConversation(id))
    assert(!platform.startOrganizationAssistantDebug(id))
  } else if (id === mcp) {
    assert(!platform.connectorAccess(id, member).canBind)
    assert(platform.capabilitySuspended(id))
    assert(platform.removeCapabilityInstance(id))
  } else {
    const rights = platform.resourceAccess(id, member)
    assert(rights.hasUsePermission && !rights.canUse && !rights.canCopy && !rights.canEdit)
    assert.equal(libraryCardStatus(platform.resources.find(item => item.id === id)!), '已停用')
    if (id === model) {
      assert(!platform.availableComposerModels.some(item => item.id === model))
      assert.match(platform.testAuthorizedModel(model), /停用/)
      assert(platform.conversationRuntime(conversation)?.blockedReason)
    } else assert.equal(platform.runtimeBinding(id, member).status, '停用')
  }
  assert(management.toggle(id, true), id)
  assert.equal(platform.resourceGrantSnapshot(id), snapshot)
  assert(!platform.agentResourceSuspended(id))
}
assert.deepEqual(platform.assistants.find(item => item.id === assistant)!.resourceIds, before)
assert(platform.resourceAccess(skill, member).canCopy)
assert(platform.resourceAccess(knowledge, member).canEdit)
assert(platform.connectorAccess(mcp, member).canBind)
assert(!platform.conversationRuntime(conversation)?.blockedReason)
assert(!management.toggle('skill-weekly', false))
platform.setCurrentUser(member)
for (const id of ids) {
  assert(!management.toggle(id, false))
  assert(!platform.saveResourceAssignments(id, [], 'admin'))
  assert(!management.remove(id))
}
platform.setCurrentUser('lin')
const stale = JSON.stringify(platform.resourceAssignments(model))
assert(platform.saveResourceAssignments(model, [use], 'admin'))
assert(!platform.saveResourceAssignments(model, [], 'admin', { expectedGrants: stale }))
const recipient = platform.users.find(user => user.id === member)!
recipient.status = 'disabled'
assert.equal(platform.bundleAuthorizedMemberIds(model).length, 0)
assert(!management.remove(model))
recipient.status = 'active'
recipient.defaultModelId = model
for (const id of ids) {
  const name = platform.sharingTarget(id)!.item.name
  const confirmed = id === assistant || id === knowledge ? name : undefined
  assert(management.toggle(id, false))
  const editors = id === assistant || id === skill
    ? { expectedMemberIds: [...platform.resourceEditorIds(id)], memberIds: [] } : undefined
  assert(platform.saveResourceAssignments(id, [], id === mcp ? 'admin-mcp' : 'admin', { editors }))
  assert.equal(platform.resourceGrantSnapshot(id), '')
  assert(platform.sharingTarget(id), '撤回授权后仍保留资源')
  if (id === skill || id === model || id === knowledge) {
    assert(!platform.resourceAccess(id, 'lin').hasUsePermission, id)
    assert(!platform.resourceAccess(id, member).hasUsePermission, id)
  }
  if (id === model) {
    assert(management.toggle(id, true))
    assert(platform.saveResourceAssignments(id, [use], 'admin'))
    assert(!management.remove(id), '提交时须复核新增授权')
    assert(platform.saveResourceAssignments(id, [], 'admin'))
  }
  assert(management.remove(id, confirmed), id)
  assert(!platform.sharingTarget(id))
  assert(!management.remove(id, confirmed))
}
assert(!platform.users.find(user => user.id === member)?.defaultModelId)
assert(platform.conversations.some(item => item.id === conversation))
assert.match(platform.conversationAssistantIssue(assistant), /已删除/)
assert(!platform.resolveConnectorId('mcp-files'))
for (const kind of ['ontology', 'workflow'] as const) {
  imports.retryInstallation('plugin-sample-' + kind)
  const instance = platform.extensionDirectoryItems(kind, '')[0]!
  const id = kind + ':' + instance.id
  assert(platform.canDistributeResource(id), id)
  const engine = platform.resourceAssignments(kind)
  assert(platform.runtimeBinding(id).canUse)
  assert(management.toggle(id, false))
  assert(!platform.runtimeBinding(id).canUse && !management.remove(id))
  assert(management.toggle(id, true))
  assert(platform.runtimeBinding(id).canUse)
  assert(platform.saveResourceAssignments(id, [], 'admin'))
  assert(!platform.runtimeBinding(id).canUse)
  assert(management.remove(id))
  assert(!platform.extensionDirectoryItems(kind, '').some(item => item.id === instance.id))
  assert.deepEqual(platform.resourceAssignments(kind), engine)
}
console.log('Agent resource lifecycle passed for all seven directories.')
