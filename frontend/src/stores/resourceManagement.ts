import { computed } from 'vue'
import { defineStore } from 'pinia'
import { readResourcePackage, validResourceEndpoint } from '@/resourceGovernance'
import {
  defaultModelCapabilities, modelCapabilitiesRequiredMessage, modelCategoryOf, modelConnectionIssue, modelIdentifierIssue, validModelCapabilities, validModelCategory,
  validModelProtocol, validModelProvider, type ModelCapability, type ModelCategory, type ModelProtocol, type ModelProviderSelection,
} from '@/modelConfiguration'
import { useAdminUsageStore } from './adminUsage'
import { useOrganizationAdminStore } from './organizationAdmin'
import { capabilityConnectionId, type AdminChange, type AdminConnection, type AdminPlugin } from './organizationAdminData'
import { makeId, nowIso, usePlatformStore, type Assistant, type Resource } from './platform'

type PublicModelFields = { name: string; description: string; connectionId: string; modelCategory?: ModelCategory
  modelIdentifier?: string; modelCapabilities?: ModelCapability[]; tested?: boolean }

export type PublicModelAccessFields = PublicModelFields & {
  modelIdentifier: string; modelProvider: ModelProviderSelection; modelProtocol: ModelProtocol; endpoint: string; credentialValue: string
}

export const useResourceManagementStore = defineStore('resource-management', () => {
  const platform = usePlatformStore()
  const admin = useOrganizationAdminStore()
  const usage = useAdminUsageStore()
  const allowed = () => platform.currentUser.role === 'admin'
  const connectors = computed(() => platform.organizationConnections.filter(item => item.type !== '模型'))
  const skills = computed(() => platform.resources.filter(item => item.type === '技能'))
  const models = computed(() => platform.resources.filter(item => item.type === '模型'))
  const tools = computed(() => platform.resources.filter(item => item.type === '工具' && item.scope === 'organization'))

  function log(target: { id: string; name: string }, action: string, before: string, after: string, targetType: AdminChange['targetType'] = 'capability') {
    platform.organizationChanges.unshift({
      id: makeId('admin-change'), at: nowIso(), actor: platform.currentUser.name,
      target: target.name, targetId: target.id, targetType, action, before, after,
    })
  }

  function pluginFor(id: string) {
    return platform.organizationPlugins.find(item => item.capabilityIds.includes(id))
  }

  function sourcePluginsFor(id: string) {
    const target = platform.sharingTarget(id)?.item
    if (!target) return []
    const deployment = 'deployment' in target ? target.deployment : undefined
    const sourceId = deployment?.kind === 'plugin' ? deployment.packageId : undefined
    return platform.organizationPlugins.filter(plugin =>
      !plugin.pendingInstallation && plugin.capabilityIds.includes(id) && (!sourceId || plugin.id === sourceId))
  }

  function sourceBundleFor(id: string) {
    const bundles = sourcePluginsFor(id)
    return bundles.length === 1 ? bundles[0] : undefined
  }

  function bundleAuthorization(id: string, bundle: AdminPlugin) {
    const memberIds = platform.bundleAuthorizedMemberIds(id)
    const authorizedVersion = memberIds.length ? bundle.authorizedVersion ?? bundle.version : undefined
    return {
      authorizedVersion,
      pendingMemberIds: authorizedVersion && authorizedVersion !== bundle.version ? memberIds : [],
    }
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
    if (enabled && target.kind !== 'connector' && platform.organizationResourceIssues(id, 'enable').length) return false
    if (target.kind === 'workbench') return admin.setCapabilityEnabled(id, enabled)
    if (target.kind === 'connector') return admin.setConnectionEnabled(id, enabled)
    if (target.kind === 'assistant' || target.kind === 'extension') return platform.setImportedResourceEnabled(id, enabled)
    if (target.kind === 'model' && target.item.scope !== 'organization') {
      if (enabled) {
        target.item.status = target.item.statusBeforeSuspension ?? '可用'
        delete target.item.statusBeforeSuspension
      } else {
        target.item.statusBeforeSuspension ??= target.item.status
        target.item.status = '停用'
      }
    } else target.item.status = enabled ? target.kind === 'model' && target.item.modelChecked === false ? '未连接' : '可用' : '停用'
    log(target.item, enabled ? '启用资源' : '停用资源', enabled ? '已停用' : '已启用', enabled ? '已启用' : '已停用')
    return true
  }

  function remove(id: string) {
    if (!allowed()) return false
    const target = platform.sharingTarget(id)
    if (!target || target.kind === 'tool' || target.kind === 'workbench' || target.kind === 'extension') return false
    if (target.kind === 'assistant') return platform.removeAssistant(id, 'admin')
    if (target.kind === 'skill') return platform.deleteSkill(id, 'admin')
    platform.resources = platform.resources.filter(item => item.id !== id)
    platform.organizationConnections = platform.organizationConnections.filter(item => item.id !== id)
    for (const group of platform.organizationGroups) group.capabilityIds = group.capabilityIds.filter(value => value !== id)
    for (const plugin of platform.organizationPlugins) plugin.capabilityIds = plugin.capabilityIds.filter(value => value !== id)
    for (const member of platform.users) platform.organizationDirectGrants[member.id] =
      (platform.organizationDirectGrants[member.id] ?? []).filter(value => value !== id)
    log(target.item, '删除资源', target.item.name, '已删除', target.kind === 'connector' ? 'connection' : 'capability')
    return true
  }

  function createTool(fields: Pick<Resource, 'name' | 'description' | 'risk'>, id?: string) {
    if (!allowed()) return false
    const imported = id ? tools.value.find(item => item.id === id && item.deployment) : undefined
    const name = fields.name.trim()
    const description = fields.description.trim()
    const risk = fields.risk ?? '常规'
    if (!name || name.length > 60 || description.length > 400 || (risk !== '常规' && risk !== '高敏')
      || (id && !imported) || tools.value.some(item => item.id !== id && item.name.trim().toLowerCase() === name.toLowerCase())) return false

    if (imported) {
      const previous = imported.name
      Object.assign(imported, { name, description, risk })
      log(imported, '保存导入工具配置', previous, name)
      return true
    }

    const tool: Resource = {
      id: makeId('tool'), name, description, risk, type: '工具', scope: 'organization', ownerId: 'org',
      status: '停用', allowedUserIds: [], grants: [],
    }
    platform.resources.push(tool)
    log(tool, '添加工具', '无', '停用')
    return true
  }

  function modelConnection(id: string) {
    return platform.organizationConnections.find(item => item.id === id && item.type === '模型')
  }

  function hasConnectionCredential(connection: AdminConnection) {
    return connection.credentialMode === 'organization' ? !!connection.credentialRef
      : connection.credentialMode !== 'member' || !!connection.memberCredentialRefs?.[platform.currentUser.id]
  }

  function publicModelTestIssue(fields: { modelIdentifier: string; connectionId: string; modelCapabilities: readonly ModelCapability[] }) {
    if (!allowed()) return '当前账号无权测试公共模型。'
    const identifierIssue = modelIdentifierIssue(fields.modelIdentifier)
    if (identifierIssue) return identifierIssue
    if (!validModelCapabilities(fields.modelCapabilities)) return modelCapabilitiesRequiredMessage
    const connection = modelConnection(fields.connectionId)
    if (!connection) return '请选择模型连接。'
    if (connection.status !== '正常') return '请先在模型连接中测试并保存可用的连接。'
    return modelConnectionIssue(connection.endpoint, connection.modelProtocol ?? 'openai-chat', hasConnectionCredential(connection))
  }

  function unchangedModelConnection(fields: PublicModelAccessFields, connection: AdminConnection) {
    return !fields.credentialValue.trim() && fields.endpoint.trim() === connection.endpoint
      && fields.modelProvider === (connection.modelProvider ?? 'openai-compatible')
      && fields.modelProtocol === (connection.modelProtocol ?? 'openai-chat')
  }

  function canUpdateModelConnection(connection: AdminConnection, id?: string) {
    return !!id && !models.value.some(item => item.id !== id && capabilityConnectionId(item) === connection.id)
  }

  function publicModelAccessIssue(fields: PublicModelAccessFields, id?: string, testing = false) {
    if (!allowed() || !admin.canManagePlatform) return '当前账号无权接入公共模型。'
    if (!validModelProvider(fields.modelProvider)) return '请选择提供商。'
    const identifierIssue = modelIdentifierIssue(fields.modelIdentifier)
    if (identifierIssue) return identifierIssue
    if (!validModelCapabilities(fields.modelCapabilities ?? [])) return modelCapabilitiesRequiredMessage
    if (!validResourceEndpoint(fields.endpoint.trim())) return '请输入完整的 HTTP 或 HTTPS API 地址。'
    if (!validModelProtocol(fields.modelProtocol)) return '请选择 API 协议。'
    if (!testing) return ''
    const connection = modelConnection(fields.connectionId)
    const retaining = connection && (unchangedModelConnection(fields, connection) || canUpdateModelConnection(connection, id))
    if (retaining && connection.status === '已停用') return '该模型的接入配置已停用。'
    return modelConnectionIssue(fields.endpoint, fields.modelProtocol,
      !!(fields.credentialValue.trim() || (retaining && hasConnectionCredential(connection))))
  }

  function saveModelConnection(fields: PublicModelAccessFields, connection?: AdminConnection, id?: string) {
    if (!validModelProvider(fields.modelProvider)) return
    if (connection && unchangedModelConnection(fields, connection)) {
      if (fields.tested && connection.status !== '正常') admin.testConnection(connection.id)
      return connection.id
    }
    const current = connection && canUpdateModelConnection(connection, id) ? connection : undefined
    const baseName = `${fields.name.trim()} API`
    const existingNames = new Set(platform.organizationConnections.map(item => item.name.toLocaleLowerCase()))
    let name = baseName
    for (let suffix = 2; !current && existingNames.has(name.toLocaleLowerCase()); suffix++) name = `${baseName} ${suffix}`
    const saved = admin.saveConnectionRecord({ name: current?.name ?? name, type: '模型', endpoint: fields.endpoint,
      modelProvider: fields.modelProvider, modelProtocol: fields.modelProtocol,
      credentialMode: fields.credentialValue.trim() ? 'organization' : current?.credentialMode ?? 'organization',
      credentialValue: fields.credentialValue }, current?.id)
    if (!saved) return
    if (fields.tested) admin.testConnection(saved.id)
    return saved.id
  }

  function savePublicModel(fields: PublicModelFields, id?: string) {
    return !!persistPublicModel(fields, id)
  }

  function savePublicModelAccess(fields: PublicModelAccessFields, id?: string) {
    if (publicModelAccessIssue(fields, id, fields.tested)) return
    return persistPublicModel(fields, id, fields)
  }

  function persistPublicModel(fields: PublicModelFields, id?: string, access?: PublicModelAccessFields): Resource | undefined {
    const existing = models.value.find(model => model.id === id && model.scope === 'organization')
    const name = fields.name.trim()
    const category = fields.modelCategory ?? modelCategoryOf(existing ?? fields)
    const modelIdentifier = fields.modelIdentifier?.trim() ?? existing?.modelIdentifier
    const modelCapabilities = fields.modelCapabilities ?? existing?.modelCapabilities ?? (existing ? defaultModelCapabilities(category) : [])
    const connection = modelConnection(fields.connectionId)
    if (!allowed() || !name || !validModelCategory(category)
      || (existing && fields.modelCategory && category !== modelCategoryOf(existing))
      || (fields.modelIdentifier !== undefined && modelIdentifierIssue(fields.modelIdentifier))
      || !validModelCapabilities(modelCapabilities)
      || (access && existing && fields.connectionId !== (capabilityConnectionId(existing) ?? ''))
      || (!access && (!connection || (fields.tested && publicModelTestIssue({ modelIdentifier: modelIdentifier ?? '', connectionId: fields.connectionId, modelCapabilities }))))
      || (id && !existing) || models.value.some(item => item.scope === 'organization' && item.id !== id && item.name === name)) return
    const connectionChanged = access && (!connection || !unchangedModelConnection(access, connection))
    const connectionId = access ? saveModelConnection(access, connection, id) : fields.connectionId
    if (!connectionId) return
    const equalCapabilities = JSON.stringify([...modelCapabilities].sort())
      === JSON.stringify([...(existing?.modelCapabilities ?? defaultModelCapabilities(category))].sort())
    const modelChanged = !existing || connectionChanged || connectionId !== capabilityConnectionId(existing)
      || modelIdentifier !== existing.modelIdentifier || !equalCapabilities
    const modelChecked = fields.tested ? true : modelIdentifier && modelChanged ? false : existing?.modelChecked
    const status = existing?.status === '停用' ? '停用' as const
      : modelChecked === undefined ? existing?.status ?? '可用' : modelChecked ? '可用' : '未连接'
    const changes = { name, description: fields.description.trim(), connectionId, versionSnapshots: undefined,
      modelIdentifier, modelCapabilities: [...modelCapabilities], modelChecked, status }
    if (existing) {
      const previous = existing.name
      Object.assign(existing, changes)
      log(existing, '保存公共模型', previous, existing.name)
      return existing
    }
    const model: Resource = { ...changes, id: makeId('model'), scope: 'organization', type: '模型', ownerId: 'org',
      modelCategory: category, allowedUserIds: [], grants: [] }
    platform.resources.push(model)
    log(model, '接入模型', '无', name)
    return model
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
      if (existing.packageManifests) return false
      if (existing.versionManifests?.[fields.version]) return admin.setPluginVersion(existing.id, fields.version, { simulate: true })
      if (!existing.versions.includes(fields.version)) existing.versions.push(fields.version)
      const previous = existing.version
      if (previous !== fields.version) existing.previousVersions = [...new Set([...(existing.previousVersions ?? []), previous])]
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
    credentialMode: NonNullable<AdminConnection['credentialMode']>; credentialValue?: string; credentialMemberId?: string;
    mcpConfig?: AdminConnection['mcpConfig'] }, id?: string) {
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

  return { connectors, skills, models, tools, pluginFor, sourcePluginsFor, sourceBundleFor, bundleAuthorization, grantsForGroup, previewPackage, importPackage, transfer, toggle,
    remove, createTool, savePublicModel, publicModelTestIssue, savePublicModelAccess, publicModelAccessIssue,
    modelCalls, installPlugin, installConnectorPlugin, saveConnector }
})
