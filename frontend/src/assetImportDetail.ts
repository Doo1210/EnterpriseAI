import type { LocationQuery, Router } from 'vue-router'
import type { AssetGroup, BusinessAssetImport, ImportedObject } from './businessAssetPackage'

type ResourceGroup = AssetGroup | 'tools' | 'connectors'
type AssetTarget = { id: string; name: string; group: ResourceGroup; pending: string[] }

// The receipt also stores external binding IDs in resourceIds. Only link resources in this package.
export function packageReferences(receipt: BusinessAssetImport) {
  const byId = new Map<string, { type: string; name: string }>()
  function register(type: string, entries?: ImportedObject[]) {
    for (const item of entries ?? []) byId.set(item.id, { type, name: item.name })
  }
  register('技能', receipt.skills)
  register('知识库', receipt.knowledge)
  register('MCP', receipt.mcps)
  register('工具', receipt.tools)
  const index = new Map<string, Map<string, string[]>>()
  function add(id: string, type: string, name: string) {
    const groups = index.get(id) ?? new Map<string, string[]>()
    const names = groups.get(type) ?? []
    names.push(name)
    groups.set(type, names)
    index.set(id, groups)
  }
  for (const agent of receipt.agents) {
    if (agent.reused) continue
    for (const id of new Set(agent.resourceIds)) {
      const target = byId.get(id)
      if (!target) continue
      add(agent.id, target.type, target.name)
      add(id, '助理', agent.name)
    }
  }
  return index
}

export function assetMenu(item: AssetTarget) {
  if (item.group === 'agents') return 'admin-assistants'
  if (item.group === 'mcps') return 'admin-mcp'
  return 'admin-' + item.group
}

export function assetLocation(item: AssetTarget, returnTo: string) {
  const params = { id: item.id }
  const query = { q: item.name, returnTo }
  if (item.group === 'mcps') {
    const key = item.pending.length ? 'configure' : 'inspect'
    return { name: 'admin-mcp', query: { ...query, [key]: item.id } }
  }
  if (item.group === 'agents' && item.pending.length) return { name: 'admin-assistant-configuration', params, query: { ...query, section: 'bindings' } }
  if (item.group === 'skills' && item.pending.length) return { name: 'admin-skill-configuration', params, query }
  if (item.group === 'models' && item.pending.length) return { name: 'admin-models', params, query: { ...query, tab: 'configuration' } }
  return { name: assetMenu(item), params, query }
}

export function packageListLocation(query: LocationQuery) {
  return { name: 'admin-business-assets', params: { id: '' }, query: { ...query, tab: undefined, pending: undefined, refs: undefined } }
}

export function packageSource(from: unknown, receipts: BusinessAssetImport[], group: ResourceGroup, id: unknown) {
  if (typeof from !== 'string' || !from.startsWith('/admin/business-assets/')) return
  const path = from.split('?')[0]
  const receipt = receipts.find(row => path === '/admin/business-assets/' + row.id && row[group]?.some(entry => entry.id === id))
  if (receipt) return { receipt, path: from }
}

export function packageOrigin(router: Router, from: unknown, receipts: BusinessAssetImport[], group: ResourceGroup, id: unknown) {
  const source = packageSource(from, receipts, group, id)
  if (!source) return
  return [
    { label: '资源包管理', to: packageListLocation(router.resolve(source.path).query) },
    { label: source.receipt.name, to: source.path },
  ]
}
