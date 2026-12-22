import { libraryCardStatus } from '@/resourceCard'
import { demoStorage } from '@/demoStorage'
import { assistantDraftKey, readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'
import { upgradeSampleAuthorization } from './upgradeSampleAuthorization'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { strToU8, zipSync } from 'fflate'
import { makeAssetDiscoverySamples } from '@/stores/assetDiscoverySample'
import { mcpDirectoryExtension } from '@/assetAccess'
import { readSkillPackage } from '@/skillPackage'
import { type ModelCapability } from '@/modelConfiguration'
import { mcpEditJson, mcpImportIssue, parseMcpImport } from '@/mcpConnection'
import { makeId, usePlatformStore, type AssistantDraft } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'

demoStorage.set('ai-worker-platform-prototype-v2', '')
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
const defaultChat = platform.createConversation(reservedAssistantId)!
const activeIds = () => platform.conversationRuntime(defaultChat)!.bindings.map(item => item.id)
const builtinIds = () => platform.conversationRuntime(defaultChat)!.enabledBuiltinToolIds
const disabledBuiltins = ['dsh:bash', 'dsh:document_render']
assert.equal(builtinIds().length, 42)
assert(disabledBuiltins.every(id => builtinIds().includes(id)))
assert(!platform.savePersonalAssistant({ ...newAssistantDraft, disabledBuiltinToolIds: ['dsh:plugin_manager'] }, reservedAssistantId))
assert(platform.savePersonalAssistant({ ...newAssistantDraft, disabledBuiltinToolIds: disabledBuiltins }, reservedAssistantId))
assert.equal(builtinIds().length, 40)
assert(!builtinIds().some(id => disabledBuiltins.includes(id)))
const defaultIds = ['tool-file-read', 'connection-demo-qms-quality'].sort()
const selectedServices = ['connection-mcp-files', 'personal-mcp-demo-notes-lin']
const initialIds = activeIds()
assert(defaultIds.every(id => initialIds.includes(id)))
assert(!initialIds.some(id => platform.assistantBindingExtension(id) === mcpDirectoryExtension.id))
assert(platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: selectedServices }, reservedAssistantId))
assert(selectedServices.every(id => activeIds().includes(id)))
assert(platform.savePersonalAssistant(newAssistantDraft, reservedAssistantId))
assert.deepEqual(activeIds(), initialIds, 'Removing all services keeps the default tools and non-MCP connectors')
assert(!initialIds.includes('skill-weekly') && !initialIds.includes('personal-mcp-demo-notes-zhou'))
assert.equal(initialIds.length, new Set(initialIds).size)
assert.deepEqual(newAssistant.resourceIds, [], 'Default capabilities are not asset package dependencies')
assert(platform.savePersonalAssistant({ ...newAssistantDraft, disabledCapabilityIds: defaultIds }, reservedAssistantId))
assert(!activeIds().some(id => defaultIds.includes(id)))
assert(!platform.createPersonalAssistant(newAssistantDraft, reservedAssistantId), 'Creating twice with the same ID must not overwrite the original')
assert.equal(platform.savePersonalAssistant({ ...newAssistantDraft, instructions: '从配置页保存指令' }, reservedAssistantId)?.icon, 'clipboard-list')
assert(platform.saveResourceAssignments(reservedAssistantId, [{ subject: 'member', id: 'song', permission: 'use' }], 'portal'))
const personalCopy = platform.copyAssistant(reservedAssistantId)?.configuration
assert(personalCopy && personalCopy.id !== reservedAssistantId && personalCopy.userId === 'lin')
assert.deepEqual(personalCopy.disabledCapabilityIds, defaultIds)
assert.deepEqual(personalCopy.disabledBuiltinToolIds, disabledBuiltins)
assert(platform.savePersonalAssistant({ ...newAssistantDraft, disabledBuiltinToolIds: [] }, reservedAssistantId))
assert.equal(builtinIds().length, 42)
assert.deepEqual(personalCopy.disabledBuiltinToolIds, disabledBuiltins)
assert(platform.savePersonalAssistant({ ...newAssistantDraft, instructions: '从配置页保存指令', disabledCapabilityIds: [] }, reservedAssistantId))
assert.deepEqual(activeIds(), initialIds)
assert.deepEqual(personalCopy.disabledCapabilityIds, defaultIds)
assert.equal(personalCopy.instructions, '从配置页保存指令')
assert.equal(personalCopy.icon, 'clipboard-list')
assert.deepEqual(platform.resourceAssignments(personalCopy.id), [])
assert(!platform.copyAssistant(platform.resolveAssistantId('default')), 'The preinstalled assistant is outside personal copy eligibility')
assert(platform.transferResourceOwnership([personalCopy.id], 'song', false))
platform.setCurrentUser('song')
assert(!platform.copyAssistant(reservedAssistantId), 'A shared personal assistant only grants conversation use')
assert(!platform.copyAssistant(personalCopy.id), 'A transfer changes ownership without changing who created the assistant')
platform.setCurrentUser('lin')
assert(!platform.copyAssistant(personalCopy.id), 'A creator who transferred the assistant no longer owns it')

const organizationAssistantId = makeId('assistant')
const organizationDraft = { ...newAssistantDraft, name: '新建组织助理验收', icon: 'clipboard-list' }
platform.setCurrentUser('song')
assert(!platform.createOrganizationAssistant(organizationDraft, organizationAssistantId))
platform.setCurrentUser('lin')
assert(!platform.createOrganizationAssistant(organizationDraft, reservedAssistantId), 'Both directories use the same ID namespace')
const organizationAssistant = platform.createOrganizationAssistant(organizationDraft, organizationAssistantId)
assert.equal(organizationAssistant?.id, organizationAssistantId)
assert.equal(organizationAssistant.scope, 'organization')
assert(!platform.defaultCapabilityIds(organizationAssistant).some(id => platform.assistantBindingExtension(id) === mcpDirectoryExtension.id))
assert.deepEqual(organizationAssistant.resourceIds, [])
assert(platform.saveOrganizationAssistant({ ...organizationDraft, resourceIds: ['connection-mcp-files'] }, organizationAssistantId))
assert.deepEqual(organizationAssistant.resourceIds, ['connection-mcp-files'])
assert(platform.saveOrganizationAssistant(organizationDraft, organizationAssistantId))
assert.deepEqual(organizationAssistant.resourceIds, [])
assert.equal(organizationAssistant.userId, 'org')
assert.equal(organizationAssistant.creatorId, 'lin')
assert.equal(organizationAssistant.icon, 'clipboard-list')
assert(platform.canEditResourceConfiguration(organizationAssistantId))
assert(!platform.myAssistants.some(item => item.id === organizationAssistantId))
assert.deepEqual(platform.resourceAssignments(organizationAssistantId), [])
assert(!platform.createOrganizationAssistant(organizationDraft, organizationAssistantId))
assert(platform.organizationAssistantResources.some(item => item.id === 'skill-summary'))
assert(platform.organizationAssistantResources.every(item => item.scope === 'organization'
  && ['技能', '知识', '工具', '连接器'].includes(item.type)))
for (const id of ['skill-weekly', 'knowledge-writing', 'personal-mcp-demo-notes-lin']) {
  assert(platform.assistantBindableResources.some(item => item.id === id))
  assert(!platform.saveOrganizationAssistant({ ...organizationDraft, resourceIds: [id] }, organizationAssistantId),
    'The shared editor must enforce the organization catalog for ' + id)
}
const assignedAssistant = platform.saveOrganizationAssistant({ ...organizationDraft, allowedUserIds: ['lin', 'zhou'] })!
assert(!platform.savePersonalAssistant({ ...organizationDraft, instructions: '更新人格' }, assignedAssistant.id))
assert(platform.saveOrganizationAssistant({ ...organizationDraft, instructions: '更新人格' }, assignedAssistant.id))
assert.deepEqual(assignedAssistant.allowedUserIds, ['lin', 'zhou'], 'Saving as an editor must preserve their existing grant')

assert(platform.connectorAccess('mcp-files').hasUsePermission, 'Legacy MCP direct authorization must resolve to the same connection instance')
assert(access.canOpenExtension(mcpDirectoryExtension.id), 'MCP stays visible for accounts without a saved preference')
assert.deepEqual(access.connectorTools('connection-mcp-files').map(([name]) => name), ['list_files', 'read_file'])
assert.deepEqual(access.connectorTools('mcp-files'), access.connectorTools('connection-mcp-files'))
assert(access.connectorTools('connection-demo-discovery-mcp').some(([name]) => name === 'search_project_docs'))
assert.deepEqual(access.connectorTools('missing-connection'), [])
const legacyPersonalTool = platform.resources.find(item => item.type === '工具' && item.ownerId === 'lin')!
assert(legacyPersonalTool && !platform.resourceAccess(legacyPersonalTool.id).canEdit)
assert(!platform.saveOrganizationAssistant({ ...organizationDraft, resourceIds: [legacyPersonalTool.id] }, organizationAssistantId))
assert(!platform.savePersonalResource({ ...legacyPersonalTool, description: '不能从门户覆盖工具配置' }, legacyPersonalTool.id))
const legacyConnector = governance.connectors.find(item => item.id === 'connection-demo-supplier-directory')!
assert(!platform.connectorAccess(legacyConnector.id, 'song').hasUsePermission)
platform.assetAccessRequests.push(...makeAssetDiscoverySamples(1).approvals)
assert(platform.connectorAccess(legacyConnector.id, 'song').hasUsePermission)
assert(governance.saveConnector({ name: legacyConnector.name, type: legacyConnector.type, endpoint: legacyConnector.endpoint, credentialMode: 'member' }, legacyConnector.id))
assert(platform.connectorAccess(legacyConnector.id, 'song').hasUsePermission, 'Editing a legacy connector preserves existing approvals as explicit grants')
const speechModel = platform.visibleResources.find(item => item.modelCategory === 'voice')!
assert(speechModel && platform.resourceAccess(speechModel.id).canUse)
assert.equal(platform.authorizedModelConfig(speechModel.id)?.group, 'voice')
assert.equal(platform.testAuthorizedModel(speechModel.id), '')
assert(!platform.availableComposerModels.some(item => item.id === speechModel.id))
assert(!platform.setDefaultModel(speechModel.id))
assert.equal(platform.modelSelectionStatus(speechModel.id).model, undefined, 'An explicit category mismatch must block conversation use')
for (const category of ['embedding', 'rerank', 'decision']) {
  const model = governance.models.find(item => item.modelCategory === category)
  assert(model && !platform.setAssetDiscoverable(model.id, true))
  assert(!platform.visibleResources.some(item => item.id === model.id))
  assert.equal(platform.authorizedModelConfig(model.id), undefined)
  assert.match(platform.testAuthorizedModel(model.id), /无权/)
}
const sharedModel = governance.savePublicModelAccess({
  modelIdentifier: 'authorized/chat', name: '授权查阅验收', description: '', modelCategory: 'chat', modelCapabilities: ['chat'],
  modelProvider: 'bailian', modelProtocol: 'openai-chat', endpoint: 'https://organization.example.com/v1',
  connectionId: '', credentialValue: 'DEMO-ORGANIZATION-SECRET', tested: true,
})!
assert(sharedModel && platform.saveResourceAssignments(sharedModel.id, [{ subject: 'member', id: 'song', permission: 'use' }], 'admin'))
const orgLink = platform.organizationConnections.find(item => item.id === sharedModel.connectionId)!
assert(orgLink?.credentialRef)
assert.equal(platform.authorizedModelConfig(sharedModel.id), undefined, 'Admin rights alone cannot open a portal model')
assert.match(platform.testAuthorizedModel(sharedModel.id), /无权/)
platform.setCurrentUser('song')
assert.deepEqual(platform.authorizedModelConfig(sharedModel.id), {
  id: 'authorized/chat', name: '授权查阅验收', group: 'chat', provider: 'bailian',
  protocol: 'openai-chat', url: 'https://organization.example.com/v1',
})
const orgBefore = JSON.stringify([sharedModel, orgLink, platform.modelQuota(sharedModel.id)])
assert.equal(platform.testAuthorizedModel(sharedModel.id), '')
assert.equal(JSON.stringify([sharedModel, orgLink, platform.modelQuota(sharedModel.id)]), orgBefore)
const originalCredential = orgLink.credentialRef
orgLink.credentialRef = undefined
assert.match(platform.testAuthorizedModel(sharedModel.id), /配置不完整/)
orgLink.credentialRef = originalCredential
orgLink.status = '异常'
orgLink.lastError = 'DEMO-ORGANIZATION-SECRET'
assert.match(platform.testAuthorizedModel(sharedModel.id), /^连接测试未通过，请联系管理员检查企业模型。$/)
assert.equal(orgLink.status, '异常')
orgLink.status = '正常'
delete orgLink.lastError
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(sharedModel.id, [], 'admin'))
platform.setCurrentUser('song')
assert.equal(platform.authorizedModelConfig(sharedModel.id), undefined)
assert.match(platform.testAuthorizedModel(sharedModel.id), /无权/)
platform.setCurrentUser('lin')
assert(governance.savePublicModel({ name: '多周期额度模型', description: '', connectionId: 'connection-model-deepseek', modelCapabilities: ['chat'] }))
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
const assistantDraft: AssistantDraft = { name: '额度配置验收', description: '', instructions: '核对结果', resourceIds: [], allowedUserIds: [] }
const assistant = platform.savePersonalAssistant(assistantDraft)!
assert(assistant && !assistant.resourceIds.includes(model.id))
const conversationId = platform.createConversation(assistant.id)!
const conversation = platform.personalConversations.find(item => item.id === conversationId)!
platform.setConversationModel(conversationId, model.id)
await assert.rejects(platform.sendConversationMessage(conversationId, 'x'.repeat(41)), /额度不足/)
assert.equal(conversation.messages.length, 0, 'An explicit model must not silently switch to a different model')
await platform.sendConversationMessage(conversationId, '1234567890')
assert.equal(conversation.messages[0]?.model?.id, model.id)
assert.deepEqual(platform.modelQuota(model.id).limits.map(item => item.used), [10, 10])
assert.equal(platform.modelSelectionStatus(model.id, 31).model, undefined)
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
assert.match(platform.testAuthorizedModel(model.id), /停用/)
assert.equal(model.status, '停用')
assert(!platform.modelQuota(model.id).allowed)
assert(platform.modelSelectionStatus().model?.id !== model.id)

const secret = 'FAKE-PHASE34-MODEL-CREDENTIAL'
const personal = platform.savePersonalResource({ name: '本人接入模型', type: '模型', description: '', status: '未连接', allowedUserIds: [],
  modelIdentifier: 'local/model-id', modelProtocol: 'openai-responses', personalEndpoint: 'https://model.example.com/v1',
  credentialValue: secret, modelCapabilities: ['chat'] })!
assert(personal && !JSON.stringify(personal).includes(secret))
assert.equal(platform.authorizedModelConfig(personal.id), undefined)
assert.match(platform.testAuthorizedModel(personal.id), /无权/)
assert.equal(platform.testPersonalModel(personal.id), '')
assert(platform.setDefaultModel(personal.id))
const nonChatDraft = { name: '个人非对话模型', type: '模型' as const, description: '', status: '未连接' as const,
  allowedUserIds: [], modelIdentifier: 'local/non-chat', personalEndpoint: 'https://model.example.com/v1', credentialValue: secret,
  modelCapabilities: ['vision', 'embedding', 'rerank', 'image'] satisfies ModelCapability[] }
for (const category of ['embedding', 'rerank', 'decision'] as const) {
  const draft = { ...nonChatDraft, name: '个人-' + category, modelIdentifier: 'local/' + category,
    modelCategory: category, modelCapabilities: [category] }
  const item = platform.savePersonalResource(draft)!
  assert(item && platform.testPersonalModel(item.id) === '')
  assert(platform.catalogResourcesFor('song', '模型').some(row => row.id === item.id))
  assert(!platform.catalogResourcesFor('lin', '模型').some(row => row.id === item.id))
  assert(!platform.setDefaultModel(item.id))
  assert(platform.savePersonalResource({ ...draft, name: draft.name + '-edit' }, item.id))
  assert(platform.removeMyModel(item.id, 'delete'))
  assert(!platform.visibleResources.some(row => row.id === item.id))
}
assert(!platform.savePersonalResource({ ...nonChatDraft, modelIdentifier: '本地模型' }))
const nonChatModel = platform.savePersonalResource(nonChatDraft)!
assert.deepEqual(nonChatModel.modelCapabilities, ['vision', 'embedding', 'rerank', 'image'])
assert.equal(platform.testPersonalModel(nonChatModel.id), '')
assert(platform.visibleResources.some(item => item.id === nonChatModel.id))
assert(!platform.setDefaultModel(nonChatModel.id))
assert(!platform.availableComposerModels.some(item => item.id === nonChatModel.id))
assert.match(platform.modelSelectionStatus(nonChatModel.id).reason, /对话模型/)
assert(!platform.savePersonalResource({ ...nonChatDraft, modelCapabilities: [] }))
assert(!platform.savePersonalResource({ ...nonChatDraft, modelCapabilities: [] }, nonChatModel.id))
assert.deepEqual(nonChatModel.modelCapabilities, ['vision', 'embedding', 'rerank', 'image'])
const privateAssistant = platform.savePersonalAssistant({ ...assistantDraft, name: '本人模型助理' })!
Object.assign(privateAssistant, { modelSelection: 'specified', modelId: personal.id })
assert(platform.saveResourceAssignments(privateAssistant.id, [{ subject: 'member', id: 'lin', permission: 'use' }], 'portal'))
platform.setCurrentUser('lin')
assert(!platform.visibleResources.some(item => item.id === personal.id))
assert(!platform.saveResourceAssignments(personal.id, [{ subject: 'everyone', id: '*', permission: 'use' }], 'admin'))
const privateAssistantChat = platform.createConversation(privateAssistant.id)!
assert.notEqual(platform.conversationRuntime(privateAssistantChat)?.model?.id, personal.id)
assert.match(platform.modelSelectionStatus(personal.id).reason, /使用权/)

assert(admin.saveConnection({ name: '模型接入验收连接', type: '模型', endpoint: 'https://model.example.com/v1',
  modelProvider: 'openai-compatible', modelProtocol: 'openai-responses', credentialMode: 'organization', credentialValue: secret }))
const verificationConnection = platform.organizationConnections.find(item => item.name === '模型接入验收连接')!
const publicModelDraft = { name: '单模型检测验收', description: '', connectionId: verificationConnection.id,
  modelIdentifier: 'verification-model', modelCapabilities: ['chat', 'vision'] as ('chat' | 'vision')[] }
assert(governance.publicModelTestIssue(publicModelDraft))
assert(admin.testConnection(verificationConnection.id))
assert.equal(governance.publicModelTestIssue(publicModelDraft), '')
assert.match(governance.publicModelTestIssue({ ...publicModelDraft, modelIdentifier: '模型名称' }), /英文标识/)
assert(!governance.savePublicModel({ ...publicModelDraft, modelIdentifier: '模型名称' }))
assert.match(governance.publicModelTestIssue({ ...publicModelDraft, modelCapabilities: [] }), /至少选择一项模型能力/)
assert(!governance.savePublicModel({ ...publicModelDraft, modelCapabilities: [] }))
assert(!governance.models.some(item => item.name === publicModelDraft.name), 'Testing validates a draft without registering a model')
assert(governance.savePublicModel(publicModelDraft))
const verifiedPublic = governance.models.find(item => item.name === publicModelDraft.name)!
assert.equal(verifiedPublic.status, '未连接')
assert(governance.toggle(verifiedPublic.id, false))
assert(governance.toggle(verifiedPublic.id, true))
assert.equal(verifiedPublic.status, '未连接', 'Enabling a pending model does not substitute for its test')
assert(governance.savePublicModel({ ...publicModelDraft, tested: true }, verifiedPublic.id))
assert.equal(verifiedPublic.status, '可用')
assert(!governance.savePublicModel({ ...publicModelDraft, modelCapabilities: [] }, verifiedPublic.id))
assert.deepEqual(verifiedPublic.modelCapabilities, ['chat', 'vision'])
assert(platform.saveResourceAssignments(verifiedPublic.id, [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
assert(platform.availableComposerModels.some(item => item.id === verifiedPublic.id))
assert(governance.savePublicModel({ ...publicModelDraft, modelCapabilities: ['embedding', 'rerank'], tested: true }, verifiedPublic.id))
assert.equal(verifiedPublic.status, '可用')
assert.deepEqual(verifiedPublic.modelCapabilities, ['embedding', 'rerank'])
assert(!platform.availableComposerModels.some(item => item.id === verifiedPublic.id))
assert.match(platform.modelSelectionStatus(verifiedPublic.id).reason, /对话模型/)
assert(admin.saveConnection({ ...verificationConnection, endpoint: 'https://model-updated.example.com/v1' }, verificationConnection.id))
assert.equal(verifiedPublic.status, '未连接')
assert(!verifiedPublic.modelChecked)
assert(!JSON.stringify(platform.organizationConnections).includes(secret), 'Only a mock credential reference is retained')

const directAccess = { name: '直接接入验收模型', description: '', connectionId: '', modelIdentifier: 'direct-model', modelCapabilities: ['chat'] as ModelCapability[],
  modelProvider: 'openai-compatible', modelProtocol: 'openai-chat', endpoint: 'https://direct.example.com/v1', credentialValue: secret } as const
const connectionCount = platform.organizationConnections.length
assert.match(governance.publicModelAccessIssue({ ...directAccess, modelCapabilities: [] }, undefined, true), /至少选择一项模型能力/)
assert.equal(governance.savePublicModelAccess({ ...directAccess, modelCapabilities: [] }), undefined)
assert.equal(platform.organizationConnections.length, connectionCount, 'An empty capability selection must not create a model connection')
assert.equal(governance.publicModelAccessIssue(directAccess, undefined, true), '')
assert.equal(platform.organizationConnections.length, connectionCount, 'Draft testing creates no connection')
const directModel = governance.savePublicModelAccess({ ...directAccess, tested: true })
assert(directModel)
assert.equal(directModel.status, '可用')
assert(platform.sharingTarget(directModel.id), 'The saved model can open its permission panel by ID')
assert.deepEqual(platform.resourceAssignments(directModel.id), [])
assert.equal(governance.savePublicModelAccess(directAccess), undefined)
assert.equal(platform.organizationConnections.length, connectionCount + 1, 'A duplicate model creates no orphan connection')

const sharedId = directModel.connectionId!
assert(governance.savePublicModel({ name: '共用接入验收模型', description: '', connectionId: sharedId, modelCapabilities: ['chat'] }))
const edited = governance.savePublicModelAccess({ ...directAccess, connectionId: sharedId, endpoint: 'https://another.example.com/v1' }, directModel.id)
assert(edited)
assert.equal(edited.status, '未连接')
assert.notEqual(edited.connectionId, sharedId)
assert.equal(platform.organizationConnections.find(item => item.id === sharedId)?.endpoint, directAccess.endpoint)
assert(!JSON.stringify(platform.organizationConnections).includes(secret))

assert(governance.saveConnector({ name: '本人身份 API 验收', type: '业务 API', endpoint: 'https://business.example.com/api', credentialMode: 'member' }))
const connector = governance.connectors.find(item => item.name === '本人身份 API 验收')!
assert(admin.testConnection(connector.id))
assert.equal(connector.status, '正常')
assert(!platform.setAssetDiscoverable(connector.id, true))
assert(governance.saveConnector({ name: '未授权的另一个实例', type: '业务 API', endpoint: 'https://other.example.com/api', credentialMode: 'none' }))
const otherConnector = governance.connectors.find(item => item.name === '未授权的另一个实例')!
assert(admin.testConnection(otherConnector.id))
assert(!platform.setAssetDiscoverable(otherConnector.id, true))
platform.setCurrentUser('song')
assert(!platform.setAssetDiscoverable(connector.id, false))
assert(!platform.saveMyConnectorCredential(connector.id, 'fake-ungranted'))
assert(!access.canRequest({ id: connector.id, kind: 'connector' }))
assert(!access.submitRequest({ id: connector.id, kind: 'connector' }, '按本人身份核对业务资料'))
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(connector.id, [{ subject: 'member', id: 'song', permission: 'use' }], 'admin'))
platform.setCurrentUser('song')
assert(platform.connectorAccess(connector.id).hasUsePermission)
assert(!platform.connectorAccess(connector.id).hasCredential && !platform.connectorAccess(connector.id).canBind)
assert(access.hasConnectorAccess(connector.id), 'Missing credentials must not hide an entitled connector')
assert(!access.hasConnectorAccess(otherConnector.id), 'Assigning one API instance cannot authorize another')
assert(!platform.savePersonalAssistant({ ...assistantDraft, resourceIds: [connector.id] }))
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
const bound = platform.savePersonalAssistant({ ...assistantDraft, name: '完整资产配置验收', resourceIds: [connector.id, 'tool-file-read'] })!
assert(bound)
assert.equal(platform.assistantBindableResources.find(item => item.id === connector.id)?.connectorType, '业务 API')
platform.setCurrentUser('lin')
assert(!platform.connectorAccess(connector.id).hasCredential)
assert(!platform.saveMyConnectorCredential(connector.id, 'fake-admin-without-usage'))
assert.equal(connector.memberCredentialRefs!.song, songCredential)
assert(platform.saveResourceAssignments(bound.id, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin', { allowUnavailable: true }))
platform.setCurrentUser('song')
assert(platform.savePersonalAssistant({ ...assistantDraft, name: '旧配置保存', resourceIds: bound.resourceIds, allowedUserIds: [] }, bound.id))
assert(platform.resourceAssignments(bound.id).some(item => item.id === 'zhou'), 'Saving a configuration cannot overwrite a separately saved grant list')
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(connector.id, [], 'admin'))
platform.setCurrentUser('song')
assert(!access.hasConnectorAccess(connector.id))
assert(platform.assistantResourceBindings(bound.id).some(item => item.type === '连接器' && item.status === '未授权'))
assert(platform.savePersonalAssistant({ ...assistantDraft, resourceIds: bound.resourceIds }, bound.id), 'Existing invalid references may be retained for repair')
assert(!platform.savePersonalAssistant({ ...assistantDraft, resourceIds: [connector.id] }), 'A new form cannot bind a revoked connector')

platform.setCurrentUser('lin')
assert.equal(platform.resolveConnectorId('mcp-files'), 'connection-mcp-files')
upgradeSampleAuthorization(platform, 'connection-mcp-files')
assert(platform.saveResourceAssignments('connection-mcp-files', [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
assert.equal(platform.assistantBindableResources.filter(item => item.id === 'connection-mcp-files').length, 1, JSON.stringify(platform.connectorAccess('connection-mcp-files')))
assert(!platform.assistantBindableResources.some(item => item.type === 'MCP'))
const legacyAlias = platform.savePersonalAssistant({ ...assistantDraft, resourceIds: ['mcp-files', 'connection-mcp-files'] })!
assert.deepEqual(legacyAlias.resourceIds, ['connection-mcp-files'])
access.setExtensionEntryEnabled(mcpDirectoryExtension.id, false)
assert(!access.canOpenExtension(mcpDirectoryExtension.id))
assert(!activeIds().some(id => platform.assistantBindingExtension(id) === mcpDirectoryExtension.id))
assert(!platform.defaultCapabilityIds(organizationAssistant).includes('connection-mcp-files'))
assert.deepEqual(legacyAlias.resourceIds, [])
assert(!platform.savePersonalAssistant({ ...assistantDraft, resourceIds: ['mcp-files'] }, legacyAlias.id))
assert(platform.runtimeBinding('connection-mcp-files').canUse, 'Removing MCP bindings keeps the service grant')
assert.deepEqual(access.connectorTools('connection-mcp-files').map(([name]) => name), ['list_files', 'read_file'])
platform.setCurrentUser('song')
assert(access.canOpenExtension(mcpDirectoryExtension.id), 'Another account keeps its own MCP preference')
platform.setCurrentUser('lin')
assert(!access.canOpenExtension(mcpDirectoryExtension.id))
assert(platform.saveResourceAssignments('connection-mcp-files', [], 'admin'))
assert(!platform.connectorAccess('mcp-files').hasUsePermission)
assert.deepEqual(access.connectorTools('mcp-files'), [], 'An old MCP alias must not expose tools after revocation')
assert(!platform.resourceAccess('mcp-files').hasUsePermission, 'An old MCP alias must not bypass instance revocation')
assert(!platform.capabilityMemberIds('mcp-files', platform.resources.find(item => item.id === 'mcp-files')!.allowedUserIds).includes('lin'), 'Legacy capability views follow the same instance revocation')
assert(governance.transfer([bound.id], 'zhou', false))
platform.setCurrentUser('song')
assert(!platform.savePersonalAssistant(assistantDraft, bound.id))

platform.setCurrentUser('lin')
platform.workbenches.push({ id: 'phase34-formal-workbench', name: '正式授权工作台', description: '', status: 'active', allowedUserIds: [], records: [], icon: 'clipboard-list', color: '#2347d9' })
assert(admin.setCapabilityMembers('phase34-formal-workbench', ['song']))
platform.setCurrentUser('song')
assert(platform.workbenchDirectoryItems.some(item => item.id === 'phase34-formal-workbench'))
platform.setCurrentUser('lin')
assert(admin.setCapabilityMembers('phase34-formal-workbench', []))
platform.setCurrentUser('song')
assert(!platform.workbenchDirectoryItems.some(item => item.id === 'phase34-formal-workbench'))
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments('workbench-design', [], 'admin'))
platform.setCurrentUser('song')
assert(!access.usesDemoActivation({ id: 'workbench-design', kind: 'workbench' }))
assert(!access.canRequest({ id: 'workbench-design', kind: 'workbench' }), 'Workbench access requires assignment')

const visibleModels = platform.visibleResources.filter(item => item.type === '模型')
const originalStatuses = visibleModels.map(item => [item.id, platform.resources.find(raw => raw.id === item.id)!.status] as const)
for (const [id] of originalStatuses) platform.resources.find(item => item.id === id)!.status = '停用'
const noModelConversation = platform.createConversation('default')!
await assert.rejects(platform.sendConversationMessage(noModelConversation, '无模型禁止伪造回复'), /暂无可用模型/)
assert.equal(platform.personalConversations.find(item => item.id === noModelConversation)!.messages.length, 0)
for (const [id, status] of originalStatuses) platform.resources.find(item => item.id === id)!.status = status

const requestDay = new Date()
const priorDay = new Date(requestDay.getFullYear(), requestDay.getMonth(), requestDay.getDate() - 1)
conversation.messages.push({ ...conversation.messages[0]!, id: 'previous-day-model-usage', createdAt: priorDay.toISOString(), estimatedTokens: 27 })
assert.equal(platform.modelUsage('song', model.id, 'day'), 10)
assert.equal(platform.modelUsage('song', model.id, 'month'), priorDay.getMonth() === requestDay.getMonth() ? 37 : 10)
assert.equal(platform.modelUsage('zhou', model.id, 'month'), 0)

platform.setCurrentUser('lin')
assert(governance.savePublicModel({ name: '移除验收公共模型', description: '', connectionId: 'connection-model-deepseek', modelCapabilities: ['chat'] }))
const removableModel = governance.models.find(item => item.name === '移除验收公共模型')!
assert(!platform.setAssetDiscoverable(removableModel.id, true))
assert(!admin.setCapabilityDiscoverable(removableModel.id, true))
platform.resources.find(item => item.id === removableModel.id)!.discoverable = true
const legacyModelAsset = { id: removableModel.id, kind: 'resource', type: '模型', name: removableModel.name } as const
platform.setCurrentUser('song')
assert(!platform.visibleResources.some(item => item.id === removableModel.id))
assert(!access.canRequest(legacyModelAsset))
assert(!access.submitRequest(legacyModelAsset, '使用公共模型'))
const legacyRequestId = 'legacy-pending-model-request'
platform.assetAccessRequests.unshift({
  id: legacyRequestId, asset: legacyModelAsset, memberId: 'song', purpose: '使用公共模型',
  submittedAt: new Date().toISOString(), status: 'pending',
})
assert(!access.discoveryEntries.some(entry => entry.asset.id === removableModel.id))
platform.setCurrentUser('lin')
assert(!access.reviewQueue.some(request => request.id === legacyRequestId))
assert.notEqual(access.reviewRequest(legacyRequestId, 'approved', ''), '')
assert(!platform.resourceAccess(removableModel.id, 'song').hasUsePermission)
assert(platform.saveResourceAssignments(removableModel.id, [{ subject: 'everyone', id: '*', permission: 'use' }], 'admin'))
assert(!platform.removeMyModel(personal.id, 'delete'), 'Portal deletion is available only to the owner')
platform.setCurrentUser('song')
assert(platform.setDefaultModel(removableModel.id))
assert(!platform.removeMyModel(removableModel.id, 'delete'))
assert(platform.removeMyModel(removableModel.id, 'remove'))
assert(!platform.resourceAccess(removableModel.id).hasUsePermission)
assert(!platform.visibleResources.some(item => item.id === removableModel.id))
assert(!platform.availableComposerModels.some(item => item.id === removableModel.id))
assert(!access.discoveryEntries.some(entry => entry.asset.id === removableModel.id))
assert(!platform.currentUser.defaultModelId)
assert(platform.resourceAccess(removableModel.id, 'zhou').hasUsePermission)
assert.deepEqual(platform.resourceAssignments(removableModel.id).map(grant => grant.subject), ['everyone'])

const deletedModel = platform.savePersonalResource({ ...nonChatDraft, name: '删除验收个人模型' })!
assert(!platform.removeMyModel(deletedModel.id, 'remove'))
assert(platform.removeMyModel(deletedModel.id, 'delete'))
assert(!platform.resources.some(item => item.id === deletedModel.id))
assert(platform.setDefaultModel(personal.id))

platform.setCurrentUser('lin')
const sharedSkill = platform.copySkill(imported.id)!
const deletedSkill = platform.copySkill(imported.id)!
sharedSkill.editorIds = ['song'] // Existing editor is retained until the recipient removes the skill.
assert(platform.saveResourceAssignments(sharedSkill.id, [
  { subject: 'member', id: 'song', permission: 'copy' },
  { subject: 'member', id: 'zhou', permission: 'use' },
], 'portal'))
assert(platform.saveResourceAssignments(deletedSkill.id, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'portal'))
assert(!platform.dismissSharedSkill(sharedSkill.id))
platform.setCurrentUser('song')
assert(platform.canEditResourceConfiguration(sharedSkill.id) && platform.canCopySkill(sharedSkill.id))
assert(!platform.deleteSkill(sharedSkill.id, 'portal'))
assert(platform.dismissSharedSkill(sharedSkill.id))
assert(!platform.dismissSharedSkill(sharedSkill.id))
assert(!platform.catalogResources.some(item => item.id === sharedSkill.id))
assert(!platform.assistantBindableResources.some(item => item.id === sharedSkill.id))
assert.equal(platform.runtimeBinding(sharedSkill.id).status, '未授权')
assert(!platform.canEditResourceConfiguration(sharedSkill.id) && !platform.canCopySkill(sharedSkill.id))
assert(platform.resourceAccess(sharedSkill.id, 'zhou').hasUsePermission)
assert(platform.resourceAssignments(sharedSkill.id).some(grant => grant.id === 'song'))
platform.setCurrentUser('lin')
assert(platform.restoreDismissedSkill(sharedSkill.id, 'song', 'portal'))
assert(platform.resourceAccess(sharedSkill.id, 'song').canCopy)
assert(platform.deleteSkill(deletedSkill.id, 'portal'))
assert.equal(platform.runtimeBinding(deletedSkill.id, 'zhou').status, '已删除')
platform.setCurrentUser('song')
assert(platform.dismissSharedSkill(sharedSkill.id))

platform.setCurrentUser('lin')
assert.deepEqual(access.connectorTools('mcp-files', 'admin'), access.connectorTools('connection-mcp-files', 'admin'))
assert(access.connectorTools('connection-mcp-files', 'admin').length > 0)
assert.throws(() => parseMcpImport('not json'), /JSON 格式错误/)
assert.throws(() => parseMcpImport('{"mcpServers":{"first":{},"second":{}}}'), /一个服务条目/)
const oauthUrl = 'https://example.invalid/mcp'
const draftFor = (scenario: string) => parseMcpImport(JSON.stringify({ [scenario]: { url: 'https://mcp.example.com/' + scenario } }))
const failedListing = draftFor('list-error')
const blocked = admin.importMcpConnection(failedListing, false, true)
assert(blocked && blocked.status === '已停用' && blocked.checks?.[0]?.issue === 'list')
assert(!admin.setConnectionEnabled(blocked.id, true))
assert(!admin.importMcpConnection(failedListing, true, true))
assert(admin.updateMcpConnection(blocked.id, { ...failedListing, retryListing: true }, true))
assert.equal(blocked.status, '已停用')
assert(admin.setConnectionEnabled(blocked.id, true))
assert(!admin.updateMcpConnection(blocked.id, draftFor('offline')))
assert.equal(blocked.endpoint, failedListing.endpoint)
assert.equal(blocked.status, '正常')
const parseRemote = (config: object) => parseMcpImport(JSON.stringify({ 'OAuth 服务': { url: oauthUrl, ...config } }))
assert.equal(parseRemote({ auth: 'oauth2' }).credentialMode, 'oauth')
for (const mode of ['environment', 'member'] as const) {
  assert.throws(() => parseRemote({ auth: mode }), /认证方式仅支持/)
  const legacy = { ...parseRemote({}), credentialMode: mode }
  assert.match(mcpImportIssue(legacy), /认证方式仅支持/)
  assert.match(mcpImportIssue(legacy, parseRemote({})), /认证方式仅支持/)
  assert.equal(mcpImportIssue({ ...legacy, description: '更新服务说明' }, legacy), '')
}
assert.throws(() => parseRemote({ oauth: {}, headers: { AUTHORIZATION: 'Bearer ignored' } }), /Authorization/)
assert.throws(() => parseRemote({ auth: { type: 'oauth', token: 'unused' } }), /不能同时使用/)
assert.throws(() => parseRemote({ headers: { 'X-Name': 'one', x_name: 'two' } }), /请求头名称重复/)
assert.throws(() => parseRemote({ headers: { __jsExpr: 'invalid' } }), /请求头名称无效/)
assert.throws(() => parseRemote({ headers: { 'X-Name': 'one\r\ntwo' } }), /换行/)
assert.throws(() => parseRemote({ headers: { 'X-Name': 1 } }), /字符串/)
assert.throws(() => parseMcpImport('{"local":{"command":"demo","headers":{"X-Name":"one"}}}'), /本地命令/)
assert.throws(() => parseMcpImport('{"local":{"command":"demo","env":{"A":123}}}'), /字符串/)
assert.throws(() => parseMcpImport('{"local":{"command":"demo","cwd":123}}'), /工作目录/)
const oauthDraft = parseRemote({ transport: 'streamable-http', oauth: { clientId: ' client ', scope: 'tools.read' },
  headers: { 'X-Tenant': 'east', 'X-API-Key': 'private-test-value' } })
assert.equal(oauthDraft.credentialMode, 'oauth')
assert(!admin.importMcpConnection(oauthDraft, true, true))
assert.match(mcpImportIssue({ ...oauthDraft, endpoint: 'http://cloud.example.com/mcp' }), /HTTPS/)
const orgOauth = admin.importMcpConnection({ ...oauthDraft, oauthGranted: true }, true, true)
assert(orgOauth && orgOauth.mcpConfig?.transport === 'http')
assert.equal(orgOauth.status, '正常')
assert.deepEqual(orgOauth.mcpConfig.oauth, { clientId: 'client', scope: 'tools.read' })
assert.equal(orgOauth.mcpConfig.headers?.[0]?.value, 'east')
assert(orgOauth.mcpConfig.headers?.[1]?.ref)
assert(!JSON.stringify(orgOauth).includes('private-test-value'))
const oauthJson = mcpEditJson(orgOauth)
assert(!oauthJson.includes('private-test-value') && !oauthJson.includes(orgOauth.credentialRef!))
const oauthJsonConfig = JSON.parse(oauthJson)['OAuth 服务']
assert.equal(oauthJsonConfig.headers['X-API-Key'], '****')
assert.equal(oauthJsonConfig.headers['X-Tenant'], 'east')
assert.throws(() => parseMcpImport(oauthJson), /密钥值/)
assert.throws(() => parseMcpImport(oauthJson.replace('X-API-Key', 'X-Key'), orgOauth), /密钥值/)
assert.throws(() => parseMcpImport(oauthJson.replace(oauthUrl, 'https://other.example.org/mcp'), orgOauth), /密钥值/)
const previousAuth = orgOauth.credentialRef
const previousKey = orgOauth.mcpConfig.headers?.[1]?.ref
assert(admin.updateMcpConnection(orgOauth.id, parseMcpImport(oauthJson, orgOauth), true))
assert.equal(orgOauth.credentialRef, previousAuth)
assert.equal(orgOauth.mcpConfig.headers?.[1]?.ref, previousKey)
const retained = { ...oauthDraft, mcpConfig: orgOauth.mcpConfig }
assert(!admin.updateMcpConnection(orgOauth.id, { ...retained, endpoint: 'https://other.example.org/mcp' }))
assert(admin.updateMcpConnection(orgOauth.id, { ...retained, name: '改名后的企业服务' }))
assert.equal(orgOauth.mcpConfig.headers?.[1]?.ref, retained.mcpConfig.headers?.[1]?.ref)
assert(admin.updateMcpConnection(orgOauth.id, parseRemote({ transport: 'http', headers: { 'X-Tenant': 'central' } })))
assert.equal(orgOauth.credentialMode, 'none')
assert(!orgOauth.mcpConfig.oauth && orgOauth.mcpConfig.headers?.length === 1)
assert.throws(() => parseMcpImport('{"mixed":{"url":"https://example.invalid/mcp","command":"node"}}'), /填写一项/)
assert.equal(parseRemote({ transport: 'sse' }).mcpConfig.transport, 'sse')
assert.equal(parseRemote({ type: 'sse' }).mcpConfig.transport, 'sse')
const mcpDraft = parseMcpImport('{"mcp_servers":{"remote-demo":{"url":"https://example.invalid/mcp","transport":"streamable-http","auth":"bearer"}}}')
assert.equal(mcpDraft.mcpConfig.transport, 'http')
assert(!admin.importMcpConnection(mcpDraft, true, true), 'A failed draft test blocks save and enable')
const savedMcp = admin.importMcpConnection(mcpDraft, false, true)
assert(savedMcp)
assert.equal(savedMcp.status, '已停用')
assert.equal(savedMcp.checks?.[0]?.status, '异常')
assert(!admin.setConnectionEnabled(savedMcp.id, true), 'A failed test also blocks enable from the connector')
assert.equal(platform.resolveConnectorId(savedMcp.id), savedMcp.id)
assert.deepEqual(platform.resourceAssignments(savedMcp.id), [])
const credential = 'placeholder-test-token'
const secondMcp = admin.importMcpConnection({ ...mcpDraft, credentialValue: credential }, true, true)
assert(secondMcp)
assert.equal(secondMcp.name, 'remote-demo-2')
assert.equal(secondMcp.checks?.[0]?.status, '正常')
assert(secondMcp.credentialRef && !JSON.stringify(secondMcp).includes(credential))
const bearerJson = mcpEditJson(secondMcp)
assert.equal(JSON.parse(bearerJson).mcp_servers['remote-demo'].auth.token, '****')
assert(!bearerJson.includes(credential) && !bearerJson.includes(secondMcp.credentialRef))
const originalRef = secondMcp.credentialRef
const bearerEdit = { ...parseMcpImport(bearerJson, secondMcp), name: secondMcp.name }
assert(admin.updateMcpConnection(secondMcp.id, bearerEdit, true))
assert.equal(secondMcp.credentialRef, originalRef)
assert.throws(() => parseMcpImport(bearerJson, savedMcp), /Bearer Token/)
assert.throws(() => parseMcpImport(bearerJson.replace('example.invalid', 'elsewhere.invalid'), secondMcp), /Bearer Token/)
assert(admin.updateMcpConnection(secondMcp.id, { ...bearerEdit, credentialValue: 'replacement-test-token' }))
assert.notEqual(secondMcp.credentialRef, originalRef)
assert(!JSON.stringify(secondMcp).includes('replacement-test-token'))
const stdioDraft = parseMcpImport('{"local-demo":{"command":"node","args":["mcp.js","  ","--project","a b"],"env":{"API_KEY":"placeholder-secret","REGION":"east"},"cwd":" /data/work "}}')
const stdioMcp = admin.importMcpConnection(stdioDraft, false, false)
assert(stdioMcp && stdioMcp.mcpConfig?.transport === 'stdio')
const localConfig = stdioMcp.mcpConfig
assert.equal(localConfig.command, 'node')
assert.deepEqual(localConfig.args, ['mcp.js', '--project', 'a b'])
assert.equal(localConfig.cwd, '/data/work')
assert(localConfig.env?.[0]?.ref && localConfig.env[0].value === '')
assert.deepEqual(localConfig.env[1], { key: 'REGION', value: 'east', secret: false })
assert(!admin.updateMcpConnection(stdioMcp.id, { ...stdioDraft, mcpConfig: { ...localConfig, command: 'other' } }))
assert(admin.updateMcpConnection(stdioMcp.id, { ...stdioDraft, mcpConfig: { ...localConfig, cwd: '/data/project' } }))
assert.equal(stdioMcp.mcpConfig.env?.[0]?.ref, localConfig.env[0].ref)
assert.equal(stdioMcp.mcpConfig.cwd, '/data/project')
assert(admin.testConnection(stdioMcp.id) && admin.setConnectionEnabled(stdioMcp.id, true))
assert.equal(stdioMcp.status, '正常')
assert(!JSON.stringify(stdioMcp).includes('placeholder-secret'))
const stdioJson = mcpEditJson(stdioMcp)
assert.deepEqual(JSON.parse(stdioJson)['local-demo'].env, { API_KEY: '****', REGION: 'east' })
assert.throws(() => parseMcpImport(stdioJson.replace('"node"', '"other"'), stdioMcp), /密钥值/)
assert(admin.updateMcpConnection(stdioMcp.id, parseMcpImport(stdioJson, stdioMcp)))
assert.equal(stdioMcp.mcpConfig.env?.[0]?.ref, localConfig.env[0].ref)

platform.setCurrentUser('song')
const personalOauth = platform.importPersonalMcp(oauthDraft)
assert(personalOauth && personalOauth.mcpConfig?.transport === 'http')
const personalJson = mcpEditJson(personalOauth)
assert(platform.updatePersonalMcp(personalOauth.id, parseMcpImport(personalJson, personalOauth)))
assert.notEqual(personalOauth.mcpConfig.headers?.[1]?.ref, previousKey)
assert(!platform.runtimeBinding(personalOauth.id).canUse)
assert.equal(personalOauth.checks?.[0]?.issue, 'authorization')
assert(platform.updatePersonalMcp(personalOauth.id, { ...oauthDraft, oauthGranted: true }))
assert(platform.runtimeBinding(personalOauth.id).canUse)
const pendingService = platform.importPersonalMcp(failedListing)
assert(pendingService && pendingService.status === '异常')
assert(!platform.runtimeBinding(pendingService.id).canUse)
assert.equal(access.mcpToolLabel(pendingService.id, 0), '工具列表获取失败')
assert(platform.testPersonalMcp(pendingService.id)?.status === '正常')
assert(platform.runtimeBinding(pendingService.id).canUse)
const checkCount = pendingService.checks!.length
assert(platform.updatePersonalMcp(pendingService.id, { ...failedListing, description: '只改说明' }))
assert.equal(pendingService.checks!.length, checkCount + 1)
const staleDraft = draftFor('refresh-error')
const staleService = platform.importPersonalMcp(staleDraft)!
const expectedTools = access.connectorTools(staleService.id)
assert(expectedTools.length)
assert(platform.updatePersonalMcp(staleService.id, staleDraft))
assert.equal(staleService.checks?.[0]?.tools, 'stale')
assert.deepEqual(access.connectorTools(staleService.id), expectedTools)
assert.match(access.mcpToolNotice(staleService.id), /沿用上次清单/)
assert(platform.runtimeBinding(staleService.id).canUse)
assert(platform.testPersonalMcp(staleService.id)?.status === '正常')
assert.equal(access.mcpToolNotice(staleService.id), '')
for (const service of [pendingService, staleService]) assert(platform.deletePersonalMcp(service.id))
assert(!JSON.stringify(personalOauth).includes('private-test-value'))
assert(personalOauth.mcpConfig.headers?.[1]?.ref !== retained.mcpConfig.headers?.[1]?.ref)
assert(!platform.updatePersonalMcp(personalOauth.id, retained))
assert(platform.updatePersonalMcp(personalOauth.id, stdioDraft))
const personalLocal = platform.myMcpConnections.find(service => service.id === personalOauth.id)?.mcpConfig
assert(personalLocal?.transport === 'stdio' && personalLocal.cwd === '/data/work')
assert(personalLocal.env?.[0]?.ref && personalLocal.env[0].ref !== localConfig.env[0].ref)
assert(!JSON.stringify(personalLocal).includes('placeholder-secret'))
assert.equal(personalOauth.credentialMode, 'none')
const privateMcp = platform.importPersonalMcp(mcpDraft)
assert(privateMcp)
assert.equal(privateMcp.ownerId, 'song')
assert.equal(privateMcp.name, 'remote-demo', 'Personal names are independent of organization names')
assert.equal(platform.myMcpConnections[0]?.id, privateMcp.id)
assert(!platform.organizationConnections.some(item => item.id === privateMcp.id))
assert.equal(privateMcp.status, '异常')
assert(!platform.runtimeBinding(privateMcp.id).canUse)
assert(platform.saveMyConnectorCredential(privateMcp.id, credential))
assert.equal(platform.testPersonalMcp(privateMcp.id)?.status, '正常')
assert.equal(privateMcp.status, '正常')
assert(platform.runtimeBinding(privateMcp.id).canUse)
assert(access.connectorConnections(privateMcp.id).some(item => item.id === privateMcp.id))
const songMcpAgent = platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: [privateMcp.id] })!
assert(songMcpAgent)
assert(!JSON.stringify(privateMcp).includes(credential))

platform.setCurrentUser('lin')
assert(!platform.portalConnectors.some(item => item.id === privateMcp.id))
assert(!platform.runtimeBinding(privateMcp.id).name)
assert.deepEqual(access.connectorConnections(privateMcp.id), [])
assert(!platform.saveMyConnectorCredential(privateMcp.id, credential))
assert(!platform.canDistributeResource(privateMcp.id))
assert(!platform.importPersonalMcp(mcpDraft), 'The disabled MCP directory cannot import personal services')
access.setExtensionEntryEnabled(mcpDirectoryExtension.id, true)
const otherPrivateMcp = platform.importPersonalMcp({ ...mcpDraft, credentialValue: credential })
assert(otherPrivateMcp && platform.runtimeBinding(otherPrivateMcp.id).canUse)
assert(!activeIds().includes(otherPrivateMcp.id), 'Importing a service does not attach it to existing assistants')
assert(!platform.saveOrganizationAssistant({ ...newAssistantDraft, resourceIds: [otherPrivateMcp.id] }, organizationAssistantId),
  'Organization assistants cannot bind the editor’s personal MCP service')
const linMcpAgent = platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: [otherPrivateMcp.id] })!
access.setExtensionEntryEnabled(mcpDirectoryExtension.id, false)
assert.deepEqual(linMcpAgent.resourceIds, [])
assert.deepEqual(songMcpAgent.resourceIds, [privateMcp.id])
assert(platform.runtimeBinding(otherPrivateMcp.id).canUse)

const originalEngineGrants = platform.resourceAssignments('knowledge')
const knowledgeDraft = { name: '知识库绑定验收', description: '独立知识库', documents: [{ title: '交付须知', text: '按交付单编号核对。' }] }
const libraryId = admin.saveKnowledgeLibrary(knowledgeDraft)!
assert(libraryId)
assert.deepEqual(platform.resourceAssignments(libraryId), [])
assert(!platform.runtimeBinding(libraryId).canUse)
assert(admin.setCapabilityEnabled(libraryId, false))
const updatedDocuments = [{ title: '新版须知', text: '按交付编号复核。' }]
assert(admin.saveKnowledgeLibrary({ ...knowledgeDraft, documents: updatedDocuments }, libraryId))
assert.equal(platform.resources.find(item => item.id === libraryId)?.status, '停用')
assert(governance.toggle(libraryId, true))
assert.equal(platform.resources.find(item => item.id === libraryId)?.status, '可用')
const emptyLibraryId = admin.saveKnowledgeLibrary({ ...knowledgeDraft, name: '空知识库校验', documents: [] })!
assert(emptyLibraryId && governance.toggle(emptyLibraryId, false) && governance.toggle(emptyLibraryId, true))
const emptyLibraryGrant = [{ subject: 'member' as const, id: 'lin', permission: 'edit' as const }]
assert(platform.saveResourceAssignments(emptyLibraryId, emptyLibraryGrant, 'admin'))
assert(platform.resourceAccess(emptyLibraryId).canEdit && !platform.runtimeBinding(emptyLibraryId).canUse)
assert.match(platform.runtimeBinding(emptyLibraryId).reason ?? '', /暂无资料/)
const libraryLabel = () => libraryCardStatus(platform.catalogResources.find(item => item.id === emptyLibraryId)!)
assert.equal(libraryLabel(), '暂无资料')
assert(admin.saveKnowledgeLibrary({ ...knowledgeDraft, name: '空知识库校验' }, emptyLibraryId, 'portal'))
assert(platform.runtimeBinding(emptyLibraryId).canUse)
assert.equal(libraryLabel(), undefined)
assert(platform.saveResourceAssignments(emptyLibraryId, [], 'admin'))
assert(!platform.runtimeBinding(emptyLibraryId).canUse)
const catalogAssistant = platform.saveOrganizationAssistant({ ...newAssistantDraft, resourceIds: [libraryId] })
assert(catalogAssistant, 'Enterprise references use catalog permissions')
assert(!platform.runtimeBinding(libraryId).canUse, 'Configuration does not grant library access')
const knowledgeGrants = ['lin', 'song'].map(id => ({ subject: 'member' as const, id, permission: 'use' as const }))
assert(platform.saveResourceAssignments(libraryId, knowledgeGrants, 'admin'))
upgradeSampleAuthorization(platform, 'knowledge')
assert(platform.saveResourceAssignments('knowledge', knowledgeGrants.slice(0, 1), 'admin'))
const knowledgeAgent = platform.saveOrganizationAssistant({ ...newAssistantDraft, name: '引用知识库验收', resourceIds: [libraryId] })!
const personalKnowledgeAgent = platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: [libraryId] })!
access.setExtensionEntryEnabled('knowledge', false)
assert.deepEqual(personalKnowledgeAgent.resourceIds, [])
assert(!platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: [libraryId] }))
access.setExtensionEntryEnabled('knowledge', true)
assert.deepEqual(personalKnowledgeAgent.resourceIds, [])
assert.deepEqual(knowledgeAgent.resourceIds, [libraryId])
assert(platform.runtimeBinding(libraryId, 'lin').canUse)
assert(platform.resourceAccess(libraryId, 'song').hasUsePermission)
assert(!platform.runtimeBinding(libraryId, 'song').canUse, 'The library grant cannot replace the knowledge engine grant')
assert(platform.saveResourceAssignments('knowledge', originalEngineGrants, 'admin'))
assert(platform.runtimeBinding(libraryId, 'song').canUse)
assert(platform.saveResourceAssignments(libraryId, knowledgeGrants.slice(0, 1), 'admin'))
assert.equal(platform.runtimeBinding(libraryId, 'song').status, '未授权')
assert.deepEqual(knowledgeAgent.resourceIds, [libraryId], 'Revoking library access keeps the agent binding for repair')
assert(platform.saveResourceAssignments(libraryId, knowledgeGrants, 'admin'))
assert(platform.runtimeBinding(libraryId, 'song').canUse)
assert.deepEqual(knowledgeAgent.resourceIds, [libraryId])
assert(platform.saveResourceAssignments(libraryId, knowledgeGrants.slice(0, 1), 'admin'))
platform.setCurrentUser('song')
assert(!platform.savePersonalAssistant({ ...newAssistantDraft, resourceIds: [libraryId] }), 'The configuration cannot add a revoked library')

const extensionInstanceIds = ['ontology:project-delivery', 'workflow:knowledge-review']
const extensionDraft = { ...newAssistantDraft, name: '扩展实例绑定验收', resourceIds: extensionInstanceIds }
assert(!platform.savePersonalAssistant(extensionDraft), 'A member cannot bind instances of an unassigned extension')
assert.equal(platform.runtimeBinding(extensionInstanceIds[0]).name, undefined)

platform.setCurrentUser('lin')
access.setExtensionEntryEnabled('ontology', true)
access.setExtensionEntryEnabled('workflow', true)
const extensionAssistant = platform.savePersonalAssistant(extensionDraft)!
assert.deepEqual(extensionAssistant.resourceIds, extensionInstanceIds)
const extensionCopy = platform.copyAssistant(extensionAssistant.id)!.configuration
assert.deepEqual(extensionCopy.resourceIds, extensionInstanceIds)
const organizationBindings = { ...organizationDraft, resourceIds: [...extensionInstanceIds, 'connection-demo-mcp-project-calendar'] }
assert(!platform.saveOrganizationAssistant(organizationBindings, organizationAssistantId))
for (const id of ['ontology', 'workflow']) {
  assert(access.canOpenExtension(id))
  usePluginPackageImportsStore().retryInstallation('plugin-sample-' + id)
  assert(access.canOpenExtension(id))
}
assert(platform.saveOrganizationAssistant(organizationBindings, organizationAssistantId))
assert.deepEqual(organizationAssistant.resourceIds, organizationBindings.resourceIds)
assert.deepEqual(platform.resourceAssignments(organizationAssistantId), [])
const extensionKey = assistantDraftKey('lin', extensionAssistant.id)
const copyKey = assistantDraftKey('lin', extensionCopy.id)
saveConfigurationDraft(extensionKey, { revision: platform.assistantConfigurationRevision(extensionAssistant),
  fields: { ...extensionDraft, instructions: '未保存的人格', resourceIds: ['ontology:equipment-maintenance', 'workflow:knowledge-review'] } })
saveConfigurationDraft(copyKey, { revision: 'conflict', fields: extensionDraft })
assert(access.affectedAssistantCount('ontology') >= 2)
access.setExtensionEntryEnabled('ontology', false)
assert.deepEqual(extensionAssistant.resourceIds, ['workflow:knowledge-review'])
assert.deepEqual(extensionCopy.resourceIds, ['workflow:knowledge-review'])
const cleaned = readConfigurationDraft<AssistantDraft>(extensionKey)!
assert.deepEqual(cleaned.fields.resourceIds, ['workflow:knowledge-review'])
assert.equal(cleaned.fields.instructions, '未保存的人格')
assert.equal(cleaned.revision, platform.assistantConfigurationRevision(extensionAssistant))
assert.equal(readConfigurationDraft(copyKey)?.revision, 'conflict')
assert.equal(access.affectedAssistantCount('ontology'), 0)
access.setExtensionEntryEnabled('workflow', false)
assert.deepEqual(organizationAssistant.resourceIds, organizationBindings.resourceIds)
assert(!platform.savePersonalAssistant(extensionDraft, extensionAssistant.id))
for (const id of ['ontology', 'workflow']) access.setExtensionEntryEnabled(id, true)
assert.deepEqual(extensionAssistant.resourceIds, [])
assert.deepEqual(extensionCopy.resourceIds, [])
assert.deepEqual(readConfigurationDraft<AssistantDraft>(extensionKey)?.fields.resourceIds, [])
assert.deepEqual(readConfigurationDraft<AssistantDraft>(copyKey)?.fields.resourceIds, [])
assert(platform.savePersonalAssistant(extensionDraft, extensionAssistant.id), 'Instances can be added again explicitly')

const originalOntologyGrants = platform.resourceAssignments('ontology')
assert(platform.saveResourceAssignments('ontology', [], 'admin'))
assert.equal(platform.runtimeBinding(extensionInstanceIds[0]).status, '未授权')
assert(platform.savePersonalAssistant(extensionDraft, extensionAssistant.id), 'An existing instance may be retained after revocation')
assert(!platform.savePersonalAssistant(extensionDraft), 'A revoked extension cannot be added to another assistant')
assert(platform.saveOrganizationAssistant(organizationBindings, organizationAssistantId), 'An existing organization binding survives revocation')
assert(platform.saveOrganizationAssistant(organizationBindings, catalogAssistant.id), 'Portal revocation does not change the organization catalog')
assert(platform.saveResourceAssignments('ontology', originalOntologyGrants, 'admin'))
platform.setCurrentUser('song')

await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
useOrganizationAdminStore()
const restoredAccess = useAssetAccessStore()
assert(restoredAccess.canOpenExtension(mcpDirectoryExtension.id))
restored.setCurrentUser('lin')
assert(!restoredAccess.canOpenExtension(mcpDirectoryExtension.id), 'The disabled MCP directory stays hidden within this demo')
restoredAccess.setExtensionEntryEnabled(mcpDirectoryExtension.id, true)
assert(restoredAccess.canOpenExtension(mcpDirectoryExtension.id))
restored.setCurrentUser('song')
assert(!restored.resourceAccess(removableModel.id, 'song').hasUsePermission)
assert(restored.resourceAccess(removableModel.id, 'zhou').hasUsePermission)
assert(!restored.resources.some(item => item.id === deletedModel.id))
assert(!restored.resourceAccess(sharedSkill.id, 'song').hasUsePermission)
assert(restored.resourceAccess(sharedSkill.id, 'zhou').hasUsePermission)
assert(!restored.resources.some(item => item.id === deletedSkill.id))
assert.deepEqual(restored.resources.find(item => item.id === imported.id)?.skillFiles, imported.skillFiles)
assert.equal(restored.currentUser.defaultModelId, personal.id)
assert.equal(restored.resources.find(item => item.id === personal.id)?.modelIdentifier, 'local/model-id')
assert(!restored.connectorAccess(connector.id, 'song').hasUsePermission)
assert.equal(restored.assistants.find(item => item.id === bound.id)?.userId, 'zhou')
assert.equal(restored.assistants.find(item => item.id === reservedAssistantId)?.icon, 'clipboard-list')
assert.deepEqual(restored.assistants.find(item => item.id === knowledgeAgent.id)?.resourceIds, [libraryId])
assert.deepEqual(restored.resources.find(item => item.id === libraryId)?.knowledgeDocuments, updatedDocuments)
assert.deepEqual(restored.assistants.find(item => item.id === extensionAssistant.id)?.resourceIds, extensionInstanceIds)
assert.deepEqual(restored.assistants.find(item => item.id === extensionCopy.id)?.resourceIds, [])
assert.deepEqual(restored.assistants.find(item => item.id === linMcpAgent.id)?.resourceIds, [])
console.log('Portal phases 3–4 passed: model fields and quotas, explicit selection, personal fallback, canonical connector aliases and approvals, own credentials, configuration/grant isolation, invalid bindings, ownership transfer and in-memory snapshots.')
