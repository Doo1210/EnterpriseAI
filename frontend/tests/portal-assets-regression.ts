import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { strToU8, zipSync } from 'fflate'
import { readSkillPackage } from '@/skillPackage'
import { makeId, usePlatformStore, type AssistantDraft } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { useAssetAccessStore } from '@/stores/assetAccess'

localStorage.setItem('ai-worker-platform-prototype-v2', '')
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const governance = useResourceManagementStore()
const access = useAssetAccessStore()
platform.setCurrentUser('lin')
const fixtureMarkdown = '---\nname: imported-skill\ndescription: "核对交付材料"\ndisplayName: 导入验收技能\nmetadata:\n  author: demo\n---\n按清单核对交付材料。'
const skillArchive = new File([Uint8Array.from(zipSync({
  'imported-skill/SKILL.md': strToU8(fixtureMarkdown),
  'imported-skill/references/checklist.md': strToU8('核对编号'),
  'imported-skill/assets/template.bin': Uint8Array.of(0, 1, 255),
}))], 'skill.zip')
const imported = platform.importPersonalSkill(await readSkillPackage(skillArchive))
assert.equal(imported.name, '导入验收技能')
assert.equal(imported.skillInstructions, '按清单核对交付材料。')
assert.deepEqual(imported.skillMetadata?.metadata, { author: 'demo' })
assert.deepEqual(imported.skillFiles, [
  { name: 'references/checklist.md', content: '核对编号' },
  { name: 'assets/template.bin', content: 'AAH/', encoding: 'base64' },
])
assert(!platform.resourceAccess(imported.id, 'song').hasUsePermission)
const resourceCountAfterImport = platform.resources.length
const identicalPackage = await readSkillPackage(skillArchive)
assert.throws(() => platform.importPersonalSkill(identicalPackage), /已存在/)
assert.equal(platform.resources.length, resourceCountAfterImport)
const withoutSkill = new File([Uint8Array.from(zipSync({ 'README.md': strToU8('readme') }))], 'missing.zip')
await assert.rejects(readSkillPackage(withoutSkill), /SKILL.md/)
const reservedAssistantId = makeId('assistant')
const newAssistantDraft: AssistantDraft = { name: '新建助理 ID 验收', description: '核对创建信息', instructions: '', resourceIds: [], allowedUserIds: [] }
assert(!platform.assistants.some(item => item.id === reservedAssistantId), 'Preparing an assistant ID must not create an assistant')
assert(!platform.createPersonalAssistant({ ...newAssistantDraft, name: ' ' }, reservedAssistantId))
const newAssistant = platform.createPersonalAssistant({ ...newAssistantDraft, icon: 'clipboard-list' }, reservedAssistantId)
assert.equal(newAssistant?.id, reservedAssistantId)
assert(!platform.createPersonalAssistant(newAssistantDraft, reservedAssistantId), 'Creating twice with the same ID must not overwrite the original')
assert.equal(platform.savePersonalAssistant({ ...newAssistantDraft, instructions: '从配置页保存指令' }, reservedAssistantId)?.icon, 'clipboard-list')

assert(platform.connectorAccess('mcp-files').hasUsePermission, 'Legacy MCP direct authorization must resolve to the same connection instance')
const legacyPersonalTool = platform.resources.find(item => item.type === '工具' && item.ownerId === 'lin')!
assert(legacyPersonalTool && !platform.resourceAccess(legacyPersonalTool.id).canEdit)
assert(!platform.savePersonalResource({ ...legacyPersonalTool, description: '不能从门户覆盖工具配置' }, legacyPersonalTool.id))
const legacyConnector = governance.connectors.find(item => item.id === 'connection-demo-supplier-directory')!
assert(platform.connectorAccess(legacyConnector.id, 'song').hasUsePermission)
assert(governance.saveConnector({ name: legacyConnector.name, type: legacyConnector.type, endpoint: legacyConnector.endpoint, credentialMode: 'member' }, legacyConnector.id))
assert(platform.connectorAccess(legacyConnector.id, 'song').hasUsePermission, 'Editing a legacy connector preserves existing approvals as explicit grants')
const generationModel = platform.visibleResources.find(item => item.modelCategory === 'generation')!
assert(generationModel && platform.resourceAccess(generationModel.id).canUse)
assert(!platform.availableComposerModels.some(item => item.id === generationModel.id))
assert(!platform.setDefaultModel(generationModel.id))
assert.equal(platform.modelSelectionStatus(undefined, generationModel.id).model, undefined, 'An explicit category mismatch must block conversation use')
assert(!platform.savePersonalAssistant({ ...newAssistantDraft, modelSelection: 'specified', modelId: generationModel.id }))
const embeddingModel = governance.models.find(item => item.modelCategory === 'embedding')!
assert(embeddingModel && !platform.setAssetDiscoverable(embeddingModel.id, true))
assert(!platform.visibleResources.some(item => item.id === embeddingModel.id))
assert(governance.savePublicModel({ name: '多周期额度模型', description: '', connectionId: 'connection-model-deepseek' }))
const model = governance.models.find(item => item.name === '多周期额度模型')!
const groupId = admin.saveGroup({ name: '模型月额度组', description: '', enabled: true, memberIds: ['song'] })!
const departmentId = platform.users.find(item => item.id === 'song')!.departmentId!
const grants = [
  { subject: 'member' as const, id: 'song', permission: 'use' as const, quota: 5, period: 'day' as const },
  { subject: 'department' as const, id: departmentId, permission: 'use' as const, quota: 30, period: 'day' as const },
  { subject: 'group' as const, id: groupId, permission: 'use' as const, quota: 40, period: 'month' as const },
]
assert(platform.saveResourceAssignments(model.id, grants, 'admin'))
assert(!platform.resourceAccess(model.id).hasUsePermission, 'A backend administrator has no implicit model use permission')
platform.setCurrentUser('song')
assert.deepEqual(platform.modelQuota(model.id).limits.map(item => item.limit), [30, 40])
assert(platform.modelQuota(model.id, 'song', 35).allowed, 'Any valid period source may permit a call')
assert(!platform.modelQuota(model.id, 'song', 41).allowed)
assert(platform.setDefaultModel(model.id))
const specified: AssistantDraft = { name: '额度配置验收', description: '', instructions: '核对结果', resourceIds: [], allowedUserIds: [], modelSelection: 'specified', modelId: model.id }
const assistant = platform.savePersonalAssistant(specified)!
assert(assistant && !assistant.resourceIds.includes(model.id))
const conversationId = platform.createConversation(assistant.id)!
const conversation = platform.personalConversations.find(item => item.id === conversationId)!
await assert.rejects(platform.sendConversationMessage(conversationId, 'x'.repeat(41)), /额度不足/)
assert.equal(conversation.messages.length, 0, 'An explicit model must not silently switch to a different model')
await platform.sendConversationMessage(conversationId, '1234567890')
assert.equal(conversation.messages[0]?.model?.id, model.id)
assert.deepEqual(platform.modelQuota(model.id).limits.map(item => item.used), [10, 10])
assert.equal(platform.modelSelectionStatus(assistant, undefined, 31).model, undefined)
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(model.id, [{ subject: 'member', id: 'song', permission: 'use', quota: 10, period: 'day' }], 'admin'))
assert(!platform.modelQuota(model.id, 'song').allowed)
platform.setCurrentUser('song')
assert(platform.visibleResources.some(item => item.id === model.id), 'Quota exhaustion retains the entitled model card')
assert(!platform.availableComposerModels.some(item => item.id === model.id))
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(model.id, [...grants, { subject: 'member', id: 'zhou', permission: 'use' }], 'admin'))
assert(platform.saveResourceAssignments(model.id, [...grants, { subject: 'everyone', id: '*', permission: 'use' }], 'admin'))
assert(platform.modelQuota(model.id, 'song', 10000).allowed, 'An unlimited source takes precedence')
assert(platform.saveResourceAssignments(model.id, grants, 'admin'))
assert(governance.toggle(model.id, false))
platform.setCurrentUser('song')
assert(platform.visibleResources.some(item => item.id === model.id && item.status === '停用'))
assert(!platform.modelQuota(model.id).allowed)
assert(platform.modelSelectionStatus({ resourceIds: [], modelSelection: 'default' }).model?.id !== model.id)

const secret = 'FAKE-PHASE34-MODEL-CREDENTIAL'
const personal = platform.savePersonalResource({ name: '本人接入模型', type: '模型', description: '', status: '未连接', allowedUserIds: [],
  modelIdentifier: 'local/model-id', modelProtocol: 'openai-responses', personalEndpoint: 'https://model.example.com/v1', credentialValue: secret })!
assert(personal && !JSON.stringify(personal).includes(secret))
assert.equal(platform.testPersonalModel(personal.id), '')
assert(platform.setDefaultModel(personal.id))
const privateAssistant = platform.savePersonalAssistant({ ...specified, name: '本人模型助理', modelId: personal.id })!
assert(platform.saveResourceAssignments(privateAssistant.id, [{ subject: 'member', id: 'lin', permission: 'use' }], 'portal'))
platform.setCurrentUser('lin')
assert(!platform.visibleResources.some(item => item.id === personal.id))
assert(!platform.saveResourceAssignments(personal.id, [{ subject: 'everyone', id: '*', permission: 'use' }], 'admin'))
assert(platform.modelSelectionStatus(privateAssistant).notice.includes('他人的个人模型'))
assert(platform.modelSelectionStatus(privateAssistant).model?.id !== personal.id)
assert(!platform.savePersonalAssistant({ ...specified, modelId: personal.id }))

assert(governance.saveConnector({ name: '本人身份 API 验收', type: '业务 API', endpoint: 'https://business.example.com/api', credentialMode: 'member' }))
const connector = governance.connectors.find(item => item.name === '本人身份 API 验收')!
assert(admin.testConnection(connector.id))
assert.equal(connector.status, '正常')
assert(platform.setAssetDiscoverable(connector.id, true))
assert(governance.saveConnector({ name: '未授权的另一个实例', type: '业务 API', endpoint: 'https://other.example.com/api', credentialMode: 'none' }))
const otherConnector = governance.connectors.find(item => item.name === '未授权的另一个实例')!
assert(admin.testConnection(otherConnector.id))
assert(platform.setAssetDiscoverable(otherConnector.id, true))
platform.setCurrentUser('song')
assert(!platform.setAssetDiscoverable(connector.id, false))
assert(!platform.saveMyConnectorCredential(connector.id, 'fake-ungranted'))
assert(access.submitRequest({ id: connector.id, kind: 'connector' }, '按本人身份核对业务资料'))
assert(!access.submitRequest({ id: connector.id, kind: 'connector' }, '不能重复提交'))
const request = access.latestRequest({ id: connector.id, kind: 'connector' })!
assert.equal(request.asset.id, connector.id)
platform.setCurrentUser('lin')
assert.equal(access.reviewRequest(request.id, 'approved', ''), '')
platform.setCurrentUser('song')
assert(platform.connectorAccess(connector.id).hasUsePermission)
assert(!platform.connectorAccess(connector.id).hasCredential && !platform.connectorAccess(connector.id).canBind)
assert(access.hasConnectorAccess(connector.id), 'Missing credentials must not hide an entitled connector')
assert(!access.hasConnectorAccess(otherConnector.id), 'Approving one API instance cannot authorize another')
assert(!platform.savePersonalAssistant({ ...specified, modelId: personal.id, resourceIds: [connector.id] }))
assert(platform.saveMyConnectorCredential(connector.id, 'FAKE-PHASE34-MEMBER-CREDENTIAL'))
const songCredential = connector.memberCredentialRefs!.song
assert(platform.connectorAccess(connector.id).canBind)
platform.organizationPlugins.push({ id: 'phase34-connector-plugin', name: '接口插件验收', description: '', enabled: false,
  version: '1.0.0', versions: ['1.0.0'], dependencyIds: [], capabilityIds: [connector.id], loadStatus: '已加载' })
assert(platform.connectorAccess(connector.id).hasUsePermission && !platform.connectorAccess(connector.id).canBind)
assert(!access.discoveryEntries.some(entry => entry.asset.id === connector.id), 'A connector with an unavailable plugin is not open for new requests')
platform.organizationPlugins.find(item => item.id === 'phase34-connector-plugin')!.enabled = true
assert(platform.connectorAccess(connector.id).canBind)
assert(!JSON.stringify(connector).includes('FAKE-PHASE34-MEMBER-CREDENTIAL'))
const bound = platform.savePersonalAssistant({ ...specified, name: '完整资产配置验收', modelId: personal.id, resourceIds: [connector.id, 'tool-file-read'] })!
assert(bound)
assert.equal(platform.assistantBindableResources.find(item => item.id === connector.id)?.connectorType, '业务 API')
platform.setCurrentUser('lin')
assert(!platform.connectorAccess(connector.id).hasCredential)
assert(!platform.saveMyConnectorCredential(connector.id, 'fake-admin-without-usage'))
assert.equal(connector.memberCredentialRefs!.song, songCredential)
assert(platform.saveResourceAssignments(bound.id, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin', { allowUnavailable: true }))
platform.setCurrentUser('song')
assert(platform.savePersonalAssistant({ ...specified, name: '旧配置保存', modelId: personal.id, resourceIds: bound.resourceIds, allowedUserIds: [] }, bound.id))
assert(platform.resourceAssignments(bound.id).some(item => item.id === 'zhou'), 'Saving a configuration cannot overwrite a separately saved grant list')
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(connector.id, [], 'admin'))
platform.setCurrentUser('song')
assert(!access.hasConnectorAccess(connector.id))
assert(platform.assistantResourceBindings(bound.id).some(item => item.type === '连接器' && item.status === '未授权'))
assert(platform.savePersonalAssistant({ ...specified, modelId: personal.id, resourceIds: bound.resourceIds }, bound.id), 'Existing invalid references may be retained for repair')
assert(!platform.savePersonalAssistant({ ...specified, modelId: personal.id, resourceIds: [connector.id] }), 'A new form cannot bind a revoked connector')

platform.setCurrentUser('lin')
assert.equal(platform.resolveConnectorId('mcp-files'), 'connection-mcp-files')
assert(platform.saveResourceAssignments('connection-mcp-files', [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
assert.equal(platform.assistantBindableResources.filter(item => item.id === 'connection-mcp-files').length, 1, JSON.stringify(platform.connectorAccess('connection-mcp-files')))
assert(!platform.assistantBindableResources.some(item => item.type === 'MCP'))
const legacyAlias = platform.savePersonalAssistant({ ...specified, modelSelection: 'default', modelId: undefined, resourceIds: ['mcp-files', 'connection-mcp-files'] })!
assert.deepEqual(legacyAlias.resourceIds, ['connection-mcp-files'])
assert(platform.saveResourceAssignments('connection-mcp-files', [], 'admin'))
assert(!platform.connectorAccess('mcp-files').hasUsePermission)
assert(!platform.resourceAccess('mcp-files').hasUsePermission, 'An old MCP alias must not bypass instance revocation')
assert(!platform.capabilityMemberIds('mcp-files', platform.resources.find(item => item.id === 'mcp-files')!.allowedUserIds).includes('lin'), 'Legacy capability views follow the same instance revocation')
assert(governance.transfer([bound.id], 'zhou', false))
platform.setCurrentUser('song')
assert(!platform.savePersonalAssistant({ ...specified, modelId: personal.id }, bound.id))

platform.setCurrentUser('lin')
platform.workbenches.push({ id: 'phase34-formal-workbench', name: '正式授权工作台', description: '', status: 'active', allowedUserIds: [], records: [], icon: 'clipboard-list', color: '#2347d9' })
assert(admin.setCapabilityMembers('phase34-formal-workbench', ['song']))
platform.setCurrentUser('song')
assert(platform.workbenchNavigationItems.some(item => item.id === 'phase34-formal-workbench'))
platform.setCurrentUser('lin')
assert(admin.setCapabilityMembers('phase34-formal-workbench', []))
platform.setCurrentUser('song')
assert(!platform.workbenchNavigationItems.some(item => item.id === 'phase34-formal-workbench'))
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments('workbench-design', [], 'admin'))
platform.setCurrentUser('song')
assert(!access.usesDemoActivation({ id: 'workbench-design', kind: 'workbench' }))
assert(access.canRequest({ id: 'workbench-design', kind: 'workbench' }), 'An explicitly managed demo workbench uses formal approval')

const visibleModels = platform.visibleResources.filter(item => item.type === '模型')
const originalStatuses = visibleModels.map(item => [item.id, platform.resources.find(raw => raw.id === item.id)!.status] as const)
for (const [id] of originalStatuses) platform.resources.find(item => item.id === id)!.status = '停用'
const noModelConversation = platform.createConversation('default')!
await assert.rejects(platform.sendConversationMessage(noModelConversation, '无模型禁止伪造回复'), /暂无可用模型/)
assert.equal(platform.personalConversations.find(item => item.id === noModelConversation)!.messages.length, 0)
for (const [id, status] of originalStatuses) platform.resources.find(item => item.id === id)!.status = status
await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
useOrganizationAdminStore()
assert.deepEqual(restored.resources.find(item => item.id === imported.id)?.skillFiles, imported.skillFiles)
assert.equal(restored.currentUser.defaultModelId, personal.id)
assert.equal(restored.resources.find(item => item.id === personal.id)?.modelIdentifier, 'local/model-id')
assert(!restored.connectorAccess(connector.id, 'song').hasUsePermission)
assert.equal(restored.assistants.find(item => item.id === bound.id)?.userId, 'zhou')
assert.equal(restored.assistants.find(item => item.id === reservedAssistantId)?.icon, 'clipboard-list')
console.log('Portal phases 3–4 passed: model fields and quotas, explicit selection, personal fallback, canonical connector aliases and approvals, own credentials, configuration/grant isolation, invalid bindings, ownership transfer and persistence.')
