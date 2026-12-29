import { pluginTypeKey } from '@/extensionCatalog'
import purchase from '../examples/purchase-review.json'
import { modelIdentifierIssue, validModelCapabilities, type ModelCapability } from '@/modelConfiguration'
import type { SkillFile } from '@/skillPackage'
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

export const slotTypes = ['技能', '知识库', 'MCP', '工具', '连接器', '工作流', '本体', '能力扩展', '工作台', '现场参数'] as const
export interface AssetSlot extends PackageItem {
  type: typeof slotTypes[number]
}

export type AssetBinding = AssetSlot & { value?: string }
export type SlotValues = Record<string, string>

export function isReference(type: string) {
  return !['现场参数', '能力扩展', '工作台'].includes(type)
}

export function boundSlotValue(slot: AssetBinding, agent: { resourceIds: string[] }) {
  if (!isReference(slot.type)) return slot.value
  return slot.value && agent.resourceIds.includes(slot.value) ? slot.value : undefined
}

interface PackageSkill extends PackageItem {
  description: string
  instructions: string
  tools: string[]
  files: SkillFile[]
  slots: AssetSlot[]
}

interface PackageAgent extends PackageItem {
  skills: string[]
  knowledge: string[]
  mcps: string[]
  slots: AssetSlot[]
  description: string
  instructions: string
  tools: string[]
}

export interface BusinessAssetPackage extends PackageItem {
  format: 'ai-worker-package/v1'
  version: string
  description?: string
  skills: PackageSkill[]
  knowledge: (PackageItem & { description: string; documents: { title: string; text: string }[] })[]
  mcps: (PackageItem & { transport: 'http' | 'sse' | 'stdio' })[]
  models: (PackageItem & { description: string; modelIdentifier: string; capabilities: ModelCapability[] })[]
  dependencies?: PackagePluginDependency[]
  // Read v1 API definitions as external references only.
  connectors: ApiConnectorTemplate[]
  tools: ApiToolDefinition[]
  agents: PackageAgent[]
}

export const resourceTypes = { agents: '助理', skills: '技能', knowledge: '知识库', mcps: 'MCP', models: '模型' } as const
export type AssetGroup = keyof typeof resourceTypes
export const groups = Object.keys(resourceTypes) as AssetGroup[]
export const resourceKey = (group: AssetGroup, id: string) => group + ':' + id

export function packageItems(pack: BusinessAssetPackage) {
  return groups.flatMap(group => pack[group].map(item => ({
    group, key: resourceKey(group, item.id), name: item.name, type: resourceTypes[group], id: item.id,
  })))
}

export function packageSlots(pack: BusinessAssetPackage, item: PackageSkill | PackageAgent) {
  const slots = new Map(item.slots.map(slot => [slot.id, slot]))
  for (const key of item.tools) {
    const tool = pack.tools.find(entry => entry.id === key)!
    const connector = pack.connectors.find(entry => entry.id === tool.connector)!
    slots.set('tool:' + key, { id: 'tool:' + key, name: tool.name, type: '工具' })
    slots.set('api:' + connector.id, { id: 'api:' + connector.id, name: connector.name, type: '连接器' })
  }
  return [...slots.values()]
}

export interface ImportedObject {
  id: string
  name: string
  key: string
  reused?: boolean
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
  source?: string
  editor?: string
  skills?: (ImportedObject & { dependencyIds: string[] })[]
  tools: (ImportedObject & { connectionId?: string })[]
  agents: (ImportedObject & { resourceIds: string[] })[]
  models?: ImportedObject[]
  knowledge?: ImportedObject[]
  mcps?: ImportedObject[]
  bindings?: (AssetSlot & { target?: string; targetId?: string; owners: string[] })[]
  events?: { at: string; label: string }[]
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

const writingSkill = { id: 'proofread', name: '公文校对', description: '检查公文中的错别字、格式和用语。',
  instructions: '逐段核对称谓、日期和用语，按原文顺序列出修改建议，并标出待确认的事实。' }

export const assetScenarios = [
  { name: purchase.name, description: '2 个助理共用技能和知识库，另含 MCP 服务与 3 项外部依赖。', manifest: JSON.stringify(purchase) },
  { name: '模型与服务资产包', description: '登记组织模型和 MCP 服务，地址及凭据在对应目录配置。', manifest: JSON.stringify({
    format: 'ai-worker-package/v1', id: 'model-service', name: '模型与服务资产包', version: '1.0.0',
    models: [{ id: 'review', name: '企业审阅模型', description: '组织文档审阅。', modelIdentifier: 'document-review', capabilities: ['chat', 'vision'] }],
    mcps: [{ id: 'archives', name: '档案查询服务', transport: 'sse' }],
  }) },
  { label: '助理与技能', name: '公文写作资产包', description: '自动关联校对技能，可填写发文单位。', manifest: JSON.stringify({
    format: 'ai-worker-package/v1', id: 'office-writing', name: '公文写作资产包', version: '1.0.0',
    description: '起草公文并检查文字、格式和机构称谓。', skills: [writingSkill],
    agents: [{ id: 'writer', name: '公文写作助理', description: '按机构规范起草、校对公文。', instructions: '确认公文类型和接收对象后起草，再依据校对技能复查。',
      skills: ['proofread'], slots: [{ id: 'org', type: '现场参数', name: '发文单位' }] }],
  }) },
  { label: '独立技能', name: '会议整理资产包', description: '只导入技能，无需配置连接插件。', manifest: JSON.stringify({
    format: 'ai-worker-package/v1', id: 'meeting-notes', name: '会议整理资产包', version: '1.0.0',
    skills: [{ id: 'minutes', name: '会议决议整理', description: '从会议纪要中提取决议、责任人与截止时间。',
      instructions: '按议题汇总决议与待办，标明责任人、截止日期和原文依据。' }],
  }) },
  { label: '场景配置', name: '交付检查资产包', description: '检查工作台版本，绑定企业知识库与工作流。', manifest: JSON.stringify({
    format: 'ai-worker-package/v1', id: 'project-review', name: '交付检查资产包', version: '1.0.0',
    dependencies: [{ id: 'project-delivery-demo', versions: ['1.0.0'] }],
    agents: [{ id: 'review', name: '交付检查助理', description: '依据企业规范检查交付清单。', instructions: '核对文档及审批记录，按严重程度汇总缺项。',
      slots: [{ id: 'rules', type: '知识库', name: '交付规范库' }, { id: 'flow', type: '工作流', name: '交付审核流程' }] }],
  }) },
]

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
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 24) throw new Error(`${label}须为数组且最多包含 24 项。`)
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
  const pack = record(value, ['format', 'id', 'name', 'version', 'description', 'dependencies', 'connectors', 'tools', 'skills', 'agents', 'mcps', 'knowledge', 'models'], '资产包')
  if (pack.format !== 'ai-worker-package/v1') throw new Error('资产包格式版本不受支持。')
  const version = field(pack.version, '版本', 32)
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('版本须采用 1.0.0 形式。')
  const connectors = list(pack.connectors, '连接插件模板').map((value): ApiConnectorTemplate => {
    const item = record(value, ['id', 'name', 'type'], '连接插件模板')
    if (item.type !== '业务 API') throw new Error('当前资产包仅支持业务 API 连接插件。')
    return { id: identifier(item.id, '连接插件标识'), name: field(item.name, '连接插件名称'), type: '业务 API' }
  })
  const connectorsById = byId(connectors, '连接插件模板')
  const tools = list(pack.tools, '工具').map((value): ApiToolDefinition => {
    const item = record(value, ['id', 'name', 'description', 'connector', 'operation'], '业务工具')
    const name = field(item.name, '工具名称')
    const connector = identifier(item.connector, '连接插件引用')
    if (!connectorsById.has(connector)) throw new Error(`工具「${name}」引用的连接插件不存在。`)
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
  function references(value: unknown, targets: Map<string, unknown>, name: string, kind: string) {
    const ids = list(value, kind + '引用').map(id => identifier(id, kind + '引用'))
    if (ids.some(id => !targets.has(id)) || new Set(ids).size !== ids.length) {
      throw new Error(`「${name}」引用了不存在或重复的${kind}。`)
    }
    return ids
  }
  const slotRegistry = new Map<string, AssetSlot>()
  function readSlots(input: unknown, owner: string) {
    const slots = list(input, '资源绑定').flatMap((value): AssetSlot[] => {
      const slot = record(value, ['id', 'name', 'type'], '资源绑定')
      if (slot.type === '对话模型') return [] // Historical packages no longer select the conversation model.
      const type = slotTypes.find(type => type === pluginTypeKey(slot.type))
      if (!type) throw new Error(`「${owner}」包含不支持的绑定类型。`)
      const id = identifier(slot.id, '绑定标识')
      const name = field(slot.name, '绑定名称')
      const prior = slotRegistry.get(id)
      if (prior && (prior.type !== type || prior.name !== name)) throw new Error(`绑定标识「${id}」的类型或名称不一致。`)
      slotRegistry.set(id, { id, name, type })
      return [{ id, name, type }]
    })
    byId(slots, '资源绑定')
    return slots
  }
  function readItem(value: unknown, kind: string, extra: string[]) {
    const item = record(value, ['id', 'name', ...extra], kind)
    return { item, id: identifier(item.id, kind + '标识'), name: field(item.name, kind + '名称', 60) }
  }
  const skills = list(pack.skills, '技能').map((value): PackageSkill => {
    const { item, id, name } = readItem(value, '技能', ['description', 'instructions', 'tools', 'slots', 'files'])
    const files = list(item.files, '技能附件').map(value => {
      const file = record(value, ['name', 'content'], '技能附件')
      const path = field(file.name, '附件名', 180)
      if (path.startsWith('/') || path.includes('..') || path.includes('\\')) throw new Error('技能附件路径无效。')
      return { name: path, content: field(file.content, '附件内容', 32000) }
    })
    const slots = readSlots(item.slots, name)
    if (slots.some(slot => slot.type === '技能')) throw new Error('技能不能通过绑定插槽递归引用技能。')
    return { id, name, description: field(item.description, '技能说明', 500), files, slots,
      instructions: field(item.instructions, '技能指令', 32000), tools: references(item.tools, toolsById, name, '工具') }
  })
  const knowledge = list(pack.knowledge, '知识库').map(value => {
    const { item, id, name } = readItem(value, '知识库', ['description', 'documents'])
    const documents = list(item.documents, '知识资料').map(value => {
      const doc = record(value, ['title', 'text'], '知识资料')
      return { title: field(doc.title, '资料标题'), text: field(doc.text, '资料内容', 32000) }
    })
    if (new Set(documents.map(doc => doc.title)).size !== documents.length) throw new Error('知识资料标题重复。')
    return { id, name, description: field(item.description ?? name, '知识库说明', 400), documents }
  })
  const mcps = list(pack.mcps, 'MCP').map((value): BusinessAssetPackage['mcps'][number] => {
    const { item, id, name } = readItem(value, 'MCP', ['transport'])
    const transport = item.transport ?? 'http'
    if (transport !== 'http' && transport !== 'sse' && transport !== 'stdio') throw new Error('MCP 传输方式无效。')
    return { id, name, transport }
  })
  const models = list(pack.models, '模型').map(value => {
    const { item, id, name } = readItem(value, '模型', ['description', 'modelIdentifier', 'capabilities'])
    const modelIdentifier = field(item.modelIdentifier, '模型 ID', 200)
    const issue = modelIdentifierIssue(modelIdentifier)
    if (issue) throw new Error(issue)
    const capabilities = list(item.capabilities ?? ['chat'], '模型能力') as ModelCapability[]
    if (!validModelCapabilities(capabilities)) throw new Error('模型能力缺失、重复或类型无效。')
    return { id, name, description: field(item.description ?? name, '模型说明', 400), modelIdentifier, capabilities }
  })
  const skillsById = byId(skills, '技能')
  const knowledgeById = byId(knowledge, '知识库')
  const mcpById = byId(mcps, 'MCP')
  byId(models, '模型')
  const agents = list(pack.agents, '助理').map((value): PackageAgent => {
    const { item, id, name } = readItem(value, '助理', ['description', 'instructions', 'tools', 'skills', 'slots', 'knowledge', 'mcps'])
    return { id, name, description: field(item.description, '助理说明', 500),
      instructions: field(item.instructions, '助理指令', 20000), tools: references(item.tools, toolsById, name, '工具'),
      skills: references(item.skills, skillsById, name, '技能'), knowledge: references(item.knowledge, knowledgeById, name, '知识库'),
      mcps: references(item.mcps, mcpById, name, 'MCP'), slots: readSlots(item.slots, name) }
  })
  byId(agents, '助理')
  if (!agents.length && !skills.length && !mcps.length && !knowledge.length && !models.length) throw new Error('请至少提供一项 Agent 资源。工具插件及连接插件请通过插件管理安装。')
  const dependencies = dependencyDeclarations(pack.dependencies)
  return { format: pack.format, id: identifier(pack.id, '资产包标识'), name: field(pack.name, '资产包名称'), version,
    ...(pack.description !== undefined ? { description: field(pack.description, '业务说明', 500) } : {}),
    ...(dependencies.length ? { dependencies } : {}), connectors, tools, skills, knowledge, mcps, models, agents }
}

export async function readAssetFile(file: File) {
  if (file.size > businessAssetPackageSizeLimit) throw new Error('资产包大小不能超过 256 KB。')
  if (/\.json$/i.test(file.name)) return readBusinessAssetPackage(await file.text())
  if (!/\.zip$/i.test(file.name)) throw new Error('请选择 JSON 文件或包含 manifest.json 的 ZIP。')
  const { unzipSync } = await import('fflate')
  let manifest: Uint8Array
  try {
    let found = false
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
      if (entry.name.startsWith('__MACOSX/') || entry.name === '.DS_Store') return false
      if (entry.name !== 'manifest.json' || found || entry.originalSize > businessAssetPackageSizeLimit) {
        throw new Error('ZIP 中仅支持根目录下的一份 manifest.json，解压后不得超过 256 KB。')
      }
      found = true
      return true
    } })
    manifest = files['manifest.json']
    if (!manifest?.length) throw new Error('未找到有效的 manifest.json。')
  } catch (error) {
    if (error instanceof Error && !('code' in error)) throw error
    throw new Error('无法解压资产包，请检查 ZIP 文件。')
  }
  return readBusinessAssetPackage(new TextDecoder().decode(manifest))
}
