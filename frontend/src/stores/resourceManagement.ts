import { computed } from 'vue'
import { defineStore } from 'pinia'
import { readResourcePackage } from '@/resourceGovernance'
import { modelCategoryOf, validModelCategory, type ModelCategory } from '@/modelConfiguration'
import { useAdminUsageStore } from './adminUsage'
import { useOrganizationAdminStore } from './organizationAdmin'
import type { AdminChange, AdminConnection } from './organizationAdminData'
import { makeId, nowIso, usePlatformStore, type Assistant, type Resource } from './platform'

export const useResourceManagementStore = defineStore('resource-management', () => {
  const platform = usePlatformStore()
  const admin = useOrganizationAdminStore()
  const usage = useAdminUsageStore()
  const allowed = () => platform.currentUser.role === 'admin'
  const connectors = computed(() => platform.organizationConnections.filter(item => item.type !== '模型'))
  const skills = computed(() => platform.resources.filter(item => item.type === '技能'))
  const models = computed(() => platform.resources.filter(item => item.type === '模型'))
  const tools = computed(() => platform.resources.filter(item => item.type === '工具'))

  function log(target: { id: string; name: string }, action: string, before: string, after: string, targetType: AdminChange['targetType'] = 'capability') {
    platform.organizationChanges.unshift({
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name,
      target: target.name, targetId: target.id, targetType, action, before, after,
    })
  }

  function pluginFor(id: string) {
    return platform.organizationPlugins.find(item => item.capabilityIds.includes(id))
  }

  function grantsForGroup(groupId: string) {
    const group = platform.organizationGroups.find(item => item.id === groupId)
    if (!group) return []
    return group.capabilityIds.flatMap(id => {
      const target = platform.sharingTarget(id)
      if (!target) return []
      return [{ id, kind: target.kind, name: target.item.name }]
    })
  }

  function previewPackage(contents: string, scope: 'personal' | 'organization' = 'personal') {
    return readResourcePackage(contents).map(entry => {
      const collection = entry.type === '助理' ? platform.assistants : skills.value
      const existing = collection.find(item => (item.scope === 'organization') === (scope === 'organization')
        && (item.packageKey === entry.key || item.id === entry.key))
      return { ...entry, existing }
    })
  }

  function importPackage(contents: string, overwrite: boolean, scope: 'personal' | 'organization' = 'personal', editorId?: string) {
    if (!allowed()) throw new Error('当前账号无权导入资源包。')
    const entries = previewPackage(contents, scope)
    if (scope === 'organization' && entries.some(entry => !entry.existing)
      && !platform.users.some(user => user.id === editorId && user.status !== 'disabled')) throw new Error('请选择启用的成员作为初始编辑者。')
    const targets = new Map(entries.map(entry => [entry.key, entry.existing?.id ?? makeId(entry.type === '助理' ? 'assistant' : 'skill')]))
    const known = new Set([...platform.resources.filter(item => scope !== 'organization' || item.scope === 'organization').map(item => item.id),
      ...connectors.value.map(item => item.id), ...entries.filter(entry => entry.type === '技能').map(entry => targets.get(entry.key))])
    const plans = entries.filter(entry => overwrite || !entry.existing).map(entry => {
      if (entry.existing && !platform.canEditResourceConfiguration(entry.existing.id)) {
        if (scope === 'organization') throw new Error(`请先取得「${entry.name}」的编辑权，再覆盖配置。`)
        throw new Error(`「${entry.name}」归属其他成员，请先移交给当前账号或使用新的资源标识。`)
      }
      const resourceIds = entry.resourceIds.map(key => targets.get(key) ?? key)
      if (resourceIds.some(id => !known.has(id))) throw new Error(`「${entry.name}」包含无法解析的资源标识。`)
      return { ...entry, id: targets.get(entry.key)!, resourceIds }
    })
    const owner = scope === 'organization' ? 'org' : platform.currentUser.id
    const editors = scope === 'organization' && editorId ? { editorIds: [editorId] } : {}
    const assistants: Assistant[] = []
    const importedSkills: Resource[] = []
    const changes: AdminChange[] = []
    for (const entry of plans) {
      const fields = { name: entry.name, description: entry.description, packageKey: entry.key }
      if (entry.type === '助理') {
        const configuration = { ...fields, instructions: entry.instructions, resourceIds: entry.resourceIds, disabledSkillIds: undefined, versionSnapshots: undefined }
        const existing = platform.assistants.find(item => item.id === entry.id)
        assistants.push(existing ? { ...existing, ...configuration }
          : { ...configuration, ...editors, id: entry.id, userId: owner, scope, allowedUserIds: [] })
      } else {
        const existing = skills.value.find(item => item.id === entry.id)
        const configuration = { ...fields, skillInstructions: entry.instructions, versionSnapshots: undefined,
          ...(entry.skillFiles !== undefined ? { skillFiles: entry.skillFiles } : {}),
          ...(entry.skillMetadata !== undefined ? { skillMetadata: { ...existing?.skillMetadata, ...entry.skillMetadata } } : {}),
          dependencyIds: entry.resourceIds }
        importedSkills.push(existing ? { ...existing, ...configuration }
          : { ...configuration, ...editors, id: entry.id, ownerId: owner, scope, type: '技能', status: '可用', allowedUserIds: [] })
      }
      changes.unshift({ id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name, target: entry.name,
        targetId: entry.id, targetType: 'capability', action: entry.existing ? '覆盖更新资源包配置' : '导入资源',
        before: entry.existing?.id ?? '无', after: entry.key })
    }
    if (plans.length && !platform.commitImportedResources(assistants, importedSkills, changes)) throw new Error('浏览器无法保存资源包，请检查存储空间后重试。')
    return plans.length
  }

  function transfer(ids: string[], memberId: string, retain: boolean) {
    const previous = ids.map(id => {
      const assistant = platform.assistants.find(item => item.id === id)
      const skill = skills.value.find(item => item.id === id)
      return { item: assistant ?? skill, ownerId: assistant ? platform.assistantOwner(assistant) : skill ? platform.skillOwner(skill) : undefined }
    })
    if (!allowed() || !platform.transferResourceOwnership(ids, memberId, retain)) return false
    for (const { item, ownerId } of previous) {
      if (item && ownerId !== memberId) log(item, '变更资源归属人', platform.users.find(user => user.id === ownerId)?.name ?? '组织', platform.users.find(user => user.id === memberId)!.name)
    }
    return true
  }

  function toggle(id: string, enabled: boolean) {
    const target = platform.sharingTarget(id)
    if (!allowed() || !target) return false
    if (target.kind === 'workbench') return admin.setCapabilityEnabled(id, enabled)
    if (target.kind === 'connector') return admin.setConnectionEnabled(id, enabled)
    if (target.kind === 'assistant' || target.kind === 'extension') return false
    if (target.kind === 'model' && target.item.scope !== 'organization') {
      if (enabled) {
        target.item.status = target.item.statusBeforeSuspension ?? '可用'
        delete target.item.statusBeforeSuspension
      } else {
        target.item.statusBeforeSuspension ??= target.item.status
        target.item.status = '停用'
      }
    } else target.item.status = enabled ? '可用' : '停用'
    log(target.item, enabled ? '启用资源' : '停用资源', enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
    return true
  }

  function remove(id: string) {
    if (!allowed()) return false
    const target = platform.sharingTarget(id)
    if (!target || target.kind === 'tool' || target.kind === 'workbench' || target.kind === 'extension') return false
    platform.assistants = platform.assistants.filter(item => item.id !== id)
    platform.resources = platform.resources.filter(item => item.id !== id)
    platform.organizationConnections = platform.organizationConnections.filter(item => item.id !== id)
    for (const group of platform.organizationGroups) group.capabilityIds = group.capabilityIds.filter(value => value !== id)
    for (const plugin of platform.organizationPlugins) plugin.capabilityIds = plugin.capabilityIds.filter(value => value !== id)
    for (const member of platform.users) platform.organizationDirectGrants[member.id] =
      (platform.organizationDirectGrants[member.id] ?? []).filter(value => value !== id)
    log(target.item, '删除资源', target.item.name, '已删除', target.kind === 'connector' ? 'connection' : 'capability')
    return true
  }

  function savePublicModel(fields: { name: string; description: string; connectionId: string; modelCategory?: ModelCategory }, id?: string) {
    const existing = models.value.find(model => model.id === id && model.scope === 'organization')
    const name = fields.name.trim()
    const category = modelCategoryOf(fields)
    if (!allowed() || !name || !validModelCategory(category)
      || (existing && fields.modelCategory && category !== modelCategoryOf(existing))
      || !platform.organizationConnections.some(item => item.id === fields.connectionId && item.type === '模型')
      || (id && !existing) || models.value.some(item => item.scope === 'organization' && item.id !== id && item.name === name)) return false
    const changes = { name, description: fields.description.trim(), connectionId: fields.connectionId, versionSnapshots: undefined }
    if (existing) {
      const previous = existing.name
      Object.assign(existing, changes)
      log(existing, '保存公共模型', previous, existing.name)
    } else {
      const model: Resource = { ...changes, id: makeId('model'), scope: 'organization', type: '模型', ownerId: 'org',
        modelCategory: category, status: '可用', allowedUserIds: [], grants: [] }
      platform.resources.push(model)
      log(model, '接入公共模型', '无', name)
    }
    return true
  }

  function modelCalls(id: string) {
    const records = usage.records.filter(record => record.modelId === id)
    const simulated = platform.conversations.flatMap(conversation => conversation.messages
      .filter(message => message.role === 'user' && message.model?.id === id && message.estimatedTokens !== undefined))
    return { count: records.filter(record => record.source !== '原型操作').length + simulated.length,
      tokens: records.reduce((sum, item) => sum + item.inputTokens + item.outputTokens, 0)
        + simulated.reduce((sum, message) => sum + (message.estimatedTokens ?? 0), 0) }
  }

  function installPlugin(fields: { kind: 'workbench' | 'connector'; name: string; version: string; file: string; targetId?: string }) {
    const name = fields.name.trim()
    if (!allowed() || !name || !/\.tgz$/i.test(fields.file) || !/^\d+\.\d+\.\d+$/.test(fields.version)) return false
    const id = fields.targetId
    const target = id ? platform.sharingTarget(id) : undefined
    if ((id && !target) || (target && target.kind !== fields.kind) || (!target && fields.kind === 'connector')) return false
    const existing = id ? pluginFor(id) : undefined
    if (existing) {
      if (!existing.versions.includes(fields.version)) existing.versions.push(fields.version)
      const previous = existing.version
      existing.version = fields.version
      existing.loadStatus = existing.enabled ? '已加载' : '未加载'
      existing.lastError = undefined
      log(existing, '升级插件（模拟）', previous, fields.version, 'plugin')
      return true
    }
    if (platform.organizationPlugins.some(item => item.name === name)) return false
    const resourceId = target?.item.id ?? makeId('workbench')
    if (!target) platform.workbenches.push({
      id: resourceId, name, description: '通过工作台插件登记。', status: 'disabled', grants: [], allowedUserIds: [], records: [],
      icon: 'package', color: '#4477ad',
    })
    const plugin = { id: makeId('plugin'), name, description: '安装包 ' + fields.file, version: fields.version,
      versions: [fields.version], dependencyIds: [], capabilityIds: [resourceId], enabled: true, loadStatus: '已加载' as const }
    platform.organizationPlugins.push(plugin)
    log(plugin, '安装插件（模拟）', '无', fields.version, 'plugin')
    return true
  }

  function saveConnector(fields: { name: string; type: AdminConnection['type']; endpoint: string;
    credentialMode: NonNullable<AdminConnection['credentialMode']>; credentialValue?: string; credentialMemberId?: string }, id?: string) {
    if (!admin.canManagePlatform || fields.type === '模型') return false
    const existing = connectors.value.find(item => item.id === id)
    if ((id && !existing) || !admin.saveConnection(fields, id)) return false
    const connector = existing ?? connectors.value.find(item => item.name === fields.name.trim())
    if (allowed() && connector) connector.grants ??= platform.resourceAssignments(connector.id).map(grant => ({ ...grant }))
    return true
  }

  function installConnectorPlugin(fields: Parameters<typeof saveConnector>[0] & { version: string; file: string; targetId?: string }) {
    const plugin = { ...fields, kind: 'connector' as const }
    if (fields.targetId) return installPlugin(plugin)
    const name = fields.name.trim()
    if (!allowed() || !name || !/\.tgz$/i.test(fields.file) || !/^\d+\.\d+\.\d+$/.test(fields.version)
      || platform.organizationPlugins.some(item => item.name === name) || !saveConnector(fields)) return false
    const connector = connectors.value.find(item => item.name === name)!
    return installPlugin({ ...plugin, targetId: connector.id })
  }

  return { connectors, skills, models, tools, pluginFor, grantsForGroup, previewPackage, importPackage, transfer, toggle,
    remove, savePublicModel, modelCalls, installPlugin, installConnectorPlugin, saveConnector }
})
