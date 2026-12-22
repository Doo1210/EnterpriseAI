import { libraryCardStatus } from '@/resourceCard'
import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { assetScenarios, readAssetFile, readBusinessAssetPackage } from '@/businessAssetPackage'
import { initialValues, updateCapabilitySlots } from '@/assetSlots'
import { assetLocation, packageListLocation, packageReferences, packageSource } from '@/assetImportDetail'
import { useBusinessAssetImportsStore } from '@/stores/businessAssetImports'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const storageKey = 'ai-worker-platform-prototype-v2'
const taskKey = 'ai-worker-business-import-tasks-v1'
demoStorage.set(storageKey, '{}')
demoStorage.set(taskKey, '[]')
setActivePinia(createPinia())
const registry = useBusinessAssetImportsStore()
const platform = usePlatformStore()
const sampleReceipts = platform.businessAssetImports
assert.equal(sampleReceipts.length, 6)
assert.equal(new Set(sampleReceipts.map(item => item.packageId)).size, sampleReceipts.length)
const slotExample = assetScenarios.find(item => item.name === '交付检查资产包')!.manifest
assert.deepEqual(readBusinessAssetPackage(slotExample.replace('知识库', '资源扩展')),
  readBusinessAssetPackage(slotExample.replace('知识库', '能力扩展')))
const trialPackages = new Set(assetScenarios.map(item => readBusinessAssetPackage(item.manifest).id))
for (const sample of sampleReceipts) {
  assert(!trialPackages.has(sample.packageId))
  assert.equal(readBusinessAssetPackage(sample.manifest).id, sample.packageId)
  const { assets } = registry.summary(sample)
  assert(assets.length && assets.every(item => !item.deleted))
  for (const agent of sample.agents) {
    const assistant = platform.assistants.find(item => item.id === agent.id)!
    assert.equal(assistant.scope, 'organization')
    assert(!Object.hasOwn(assistant, 'enabled'))
    assert.deepEqual(assistant.resourceIds, agent.resourceIds)
    assert(agent.resourceIds.every(id => assets.some(item => item.id === id)))
  }
}
assert(sampleReceipts.some(item => registry.summary(item).pending > 0))
assert(sampleReceipts.some(item => !registry.summary(item).pending))
const rounds = sampleReceipts.find(item => item.packageId === 'sample-equipment-rounds')!
const mcpService = { ...rounds.mcps![0]!, id: 'connection-mcp-files' }
assert(platform.needsAuthorizationUpgrade(mcpService.id))
assert.equal(registry.summary({ ...rounds, mcps: [mcpService] }).assets.find(item => item.group === 'mcps')?.current, undefined)
assert.equal(registry.summary(rounds).pending, 2)
assert.deepEqual(registry.summary(rounds).assets.map(item => [item.type, item.current]), [
  ['助理', '待配置'], ['知识库', undefined], ['MCP', '已停用'],
])
assert.equal(registry.summary(sampleReceipts.find(item => item.packageId === 'sample-project-acceptance')!).assets[0]?.current, undefined)
assert.equal(rounds.bindings?.[0]?.type, '连接器')
assert.equal(rounds.bindings?.[0]?.target, undefined)
const demo = (name: string) => readBusinessAssetPackage(assetScenarios.find(item => item.name === name)!.manifest)
const purchase = demo('采购物料复核资产包')
const writing = demo('公文写作资产包')
const archive = (name: string) => new File([zipSync({ [name]: strToU8(JSON.stringify(purchase)) })], 'fixture.zip')
assert.deepEqual(await readAssetFile(archive('manifest.json')), purchase)
await assert.rejects(() => readAssetFile(archive('plugin.js')), /manifest.json/)
assert.throws(() => readBusinessAssetPackage(JSON.stringify({ ...purchase, skills: [] })), /不存在或重复的技能/)
assert.throws(() => readBusinessAssetPackage(JSON.stringify({ ...purchase, agents: [], mcps: [], skills: [], knowledge: [] })), /至少提供/)
assert.throws(() => readBusinessAssetPackage(JSON.stringify({ ...purchase, mcps: [{ ...purchase.mcps[0], credential: 'secret' }] })), /不支持的字段/)
assert.throws(() => readBusinessAssetPackage(JSON.stringify({ ...purchase, models: [{ id: 'bad', name: '示例', modelIdentifier: 'bad id' }] })), /模型 ID|英文标识/)
const before = [platform.resources.length, platform.assistants.length, platform.organizationConnections.length]
const taskId = registry.prepare(purchase, '采购.zip')
assert.equal(registry.prepare(purchase, '采购.json'), taskId)
assert.equal(registry.mine.length, 1)
const task = registry.mine[0]!
task.step = 1
const tool = registry.slotOptions('工具')[0]!
const erp = registry.slotOptions('连接器')[0]!
assert.deepEqual(registry.slotOptions('能力扩展').map(item => item.id), ['knowledge'])
assert.deepEqual(registry.slotOptions('工作流'), [])
usePluginPackageImportsStore().retryInstallation('plugin-sample-workflow')
assert.deepEqual(registry.slotOptions('本体'), [])
const flow = registry.slotOptions('工作流')[0]!
assert(tool && erp && flow)
task.values = { lookup: tool.id, erp: erp.id }
assert.deepEqual([platform.resources.length, platform.assistants.length, platform.organizationConnections.length], before)
platform.setCurrentUser('zhou')
assert.equal(registry.mine.length, 0)
assert.throws(() => registry.prepare(purchase, '采购.json'), /无权/)
platform.setCurrentUser('lin')
await nextTick()
setActivePinia(createPinia())
const p = usePlatformStore()
assert.deepEqual(p.businessAssetImports.map(item => item.id), sampleReceipts.map(item => item.id))
const imports = useBusinessAssetImportsStore()
const management = useResourceManagementStore()
const admin = useOrganizationAdminStore()
assert.equal(imports.mine[0]!.step, 1)
assert.equal(imports.mine[0]!.values.lookup, tool.id)
const running = imports.submit(taskId)
assert.equal(imports.mine[0]!.status, '导入中')
assert.equal(await imports.submit(taskId), undefined)
imports.discard(taskId)
assert.equal(imports.mine.length, 1)
const receipt = (await running)!
assert(receipt)
assert.equal(imports.mine.length, 0)
assert.equal(receipt.events?.length, 4)
assert.equal(receipt.source, '采购.zip')
assert.equal(receipt.editor, undefined)
assert.equal(receipt.tools.length + receipt.connectors.length, 0)
assert.deepEqual([p.resources.length, p.assistants.length, p.organizationConnections.length], [before[0]! + 3, before[1]! + 2, before[2]! + 1])
assert.equal(imports.prepare(purchase, '重复.json'), receipt.id)
assert.throws(() => imports.prepare({ ...purchase, name: '内容变化' }, 'changed.json'), /不同内容/)
assert.throws(() => imports.prepare({ ...purchase, version: '1.1.0' }, 'changed.json'), /其他版本/)
const aid = receipt.agents[0]!.id
const skillId = receipt.skills![1]!.id
const libraryId = receipt.knowledge![0]!.id
const mcpId = receipt.mcps![0]!.id
const mcp = p.organizationConnections.find(item => item.id === mcpId)!
const skill = p.resources.find(item => item.id === skillId)!
const agent = p.assistants.find(item => item.id === aid)!
assert.equal(agent.creatorId, 'lin')
assert.equal(agent.userId, 'org')
assert.equal(skill.ownerId, 'org')
assert.equal(skill.skillFiles?.[0]?.name, '表头.txt')
assert.equal(mcp.status, '已停用')
assert.equal(p.resources.find(item => item.id === libraryId)?.knowledgeDocuments?.length, 1)
assert.equal(imports.summary(receipt).pending, 2)
const references = packageReferences(receipt)
assert.deepEqual(references.get(aid)?.get('技能'), purchase.skills.map(item => item.name))
assert.deepEqual(references.get(aid)?.get('知识库'), [purchase.knowledge[0]!.name])
assert.deepEqual(references.get(aid)?.get('MCP'), [purchase.mcps[0]!.name])
assert.deepEqual(references.get(skillId)?.get('助理'), purchase.agents.map(item => item.name))
assert(!references.has(tool.id) && !references.has(erp.id))
const from = '/admin/business-assets/' + receipt.id + '?view=list&pending=1'
assert.equal(packageSource(from, [receipt], 'skills', skillId)?.path, from)
assert.equal(packageSource(from, [receipt], 'agents', skillId), undefined)
assert.equal(packageSource('/admin/business-assets/other', [receipt], 'skills', skillId), undefined)
const mcpLocation = () => assetLocation(imports.summary(receipt).assets.find(item => item.id === mcpId)!, from)
assert.deepEqual(mcpLocation().query, { q: mcp.name, returnTo: from, configure: mcpId })
const listState = { view: 'list', q: '采购', page: '2', status: '导入成功' }
const destination = packageListLocation({ ...listState, pending: '1', refs: skillId })
assert.deepEqual(destination.query, { ...listState, pending: undefined, refs: undefined, tab: undefined })
assert(agent.resourceIds.includes(tool.id) && agent.resourceIds.includes(erp.id) && agent.resourceIds.includes(mcpId))
for (const row of receipt.agents) {
  assert(row.resourceIds.includes(skillId) && row.resourceIds.includes(libraryId))
  assert.deepEqual(p.resourceEditorIds(row.id), [])
  assert.deepEqual(p.capabilityMemberIds(row.id), [])
}
assert(!management.toggle(aid, true))
assert(!p.saveResourceAssignments(aid, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'admin'))
assert.match(p.organizationResourceIssues(aid, 'enable').join(' '), /采购审批流程.*未绑定/)
assert(!p.saveOrganizationAssistant({ ...agent, assetBindings: { approval: 'invalid' } }, aid))
assert(!admin.setConnectionEnabled(mcpId, true))
assert(admin.saveConnectionRecord({ ...mcp, endpoint: 'https://business.example.com/mcp' }, mcpId))
assert(admin.setConnectionEnabled(mcpId, true))
assert(admin.testConnection(mcpId))
assert(!Object.hasOwn(p.resources.find(item => item.id === libraryId)!, 'knowledgeIndexStatus'))
for (const id of [libraryId, ...receipt.skills!.map(row => row.id)]) {
  assert.deepEqual(p.capabilityMemberIds(id), [])
  assert(!p.resourceAccess(id).hasUsePermission)
  assert(management.toggle(id, false))
  assert.equal(imports.summary(receipt).assets.find(item => item.id === id)?.current, '已停用')
  assert(admin.setCapabilityEnabled(id, true))
  assert.equal(imports.summary(receipt).assets.find(item => item.id === id)?.current, undefined)
}
p.users.push({ ...p.currentUser, id: 'manager-b', name: '第二位管理员', loginName: 'manager-b' })
p.setCurrentUser('manager-b')
assert(p.saveOrganizationAssistant({ ...agent, name: '组织复核助理', assetBindings: { approval: flow.id } }, aid))
assert(p.saveOrganizationSkill({ ...skill, name: '组织报告技能' }, skill.id, p.skillConfigurationRevision(skill)))
assert(agent.resourceIds.includes(flow.id))
assert.equal(agent.creatorId, 'lin')
assert.equal(imports.summary(receipt).pending, 0)
assert.deepEqual(mcpLocation().query, { q: mcp.name, returnTo: from, inspect: mcpId })
assert.deepEqual(packageReferences(receipt), references)
assert.equal(receipt.bindings?.find(slot => slot.id === 'approval')?.target, undefined)
assert(!receipt.agents[0]!.resourceIds.includes(flow.id))
assert.notEqual(receipt.agents[0]!.name, agent.name)
assert.equal(imports.summary(receipt).assets[0]!.name, agent.name)
assert(!p.sharedAssistants.some(item => item.id === aid))
assert(!p.catalogResources.some(item => item.id === skillId))
assert(!p.canCopySkill(skillId))
p.currentUser.role = 'operator'
assert(p.canEditResourceConfiguration(aid) && p.canEditResourceConfiguration(skillId))
p.currentUser.role = 'member'
assert(!p.saveOrganizationAssistant(agent, aid))
assert(!p.saveOrganizationSkill(skill, skillId))
p.setCurrentUser('lin')
assert.deepEqual(p.organizationResourceIssues(aid), [])
assert(management.toggle(aid, false))
assert.equal(imports.summary(receipt).assets.find(item => item.id === aid)?.current, '已停用')
assert(admin.setCapabilityEnabled(aid, true))
assert(!p.setImportedResourceEnabled(aid, false))
assert(imports.summary(receipt).assets.every(item => item.current === undefined))
assert.deepEqual(p.capabilityMemberIds(aid), [])
assert.deepEqual(p.capabilityMemberIds(skillId), [])
assert(p.saveOrganizationAssistant({ ...agent, resourceIds: agent.resourceIds.filter(id => id !== flow.id),
  assetBindings: { approval: flow.id } }, aid))
assert(!agent.resourceIds.includes(flow.id))
assert(agent.deployment?.slots?.some(slot => slot.id === 'approval' && !slot.value))
assert.match(p.organizationResourceIssues(aid, 'enable').join(' '), /采购审批流程.*未绑定/)
assert(p.saveOrganizationAssistant({ ...agent, assetBindings: { approval: flow.id } }, aid))
assert(p.saveOrganizationAssistant({ ...agent, assetBindings: { approval: '' } }, aid))
assert(!agent.resourceIds.includes(flow.id))
assert.equal(imports.summary(receipt).pending, 1)
assert.equal(imports.summary(receipt).assets[0]?.current, '待配置')
assert(!!p.organizationResourceIssues(aid, 'enable').length)
console.log('Asset import passed: ZIP, preflight, suspend/resume, shared references, five directories, catalog editing and immutable results.')

const newPack = (content: object) => readBusinessAssetPackage(JSON.stringify({ ...writing, ...content }))
const legacy = newPack({ agents: [{ ...writing.agents[0], slots: [
  ...writing.agents[0]!.slots, { id: 'model', type: '对话模型', name: '写作模型' },
] }] })
const writingId = imports.prepare(legacy, '公文.json')
assert.deepEqual(imports.groupedSlots(imports.mine[0]!).map(item => item.type), ['现场参数'])
const counts = () => [p.resources.length, p.assistants.length, p.businessAssetImports.length, p.organizationChanges.length]
await nextTick()
const previous = counts()
const save = demoStorage.set
demoStorage.set = (key, value) => {
  if (key === storageKey) throw new Error('quota')
  return save.call(demoStorage, key, value)
}
try {
  assert.equal(await imports.submit(writingId), undefined)
  assert.equal(imports.mine[0]?.status, '导入失败')
  assert.deepEqual(counts(), previous)
} finally { demoStorage.set = save }
imports.mine[0]!.values.org = '交付团队'
const written = (await imports.submit(writingId))!
assert.equal(imports.summary(written).pending, 0)
const writer = p.assistants.find(item => item.id === written.agents[0]!.id)!
assert.equal(writer.deployment!.slots![0]?.value, '交付团队')
assert(!writer.modelId)
assert(management.toggle(written.skills![0]!.id, true))
assert(admin.setCapabilityEnabled(writer.id, false) && management.toggle(writer.id, true))
assert.equal(imports.summary(written).assets[0]?.current, undefined)
const grant = [{ subject: 'member' as const, id: 'lin', permission: 'use' as const }]
assert(p.saveResourceAssignments(writer.id, grant, 'admin'))
assert(p.saveResourceAssignments(written.skills![0]!.id, grant, 'admin'))
const conversationId = p.createConversation(writer.id)!
assert(conversationId)
assert.equal(p.conversations.find(item => item.id === conversationId)?.modelId, undefined)
const model = p.availableComposerModels[0]!
p.setConversationModel(conversationId, model.id)
writer.deployment!.slots!.push({ id: 'model', name: '过去的模型', type: '对话模型' as never })
writer.modelId = 'retired-model'
const sameSkill = newPack({ id: 'reuse-org-skill', name: '复用测试', agents: [], skills: [{ ...writing.skills[0], instructions: '不要覆盖' }] })
const sameId = imports.prepare(sameSkill, '复用.json')
const conflict = imports.conflicts(imports.mine[0]!)[0]!
assert(conflict)
imports.mine[0]!.reuse[conflict.key] = conflict.matches[0]!.id
const reused = (await imports.submit(sameId))!
assert(reused.skills?.[0]?.reused)
assert.equal(packageReferences(reused).size, 0)
assert.equal(reused.skills![0]!.id, written.skills![0]!.id)
assert.equal(p.resources.find(item => item.id === reused.skills![0]!.id)?.skillInstructions, writing.skills[0]!.instructions)
const modelId = imports.prepare(demo('模型与服务资产包'), '模型.json')
const services = (await imports.submit(modelId))!
assert.equal(imports.summary(services).pending, 2)
const importedModel = p.resources.find(item => item.id === services.models![0]!.id)!
assert.equal(importedModel.modelIdentifier, 'document-review')
assert.equal(importedModel.connectionId, null)
assert(!management.toggle(importedModel.id, true))
assert(management.savePublicModelAccess({ name: importedModel.name, description: importedModel.description, connectionId: '',
  modelProvider: 'openai-compatible', modelProtocol: 'openai-chat', endpoint: 'https://example.com/v1', modelIdentifier: 'document-review',
  modelCapabilities: ['chat'], credentialValue: 'test-key', tested: true }, importedModel.id))
assert(management.toggle(importedModel.id, true))
assert.equal(imports.summary(services).pending, 1)
const modelStatus = () => imports.summary(services).assets.find(item => item.group === 'models')!.current
assert.equal(modelStatus(), undefined)
const service = p.organizationConnections.find(item => item.id === importedModel.connectionId)!
const savedStatus = service.status
service.status = '异常'
assert.equal(modelStatus(), '未连接')
service.status = savedStatus
const unfinished = imports.prepare(demo('会议整理资产包'), '待取消.json')
imports.discard(unfinished)
assert(!imports.mine.length)
// A saved prototype may still contain the old manual switches. Preserve the grant and conversation.
Object.assign(writer, { enabled: false })
Object.assign(p.resources.find(item => item.id === libraryId)!, { status: '停用', knowledgeIndexStatus: '待索引' })
p.resources.find(item => item.id === written.skills![0]!.id)!.status = '停用'
assert(!management.remove(aid))
assert(!management.remove(aid, '错误的助理名称'))
assert(management.remove(aid, p.assistants.find(item => item.id === aid)!.name))
await nextTick()
setActivePinia(createPinia())
const loaded = usePlatformStore()
assert(loaded.businessAssetImports.find(item => item.id === receipt.id))
assert(useBusinessAssetImportsStore().summary(receipt).assets[0]?.deleted)
assert.deepEqual(packageReferences(loaded.businessAssetImports.find(item => item.id === receipt.id)!), references)
assert(!loaded.assistants.some(item => item.id === aid))
assert(!Object.hasOwn(loaded.assistants.find(item => item.id === writer.id)!, 'enabled'))
assert(!Object.hasOwn(loaded.resources.find(item => item.id === libraryId)!, 'knowledgeIndexStatus'))
assert.equal(loaded.resources.find(item => item.id === libraryId)?.status, '可用')
assert(!loaded.resourceAccess(libraryId).hasUsePermission)
assert(loaded.runtimeBinding(written.skills![0]!.id).canUse)
assert(useBusinessAssetImportsStore().summary(written).assets.every(item => item.current === undefined))
assert.equal(loaded.assistants.find(item => item.id === writer.id)?.modelId, undefined)
assert.equal(loaded.conversations.find(item => item.id === conversationId)?.modelId, model.id)
const freshChat = loaded.createConversation(writer.id)
assert(freshChat)
assert.equal(loaded.conversations.find(item => item.id === freshChat)?.modelId, undefined)
console.log('Asset import passed: rollback, retry, reuse, deferred MCP/model configuration, deletion and legacy conversation migration.')

// The former v1 API definitions can only supply slots. No capability or credential can be installed from a package.
const legacyPackage = newPack({ id: 'legacy-v1', name: '旧格式兼容', skills: [],
  connectors: [{ id: 'business-api', name: '业务服务', type: '业务 API' }],
  tools: [{ id: 'lookup', name: '查询工具', description: '读取编码', connector: 'business-api',
    operation: { id: 'lookup', method: 'GET', path: '/materials', input: '编码', output: '名称' } }],
  agents: [{ id: 'legacy', name: '旧格式助理', description: '读取编码', instructions: '按编号读取', tools: ['lookup'] }],
})
const restoredRegistry = useBusinessAssetImportsStore()
const oldId = restoredRegistry.prepare(legacyPackage, '旧包.json')
const apiTask = restoredRegistry.mine.find(item => item.id === oldId)!
assert.deepEqual(restoredRegistry.groupedSlots(apiTask).map(slot => slot.type), ['工具', '连接器'])
apiTask.values = { 'tool:lookup': tool.id, 'api:business-api': erp.id }
const beforeTools = loaded.resources.filter(item => item.type === '工具').length
const beforeConnections = loaded.organizationConnections.length
const converted = (await restoredRegistry.submit(oldId))!
assert.deepEqual(converted.agents[0]?.resourceIds, [tool.id, erp.id])
assert.equal(loaded.resources.filter(item => item.type === '工具').length, beforeTools)
assert.equal(loaded.organizationConnections.length, beforeConnections)
const deferred = newPack({ id: 'skill-with-dependency', name: '待补绑技能', agents: [],
  skills: [{ ...writing.skills[0], name: '待补绑技能', slots: [{ id: 'kb', name: '标准库', type: '知识库' }] }] })
const deferredId = restoredRegistry.prepare(deferred, '技能.json')
const skillReceipt = (await restoredRegistry.submit(deferredId))!
const importedSkill = loaded.resources.find(item => item.id === skillReceipt.skills![0]!.id)!
const restoredManagement = useResourceManagementStore()
assert.equal(restoredRegistry.summary(skillReceipt).pending, 1)
assert.equal(restoredRegistry.summary(skillReceipt).assets[0]!.current, '待配置')
assert.equal(libraryCardStatus(importedSkill), '待配置')
assert(!restoredManagement.toggle(importedSkill.id, true))
assert(loaded.saveOrganizationSkill({ ...importedSkill, assetBindings: { kb: libraryId } }, importedSkill.id))
assert.deepEqual(importedSkill.dependencyIds, [libraryId])
assert(restoredManagement.toggle(importedSkill.id, true))
assert.equal(restoredRegistry.summary(skillReceipt).assets[0]?.current, undefined)
assert.equal(libraryCardStatus(importedSkill), undefined)
assert.deepEqual(loaded.organizationResourceIssues(importedSkill.id), [])
assert.equal(restoredRegistry.summary(skillReceipt).pending, 0)
const blocked = demo('交付检查资产包')
const blockedId = restoredRegistry.prepare(blocked, '交付.json')
const result = (await restoredRegistry.submit(blockedId))!
assert.match(loaded.organizationResourceIssues(result.agents[0]!.id, 'enable').join(' '), /project-delivery-demo/)
assert(!restoredManagement.toggle(result.agents[0]!.id, true))
console.log('Legacy definitions, deferred skill bindings and optional import with missing Bundle passed.')

// 企业助理从资源绑定选择服务后，在 MCP 分类中移除时只清空当前绑定。
const servicePack = newPack({ id: 'assistant-mcp-slot', name: '助理服务绑定', skills: [],
  agents: [{ id: 'reader', name: '检索助理', instructions: '检索资料', description: '查询企业资料',
    slots: [{ id: 'search', name: '资料检索服务', type: 'MCP' }] }] })
const taskWithMcp = restoredRegistry.prepare(servicePack, '检索助理.json')
const serviceReceipt = (await restoredRegistry.submit(taskWithMcp))!
const reader = loaded.assistants.find(item => item.id === serviceReceipt.agents[0]!.id)!
const selectedService = restoredRegistry.slotOptions('MCP')[0]!
const slots = reader.deployment!.slots!
const values = { search: selectedService.id }
const selectedIds = updateCapabilitySlots(slots, reader.resourceIds, initialValues(slots, reader.resourceIds), values)
assert(loaded.saveOrganizationAssistant({ ...reader, resourceIds: selectedIds, assetBindings: values, capabilitySlotsSynced: true }, reader.id))
assert.deepEqual(reader.resourceIds, [selectedService.id])
assert.equal(restoredRegistry.summary(serviceReceipt).pending, 0)
assert(loaded.saveOrganizationAssistant({ ...reader, resourceIds: [], assetBindings: { search: '' }, capabilitySlotsSynced: true }, reader.id))
assert.deepEqual(reader.resourceIds, [])
assert.deepEqual(initialValues(reader.deployment!.slots, reader.resourceIds), { search: '' })
assert.equal(restoredRegistry.summary(serviceReceipt).assets[0]?.current, '待配置')
assert(restoredRegistry.slotOptions('MCP').some(item => item.id === selectedService.id))
console.log('MCP slot selection, removal and reconfiguration passed.')
