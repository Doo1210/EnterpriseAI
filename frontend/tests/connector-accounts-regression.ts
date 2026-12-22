import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { createPinia, setActivePinia } from 'pinia'
import { demoStorage } from '@/demoStorage'
import { useConnectorAccountsStore } from '@/stores/connectorAccounts'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

demoStorage.clear()
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const accounts = useConnectorAccountsStore()
const notion = 'connection-demo-notion'
const feishu = 'connection-demo-feishu'
const wecom = 'connection-demo-wecom'
const manual = 'connection-demo-timesheet'
const org = 'connection-demo-erp-procurement'
const directory = useAssetAccessStore()
const initial = ['飞书', '企业微信', '钉钉', '腾讯会议', 'Notion', '腾讯文档', 'Linear',
  '工时填报', 'ERP 采购与库存', 'QMS 质量管理', '企业文档服务', '项目日历']
const applicationNames = () => platform.connectorApplications.map(item => item.name)
assert.deepEqual(applicationNames(), initial)
assert.deepEqual(directory.connectorDirectory.map(item => item.name), initial)
platform.setCurrentUser('song')
assert(!directory.connectorDirectory.some(item => item.id === org))
assert.deepEqual(applicationNames(), initial)
platform.setCurrentUser('lin')
assert(directory.mcpDirectory.some(item => item.name === '图纸版本 MCP'))
const extra = 'connection-demo-project-notifications'
assert(platform.saveResourceAssignments(extra, [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
assert.equal(directory.connectorDirectory.length, 13)
assert.deepEqual(applicationNames(), [...initial, '项目通知渠道'])
assert(directory.connectorDirectory.some(item => item.id === extra))
assert(platform.saveResourceAssignments(extra, [], 'admin'))
assert.equal(directory.connectorDirectory.length, 12)
assert.deepEqual(applicationNames(), initial)
const connection = platform.organizationConnections.find(item => item.id === notion)!
const assistant = platform.createPersonalAssistant({
  name: '连接验证', description: '', instructions: '', resourceIds: [], allowedUserIds: [],
})!
const chat = platform.createConversation(assistant.id)!
const enterprise = platform.organizationAssistants.find(item => item.id === 'assistant-org-documents')!
const enterpriseChat = platform.createConversation(enterprise.id)!
const inChat = (id: string, session = chat) => platform.conversationRuntime(session)!.bindings.some(item => item.id === id && item.canUse)
const personalSwitches = (ids: string[]) => platform.savePersonalAssistant({ ...assistant, disabledCapabilityIds: ids }, assistant.id)
const enterpriseSwitches = (ids: string[]) => platform.saveOrganizationAssistant({ ...enterprise, disabledCapabilityIds: ids }, enterprise.id)
assert(!platform.defaultCapabilityIds(enterprise).includes(extra))
assert(platform.defaultCapabilityIds(enterprise).includes(notion))
assert(!inChat(notion, enterpriseChat))
assert(enterpriseSwitches([notion]))
assert(enterpriseSwitches([]), '管理员本人未登录也可以配置组织就绪的连接器')
assert(!platform.savePersonalAssistant({ ...assistant, resourceIds: [notion] }, assistant.id))
assert(platform.saveResourceAssignments(assistant.id, [{ subject: 'member', id: 'zhou', permission: 'use' }], 'portal'))
assert(!accounts.setEnabled('connection-mcp-files', false))
assert(!accounts.begin(org, 'login'))
assert(inChat(org))
assert(accounts.setEnabled(org, false))
assert(!inChat(org))
assert(!inChat(org, enterpriseChat))
assert(platform.defaultCapabilityIds(assistant).includes(org))
assert(platform.defaultCapabilityIds(enterprise).includes(org))
platform.setCurrentUser('zhou')
for (const id of [assistant.id, enterprise.id]) {
  const shared = platform.createConversation(id)!
  assert(inChat(org, shared), '直接引用的连接器校验发起人，不借用归属人的个人开关')
  assert(accounts.setEnabled(org, false))
  assert(!inChat(org, shared))
  assert(accounts.setEnabled(org, true))
  assert(inChat(org, shared))
}
platform.setCurrentUser('lin')
assert(personalSwitches([org]), '个人关闭后仍允许单独关闭助理开关')
assert(!personalSwitches([]), '暂存的重新开启操作必须复核个人开关')
assert.deepEqual(assistant.disabledCapabilityIds, [org])
assert(platform.connectorAccess(org, 'zhou').canBind)
assert(accounts.setEnabled(org, true))
assert(!inChat(org))
assert(inChat(org, enterpriseChat))
assert(personalSwitches([]))
assert(inChat(org))
assert(!inChat(notion))
for (const id of [notion, feishu, wecom, manual]) {
  assert(platform.sourceBundleFor(id))
  assert(accounts.setEnabled(id, true))
  assert(!platform.connectorAccess(id).canBind)
}
assert(!accounts.begin(notion, 'login'))
assert(!platform.saveMyConnectorCredential(feishu, 'dummy'))
assert(platform.saveMyConnectorCredential(manual, 'fake-credential-for-test'))
assert(!JSON.stringify(platform.organizationConnections).includes('fake-credential-for-test'))
assert(!platform.connectorAccess(manual, 'zhou').canBind)
const preparing = accounts.inspect(feishu)!.pending!
assert(accounts.cancel(feishu, preparing.id))
assert.equal(accounts.inspect(feishu)!.status, '暂不可用')
assert(!accounts.begin(feishu, 'link'))
accounts.retry(feishu)
await delay(1250)
assert(!accounts.begin(feishu, 'login'))
const link = accounts.begin(feishu, 'link')!
assert(accounts.complete(feishu, link.id, 'accept'))
assert(!inChat(feishu))
assert(!inChat(feishu, enterpriseChat))
assert.match(platform.connectorAccess(feishu).reason, /登录飞书账号/)
const login = accounts.begin(feishu, 'login')!
assert(accounts.complete(feishu, login.id, 'accept'))
assert(inChat(feishu))
assert(inChat(feishu, enterpriseChat))
const replacement = accounts.begin(feishu, 'link')!
assert(accounts.complete(feishu, replacement.id, 'accept', true))
assert(!inChat(feishu))
assert(!inChat(feishu, enterpriseChat))
const bind = accounts.begin(wecom, 'login')!
assert(accounts.complete(wecom, bind.id, 'accept'))
assert(!accounts.signOut(wecom))

const cancelled = accounts.begin(notion, 'login')!
assert(!accounts.begin(notion, 'login'))
assert(accounts.cancel(notion, cancelled.id))
const pending = accounts.begin(notion, 'login')!
assert(!accounts.complete(notion, cancelled.id, 'accept'))
platform.setCurrentUser('zhou')
assert(!accounts.complete(notion, pending.id, 'accept'))
assert(!accounts.inspect(notion)?.pending)
platform.setCurrentUser('lin')
assert(accounts.complete(notion, pending.id, 'accept'))
assert(inChat(notion))
assert(inChat(notion, enterpriseChat))
assert(enterpriseSwitches([notion]))
assert(!inChat(notion, enterpriseChat))
assert(inChat(notion))
assert(enterpriseSwitches([]))
platform.setCurrentUser('zhou')
assert(!inChat(notion, platform.createConversation(assistant.id)!))
assert(!inChat(notion, platform.createConversation(enterprise.id)!))
platform.setCurrentUser('lin')
connection.memberAccounts!.lin!.problem = 'expired'
assert(!inChat(notion) && !inChat(notion, enterpriseChat))
assert(personalSwitches([notion]))
assert(!personalSwitches([]), '过期凭据不能通过默认开关重新启用')
const renew = accounts.begin(notion, 'login')!
assert(accounts.complete(notion, renew.id, 'accept'))
assert(!inChat(notion) && inChat(notion, enterpriseChat))
assert(personalSwitches([]))
const credential = connection.memberCredentialRefs!.lin
const swap = accounts.begin(notion, 'login')!
assert(accounts.complete(notion, swap.id, 'reject'))
assert.equal(connection.memberCredentialRefs!.lin, credential)
assert(inChat(notion))
const suspended = accounts.begin(notion, 'login')!
assert(admin.setConnectionEnabled(notion, false))
assert(!accounts.inspect(notion))
assert(!inChat(notion))
assert(!inChat(notion, enterpriseChat))
assert(!platform.defaultCapabilityIds(enterprise).includes(notion))
assert(admin.setConnectionEnabled(notion, true))
assert(!accounts.complete(notion, suspended.id, 'accept'))
assert(inChat(notion))
assert(inChat(notion, enterpriseChat))
assert(accounts.signOut(notion))
assert(!inChat(notion))
assert(!inChat(notion, enterpriseChat))
assert(platform.defaultCapabilityIds(assistant).includes(notion))
const revoked = accounts.begin(notion, 'login')!
assert(platform.saveResourceAssignments(notion, [], 'admin'))
assert.deepEqual(applicationNames(), initial)
assert(!directory.connectorDirectory.some(item => item.id === notion))
assert(!accounts.inspect(notion))
assert(!accounts.setEnabled(notion, true))
assert(platform.saveResourceAssignments(notion, [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin'))
assert(!accounts.complete(notion, revoked.id, 'accept'))
assert(!inChat(notion))
const imported = admin.importMcpConnection({ name: '新服务 MCP', description: '检查导入和授权后的顺序',
  endpoint: 'https://new.example.com/mcp', credentialMode: 'none', mcpConfig: { transport: 'http' } }, true, true)
assert(imported)
assert.deepEqual(applicationNames(), [...initial, '新服务'])
assert(!directory.connectorDirectory.some(item => item.id === imported.id))
assert(platform.saveResourceAssignments(imported.id, [{ subject: 'member', id: 'lin', permission: 'use' }], 'admin-mcp'))
assert.deepEqual(directory.connectorDirectory.map(item => item.name), [...initial, '新服务'])
console.log('Connector accounts passed: activation, callbacks, replacement, live chat, suspension, revocation and isolation.')
