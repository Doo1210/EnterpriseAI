// 配置决定允许使用的能力，场景决定本次走哪些路径。工具依赖不能替助理开通工具。
import { matchTrigger, references } from './objects.mjs'
import { sections } from './project.mjs'

export const projectKey = item => 'project:' + item.kind + ':' + item.id
export const capabilityKey = item => item.library ? 'library:' + item.kind + ':' + item.id : projectKey(item)
export const locationFor = (item, assistant) => item.library
  ? { id:assistant.id, section:sections[item.kind] }
  : { id:item.id }

export function candidates(assistant,pool,lookup) {
  const project = references(assistant,pool)
  const resources = (lookup?.(assistant) || []).map(o => ({ ...o, library:true }))
  return [...project,...resources]
}

function toolIdFor(item, context) {
  if (item.library) return ''
  if (context.process && item.kind==='flow') return context.graph.tool.id
  if (item.libraryToolId) return 'library:tool:'+item.libraryToolId
  return item.toolId || ''
}

function suggest(context,form) {
  const { options, process, graph } = context
  const skills = options.filter(o => o.kind==='skill')
  const flows = options.filter(o => o.kind==='flow')
  const hits = skills.filter(o => o.trigger?.trim() && matchTrigger(o,form.value))
  if (!hits.length && !process && skills.length===1 && !skills[0].trigger?.trim()) hits.push(skills[0])
  if (process && !hits.length && skills.includes(graph.skill)) hits.push(graph.skill)
  const named = flows.find(o=>form.value.includes(o.name))
  const paired = flows.find(o=>toolIdFor(o,context) && hits.some(s=>toolIdFor(s,context)===toolIdFor(o,context)))
  const route = named || paired || (process && flows.includes(graph.flow) && graph.flow) || flows[0]
  if (route) hits.push(route)
  // 从不推测调用资源库工具；内置工具尤其不能因为默认开启而被批量测试。
  const tools = options.filter(o=>o.kind==='tool' && !o.library)
  if (tools.length===1 && !hits.some(o=>toolIdFor(o,context)) && !flows.length && !skills.length) hits.push(tools[0])
  return hits.map(capabilityKey)
}

export function planFor(context,form) {
  if (!context?.assistant || context.single || context.suite || !form) return null
  const { options, nodes, pool } = context
  const manual = Array.isArray(form.selection)
  const keys = manual ? form.selection : suggest(context,form)
  const chosen = options.filter(o=>keys.includes(capabilityKey(o)))
  const removed = keys.filter(key=>!options.some(o=>capabilityKey(o)===key))
  const skills = chosen.filter(o=>o.kind==='skill')
  const flows = chosen.filter(o=>o.kind==='flow')
  const base = nodes.filter(o=>o.kind==='assistant'||o.kind==='plugin')
  const required = new Map()
  const routes = (flows.length ? flows : [null]).map(flow=>{
    const necessary = new Set()
    for (const parent of flow ? [...skills,flow] : skills) {
      const id = toolIdFor(parent,context)
      if (!id) continue
      necessary.add(id)
      const reasons = required.get(id) || new Set()
      reasons.add(parent.name)
      required.set(id,reasons)
    }
    const keyOf = o => o.library ? capabilityKey(o) : o.id
    const tools = options.filter(o=>o.kind==='tool' && (chosen.includes(o) || necessary.has(keyOf(o))))
    const missing = [...necessary].filter(id=>!tools.some(t=>keyOf(t)===id))
      .map(id=>pool.find(o=>o.kind==='tool' && o.id===id)?.name || '缺失的工具')
    return { flow, missing, nodes:[...base,...skills,...tools,...(flow?[flow]:[])] }
  })
  const included = [...new Set(routes.flatMap(r=>r.nodes))]
  return { manual, keys, required, removed, routes, flows, included, chosen, options,
    available:options.filter(o=>included.includes(o)),
    skipped:options.filter(o=>!included.includes(o)),
  }
}
