import {
  isReference, packageItems, packageSlots, readBusinessAssetPackage, resourceKey,
  type AssetGroup, type AssetSlot, type BusinessAssetImport, type BusinessAssetPackage, type SlotValues,
} from '@/businessAssetPackage'
import { slotValue, type SlotOptions } from '@/assetSlots'
import type { AdminChange, AdminConnection } from './organizationAdminData'
import type { Assistant, Resource } from './platform'

export const executionSteps = ['复核目标环境', '登记组织资源', '恢复引用和绑定', '保存资源及导入记录']
const prefixes = { agents: 'assistant', skills: 'skill', knowledge: 'knowledge', mcps: 'mcp', models: 'model' }

export interface AssetImportSource {
  id: string
  actor: string
  source: string
  pack: BusinessAssetPackage
  values: SlotValues
  reuse: Record<string, string>
}

export function groupedSlots(task: AssetImportSource) {
  const map = new Map<string, AssetSlot & { owners: string[] }>()
  for (const group of ['agents', 'skills'] as const) {
    for (const item of task.pack[group]) {
      if (task.reuse[resourceKey(group, item.id)]) continue
      for (const slot of packageSlots(task.pack, item)) {
        if (!map.has(slot.id)) map.set(slot.id, { ...slot, owners: [] })
        map.get(slot.id)!.owners.push(item.name)
      }
    }
  }
  return [...map.values()]
}

// Build a complete import without touching the catalog. Each yield marks a finished stage.
export function* buildAssetImport(task: AssetImportSource, context: {
  makeId: (prefix: string) => string
  nowIso: () => string
  slotOptions: SlotOptions
}) {
  const { makeId, nowIso, slotOptions } = context
  const pack = readBusinessAssetPackage(JSON.stringify(task.pack))
  const events: NonNullable<BusinessAssetImport['events']> = []
  const done = () => events.push({ label: executionSteps[events.length]!, at: nowIso() })
  const ids = new Map(packageItems(pack).map(item => [item.key, task.reuse[item.key] || makeId(prefixes[item.group])]))
  const receipt: BusinessAssetImport = {
    id: task.id, packageId: pack.id, name: pack.name, version: pack.version, source: task.source, actor: task.actor,
    manifest: JSON.stringify(pack), at: nowIso(), events, connectors: [], tools: [], agents: [], skills: [], knowledge: [], models: [], mcps: [],
  }
  const refs = (group: AssetGroup, keys: string[]) => keys.map(key => ids.get(resourceKey(group, key))!)
  const identity = (group: AssetGroup, item: { id: string; name: string }) => {
    const key = resourceKey(group, item.id)
    return { key: item.id, id: ids.get(key)!, name: item.name, reused: !!task.reuse[key] }
  }
  done()
  yield
  const resources: Resource[] = []
  const assistants: Assistant[] = []
  const connections: AdminConnection[] = []
  const deployment = { kind: 'asset' as const, packageId: pack.id }
  const base = (item: { id: string; name: string }, description: string): Resource => ({
    id: item.id, name: item.name, description, ownerId: 'org', scope: 'organization', type: '技能', status: '可用',
    allowedUserIds: [], grants: [], deployment: { ...deployment },
  })
  for (const item of pack.knowledge) {
    const row = identity('knowledge', item)
    receipt.knowledge!.push(row)
    if (!row.reused) resources.push({ ...base(row, item.description), type: '知识',
      knowledgeDocuments: item.documents.map(doc => ({ ...doc })) })
  }
  for (const item of pack.mcps) {
    const row = identity('mcps', item)
    receipt.mcps!.push(row)
    if (!row.reused) connections.push({ id: row.id, name: item.name, type: 'MCP', endpoint: '', credentialMode: 'none',
      status: '已停用', deployment: { ...deployment }, grants: [], checks: [], discoverable: false,
      mcpConfig: item.transport === 'stdio' ? { transport: 'stdio', command: '', args: [], envKeys: [] } : { transport: item.transport } })
  }
  for (const item of pack.models) {
    const row = identity('models', item)
    receipt.models!.push(row)
    if (!row.reused) resources.push({ ...base(row, item.description), type: '模型', status: '停用', modelIdentifier: item.modelIdentifier,
      modelCategory: 'chat', modelCapabilities: [...item.capabilities], modelChecked: false, connectionId: null })
  }
  done()
  yield
  const resolve = (item: BusinessAssetPackage['agents'][number] | BusinessAssetPackage['skills'][number]) => {
    const slots = packageSlots(pack, item).map(slot => {
      const value = slotValue(task.values, slot.id)
      return { ...slot, value: value || undefined }
    })
    const bindings = slots.flatMap(slot => slot.value && isReference(slot.type) ? [slot.value] : [])
    return { bindings, config: { ...deployment, slots, plugins: pack.dependencies } }
  }
  for (const item of pack.skills) {
    const row = identity('skills', item)
    const { config, bindings } = resolve(item)
    const dependencyIds = [...new Set(bindings)]
    receipt.skills!.push({ ...row, dependencyIds: row.reused ? [] : [...dependencyIds] })
    if (!row.reused) resources.push({ ...base(row, item.description), editorIds: [], deployment: config, dependencyIds,
      skillInstructions: item.instructions, skillFiles: item.files.map(file => ({ ...file })) })
  }
  for (const item of pack.agents) {
    const row = identity('agents', item)
    const { config, bindings } = resolve(item)
    const resourceIds = [...new Set([...refs('skills', item.skills), ...refs('knowledge', item.knowledge), ...refs('mcps', item.mcps), ...bindings])]
    receipt.agents.push({ ...row, resourceIds: row.reused ? [] : [...resourceIds] })
    if (!row.reused) assistants.push({ id: row.id, userId: 'org', scope: 'organization', name: item.name,
      description: item.description, instructions: item.instructions, editorIds: [], grants: [], allowedUserIds: [],
      deployment: config, resourceIds })
  }
  done()
  yield
  receipt.bindings = groupedSlots(task).map(slot => {
    const value = slotValue(task.values, slot.id)
    const target = slot.type === '现场参数' ? (value ? '已填写' : undefined) : slotOptions(slot.type).find(item => item.id === value)?.name
    return { ...slot, target, targetId: slot.type !== '现场参数' && value ? value : undefined }
  })
  receipt.at = nowIso()
  done()
  const changes = [...resources, ...assistants, ...connections].map((item): AdminChange => ({
    id: makeId('admin-change'), at: receipt.at, actor: task.actor, targetId: item.id, target: item.name,
    targetType: 'endpoint' in item ? 'connection' : 'capability', action: '从资产包导入', before: '无', after: pack.name + ' · v' + pack.version,
  }))
  return { receipt, resources, assistants, connections, changes }
}
