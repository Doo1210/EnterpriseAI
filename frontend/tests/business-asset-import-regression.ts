import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { businessAssetExamples, demoBusinessApiEndpoint, readBusinessAssetPackage } from '@/businessAssetPackage'
import { useBusinessAssetImportsStore, type ConnectorSetup } from '@/stores/businessAssetImports'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const storageKey = 'ai-worker-platform-prototype-v2'
localStorage.setItem(storageKey, '{}')
setActivePinia(createPinia())
const platform = usePlatformStore()
const imports = useBusinessAssetImportsStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const reusePack = readBusinessAssetPackage(businessAssetExamples[0]!.manifest)
const createPack = readBusinessAssetPackage(businessAssetExamples[1]!.manifest)
const exampleConnection = platform.organizationConnections.find(item => item.endpoint === demoBusinessApiEndpoint)!
const beforeConnection = JSON.stringify(exampleConnection)
const reuse = { 'materials-api': { mode: 'reuse', id: exampleConnection.id } } satisfies Record<string, ConnectorSetup>
const create = { 'materials-api': { mode: 'create', name: '验收 API', endpoint: demoBusinessApiEndpoint,
  credentialMode: 'organization', credentialValue: 'fixture-credential-not-persisted' } } satisfies Record<string, ConnectorSetup>
const counts = () => [platform.organizationConnections.length, platform.resources.length, platform.assistants.length,
  platform.businessAssetImports.length, platform.organizationChanges.length]

const malformed = { ...reusePack, agents: reusePack.agents.map(agent => ({ ...agent, tools: ['missing'] })) }
assert.throws(() => readBusinessAssetPackage(JSON.stringify(malformed)), /引用了不存在/)
const privateConfig = { ...reusePack, connectors: reusePack.connectors.map(item => ({ ...item, credential: 'example' })) }
assert.throws(() => readBusinessAssetPackage(JSON.stringify(privateConfig)), /不支持的字段/)
const started = counts()
const unreadyPack = { ...reusePack, dependencies: [{ id: 'asset-driver-fixture', versions: ['1.0.0'] }] }
assert.throws(() => imports.importPackage(unreadyPack, reuse, 'lin'), /asset-driver-fixture.*1\.0\.0/)
assert.throws(() => imports.importPackage(reusePack, { 'materials-api': { mode: 'reuse', id: 'wrong' } }, 'lin'), /找不到/)
assert.deepEqual(counts(), started)
const reuseResult = imports.importPackage(reusePack, reuse, 'lin')
assert.equal(reuseResult.connectors[0]?.id, exampleConnection.id)
assert.equal(reuseResult.connectors[0]?.reused, true)
assert.equal(JSON.stringify(exampleConnection), beforeConnection)
assert.equal(platform.organizationConnections.length, started[0])
const reusedTool = platform.resources.find(item => item.id === reuseResult.tools[0]?.id)!
assert.equal(reusedTool.connectionId, exampleConnection.id)
assert.deepEqual(platform.assistants.find(agent => agent.id === reuseResult.agents[0]?.id)?.resourceIds, [reusedTool.id])
assert.equal(imports.importPackage(reusePack, {}, '').id, reuseResult.id)
assert.throws(() => imports.importPackage({ ...reusePack, name: '同版本其他内容' }, reuse, 'lin'), /不一致/)

const afterReuse = counts()
const previousWrite = localStorage.setItem
localStorage.setItem = () => { throw new Error('quota exceeded') }
try {
  assert.throws(() => imports.importPackage(createPack, create, 'lin'), /原数据已保留/)
  assert.deepEqual(counts(), afterReuse)
} finally {
  localStorage.setItem = previousWrite
}
const createResult = imports.importPackage(createPack, create, 'zhou')
const connectionId = createResult.connectors[0]!.id
const toolId = createResult.tools[0]!.id
const assistantId = createResult.agents[0]!.id
const connection = platform.organizationConnections.find(item => item.id === connectionId)!
const tool = platform.resources.find(item => item.id === toolId)!
assert.equal(createResult.connectors[0]?.reused, false)
assert.equal(connection.status, '已停用')
assert(connection.credentialRef?.startsWith('demo-credential-'))
assert(!localStorage.getItem(storageKey)?.includes(create['materials-api'].credentialValue))
assert.deepEqual(tool.businessApiOperation, createPack.tools[0]?.operation)
assert.equal(tool.status, '停用')
assert.equal(tool.connectionId, connectionId)
assert.deepEqual(platform.assistants.find(agent => agent.id === assistantId)?.resourceIds, [toolId])
assert.equal(platform.assistants.find(agent => agent.id === assistantId)?.creatorId, 'lin')
assert.equal(platform.assistants.find(agent => agent.id === assistantId)?.enabled, false)
assert.deepEqual(platform.resourceEditorIds(assistantId), ['zhou'])

const grant = [{ subject: 'member' as const, id: 'zhou', permission: 'use' as const }]
const creatorGrant = [{ ...grant[0]!, id: 'lin' }]
assert(!management.toggle(assistantId, true))
assert(!platform.saveResourceAssignments(connectionId, grant, 'admin'))
assert(admin.setConnectionEnabled(connectionId, true))
assert(admin.testConnection(connectionId))
assert(management.toggle(toolId, true))
assert(management.toggle(assistantId, true))
assert(platform.saveResourceAssignments(assistantId, grant, 'admin'))
assert.match(platform.conversationAssistantIssue(assistantId, 'zhou'), /创建人未获得.*工具/)
assert(platform.saveResourceAssignments(toolId, grant, 'admin'))
assert.equal(platform.runtimeBinding(toolId, 'zhou').canUse, false)
assert.match(platform.conversationAssistantIssue(assistantId, 'zhou'), /创建人未获得.*工具/)
assert(platform.saveResourceAssignments(toolId, creatorGrant, 'admin'))
assert.match(platform.conversationAssistantIssue(assistantId, 'zhou'), /验收 API/)
assert(platform.saveResourceAssignments(connectionId, creatorGrant, 'admin'))
connection.credentialMode = 'member'
assert.match(platform.conversationAssistantIssue(assistantId, 'zhou'), /缺少本人凭据/)
assert(platform.saveMyConnectorCredential(connectionId, 'test-creator-credential'))
assert.equal(platform.runtimeBinding(toolId, 'zhou').canUse, false)
assert.equal(platform.conversationAssistantIssue(assistantId, 'zhou'), '')
platform.setCurrentUser('zhou')
assert(platform.sharedAssistants.some(item => item.id === assistantId))
const conversationId = platform.createConversation(assistantId)!
assert(platform.conversationRuntime(conversationId)?.bindings.some(binding => binding.id === toolId && binding.canUse))
platform.setCurrentUser('lin')
assert(admin.setConnectionEnabled(connectionId, false))
assert.equal(platform.runtimeBinding(toolId, 'zhou').canUse, false)

platform.setCurrentUser('zhou')
assert.throws(() => imports.importPackage(reusePack, reuse, 'lin'), /无权/)
await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
assert.equal(restored.businessAssetImports.length, 2)
assert.deepEqual(restored.assistants.find(item => item.id === assistantId)?.resourceIds, [toolId])
assert.equal(restored.assistants.find(item => item.id === assistantId)?.creatorId, 'lin')
assert.equal(restored.resources.find(item => item.id === toolId)?.connectionId, connectionId)
const historicalAgent = restored.assistants.find(item => item.id === assistantId)!
delete historicalAgent.creatorId
assert.match(restored.runtimeBinding(toolId, 'zhou', undefined, historicalAgent).reason, /创建人不可用/)
console.log('Business asset import passed: reuse, template creation, bound resources, rollback, duplicate import, permissions and persistence.')
