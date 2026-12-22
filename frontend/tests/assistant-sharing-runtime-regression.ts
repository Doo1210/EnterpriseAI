import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import { formatEffectivePermissions, grantSummaryLabels, type ResourceGrant } from '@/resourceGovernance'
import { assistantPromptLength, assistantPromptLimit } from '@/assistantPrompt'

await nextTick()
demoStorage.set('ai-worker-platform-prototype-v2', '')
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const governance = useResourceManagementStore()
const sharedWorkspaces = useSharedWorkspacesStore()
platform.setCurrentUser('lin')
assert(governance.savePublicModel({ name: '会话验收模型', description: '', connectionId: 'connection-model-deepseek', modelCapabilities: ['chat'] }))
const model = governance.models.find(item => item.name === '会话验收模型')!
const everyoneGrant: ResourceGrant = { subject: 'everyone', id: '*', permission: 'use' }
assert(platform.saveResourceAssignments(model.id, [everyoneGrant], 'admin'))
function skill(id: string, ownerId = 'lin', dependencyIds: string[] = []) {
  platform.resources.push({ id, name: id, description: '', type: '技能', ownerId, scope: 'personal',
    status: '可用', allowedUserIds: [], grants: [], skillInstructions: `${id}-v1`, dependencyIds,
    skillFiles: [{ name: 'reference.md', content: '附件第一版' }], skillMetadata: { nested: { revision: 1 } } } as Resource)
  return platform.resources.find(item => item.id === id)!
}
function assistant(name: string, resourceIds: string[] = []) {
  return platform.savePersonalAssistant({ name, description: '', instructions: `${name}-v1`, resourceIds,
    allowedUserIds: [] })!
}
function share(id: string, grants: ResourceGrant[], via: 'portal' | 'admin' = 'portal') {
  return platform.saveResourceAssignments(id, grants, via)
}
const groupId = admin.saveGroup({ name: '跨部门共享验收组', description: '', enabled: true, memberIds: ['song', 'zhou'] })!
const group = platform.organizationGroups.find(item => item.id === groupId)!
const groupGrant: ResourceGrant = { subject: 'group', id: groupId, permission: 'use' }
const directZhou: ResourceGrant = { subject: 'member', id: 'zhou', permission: 'use' }

const legacyAudienceSkill = skill('legacy-assistant-audience-skill')
const legacyAudienceAssistant = assistant('历史授权范围验收', [legacyAudienceSkill.id])
assert(!share(legacyAudienceAssistant.id, [everyoneGrant], 'portal'))
assert(!platform.saveResourceAssignments(legacyAudienceAssistant.id, [everyoneGrant], 'admin'))
assert.deepEqual(platform.resourceAssignments(legacyAudienceAssistant.id), [])
assert.deepEqual(platform.resourceAssignments(legacyAudienceSkill.id), [])

legacyAudienceAssistant.grants = [{ ...everyoneGrant }]
assert(platform.capabilityMemberIds(legacyAudienceAssistant.id).includes('song'))
assert(share(legacyAudienceAssistant.id, [everyoneGrant, directZhou]))
assert.deepEqual(platform.resourceAssignments(legacyAudienceSkill.id), [])
assert(share(legacyAudienceAssistant.id, [directZhou]))
assert(!platform.capabilityMemberIds(legacyAudienceAssistant.id).includes('song'))
assert(!share(legacyAudienceAssistant.id, [everyoneGrant, directZhou]))
assert.deepEqual(platform.resourceAssignments(legacyAudienceAssistant.id), [directZhou])

const sharedConfiguration = assistant('共享配置模型验收')
Object.assign(sharedConfiguration, { modelSelection: 'specified', modelId: model.id })
assert(share(sharedConfiguration.id, [groupGrant]))
platform.resources.push({ id: 'song-shared-assistant-model', ownerId: 'song', scope: 'personal', type: '模型',
  name: '成员专用模型', description: '', allowedUserIds: [], status: '可用' })
const chosenModel = platform.resources.find(item => item.id === 'song-shared-assistant-model')!
platform.setCurrentUser('song')
assert(platform.setDefaultModel(chosenModel.id))
const originalChat = platform.createConversation(sharedConfiguration.id)!
await platform.sendConversationMessage(originalChat, '使用个人默认模型')
assert.equal(platform.conversationRuntime(originalChat)!.model?.id, chosenModel.id)
assert(!platform.savePersonalAssistant({ ...sharedConfiguration, name: '无权覆盖', allowedUserIds: [] }, sharedConfiguration.id))
const preferredChat = platform.createConversation(sharedConfiguration.id)!
platform.setConversationModel(preferredChat, model.id)
await platform.sendConversationMessage(preferredChat, '使用会话选择的模型')
const explicitlySelectedChat = platform.personalConversations.find(item => item.id === preferredChat)!
assert.equal(explicitlySelectedChat.messages[0]!.model?.id, model.id)
assert.equal(platform.conversationRuntime(originalChat)!.model?.id, chosenModel.id)
platform.setConversationModel(preferredChat, '')
assert.equal(platform.conversationRuntime(preferredChat)!.model?.id, chosenModel.id)
assert.equal(explicitlySelectedChat.messages[0]!.model?.id, model.id)
assert.equal(sharedConfiguration.modelId, model.id)
platform.setCurrentUser('zhou')
const anotherMemberChat = platform.createConversation(sharedConfiguration.id)!
assert.equal(platform.conversationRuntime(anotherMemberChat)!.model?.id, platform.modelSelectionStatus().model?.id)
platform.setCurrentUser('lin')
assert(share(sharedConfiguration.id, []))
platform.setCurrentUser('song')
assert(!platform.sharedAssistants.some(item => item.id === sharedConfiguration.id))
platform.setCurrentUser('lin')

const packageAssistant = assistant('覆盖更新并发验收')
packageAssistant.packageKey = 'phase56-overwrite'
assert(share(packageAssistant.id, [directZhou]))
const previousConfiguration = platform.assistantConfigurationRevision(packageAssistant)
assert.equal(governance.importPackage(JSON.stringify({ resources: [{ key: packageAssistant.packageKey, type: '助理', name: '覆盖后的配置', instructions: '资源包的新正文', resourceIds: [] }] }), true), 1)
assert.equal(packageAssistant.instructions, '资源包的新正文')
assert.equal(platform.savePersonalAssistant({ ...packageAssistant, instructions: '旧表单不能覆盖', allowedUserIds: [] }, packageAssistant.id, previousConfiguration), undefined)
assert.equal(packageAssistant.instructions, '资源包的新正文')
assert.deepEqual(platform.resourceAssignments(packageAssistant.id), [directZhou])

const legacyPrompt = '请按进展、风险和下一步汇报。\n\n## 输出格式\n使用列表。'
const structuredPrompt = [legacyPrompt, '## 作业流程', '先汇总进展，再列出下一步。', '## 作业流程', '保留用户自定标题。'].join('\n')
assert.equal(assistantPromptLength('文'.repeat(19_999) + '😀'), assistantPromptLimit)

const toggledSkill = skill('assistant-toggle-skill')
const toolId = 'tool-file-read'
const toggledAssistant = assistant('资源启停验收', [toggledSkill.id, toolId])
const enabledChat = platform.createConversation(toggledAssistant.id)!
await platform.sendConversationMessage(enabledChat, '按首次配置使用')
assert(platform.savePersonalAssistant({
  ...toggledAssistant, instructions: structuredPrompt, resourceIds: [], disabledSkillIds: [toggledSkill.id],
}, toggledAssistant.id))
assert.deepEqual(toggledAssistant.disabledSkillIds, [toggledSkill.id])
assert.equal(toggledAssistant.instructions, structuredPrompt)
assert.deepEqual(platform.conversationRuntime(enabledChat)!.configuration!.resourceIds, [toggledSkill.id, toolId])
// 历史快照保留初始配置，实际调用按技能、MCP 引用和工具、连接器的最新开关计算。
assert.deepEqual(platform.conversationRuntime(enabledChat)!.bindings, [])
const liveMcpIds = ['工作笔记 MCP', '企业文档 MCP', 'QMS 质量管理'].map(name => {
  const item = platform.assistantBindableResources.find(resource => resource.name === name && resource.status === '可用')
  assert(item, name)
  return item.id
})
assert(platform.savePersonalAssistant({ ...toggledAssistant, resourceIds: liveMcpIds }, toggledAssistant.id))
const runningWithMcp = platform.sendConversationMessage(enabledChat, '本轮使用两个服务和一个连接器')
assert(platform.savePersonalAssistant({ ...toggledAssistant, resourceIds: [] }, toggledAssistant.id))
await runningWithMcp
const mcpRound = platform.personalConversations.find(item => item.id === enabledChat)!.messages.at(-2)!.execution!
assert.deepEqual(mcpRound.resourceIds, liveMcpIds)
assert.deepEqual(mcpRound.skillMarkers, {})
assert.deepEqual(platform.conversationRuntime(enabledChat)!.bindings, [])
const disabledChat = platform.createConversation(toggledAssistant.id)!
assert.deepEqual(platform.conversationRuntime(disabledChat)!.configuration!.resourceIds, [])
assert(platform.resourceAccess(toolId).canUse, 'Disabling a tool preserves the member’s asset access')
assert(!governance.toggle(toggledSkill.id, false))
assert(platform.resourceAccess(toggledSkill.id).canUse, 'The assistant switch leaves skill access unchanged')
const secondAssistant = assistant('独立技能开关', [toggledSkill.id])
assert.deepEqual(secondAssistant.resourceIds, [toggledSkill.id])
assert.deepEqual(toggledAssistant.disabledSkillIds, [toggledSkill.id])
assert(platform.savePersonalAssistant({ ...toggledAssistant, resourceIds: [toggledSkill.id, toolId] }, toggledAssistant.id))
assert.deepEqual(toggledAssistant.disabledSkillIds, [])
assert.deepEqual(platform.conversationRuntime(enabledChat)!.bindings.map(item => item.id), [toggledSkill.id, toolId])

const running = platform.sendConversationMessage(enabledChat, '使用这一轮的工具设置')
assert(platform.savePersonalAssistant({ ...toggledAssistant, resourceIds: [toggledSkill.id] }, toggledAssistant.id))
await running
const existingChat = platform.personalConversations.find(chat => chat.id === enabledChat)!
assert(existingChat.messages.at(-2)?.execution?.resourceIds?.includes(toolId))
await platform.sendConversationMessage(enabledChat, '下一轮使用新的开关')
assert.deepEqual(existingChat.messages.at(-2)?.execution?.resourceIds, [toggledSkill.id])
assert.equal(existingChat.assistantConfiguration!.instructions, '资源启停验收-v1')
assert(platform.savePersonalAssistant({ ...toggledAssistant, resourceIds: [toggledSkill.id, toolId] }, toggledAssistant.id))

const creatorToolId = 'creator-authorized-tool'
const directLin: ResourceGrant = { subject: 'member', id: 'lin', permission: 'use' }
platform.resources.push({ id: creatorToolId, name: '创建人权限验收工具', description: '', type: '工具', scope: 'organization',
  ownerId: 'org', status: '可用', allowedUserIds: [] })
assert(share(creatorToolId, [directLin], 'admin'))
const creatorSkill = skill('creator-tool-dependent-skill', 'lin', [creatorToolId])
assert(share(creatorSkill.id, [directZhou]))
const creatorAssistant = assistant('创建人工具权限验收', [creatorToolId, creatorSkill.id])
assert.equal(creatorAssistant.creatorId, 'lin')
assert(share(creatorAssistant.id, [directZhou]))
platform.setCurrentUser('zhou')
assert(!platform.resourceAccess(creatorToolId).hasUsePermission)
const creatorChat = platform.createConversation(creatorAssistant.id)!
const sharedSession = platform.personalConversations.find(item => item.id === creatorChat)!
assert.equal(sharedSession.assistantId, creatorAssistant.id)
assert.equal(sharedSession.userId, 'zhou')
assert(platform.assistantResourceBindings(creatorAssistant.id).every(binding => binding.status === '可用'))
const toolBinding = () => platform.conversationRuntime(creatorChat)!.bindings.find(binding => binding.id === creatorToolId)!
assert(toolBinding().canUse)
assert.equal(toolBinding().name, undefined)
await platform.sendConversationMessage(creatorChat, '使用原助理已配置的工具')
assert.equal(sharedSession.assistantConfiguration?.instructions, creatorAssistant.instructions)
assert.deepEqual(sharedSession.messages[0]!.execution?.resourceIds, [creatorToolId, creatorSkill.id])
assert(sharedSession.messages[0]!.execution?.skillMarkers?.[creatorSkill.id])

const pendingCreatorTool = platform.sendConversationMessage(creatorChat, '发送中撤回创建人工具授权')
platform.setCurrentUser('lin')
assert(share(creatorToolId, [directZhou], 'admin'))
platform.setCurrentUser('zhou')
await pendingCreatorTool
assert(platform.resourceAccess(creatorToolId).canUse)
assert(!toolBinding().canUse)
assert.match(toolBinding().reason, /创建人未获得/)
assert.deepEqual(sharedSession.messages.at(-2)!.execution?.resourceIds, [])

platform.setCurrentUser('lin')
assert(share(creatorToolId, [directLin], 'admin'))
assert(platform.transferResourceOwnership([creatorAssistant.id], 'zhou', false))
platform.setCurrentUser('zhou')
assert.equal(creatorAssistant.userId, 'zhou')
assert.equal(creatorAssistant.creatorId, 'lin')
assert(toolBinding().canUse)
const creatorAccount = platform.users.find(user => user.id === 'lin')!
const originalCreatorStatus = creatorAccount.status
creatorAccount.status = 'disabled'
assert.match(toolBinding().reason, /创建人不可用/)
creatorAccount.status = originalCreatorStatus
assert(toolBinding().canUse)
platform.setCurrentUser('lin')

const owned = skill('phase56-owned')
const shared = assistant('共享助理权限隔离验收', [owned.id])
const expectedGrants = JSON.stringify(platform.resourceAssignments(shared.id))
assert(!share(shared.id, [{ ...directZhou, permission: 'copy' }]), 'Personal assistant sharing only grants conversation use')
assert(share(shared.id, [groupGrant]))
assert.deepEqual(platform.resourceAssignments(owned.id), [], 'Sharing an assistant must leave its resources unchanged')
assert(!platform.resourceAccess(owned.id, 'song').hasUsePermission)
platform.setCurrentUser('song')
const songChat = platform.createConversation(shared.id)!
assert(!platform.canCopyAssistant(shared.id))
assert(!platform.canEditResourceConfiguration(shared.id))
assert.equal(platform.conversationRuntime(songChat)!.bindings[0]!.status, '未授权')
await platform.sendConversationMessage(songChat, '共享助理跳过未授权技能')
assert.equal(platform.personalConversations.find(chat => chat.id === songChat)!.messages[0]!.execution!.resourceIds!.length, 0)

platform.setCurrentUser('lin')
assert(!platform.saveResourceAssignments(shared.id, [directZhou], 'portal', { expectedGrants }), 'A stale authorization list cannot overwrite newer changes')
assert(share(shared.id, [groupGrant, directZhou]))
assert(platform.saveResourceAssignments(owned.id, [groupGrant], 'portal'))
assert(platform.resourceAccess(owned.id, 'song').hasUsePermission)
assert(!platform.resourceAccess(owned.id, 'song').canCopy)
platform.setCurrentUser('song')
assert.equal(platform.visibleResources.find(item => item.id === owned.id)?.skillInstructions, undefined)
await platform.sendConversationMessage(songChat, '使用单独获权的技能')
assert(platform.personalConversations.find(chat => chat.id === songChat)!.messages.at(-2)!.execution!.resourceIds!.includes(owned.id))

// A group toggle affects each independently granted resource; an overlapping direct assistant grant survives.
group.enabled = false
assert.match(platform.conversationRuntime(songChat)!.bindingIssue, /无法使用/)
await assert.rejects(platform.sendConversationMessage(songChat, '权限失效'), /无法使用/)
platform.setCurrentUser('zhou')
const zhouChat = platform.createConversation(shared.id)!
assert.equal(platform.conversationRuntime(zhouChat)!.bindingIssue, '')
assert.equal(platform.conversationRuntime(zhouChat)!.bindings[0]!.status, '未授权')
await platform.sendConversationMessage(zhouChat, '可选技能跳过')
assert.equal(platform.personalConversations.find(chat => chat.id === zhouChat)!.messages[0]!.execution!.resourceIds!.length, 0)
group.enabled = true
assert(platform.conversationRuntime(zhouChat)!.bindings[0]!.canUse)
platform.setCurrentUser('lin')
assert(share(shared.id, []))
assert.deepEqual(platform.resourceAssignments(owned.id), [groupGrant], 'Deleting the assistant authorization leaves the skill authorization intact')

// Sharing leaves both stronger grants and borrowed skills intact.
assert(platform.saveResourceAssignments(owned.id, [{ ...groupGrant, permission: 'copy' }], 'portal'))
assert(share(shared.id, [groupGrant]))
assert.equal(platform.resourceAssignments(owned.id)[0]!.permission, 'copy')
const borrowed = skill('phase56-borrowed', 'song')
assert(platform.saveResourceAssignments(borrowed.id, [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
const borrower = assistant('借用技能助理', [borrowed.id])
assert(share(borrower.id, [directZhou]))
assert(!platform.resourceAccess(borrowed.id, 'zhou').hasUsePermission)
assert(share(borrower.id, [directZhou], 'admin'))
assert(!platform.resourceAccess(borrowed.id, 'zhou').hasUsePermission)

// Snapshots keep the original assistant instructions and the first-used nested skill payload.
const child = skill('phase56-child')
const parent = skill('phase56-parent', 'lin', [child.id])
const frozen = assistant('上下文固定验收', [parent.id])
assert(share(frozen.id, [directZhou]))
assert(platform.saveResourceAssignments(parent.id, [directZhou], 'portal'))
assert(platform.saveResourceAssignments(child.id, [directZhou], 'portal'))
platform.setCurrentUser('zhou')
const frozenId = platform.createConversation(frozen.id)!
const chat = platform.personalConversations.find(item => item.id === frozenId)!
assert.equal(chat.assistantConfiguration, undefined, 'Opening an empty chat does not capture configuration')
await platform.sendConversationMessage(frozenId, '第一次使用')
const originalMarker = chat.messages[0]!.execution!.contextMarker
assert.equal(chat.assistantConfiguration!.skills![child.id]!.instructions, 'phase56-child-v1')
assert.equal(chat.assistantConfiguration!.skills![parent.id]!.skillFiles![0]!.content, '附件第一版')
parent.skillInstructions = '第二版技能正文'
assert(platform.conversationRuntime(frozenId)!.configurationChanged, 'Skill-only updates also offer a new-chat path')
frozen.instructions = '第二版工作指令'
parent.skillFiles![0]!.content = '第二版附件'
parent.skillMetadata = { nested: { revision: 2 } }
child.skillInstructions = '第二版子技能正文'
assert(platform.conversationRuntime(frozenId)!.configurationChanged)
await platform.sendConversationMessage(frozenId, '继续同一上下文')
assert.equal(chat.messages.at(-2)!.execution!.contextMarker, originalMarker)
assert.equal(chat.assistantConfiguration!.instructions, '上下文固定验收-v1')
const newId = platform.createConversation(frozen.id)!
await platform.sendConversationMessage(newId, '新会话使用更新配置')
const fresh = platform.personalConversations.find(item => item.id === newId)!
assert.equal(fresh.assistantConfiguration!.instructions, '第二版工作指令')
assert.equal(fresh.assistantConfiguration!.skills![parent.id]!.instructions, '第二版技能正文')
assert.notEqual(fresh.messages[0]!.execution!.contextMarker, originalMarker)
// Current dependency changes do not mutate the frozen dependency graph.
const futureDependency = skill('phase56-later', 'song')
parent.dependencyIds = [futureDependency.id]
assert(platform.conversationRuntime(frozenId)!.bindings[0]!.canUse)
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(child.id, [], 'portal'))
platform.setCurrentUser('zhou')
assert(!platform.conversationRuntime(frozenId)!.bindings[0]!.canUse)
await platform.sendConversationMessage(frozenId, '撤权后不能继续注入原正文')
assert.deepEqual(chat.messages.at(-2)!.execution!.skillMarkers, {})
assert(chat.messages.at(-2)!.execution!.warnings!.length > 0)
platform.setCurrentUser('lin')
assert(platform.saveResourceAssignments(child.id, [directZhou], 'portal'))
platform.setCurrentUser('zhou')
await platform.sendConversationMessage(frozenId, '恢复使用仍固定旧内容')
assert.equal(chat.messages.at(-2)!.execution!.contextMarker, originalMarker)
platform.resources.splice(platform.resources.findIndex(item => item.id === parent.id), 1)
assert.equal(platform.conversationRuntime(frozenId)!.bindings[0]!.status, '已删除')
await platform.sendConversationMessage(frozenId, '原件删除后屏蔽可选能力')
assert.deepEqual(chat.messages.at(-2)!.execution!.skillMarkers, {})

// Failed in-flight sends do not generate a reply, charge estimated usage, or run a side effect.
const before = chat.messages.length
platform.organizationPlugins.push({ id: 'chat-interruption-plugin', name: '会话插件', description: '', enabled: true,
  version: '1.0.0', versions: ['1.0.0'], dependencyIds: [], capabilityIds: [frozen.id], loadStatus: '已加载' })
const plugin = platform.organizationPlugins.find(item => item.id === 'chat-interruption-plugin')!
const interrupted = platform.sendConversationMessage(frozenId, '发送过程中停用助理依赖的插件')
plugin.enabled = false
await assert.rejects(interrupted, /接入或插件未就绪/)
assert.equal(chat.messages.length, before + 1)
assert.equal(chat.messages.at(-1)!.execution!.state, 'blocked')
assert.equal(chat.messages.at(-1)!.estimatedTokens, undefined)
plugin.enabled = true
let automationRan = false
const automation = platform.sendConversationMessage(frozenId, '发送过程中撤权', [], () => { automationRan = true; return { text: '不应执行' } })
platform.setCurrentUser('lin')
assert(share(frozen.id, []))
platform.setCurrentUser('zhou')
await assert.rejects(automation, /无法使用/)
assert(!automationRan)
platform.setCurrentUser('lin')
assert(share(frozen.id, [directZhou]))
platform.setCurrentUser('zhou')
const member = platform.users.find(item => item.id === 'zhou')!
member.status = 'disabled'
assert(!platform.resourceAccess(child.id, 'zhou').hasUsePermission)
assert(!platform.effectiveAssignmentMembers(frozen.id, platform.resourceAssignments(frozen.id)).some(user => user.id === 'zhou'))
member.status = 'active'
platform.setCurrentUser('zhou')

// Legacy histories preserve recorded content while current model selection belongs to the conversation.
const legacyId = platform.createConversation(frozen.id)!
const legacy = platform.personalConversations.find(item => item.id === legacyId)!
legacy.messages.push({ id: 'legacy-user', role: 'user', text: '旧消息', createdAt: new Date().toISOString() })
legacy.assistantConfiguration = { instructions: '历史已记录工作指令', resourceIds: [child.id], modelSelection: 'specified', modelId: model.id }
assert.match(platform.conversationRuntime(legacyId)!.snapshotNotice, /缺少完整/)
await platform.sendConversationMessage(legacyId, '兼容继续')
assert.equal(legacy.assistantConfiguration!.source, 'legacy-recovery')
assert.equal(legacy.assistantConfiguration!.instructions, '历史已记录工作指令')
const lostModelId = platform.createConversation(frozen.id)!
const lostModel = platform.personalConversations.find(item => item.id === lostModelId)!
lostModel.messages.push({ id: 'legacy-model', role: 'user', text: '旧模型', model: { id: 'deleted-model-56', name: '已删除公共模型' }, createdAt: new Date().toISOString() })
lostModel.assistantConfiguration = { instructions: '记录', resourceIds: ['deleted-model-56'] }
assert.equal(platform.conversationRuntime(lostModelId)!.model?.id, platform.modelSelectionStatus().model?.id)
assert.deepEqual(platform.conversationRuntime(lostModelId)!.configuration!.resourceIds, [])
lostModel.modelId = 'deleted-model-56'
assert(platform.conversationRuntime(lostModelId)!.modelReason)
await assert.rejects(platform.sendConversationMessage(lostModelId, '禁止静默回退'))
platform.setConversationModel(lostModelId, model.id)
assert.equal(lostModel.modelId, model.id)
await platform.sendConversationMessage(lostModelId, '明确改选模型后继续')

// Transfer retains stable identifiers and grants; it does not silently share the new owner's dependencies.
platform.setCurrentUser('lin')
const transferSkill = skill('phase56-transfer-skill')
const transferAssistant = assistant('移交不隐式再授权', [transferSkill.id])
assert(governance.transfer([transferAssistant.id], 'song', true))
assert.equal(transferAssistant.userId, 'song')
assert(platform.resourceAssignments(transferAssistant.id).some(grant => grant.id === 'lin'))
assert.equal(platform.resourceAssignments(transferSkill.id).length, 0)

// A legacy assistant or snapshot cannot select another member's private model.
platform.resources.push({ id: 'phase56-private-model', name: '不可向接收者展示的模型', description: '', type: '模型',
  scope: 'personal', ownerId: 'lin', allowedUserIds: [], status: '可用' })
const privateAssistant = assistant('个人模型回退验收')
Object.assign(privateAssistant, { modelSelection: 'specified', modelId: 'phase56-private-model' })
assert(share(privateAssistant.id, [directZhou]))
platform.setCurrentUser('zhou')
const privateChatId = platform.createConversation(privateAssistant.id)!
await platform.sendConversationMessage(privateChatId, '使用本人模型')
const privateChat = platform.personalConversations.find(item => item.id === privateChatId)!
assert.notEqual(privateChat.messages[0]!.model!.id, 'phase56-private-model')
Object.assign(privateChat.assistantConfiguration!, { modelSelection: 'specified', modelId: 'phase56-private-model' })
assert.equal(platform.conversationRuntime(privateChatId)!.model?.id, platform.modelSelectionStatus().model?.id)
assert(!platform.conversationRuntime(privateChatId)!.configurationChanged)
platform.resources.splice(platform.resources.findIndex(item => item.id === 'phase56-private-model'), 1)
assert(platform.conversationRuntime(privateChatId)!.model)
assert(!JSON.stringify(platform.conversationRuntime(privateChatId)!.model).includes('不可向接收者展示'))

platform.setCurrentUser('lin')
const invitationSpace = sharedWorkspaces.createWorkspace('批量邀请验收空间', [{ userId: 'zhou', permission: 'view' }], '  共享验收资料  ')!
const invitationInfo = () => sharedWorkspaces.workspaces.find(space => space.id === invitationSpace)!
assert.equal(invitationInfo().description, '共享验收资料')
assert(sharedWorkspaces.updateWorkspaceInfo(invitationSpace, invitationInfo().name, '补充交付清单'))
assert(!sharedWorkspaces.updateWorkspaceInfo(invitationSpace, '不合法/名称', '不应写入'))
assert.equal(invitationInfo().description, '补充交付清单')
const candidate = { userId: 'song', permission: 'view' } as const
assert(!sharedWorkspaces.inviteMembers(invitationSpace, [candidate, { userId: 'zhou', permission: 'edit' }]))
assert(!sharedWorkspaces.inviteMembers(invitationSpace, [candidate, candidate]))
assert(!sharedWorkspaces.canAccess(invitationSpace, 'song'))
assert(!sharedWorkspaces.canEdit(invitationSpace, 'zhou'))
platform.setCurrentUser('zhou')
assert(!sharedWorkspaces.inviteMembers(invitationSpace, [candidate]))
assert.equal(invitationInfo().description, '补充交付清单')
assert(!sharedWorkspaces.updateWorkspaceInfo(invitationSpace, invitationInfo().name, '查看成员修改'))
platform.setCurrentUser('lin')
assert(sharedWorkspaces.inviteMembers(invitationSpace, [candidate, { userId: 'sample-user-design-1', permission: 'edit' }]))
assert(sharedWorkspaces.canAccess(invitationSpace, 'song') && !sharedWorkspaces.canEdit(invitationSpace, 'song'))
assert(sharedWorkspaces.canEdit(invitationSpace, 'sample-user-design-1'))
platform.setCurrentUser('sample-user-design-1')
assert(!sharedWorkspaces.updateWorkspaceInfo(invitationSpace, '编辑成员改名', '编辑成员修改'))
platform.setCurrentUser('lin')
assert.equal(invitationInfo().description, '补充交付清单')
assert(sharedWorkspaces.updateWorkspaceInfo(invitationSpace, '验收完成', '   '))
assert.equal(invitationInfo().name, '验收完成')
assert.equal(invitationInfo().description, '')
assert.equal(invitationInfo().members.length, 3)
const initialMembers = invitationInfo().members
const mixedChanges = new Map<string, 'view' | 'edit' | null>([
  ['zhou', 'edit'], ['song', null], ['sample-user-design-2', 'view'],
])
for (const member of ['sample-user-design-1', 'zhou']) {
  platform.setCurrentUser(member)
  assert(sharedWorkspaces.canAccess(invitationSpace) && !sharedWorkspaces.canManage(invitationSpace))
  assert.deepEqual(invitationInfo().members, initialMembers)
  assert(!sharedWorkspaces.saveMemberChanges(invitationSpace, initialMembers, mixedChanges))
  assert.deepEqual(invitationInfo().members, initialMembers)
}
platform.setCurrentUser('lin')
for (const invalid of ['lin', 'missing-member']) {
  assert(!sharedWorkspaces.saveMemberChanges(invitationSpace, initialMembers, new Map(mixedChanges).set(invalid, 'edit')))
  assert.deepEqual(invitationInfo().members, initialMembers, 'An invalid entry must reject the whole change')
}
assert(sharedWorkspaces.saveMemberChanges(invitationSpace, initialMembers, mixedChanges))
assert(sharedWorkspaces.canEdit(invitationSpace, 'zhou'))
assert(!sharedWorkspaces.canAccess(invitationSpace, 'song'))
platform.setCurrentUser('song')
assert(!sharedWorkspaces.workspaces.some(space => space.id === invitationSpace))
platform.setCurrentUser('lin')
assert(sharedWorkspaces.canAccess(invitationSpace, 'sample-user-design-2'))
assert(!sharedWorkspaces.canEdit(invitationSpace, 'sample-user-design-2'))
assert(!sharedWorkspaces.saveMemberChanges(invitationSpace, initialMembers, new Map([['zhou', null]])))
assert(sharedWorkspaces.canEdit(invitationSpace, 'zhou'), 'A stale list cannot overwrite a newer save')
assert(!sharedWorkspaces.deleteWorkspace(invitationSpace, ''))
assert(!sharedWorkspaces.deleteWorkspace(invitationSpace, '批量邀请验收空间'), 'A previous name must not confirm deletion')
assert(!sharedWorkspaces.deleteWorkspace(invitationSpace, invitationInfo().name + ' '))
platform.setCurrentUser('zhou')
assert(!sharedWorkspaces.deleteWorkspace(invitationSpace, invitationInfo().name))
platform.setCurrentUser('lin')
assert(sharedWorkspaces.deleteWorkspace(invitationSpace, invitationInfo().name))

const recoveryAssistant = assistant('异常恢复测试助理')
assert(share(recoveryAssistant.id, [directZhou]))
const recoverySpace = sharedWorkspaces.createWorkspace('异常恢复共享空间', [{ userId: 'zhou', permission: 'edit' }])!
platform.setCurrentUser('zhou')
const recoveryChatId = platform.createConversation(recoveryAssistant.id, '异常恢复', { spaceId: recoverySpace })!
await platform.sendConversationMessage(recoveryChatId, '帮我起草一份周报')
const recoveryChat = platform.personalConversations.find(item => item.id === recoveryChatId)!
const recoveryReply = recoveryChat.messages.at(-1)!
assert(recoveryReply.artifactName)
assert(platform.canSaveConversationArtifact(recoveryChat))
platform.setCurrentUser('lin')
assert(sharedWorkspaces.removeMember(recoverySpace, 'zhou'))
assert(share(recoveryAssistant.id, []))
platform.setCurrentUser('zhou')
const { bindingIssues } = platform.conversationRuntime(recoveryChatId)!
assert.match(bindingIssues.assistant, /无法使用/)
assert.match(bindingIssues.directory, /无权访问/)
assert.equal(recoveryChat.assistantLabel, '异常恢复测试助理')
assert.equal(recoveryChat.directoryLabel?.label, '异常恢复共享空间')
assert.equal(platform.saveMessageFile(recoveryChatId, recoveryReply.id), undefined)
await assert.rejects(platform.sendConversationMessage(recoveryChatId, '继续'), /无法使用[\s\S]*无权访问/)
assert.equal(recoveryChat.messages.length, 2)
platform.setCurrentUser('lin')
assert(sharedWorkspaces.setMember(recoverySpace, 'zhou', 'edit'))
platform.setCurrentUser('zhou')
assert.equal(platform.conversationRuntime(recoveryChatId)!.bindingIssues.directory, '')
assert.equal(platform.saveMessageFile(recoveryChatId, recoveryReply.id), undefined, 'An available directory does not restore a blocked chat by itself')
platform.setCurrentUser('lin')
assert(share(recoveryAssistant.id, [directZhou]))
platform.setCurrentUser('zhou')
await platform.sendConversationMessage(recoveryChatId, '两项权限恢复后继续')
assert.equal(recoveryChat.messages.length, 4)
const removedDirectory = platform.createWorkspaceFolder('同名目录验收')!
const missingDirectoryChat = platform.createConversation('default', '删除工作目录', { folderId: removedDirectory.id })!
assert(platform.deleteWorkspaceEntry('folder', removedDirectory.id))
const replacementDirectory = platform.createWorkspaceFolder(removedDirectory.name)!
assert.notEqual(replacementDirectory.id, removedDirectory.id)
assert.match(platform.conversationRuntime(missingDirectoryChat)!.bindingIssues.directory, /已删除或不存在/)
assert.equal(platform.createConversation('default', '不可误用同名目录', { folderId: removedDirectory.id }), undefined)

// Concurrent sends share one model budget; rechecking before execution prevents overcommit.
platform.setCurrentUser('lin')
assert(governance.savePublicModel({ name: '并发额度验收', description: '', connectionId: 'connection-model-deepseek', modelCapabilities: ['chat'] }))
const limitedModel = governance.models.find(item => item.name === '并发额度验收')!
assert(platform.saveResourceAssignments(limitedModel.id, [{ subject: 'member', id: 'lin', permission: 'use' },
  { ...directZhou, quota: 5, period: 'day' }], 'admin'))
const limitedAssistant = assistant('并发额度助理')
assert(share(limitedAssistant.id, [directZhou]))
platform.setCurrentUser('zhou')
const parallelIds = [platform.createConversation(limitedAssistant.id)!, platform.createConversation(limitedAssistant.id)!]
parallelIds.forEach(id => platform.setConversationModel(id, limitedModel.id))
const parallelResults = await Promise.allSettled(parallelIds.map(id => platform.sendConversationMessage(id, 'abcd')))
assert.equal(parallelResults.filter(item => item.status === 'fulfilled').length, 1)
assert.equal(parallelResults.filter(item => item.status === 'rejected').length, 1)
assert.equal(parallelIds.reduce((total, id) => total + platform.personalConversations.find(chat => chat.id === id)!.messages.filter(message => message.role === 'assistant').length, 0), 1)
assert.equal(platform.modelQuota(limitedModel.id, 'zhou').limits[0]!.used, 4)

// Department membership is evaluated dynamically instead of being expanded into a static user list.
platform.setCurrentUser('lin')
const song = platform.users.find(item => item.id === 'song')!
const previousDepartment = song.departmentId!
const departmentSkill = skill('phase56-department')
const departmentAssistant = assistant('部门动态授权验收', [departmentSkill.id])
const departmentGrant: ResourceGrant = { subject: 'department', id: previousDepartment, permission: 'use' }
assert(share(departmentAssistant.id, [departmentGrant]))
assert(platform.capabilityMemberIds(departmentAssistant.id).includes('song'))
assert(!platform.resourceAccess(departmentSkill.id, 'song').hasUsePermission)
assert(platform.saveResourceAssignments(departmentSkill.id, [departmentGrant], 'portal'))
assert(platform.resourceAccess(departmentSkill.id, 'song').hasUsePermission)
song.departmentId = platform.users.find(item => item.id === 'lin')!.departmentId
assert(!platform.resourceAccess(departmentSkill.id, 'song').hasUsePermission)
song.departmentId = previousDepartment

// Refresh persists old snapshots and recovers interrupted pending turns without falsely completing them.
const legacyTierAssistant = assistant('存量共享降为会话使用')
legacyTierAssistant.grants = [{ ...directZhou, permission: 'copy' }]
legacyTierAssistant.editorIds = ['song']
platform.setCurrentUser('zhou')
legacy.messages.push({ id: 'interrupted-56', role: 'user', text: '刷新前的请求', createdAt: new Date().toISOString(), execution: { state: 'pending' }, estimatedTokens: 80 })
await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
useOrganizationAdminStore()
assert.deepEqual(restored.resourceAssignments(legacyTierAssistant.id), [directZhou, { subject: 'member', id: 'song', permission: 'use' }])
assert(restored.capabilityMemberIds(legacyTierAssistant.id).includes('song'))
assert(!restored.canEditResourceConfiguration(legacyTierAssistant.id, 'song'))
assert(!restored.canCopyAssistant(legacyTierAssistant.id))
assert.equal(restored.personalConversations.find(item => item.id === frozenId)!.assistantConfiguration!.skills![child.id]!.instructions, 'phase56-child-v1')
const recovered = restored.personalConversations.find(item => item.id === legacyId)!.messages.at(-1)!
assert.equal(recovered.execution!.state, 'blocked')
assert.match(recovered.execution!.reason!, /刷新中断/)
assert.equal(recovered.estimatedTokens, undefined)
assert.equal(restored.personalConversations.find(item => item.id === frozenId)!.messages.at(-1)!.execution!.state, 'blocked')
console.log('Portal phases 5–6 passed: resource isolation, dynamic scopes and union grants, independent revocation, borrowed skills, stale grants, frozen nested payloads, old/new chats, live entitlement checks, in-flight interruption, transfer, legacy recovery and in-memory snapshots.')

const collaboration = restored
const collaborationAdmin = useOrganizationAdminStore()
const packages = useResourceManagementStore()
collaboration.setCurrentUser('lin')
const packageContents = JSON.stringify({ resources: [{ key: 'collaboration-assistant', type: '助理',
  name: '协作助理验收', instructions: '首次保存的指令' }] })
assert.equal(packages.importPackage(packageContents, false), 1)
assert.equal(packages.importPackage(packageContents, false, 'organization'), 1)
const original = collaboration.assistants.find(item => item.packageKey === 'collaboration-assistant' && item.scope === 'personal')!
const organizationAssistant = collaboration.assistants.find(item => item.packageKey === 'collaboration-assistant' && item.scope === 'organization')!
assert.notEqual(organizationAssistant.id, original.id)
assert.equal(organizationAssistant.userId, 'org')
assert(!collaboration.transferResourceOwnership([organizationAssistant.id], 'zhou', true))
assert(collaboration.canEditResourceConfiguration(organizationAssistant.id))
assert.deepEqual(collaboration.capabilityMemberIds(organizationAssistant.id), [])
assert(!collaboration.visibleAssistants.includes(organizationAssistant))

assert(collaborationAdmin.saveRole({ name: '资源分配验收', kind: 'management', description: '',
  capabilityIds: [], managementPermissions: ['catalog'] }))
const catalogRole = collaborationAdmin.roles.find(role => role.name === '资源分配验收')!
const manager = collaboration.users.find(user => user.name === '何明远')!
assert(collaborationAdmin.updateMember(manager.id, { ...manager, roleId: catalogRole.id }))
const useGrant: ResourceGrant = { subject: 'member', id: 'lin', permission: 'use' }
const editorChange = (id: string, memberIds: string[]) => ({ memberIds, expectedMemberIds: [...collaboration.resourceEditorIds(id)] })
collaboration.setCurrentUser(manager.id)
assert(collaboration.canDistributeResource(organizationAssistant.id))
assert(!collaboration.canDistributeEditors(original.id, 'admin'))
assert(!collaboration.saveResourceAssignments(original.id, [directZhou], 'admin', { editors: editorChange(original.id, ['song']) }))
assert.deepEqual(collaboration.resourceAssignments(original.id), [])
assert(!collaboration.saveResourceAssignments(organizationAssistant.id, [useGrant], 'admin', {
  editors: editorChange(organizationAssistant.id, ['zhou', 'song']),
}))
assert(collaboration.canEditResourceConfiguration(organizationAssistant.id))
organizationAssistant.editorIds = ['zhou', 'song'] // Legacy member rights do not confer admin access.
assert(collaboration.saveResourceAssignments(organizationAssistant.id, [useGrant], 'admin'))
assert(collaboration.saveResourceAssignments('tool-sheet', collaboration.resourceAssignments('tool-sheet'), 'admin'))

const draftFor = (instructions: string) => ({ name: organizationAssistant.name, description: '', instructions, resourceIds: [], allowedUserIds: [] })
const baseRevision = collaboration.assistantConfigurationRevision(organizationAssistant)
collaboration.setCurrentUser('zhou')
assert(!collaboration.editableAssistants.includes(organizationAssistant))
assert(collaboration.visibleAssistants.includes(organizationAssistant))
assert(collaboration.createConversation(organizationAssistant.id))
const assistantCopy = collaboration.copyAssistant(organizationAssistant.id)?.configuration
assert(assistantCopy && assistantCopy.scope === 'personal' && assistantCopy.userId === 'zhou')
assert.notEqual(assistantCopy.id, organizationAssistant.id)
assert.equal(assistantCopy.instructions, organizationAssistant.instructions)
assert.deepEqual(collaboration.resourceAssignments(assistantCopy.id), [])
assert.deepEqual(collaboration.resourceEditorIds(assistantCopy.id), [])
const zhouDraft = draftFor('周可欣的草稿')
const songDraft = draftFor('宋予安的草稿')
collaboration.setCurrentUser('lin')
const oldSession = collaboration.createConversation(organizationAssistant.id)!
await collaboration.sendConversationMessage(oldSession, '核对原版本')
assert.equal(collaboration.personalConversations.find(item => item.id === oldSession)?.assistantConfiguration?.instructions, '首次保存的指令')
collaboration.setCurrentUser('zhou')
assert(!collaboration.savePersonalAssistant(zhouDraft, organizationAssistant.id, baseRevision))
assert(!collaboration.saveOrganizationAssistant(zhouDraft, organizationAssistant.id, baseRevision))
collaboration.setCurrentUser(manager.id)
assert(!collaboration.savePersonalAssistant(zhouDraft, organizationAssistant.id, baseRevision))
assert(collaboration.saveOrganizationAssistant(zhouDraft, organizationAssistant.id, baseRevision))
collaboration.setCurrentUser('lin')
assert.equal(collaboration.saveOrganizationAssistant(songDraft, organizationAssistant.id, baseRevision), undefined)
assert.equal(organizationAssistant.instructions, '周可欣的草稿')
const afterSave = collaboration.assistantConfigurationRevision(organizationAssistant)
collaboration.setCurrentUser('lin')
const newSession = collaboration.createConversation(organizationAssistant.id)!
await collaboration.sendConversationMessage(newSession, '核对新版本')
assert.equal(collaboration.personalConversations.find(item => item.id === newSession)?.assistantConfiguration?.instructions, '周可欣的草稿')
assert.equal(collaboration.personalConversations.find(item => item.id === oldSession)?.assistantConfiguration?.instructions, '首次保存的指令')
collaboration.setCurrentUser(manager.id)
const songCopy: ResourceGrant = { subject: 'member', id: 'song', permission: 'copy' }
assert(!collaboration.saveResourceAssignments(organizationAssistant.id, [useGrant, songCopy], 'admin'))
organizationAssistant.grants = [useGrant, songCopy] // Historical copy permission can be kept or downgraded.
assert(collaboration.saveResourceAssignments(organizationAssistant.id, [useGrant, songCopy], 'admin', { editors: editorChange(organizationAssistant.id, ['zhou']) }))
collaboration.setCurrentUser('song')
assert.equal(collaboration.savePersonalAssistant(songDraft, organizationAssistant.id, afterSave), undefined)
assert(collaboration.canCopyAssistant(organizationAssistant.id))
assert(collaboration.visibleAssistants.includes(organizationAssistant))
assert.deepEqual(collaboration.assistantGrantDetails(organizationAssistant, 'song').permissions, ['可使用'])
assert(!collaboration.canEditResourceConfiguration(organizationAssistant.id, 'zhou'))
assert.deepEqual(collaboration.assistantGrantDetails(organizationAssistant, 'zhou').permissions, ['可使用'])
collaboration.setCurrentUser(manager.id)
assert(collaboration.saveResourceAssignments(organizationAssistant.id, [useGrant, { ...songCopy, permission: 'use' }], 'admin'))
collaboration.setCurrentUser('song')
assert(!collaboration.canCopyAssistant(organizationAssistant.id))
assert(collaboration.visibleAssistants.includes(organizationAssistant))
assert.deepEqual(collaboration.assistantGrantDetails(organizationAssistant, 'song').permissions, ['可使用'])

collaboration.setCurrentUser('lin')
const organizationSkill = collaboration.importPersonalSkill({ name: '协作技能验收', description: '', skillSlug: 'collaboration-skill',
  skillInstructions: '已保存正文', skillFiles: [{ name: 'ref.md', content: '原附件' }], skillMetadata: {} }, 'admin')
assert.equal(organizationSkill.ownerId, 'org')
assert.deepEqual(collaboration.capabilityMemberIds(organizationSkill.id), [])
assert(collaboration.canEditResourceConfiguration(organizationSkill.id))
collaboration.setCurrentUser(manager.id)
assert(!collaboration.saveResourceAssignments(organizationSkill.id, [{ ...useGrant, permission: 'copy' }], 'admin',
  { editors: editorChange(organizationSkill.id, ['zhou', 'song']) }))
organizationSkill.editorIds = ['zhou', 'song'] // Legacy portal rights remain independent of the menu.
assert(collaboration.saveResourceAssignments(organizationSkill.id, [{ ...useGrant, permission: 'copy' }], 'admin'))
const baseSkillRevision = collaboration.skillConfigurationRevision(organizationSkill)
const skillDraft = { ...organizationSkill, skillInstructions: '协作修改后的正文' }
collaboration.setCurrentUser('zhou')
assert(collaboration.catalogResources.some(item => item.id === organizationSkill.id))
const organizationSkillRights = collaboration.resourceAccess(organizationSkill.id)
assert(organizationSkillRights.hasUsePermission)
assert(organizationSkillRights.canEdit)
assert.equal(formatEffectivePermissions(grantSummaryLabels('skill', organizationSkillRights)), '可使用/复制')
assert(collaboration.canCopySkill(organizationSkill.id))
assert(!collaboration.savePersonalResource(skillDraft, organizationSkill.id, baseSkillRevision))
assert(!collaboration.saveOrganizationSkill(skillDraft, organizationSkill.id, baseSkillRevision))
collaboration.setCurrentUser(manager.id)
assert(collaboration.saveOrganizationSkill(skillDraft, organizationSkill.id, baseSkillRevision))
collaboration.setCurrentUser('lin')
assert.equal(collaboration.saveOrganizationSkill({ ...skillDraft, skillInstructions: '过期草稿' }, organizationSkill.id, baseSkillRevision), undefined)
const skillCopy = collaboration.copySkill(organizationSkill.id)!
assert.equal(skillCopy.scope, 'personal')
assert.equal(skillCopy.skillInstructions, '协作修改后的正文')
assert.deepEqual(skillCopy.skillFiles, organizationSkill.skillFiles)
assert.deepEqual(collaboration.resourceEditorIds(skillCopy.id), [])
assert(!collaboration.saveResourceAssignments(skillCopy.id, [], 'portal', { editors: editorChange(skillCopy.id, ['song']) }))
skillCopy.editorIds = ['song'] // Existing editor on a skill created before the restricted grant levels.
collaboration.setCurrentUser('song')
assert(collaboration.resourceAccess(skillCopy.id).canEdit && collaboration.resourceAccess(skillCopy.id).canCopy)

const cascadeSkill = 'sample-skill-delivery-permissions'
const cascadeAssistant = 'sample-assistant-delivery-permissions'
const productEditor = 'sample-user-product-1'
const projectException = 'sample-user-projects-2'
const designMember = 'sample-user-design-1'
assert(!collaboration.resourceAccess(cascadeSkill, productEditor).canEdit)
assert(collaboration.resourceAccess(cascadeSkill, productEditor).canCopy)
assert(collaboration.resourceAccess(cascadeSkill, designMember).canCopy)
assert(collaboration.resourceAccess(cascadeSkill, projectException).hasUsePermission)
assert(!collaboration.resourceAccess(cascadeSkill, projectException).canCopy)
assert(collaboration.canEditResourceConfiguration(cascadeAssistant, productEditor))
assert(collaboration.capabilityMemberIds(cascadeAssistant).includes(projectException), 'An independent group continues to grant use to the excluded member')
collaboration.setCurrentUser('lin')
const assistantDepartment = collaboration.resourceAssignments(cascadeAssistant).find(grant => grant.subject === 'department' && grant.id === 'department-delivery')!
const assistantDraft = collaboration.resourceAssignments(cascadeAssistant).filter(grant => !grant.sourceGroupIds?.includes('sample-group-operations'))
assert(collaboration.saveResourceAssignments(cascadeAssistant, assistantDraft, 'admin'))
assert(!collaboration.capabilityMemberIds(cascadeAssistant).includes(projectException))
assert(collaboration.canEditResourceConfiguration(cascadeAssistant, productEditor))
const uniformAssistant = assistantDraft.map(grant => grant.id === assistantDepartment.id ? { ...grant, departmentPolicy: undefined } : grant)
assert(collaboration.saveResourceAssignments(cascadeAssistant, uniformAssistant, 'admin'))
assert(collaboration.capabilityMemberIds(cascadeAssistant).includes(projectException))
assert(collaboration.canEditResourceConfiguration(cascadeAssistant, productEditor))
const unauthorizedDepartmentEdit: ResourceGrant = { subject: 'department', id: 'department-customer', permission: 'use', departmentPolicy: { permissions: ['edit'] } }
assert(!collaboration.saveResourceAssignments(skillCopy.id, [unauthorizedDepartmentEdit], 'admin'))

const individualGroupId = collaborationAdmin.saveGroup({ name: '逐人授权验收组', description: '', enabled: true,
  memberIds: ['zhou', 'song', projectException] })!
const individualGroupGrant: ResourceGrant = { subject: 'group', id: individualGroupId, permission: 'use', groupPolicy: {
  permissions: [], members: [{ id: 'zhou', permissions: ['copy'] }, { id: 'song', permissions: ['edit'] }],
} }
assert(!collaboration.saveResourceAssignments(skillCopy.id, [individualGroupGrant], 'admin'))
assert(!collaboration.saveResourceAssignments(skillCopy.id, [individualGroupGrant], 'portal'))
skillCopy.grants = [individualGroupGrant] // Preserve a pre-existing group override while editing other grants.
assert(collaboration.saveResourceAssignments(skillCopy.id, [individualGroupGrant], 'portal'))
assert(collaboration.resourceAccess(skillCopy.id, 'zhou').canCopy)
assert(collaboration.resourceAccess(skillCopy.id, 'zhou').canUse)
assert.equal(formatEffectivePermissions(grantSummaryLabels('skill', collaboration.resourceAccess(skillCopy.id, 'zhou'))), '可使用/复制')
assert(collaboration.resourceAccess(skillCopy.id, 'song').canCopy)
assert(!collaboration.resourceAccess(skillCopy.id, projectException).hasUsePermission)
const skillCopyEditors = editorChange(skillCopy.id, [])
assert(collaboration.saveResourceAssignments(skillCopy.id, [individualGroupGrant], 'portal', { editors: skillCopyEditors }))
assert(collaboration.canEditResourceConfiguration(skillCopy.id, 'song'))

const groupUse: ResourceGrant = { subject: 'group', id: individualGroupId, permission: 'use', groupPolicy: {
  permissions: [], members: [{ id: 'zhou', permissions: ['use'] }, { id: 'song', permissions: ['use'] }],
} }
const groupDependencyId = 'group-sharing-dependency'
collaboration.resources.push({ ...skillCopy, id: groupDependencyId, name: '分组独立技能验收', grants: [], allowedUserIds: [], editorIds: [] })
const groupAssistant = collaboration.savePersonalAssistant({
  name: '分组授权核验', description: '', instructions: '检查分组边界', resourceIds: [groupDependencyId], allowedUserIds: [],
})!
assert(!collaboration.saveResourceAssignments(groupAssistant.id, [individualGroupGrant], 'portal'))
assert(collaboration.saveResourceAssignments(groupAssistant.id, [groupUse], 'portal'))
assert(collaboration.capabilityMemberIds(groupAssistant.id).includes('zhou'))
assert(collaboration.capabilityMemberIds(groupAssistant.id).includes('song'))
assert(!collaboration.canEditResourceConfiguration(groupAssistant.id, 'song'))
assert(!collaboration.capabilityMemberIds(groupAssistant.id).includes(projectException))
assert.deepEqual(collaboration.resourceAssignments(groupDependencyId), [])
assert(!collaboration.saveResourceAssignments(groupAssistant.id, [groupUse], 'portal', { editors: editorChange(groupAssistant.id, [projectException]) }))
assert(collaborationAdmin.saveGroup({ name: '逐人授权验收组', description: '', enabled: false,
  memberIds: ['zhou', 'song', projectException] }, individualGroupId))
assert(!collaboration.resourceAccess(skillCopy.id, 'zhou').hasUsePermission)
assert(!collaboration.canEditResourceConfiguration(skillCopy.id, 'song'))
assert(!collaboration.canEditResourceConfiguration(groupAssistant.id, 'song'))

collaboration.setCurrentUser('lin')
const generalId = collaboration.resolveAssistantId('default')
const general = collaboration.myAssistants.find(item => item.id === generalId)!
assert(general && collaboration.canEditResourceConfiguration(generalId))
assert(collaboration.savePersonalAssistant({ ...general, name: '林知远的通用助理' }, generalId))
const assistantGrants: ResourceGrant[] = [
  { subject: 'member', id: 'zhou', permission: 'use' },
  { subject: 'department', id: 'department-customer', permission: 'use' },
]
assert(collaboration.saveResourceAssignments(generalId, assistantGrants, 'portal'))
const authorizedCount = collaboration.assistantAuthorizedMemberCount(generalId)
assert.equal(authorizedCount, new Set(collaboration.capabilityMemberIds(generalId).filter(id => id !== 'lin')).size)
collaboration.setCurrentUser('zhou')
assert.notEqual(collaboration.resolveAssistantId('default'), generalId)
assert(collaboration.myAssistants.some(item => item.id === collaboration.resolveAssistantId('default') && item.name === '通用助理'))
assert(collaboration.visibleAssistants.some(item => item.id === generalId))
assert(collaboration.assistantGrantDetails(general).assigners.includes('林知远'))
assert.equal(collaboration.assistantGrantDetails(general).ownerName, '林知远')
assert.deepEqual(collaboration.assistantGrantDetails(general).permissions, ['可使用'])
assert(collaboration.dismissSharedAssistant(generalId))
assert.equal(collaboration.assistantAuthorizedMemberCount(generalId), authorizedCount - 1)
assert(!collaboration.visibleAssistants.some(item => item.id === generalId))
assert(collaboration.conversationAssistantIssue(generalId))
assert(collaboration.capabilityMemberIds(generalId).includes('song'))
assert.deepEqual(collaboration.resourceAssignments(generalId), assistantGrants)
assert(!collaboration.restoreDismissedAssistant(generalId, 'zhou', 'portal'))
collaboration.setCurrentUser('lin')
assert(collaboration.restoreDismissedAssistant(generalId, 'zhou', 'portal'))
assert(collaboration.capabilityMemberIds(generalId).includes('zhou'))
assert(!collaboration.removeAssistant(generalId, 'portal', ''))
assert(!collaboration.removeAssistant(generalId, 'portal', general.name.slice(1)))
assert(!collaboration.removeAssistant(generalId, 'portal', general.name + ' '))
assert.deepEqual(collaboration.resourceAssignments(generalId), assistantGrants)
assert(collaboration.removeAssistant(generalId, 'portal', general.name))
assert(collaboration.conversationAssistantIssue('default'))
assert.notEqual(collaboration.preferredAssistantId, generalId)
console.log('Resource collaboration passed: scoped imports, cumulative permission levels, catalog grants, revision checks, snapshots, revocation and independent copies.')
