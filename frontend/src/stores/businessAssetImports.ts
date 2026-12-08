import { defineStore } from 'pinia'
import { demoBusinessApiEndpoint, supportsBusinessApiOperation, type BusinessAssetImport, type BusinessAssetPackage } from '@/businessAssetPackage'
import { pluginRequirementIssues } from '@/adminDependencies'
import { validResourceEndpoint } from '@/resourceGovernance'
import type { AdminChange, AdminConnection } from './organizationAdminData'
import { makeId, nowIso, usePlatformStore, type Assistant, type Resource } from './platform'

export type ConnectorSetup =
  | { mode: 'reuse'; id: string }
  | { mode: 'create'; name: string; endpoint: string; credentialMode: 'none' | 'environment' | 'organization'; credentialValue: string }

const sameName = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase()

export const useBusinessAssetImportsStore = defineStore('business-asset-imports', () => {
  const platform = usePlatformStore()

  function priorImport(pack: BusinessAssetPackage) {
    return platform.businessAssetImports.find(item => item.packageId === pack.id)
  }

  function packageIssue(pack: BusinessAssetPackage) {
    const prior = priorImport(pack)
    if (prior && prior.version !== pack.version) return '该资产包已导入其他版本。当前原型支持首次导入及重复查询。'
    if (prior && prior.manifest !== JSON.stringify(pack)) return '相同版本的资产包内容与导入记录不一致。'
    if (prior) return ''
    const dependencyIssues = pluginRequirementIssues(pack.dependencies ?? [], platform.organizationPlugins)
    if (dependencyIssues.length) return dependencyIssues.join('；')
    const names = new Set<string>()
    for (const tool of pack.tools) {
      const name = tool.name.toLowerCase()
      if (names.has(name) || platform.resources.some(item => item.type === '工具' && sameName(item.name, name))) {
        return `工具「${tool.name}」名称冲突，请核对资产包。`
      }
      names.add(name)
    }
    return ''
  }

  function operationsFor(pack: BusinessAssetPackage, key: string) {
    return pack.tools.filter(tool => tool.connector === key).map(tool => tool.operation)
  }

  function connectorIssue(pack: BusinessAssetPackage, key: string, setup?: ConnectorSetup): string {
    const operations = operationsFor(pack, key)
    if (!setup || (setup.mode === 'reuse' && !setup.id)) return '请选择复用的业务 API 连接器。'
    if (setup.mode === 'reuse') {
      const connection = platform.organizationConnections.find(item => item.id === setup.id && item.type === '业务 API')
      if (!connection) return '找不到该业务 API 连接器。'
      if (connection.status !== '正常') return `「${connection.name}」${connection.status}，请完成检测或选择其他连接器。`
      if (!validResourceEndpoint(connection.endpoint)) return '该业务 API 的基础地址无效。'
      if (connection.credentialMode === 'organization' && !connection.credentialRef) return '该连接器尚未配置组织凭据。'
      const dependencies = platform.organizationResourceIssues(connection.id)
      if (dependencies.length) return dependencies.join('；')
      const missing = operations.find(item => !supportsBusinessApiOperation(connection, item))
      return missing ? `该连接器缺少兼容操作「${missing.id}」。` : ''
    }
    if (!setup.name.trim() || setup.name.trim().length > 100) return '请填写连接器名称，最多 100 字。'
    if (!validResourceEndpoint(setup.endpoint.trim())) return '请填写有效的 API 基础地址。'
    if (setup.credentialMode === 'organization' && !setup.credentialValue.trim()) return '请输入演示用组织凭据。'
    if (platform.organizationConnections.some(item => sameName(item.name, setup.name))) return '连接器名称已存在，请更名或复用已有连接器。'
    if (setup.endpoint.trim() === demoBusinessApiEndpoint
      && operations.some(item => !supportsBusinessApiOperation({ endpoint: demoBusinessApiEndpoint }, item))) {
      return '演示业务 API 缺少资产包要求的兼容操作。'
    }
    return ''
  }

  function importPackage(pack: BusinessAssetPackage, choices: Record<string, ConnectorSetup>, editorId: string) {
    const actor = platform.currentUser
    if (actor.role !== 'admin') throw new Error('当前账号无权导入资产包。')
    const conflict = packageIssue(pack)
    if (conflict) throw new Error(conflict)
    const prior = priorImport(pack)
    if (prior) return prior
    if (!platform.users.some(member => member.id === editorId && member.status !== 'disabled')) throw new Error('请选择启用的初始编辑者。')

    const at = nowIso()
    const deployment = { kind: 'asset' as const, packageId: pack.id, plugins: pack.dependencies }
    const connections: AdminConnection[] = []
    const connectorIds = new Map<string, string>()
    const receipt: BusinessAssetImport = {
      id: makeId('asset-import'), packageId: pack.id, name: pack.name, version: pack.version, manifest: JSON.stringify(pack),
      at, actor: actor.name, connectors: [], tools: [], agents: [],
    }
    const changes: AdminChange[] = []
    const log = (object: { id: string; name: string }, action: string, targetType: 'capability' | 'connection', relatedIds?: string[]) => {
      changes.unshift({ id: makeId('admin-change'), at, actor: actor.name, target: object.name, targetId: object.id, targetType,
        action, before: '无', after: `${pack.name} · v${pack.version}`, relatedIds })
    }

    for (const template of pack.connectors) {
      const setup = choices[template.id]
      const issue = connectorIssue(pack, template.id, setup)
      if (!setup || issue) throw new Error(`「${template.name}」${issue}`)
      let connection: AdminConnection
      if (setup.mode === 'reuse') {
        connection = platform.organizationConnections.find(item => item.id === setup.id)!
      } else {
        const name = setup.name.trim()
        if (connections.some(item => sameName(item.name, name))) throw new Error(`连接器「${name}」在本次导入中重复。`)
        connection = {
          id: makeId('connection'), name, type: '业务 API', endpoint: setup.endpoint.trim(),
          credentialMode: setup.credentialMode, credentialRef: setup.credentialMode === 'organization' ? makeId('demo-credential') : undefined,
          businessApiOperations: operationsFor(pack, template.id), status: '已停用',
          checks: [{ at, status: '正常', message: '资产包导入预检通过，组织启用后需重新检测。' }],
          deployment, grants: [], discoverable: false,
        }
        connections.push(connection)
        log(connection, '从资产包新建连接器', 'connection')
      }
      connectorIds.set(template.id, connection.id)
      receipt.connectors.push({ id: connection.id, name: connection.name, key: template.id, reused: setup.mode === 'reuse' })
    }

    const toolIds = new Map<string, string>()
    const tools = pack.tools.map((item): Resource => {
      const id = makeId('tool')
      const connectionId = connectorIds.get(item.connector)!
      toolIds.set(item.id, id)
      const tool: Resource = {
        id, name: item.name, description: item.description, type: '工具', ownerId: 'org', scope: 'organization',
        toolIdentifier: `${pack.id}:${item.id}`, businessApiOperation: item.operation, connectionId,
        status: '停用', risk: item.operation.method === 'GET' ? '常规' : '高敏', allowedUserIds: [], grants: [],
        deployment,
      }
      receipt.tools.push({ id, name: item.name, key: item.id, connectionId })
      log(tool, '从资产包导入业务工具', 'capability', [connectionId])
      return tool
    })
    const assistants = pack.agents.map((item): Assistant => {
      const id = makeId('assistant')
      const resourceIds = item.tools.map(key => toolIds.get(key)!)
      const assistant: Assistant = {
        id, name: item.name, description: item.description, instructions: item.instructions, resourceIds,
        scope: 'organization', userId: 'org', editorIds: [editorId], allowedUserIds: [], grants: [],
        enabled: false, deployment,
      }
      receipt.agents.push({ id, name: item.name, key: item.id, resourceIds })
      log(assistant, '从资产包导入并绑定助理', 'capability', resourceIds)
      return assistant
    })
    if (!platform.commitImportedResources(assistants, tools, changes, { connections, receipt })) {
      throw new Error('浏览器无法保存整包导入结果。原数据已保留，请检查存储后重试。')
    }
    return receipt
  }

  return { priorImport, packageIssue, connectorIssue, importPackage }
})
