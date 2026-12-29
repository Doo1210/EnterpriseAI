import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { mcpDirectoryExtension } from '@/assetAccess'
import { knowledgeDirectoryItems, skillResourceSections } from '@/assetDetailContent'
import { useMemberResourceCatalog } from '@/memberResourceCatalog'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { organizationUseGrant } from '@/resourceCard'
import { matchesResourceSearch } from '@/resourceNavigation'
import { matchesTool, memberTools } from '@/toolCatalog'
import { dshTools } from '@/dshTools'
import { makeSampleState } from '@/stores/sample'

demoStorage.set('ai-worker-platform-prototype-v2', JSON.stringify(makeSampleState()))
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const access = useAssetAccessStore()
const catalog = useMemberResourceCatalog()
const ids = (items: { id: string }[]) => items.map(item => item.id)
const labels = (id: string) => catalog.sectionsFor(id).map(item => item.label)
function directory(id: string, label: string) {
  const section = catalog.sectionsFor(id).find(item => item.label === label)
  assert(section, `Missing ${label} for ${id}`)
  return catalog.directoryFor(id, section)
}
const entries = (id: string, label: string) => directory(id, label).entries()
const portalLabels = () => ['助理', ...access.libraryMenu.map(item => item.label)]

const defaults = ['助理', '模型', '技能', 'MCP', '知识', '工具插件', '连接插件', '交互插件']
const members = platform.users.filter(user => user.status !== 'disabled')
const card = ({ id, name, description }: { id: string; name: string; description: string }) => ({ id, name, description })
let checkedCards = 0
let pluginCards = 0
let pendingPluginCards = 0
for (const { id, name } of members) {
  platform.setCurrentUser(id)
  assert.equal(platform.currentUser.id, id)
  const references = ids(platform.myAssistants.filter(item => item.resourceIds.includes('knowledge-design')))
  const resources = (type: Resource['type']) => platform.catalogResources.filter(item => item.type === type)
  const personal = (item: Resource) => item.scope !== 'organization' && platform.resourceAccess(item.id).isOwner
  const tools = resources('工具')
  const portal = {
    助理: platform.visibleAssistants,
    模型: resources('模型'),
    技能: resources('技能'),
    MCP: access.mcpDirectory,
    知识: resources('知识'),
    工具插件: memberTools(tools, access.extensionCatalogFor(id)),
    连接插件: access.connectorDirectory,
    交互插件: [...platform.workbenchDirectoryItems, ...access.extensionDirectory, ...platform.sessionExtensionDirectoryFor()],
  }
  const owned = new Map([
    ['助理', ids(platform.myAssistants)],
    ['模型', ids(portal.模型.filter(personal))],
    ['技能', ids(portal.技能.filter(personal))],
    ['MCP', ids(portal.MCP.filter(item => item.owned))],
    ['知识', ids(portal.知识.filter(personal))],
  ])
  const switches = new Map([
    ...access.extensionDirectory.map(item => [item.id, access.extensionEntryEnabled(item.id)] as const),
    ...platform.sessionExtensionDirectoryFor().map(item => [item.id, item.entryEnabled] as const),
    ...platform.workbenchDirectoryItems.map(item => [item.id, platform.workbenchEntryEnabled(item.id)] as const),
  ])
  const granted = platform.portalConnectors.filter(item => platform.connectorAccess(item.id).hasUsePermission)
  assert.deepEqual(ids(portal.MCP), ids(granted.filter(item => item.type === 'MCP')))
  const enterpriseServices = ['connection-mcp-files', 'connection-demo-mcp-project-calendar']
  assert.deepEqual(ids(portal.连接插件), [
    ...ids(granted.filter(item => item.type !== 'MCP')),
    ...ids(granted.filter(item => enterpriseServices.includes(item.id))),
  ])
  const menu = portalLabels()
  assert(access.libraryMenu.every(item => !('count' in item)), name + ' · 门户导航仅显示名称')
  platform.setCurrentUser('lin')
  assert.deepEqual(labels(id), defaults, name)
  assert.deepEqual(menu, labels(id), name + ' · 门户菜单顺序')
  assert.deepEqual(ids(platform.portalReferencesFor(id, 'knowledge-design', false).filter(item => item.target === 'assistant')), references)
  for (const [label, expected] of Object.entries(portal)) {
    const context = `${name} · ${label}`
    const category = directory(id, label)
    assert.equal(category.count, expected.length, context + ' · 后台页签数量与门户列表一致')
    const actual = category.entries()
    if (label === '工具插件') assert.deepEqual(ids(actual.filter(item => item.tool?.builtInTool)), ids(dshTools), context)
    assert.deepEqual(actual.map(card), expected.map(card), context)
    assert.equal(new Set(ids(actual)).size, actual.length, context)
    checkedCards += actual.length
    const mine = owned.get(label)
    if (mine) {
      assert.deepEqual(ids(actual.filter(item => item.owned)), mine, context + ' · 我的')
      assert.deepEqual(ids(actual.filter(item => item.owned === false)), ids(expected).filter(key => !mine.includes(key)), context + ' · 共享')
    }
    for (const item of actual) {
      assert(!('sourceLabel' in item), context + ' · 不展示授权途径')
      for (const fact of item.facts ?? []) assert.doesNotMatch(fact.label, /归属|授权|用户权限|用户使用状态/, context)
      if (item.tool?.builtInTool) {
        assert.equal(item.grant, undefined, context)
        assert.equal(item.currentVersion, undefined, context)
        assert.equal(item.authorizedCount, undefined, context)
      } else if (['工具插件', '连接插件', '交互插件'].includes(label)) {
        const bundle = platform.sourceBundleFor(item.tool?.extension?.id ?? item.id)
        assert.match(item.currentVersion ?? '', /^\d+\.\d+\.\d+$/, context)
        if (bundle) {
          assert.equal(item.currentVersion, bundle.authorizedVersion ?? bundle.version, context)
          if (item.currentVersion !== bundle.version) pendingPluginCards++
        }
        pluginCards++
      } else {
        assert.equal(item.currentVersion, undefined, context)
        assert.equal(item.bundle, undefined, context)
        if (label === 'MCP') assert.match(item.metadata ?? '', /^\d+ 个工具$/, context)
        if (label === '知识') assert.match(item.metadata ?? '', /^\d+ 份资料$/, context)
      }
      if (label === '助理') assert.equal(admin.assistantForResourceMember(item.id, id)?.id, item.id, context)
      if (label === '技能') assert.equal(admin.skillForResourceMember(item.id, id)?.id, item.id, context)
      if ((label === '工具插件' && !item.tool?.builtInTool) || (label === '模型' && !item.owned)) assert.deepEqual(item.grant, organizationUseGrant, context)
      if (label === '连接插件') assert.equal(item.categoryLabel, portal.连接插件.find(connector => connector.id === item.id)?.categoryLabel, context)
      if (item.model) {
        const { config, modelIdentifier } = item.model
        if (modelIdentifier) assert(matchesResourceSearch(item.model, modelIdentifier.toLowerCase()), context)
        assert.deepEqual(Object.keys(config).sort(), ['group', 'id', 'name', 'protocol', 'provider', 'url'], context)
        assert.equal(config.id, modelIdentifier ?? '', context)
        assert.equal(config.name, item.name, context)
        assert.doesNotMatch(JSON.stringify(item), /credentialRef|sample-credential-|apiKey/i, context)
      }
      if (item.tool) assert(matchesTool(item.tool, item.tool.id.toLowerCase()), context)
      if (item.skillSlug) assert(matchesResourceSearch(item, item.skillSlug.toLowerCase()), context)
      if (label === '交互插件') {
        assert.equal(item.metadata, switches.get(item.id) ? '个人入口已开启' : '个人入口已关闭', context)
      }
    }
  }
  assert.equal(platform.currentUser.id, 'lin')
}
console.log(`Member catalog parity passed for ${members.length} accounts and ${checkedCards} cards, including order, ownership and details.`)
assert(pendingPluginCards > 0)
console.log(`Checked ${pluginCards} member plugin versions, including ${pendingPluginCards} behind the organization version.`)

const sharedSkill = entries('sample-user-design-1', '技能').filter(item => item.id === 'sample-skill-delivery-permissions')
assert.equal(sharedSkill.length, 1)
const skillSources = platform.capabilityGrantSources(sharedSkill[0]!.id, 'sample-user-design-1')
assert(skillSources.some(source => source.startsWith('部门 · ')))
assert(skillSources.includes('分组 · 设计评审组'))
assert.deepEqual(sharedSkill[0]!.grant?.permissions, ['可使用', '可复制'])

const finance = 'sample-user-finance-2'
const owner = 'sample-user-finance-1'
const assistantId = 'sample-catalog-assistant-finance-reconciliation'
const skillId = 'sample-catalog-skill-finance-reconciliation'
const skill = platform.resources.find(item => item.id === skillId)!
skill.skillFiles = [{ name: 'references/checks.md', content: '核对示例' }]
skill.skillMetadata = { version: '1.0' }
assert(!platform.resourceAccess(skillId).canEdit && !platform.resourceAccess(skillId).hasUsePermission)
assert(!platform.visibleAssistants.some(item => item.id === assistantId))
const personalModel = entries(owner, '模型').find(item => item.owned && item.model?.modelIdentifier === 'finance-reconciliation')!
assert.deepEqual(personalModel.model?.config, {
  id: 'finance-reconciliation', name: '账务对照模型（个人）', group: 'chat',
  provider: 'openai-compatible', protocol: 'openai-chat', url: 'https://personal-models.example.com/v1',
})
assert.equal(platform.authorizedModelConfig(personalModel.id), undefined)
assert.deepEqual(directory('lin', '模型').entry?.('model-deepseek')?.model?.config, platform.authorizedModelConfig('model-deepseek'))
assert(!entries(finance, '模型').some(item => item.model?.modelIdentifier === 'finance-reconciliation'))
for (const memberId of [owner, finance]) {
  const assistant = admin.assistantForResourceMember(assistantId, memberId)!
  assert(assistant.instructions.includes('凭证号') && assistant.resourceIds.includes(skillId))
  const original = admin.skillForResourceMember(skillId, memberId)!
  const sections = skillResourceSections(original, true)
  assert(sections.some(item => item.code?.includes('凭证号')))
  assert(sections.some(item => item.entries?.[0]?.text === '核对示例'))
  assert(sections.some(item => item.code?.includes('1.0')))
}
assert.equal(admin.skillForResourceMember(skillId, 'zhou'), undefined)
assert.equal(admin.assistantForResourceMember(assistantId, 'zhou'), undefined)
platform.setCurrentUser(finance)
assert.deepEqual(labels(owner), [])
assert.equal(admin.skillForResourceMember(skillId, finance), undefined)
assert.equal(platform.catalogResources.find(item => item.id === skillId)?.skillInstructions, undefined)
const beforeAssistants = platform.visibleAssistants.length
const skillCount = () => platform.catalogResources.filter(item => item.type === '技能').length
const beforeSkills = skillCount()
assert(platform.dismissSharedSkill(skillId))
assert(platform.dismissSharedAssistant(assistantId))
assert.equal(platform.visibleAssistants.length, beforeAssistants - 1)
assert.equal(skillCount(), beforeSkills - 1)
platform.setCurrentUser('lin')
assert.equal(admin.skillForResourceMember(skillId, finance), undefined)
assert.equal(admin.assistantForResourceMember(assistantId, finance), undefined)
assert(!ids(entries(finance, '技能')).includes(skillId))
assert(!ids(entries(finance, '助理')).includes(assistantId))
assert(admin.skillForResourceMember(skillId, owner))

const mcp = 'personal-mcp-demo-notes-zhou'
const orgMcp = 'connection-demo-mcp-project-calendar'
const tool = platform.resources.find(resource => resource.id === 'tool-process-parameters')!
const toolStatus = tool.status
assert(ids(entries('zhou', '工具插件')).includes(tool.id))
tool.status = '停用'
assert.equal(entries('zhou', '工具插件').find(item => item.id === tool.id)?.status, '已停用')
assert(platform.bundleAuthorizedMemberIds(tool.id).includes('zhou'))
tool.status = '未连接'
assert(entries('zhou', '工具插件').find(item => item.id === tool.id)?.reason)
tool.status = toolStatus
assert(ids(entries('zhou', '工具插件')).includes(tool.id))
platform.organizationConnections.find(item => item.id === orgMcp)!.status = '异常'
assert(entries('zhou', '连接插件').find(item => item.id === orgMcp)?.reason)
assert(entries('zhou', 'MCP').find(item => item.id === orgMcp)?.reason)
assert(entries('zhou', 'MCP').find(item => item.id === orgMcp)?.mcpTools?.length)
const personal = entries('zhou', 'MCP').find(item => item.id === mcp)!
assert(personal.owned && personal.mcpTools?.some(([name]) => name === 'search_notes'))
assert(!ids(entries('lin', 'MCP')).includes(mcp))
assert(!ids(entries('zhou', '连接插件')).includes(mcp))
assert(entries('zhou', '知识').find(item => item.id === 'knowledge-design')?.sections?.some(section => section.entries?.length))
const summary = admin.skillForResourceMember('skill-summary', 'lin')!
assert(skillResourceSections(summary, true).some(section => section.title === '参考资料'))
assert(!skillResourceSections(summary, false).some(section => section.title === '参考资料'))
platform.setCurrentUser('zhou')
assert(platform.saveResourceAssignments(mcp, [{ subject: 'member', id: 'song', permission: 'use' }], 'portal'))
const ownAssistant = platform.myAssistants[0]!
ownAssistant.resourceIds.push(mcp)
platform.setCurrentUser('lin')
assert.deepEqual(ids(platform.portalReferencesFor('zhou', mcp, true)), [ownAssistant.id])
assert.deepEqual(platform.portalReferencesFor('lin', mcp, true), [])
assert.equal(entries('zhou', 'MCP').find(item => item.id === mcp)?.authorizedCount, 1)
assert.equal(entries('song', 'MCP').find(item => item.id === mcp)?.owned, false)
const sharedMcp = catalog.detailFor('song', 'MCP', mcp)
assert.deepEqual(sharedMcp?.mcpTools, personal.mcpTools)
assert(!sharedMcp?.sections && !sharedMcp?.facts)
assert.doesNotMatch(JSON.stringify(sharedMcp), /notes\.example\.com|credentialRef|memberCredentialRefs/)
assert(!catalog.detailFor('lin', 'MCP', mcp))
assert(!ids(entries('lin', 'MCP')).includes(mcp))
platform.setCurrentUser('zhou')
for (const extension of [mcpDirectoryExtension.id, 'knowledge']) access.setExtensionEntryEnabled(extension, false)
for (const extension of ['ontology', 'workflow']) access.setExtensionEntryEnabled(extension, true)
const workbench = platform.workbenchDirectoryItems[0]!
const workbenchCount = platform.workbenchDirectoryItems.length
platform.setWorkbenchEntryEnabled(workbench.id, false)
const changedLabels = portalLabels()
assert.equal(platform.workbenchDirectoryItems.length, workbenchCount)
platform.setCurrentUser('lin')
assert.deepEqual(labels('lin'), defaults)
assert.deepEqual(labels('zhou'), ['助理', '模型', '技能', '本体', '工作流', '工具插件', '连接插件', '交互插件'])
assert(!catalog.detailFor('zhou', 'MCP', orgMcp))
assert(!catalog.detailFor('zhou', '知识', 'knowledge-design'))
assert.deepEqual(changedLabels, labels('zhou'))
assert.equal(entries('zhou', '交互插件').filter(item => item.categoryLabel === '工作台').length, workbenchCount)
assert.deepEqual(ids(entries('zhou', '本体')), ids(knowledgeDirectoryItems('ontology', '')))
assert.deepEqual(ids(entries('zhou', '工作流')), ids(knowledgeDirectoryItems('workflow', '')))
for (const label of ['本体', '工作流'] as const) {
  const category = directory('zhou', label)
  assert.equal(category.entries('__no_results__').length, 0)
  assert.equal(category.count, category.entries().length)
  assert(category.count > 0)
  for (const entry of category.entries()) {
    assert.deepEqual(catalog.detailFor('zhou', label, entry.id), entry)
    assert(!catalog.detailFor('lin', label, entry.id))
    assert(!catalog.detailFor('zhou', label === '本体' ? '工作流' : '本体', entry.id))
  }
}
assert(!catalog.detailFor('zhou', '本体', 'procurement-materials'))
assert(!catalog.detailFor('zhou', '工作流', 'delivery-archive'))
assert(ids(entries('zhou', '连接插件')).includes(orgMcp))
assert.equal(entries('zhou', '交互插件').find(item => item.id === mcpDirectoryExtension.id)?.metadata, '个人入口已关闭')
assert.equal(entries('zhou', '交互插件').find(item => item.id === workbench.id)?.metadata, '个人入口已关闭')
assert.equal(platform.currentUser.id, 'lin')
console.log('Member resource checks passed: portal parity, read-only originals, removal, unavailable resources and per-member directories.')
