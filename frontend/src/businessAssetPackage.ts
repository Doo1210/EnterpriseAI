import { dependencyDeclarations, type PackagePluginDependency } from '@/pluginPackage'

export interface BusinessApiOperation {
  id: string
  method: 'GET' | 'POST'
  path: string
  input: string
  output: string
}

interface PackageItem {
  id: string
  name: string
}

interface ApiConnectorTemplate extends PackageItem {
  type: '业务 API'
}

interface ApiToolDefinition extends PackageItem {
  description: string
  connector: string
  operation: BusinessApiOperation
}

interface PackageAgent extends PackageItem {
  description: string
  instructions: string
  tools: string[]
}

export interface BusinessAssetPackage extends PackageItem {
  format: 'ai-worker-package/v1'
  version: string
  dependencies?: PackagePluginDependency[]
  connectors: ApiConnectorTemplate[]
  tools: ApiToolDefinition[]
  agents: PackageAgent[]
}

interface ImportedObject {
  id: string
  name: string
  key: string
}

export interface BusinessAssetImport {
  id: string
  packageId: string
  name: string
  version: string
  manifest: string
  at: string
  actor: string
  connectors: (ImportedObject & { reused: boolean })[]
  tools: (ImportedObject & { connectionId: string })[]
  agents: (ImportedObject & { resourceIds: string[] })[]
}

export const businessAssetPackageSizeLimit = 256 * 1024
export const demoBusinessApiEndpoint = 'https://engineering-services.example.com/api'
const demoOperation: BusinessApiOperation = {
  id: 'lookup-material',
  method: 'GET',
  path: '/materials',
  input: 'materialCode（物料编码）',
  output: '编码、名称、规格、计量单位',
}

const demoBusinessApiOperations = [demoOperation]

export function supportsBusinessApiOperation(connection: { endpoint: string; businessApiOperations?: BusinessApiOperation[] }, expected: BusinessApiOperation) {
  const operations = connection.businessApiOperations ?? (connection.endpoint === demoBusinessApiEndpoint ? demoBusinessApiOperations : [])
  return operations.some(item => item.id === expected.id && item.method === expected.method && item.path === expected.path
    && item.input === expected.input && item.output === expected.output)
}

export const businessAssetExamples = ['reuse', 'create'].map(mode => {
  const branch = mode === 'reuse'
  const scenario = branch ? '物料核对' : '备件核对'
  const result: BusinessAssetPackage = {
    id: branch ? 'material-review' : 'spare-parts-review',
    format: 'ai-worker-package/v1',
    name: scenario + '资产包',
    version: '1.0.0',
    connectors: [{ id: 'materials-api', name: scenario + '业务 API', type: '业务 API' }],
    tools: [{ id: 'material-lookup', name: scenario + '查询工具', description: '按编码查询物料主数据。',
      connector: 'materials-api', operation: demoOperation }],
    agents: [{ id: 'material-reviewer', name: scenario + '助理', description: '查询并核对物料名称、规格和计量单位。',
      instructions: '先核对物料编码，再查询物料记录。查不到时请说明缺失信息。', tools: ['material-lookup'] }],
  }
  return {
    mode,
    name: result.name,
    label: branch ? '复用连接示例' : '模板新建示例',
    description: branch ? '复用工程服务网关，导入物料核对工具和助理。' : '按模板新建业务 API 连接器，导入备件核对工具和助理。',
    manifest: JSON.stringify(result, null, 2),
  }
})

function record(value: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}格式无效。`)
  const fields = value as Record<string, unknown>
  if (Object.keys(fields).some(key => !keys.includes(key))) {
    throw new Error(`${label}包含不支持的字段。连接地址、凭据和授权请在目标环境配置。`)
  }
  return fields
}

function field(value: unknown, label: string, max = 100): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${label}缺失或长度不符合要求。`)
  return value.trim()
}

function identifier(value: unknown, label: string): string {
  const id = field(value, label, 64)
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) throw new Error(`${label}只能使用小写字母、数字、点、下划线或连字符。`)
  return id
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > 24) throw new Error(`${label}须包含 1 至 24 项。`)
  return value
}

function byId<T extends PackageItem>(items: T[], label: string): Map<string, T> {
  const map = new Map(items.map(item => [item.id, item]))
  if (map.size !== items.length) throw new Error(`${label}存在重复标识。`)
  return map
}

export function readBusinessAssetPackage(json: string): BusinessAssetPackage {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('无法读取资产包。请选择有效的 JSON 文件。')
  }
  const pack = record(value, ['format', 'id', 'name', 'version', 'dependencies', 'connectors', 'tools', 'agents'], '资产包')
  if (pack.format !== 'ai-worker-package/v1') throw new Error('资产包格式版本不受支持。')
  const version = field(pack.version, '版本', 32)
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('版本须采用 1.0.0 形式。')
  const connectors = list(pack.connectors, '连接器模板').map((value): ApiConnectorTemplate => {
    const item = record(value, ['id', 'name', 'type'], '连接器模板')
    if (item.type !== '业务 API') throw new Error('当前资产包仅支持业务 API 连接器。')
    return { id: identifier(item.id, '连接器标识'), name: field(item.name, '连接器名称'), type: '业务 API' }
  })
  const connectorsById = byId(connectors, '连接器模板')
  const tools = list(pack.tools, '工具').map((value): ApiToolDefinition => {
    const item = record(value, ['id', 'name', 'description', 'connector', 'operation'], '业务工具')
    const name = field(item.name, '工具名称')
    const connector = identifier(item.connector, '连接器引用')
    if (!connectorsById.has(connector)) throw new Error(`工具「${name}」引用的连接器不存在。`)
    const operation = record(item.operation, ['id', 'method', 'path', 'input', 'output'], 'API 操作')
    const { method } = operation
    const path = field(operation.path, '操作路径', 200)
    if ((method !== 'GET' && method !== 'POST') || !/^\/[a-zA-Z0-9_/-]+$/.test(path) || path.includes('//')) {
      throw new Error(`工具「${name}」须声明 GET 或 POST 及相对接口路径。`)
    }
    return { id: identifier(item.id, '工具标识'), name, description: field(item.description, '工具说明', 500), connector,
      operation: { id: identifier(operation.id, '操作标识'), method, path,
        input: field(operation.input, '输入约定', 500), output: field(operation.output, '输出约定', 500) } }
  })
  const toolsById = byId(tools, '工具')
  const agents = list(pack.agents, 'Agent').map((value): PackageAgent => {
    const item = record(value, ['id', 'name', 'description', 'instructions', 'tools'], 'Agent')
    const name = field(item.name, 'Agent 名称')
    const references = list(item.tools, '工具引用').map(id => identifier(id, '工具引用'))
    if (references.some(id => !toolsById.has(id)) || new Set(references).size !== references.length) {
      throw new Error(`Agent「${name}」引用了不存在或重复的工具。`)
    }
    return { id: identifier(item.id, 'Agent 标识'), name, description: field(item.description, 'Agent 说明', 500),
      instructions: field(item.instructions, 'Agent 指令', 8000), tools: references }
  })
  byId(agents, 'Agent')
  const dependencies = dependencyDeclarations(pack.dependencies)
  return { format: pack.format, id: identifier(pack.id, '资产包标识'), name: field(pack.name, '资产包名称'), version,
    ...(dependencies.length ? { dependencies } : {}), connectors, tools, agents }
}
