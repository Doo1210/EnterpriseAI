import { blankObject } from './objects.mjs'
import { abilityKinds } from './project.mjs'
import { capabilityKey } from './debugPlan.mjs'

export function affected(pool, from) {
  if (from.kind!=='tool') return []
  return pool.filter(o=>['skill','flow'].includes(o.kind) && o[from.library?'libraryToolId':'toolId']===from.id)
}

export function candidatesFor(from, catalog, resources) {
  const used = new Set(resources.filter(r=>r.kind===from.kind).map(r=>r.id))
  return catalog.filter(r=>r.kind===from.kind && r.available && !r.reason && !used.has(r.id))
}

// 仅从当前方案移出被替换的草稿，保留树、标签、历史快照和其他助理的独立配置。
export function planObjects(pool, resources, assistant) {
  const parked = new Set(resources.map(r=>r.localId).filter(Boolean))
  return pool.filter(o=>!parked.has(o.id) || assistant?.[o.kind+'Ids']?.includes(o.id))
}

// 只更新当前助理及其插件的联调草稿。历史执行的输入、期望和步骤保持原样。
export function updateSelections(forms, pool, assistantId, from, to) {
  const before=capabilityKey(from), after=capabilityKey(to)
  for(const entry of pool.filter(o=>o.id===assistantId || o.assistantId===assistantId)){
    const form=forms['joint:'+entry.id]
    if(!form?.selection?.includes(before)) continue
    form.selection=[...new Set(form.selection.map(k=>k===before?after:k))]
  }
}

function changeList(owner,key,id,add) {
  const values = new Set(owner[key])
  if(add) values.add(id)
  else values.delete(id)
  owner[key]=[...values]
}

function bindResource(assistant, resource, enabled) {
  if(resource.kind!=='tool') {
    changeList(assistant,'resourceIds',resource.id,enabled)
    return
  }
  changeList(assistant,'plannedToolIds',resource.id,enabled)
  if(resource.switchField) changeList(assistant,resource.switchField,resource.id,!enabled)
  if(!enabled) changeList(assistant,'resourceIds',resource.id,false)
}

// 在提交瞬间复查来源、类型、授权和重复绑定。库内资源不进入本地对象数组。
export function changePlan({plan,pool,resources,catalog}, action) {
  const assistant = pool.find(o=>o.id===plan.assistantId)
  const from = action.library ? resources.find(r=>r.key===action.key) : pool.find(o=>o.id===action.key)
  if(!assistant || !from || !abilityKinds.includes(from.kind)) throw Error('当前对象已变化，请重新打开项目方案。')
  const kind = from.kind
  const field = kind+'Ids'
  const callers = affected(pool,from)
  let to
  if(action.resourceId) {
    to = candidatesFor(from,catalog,resources).find(o=>o.id===action.resourceId)
    if(!to) throw Error('该资源不可用或已在方案中，请重新选择。')
  } else {
    if(!from.library) throw Error('请选择需要复用的资源。')
    to=pool.find(o=>o.id===from.localId && o.kind===kind)
    if(!to) {
      const name=action.name?.trim()
      if(!name || name.length>32 || pool.some(o=>o.name.toLowerCase()===name.toLowerCase())) throw Error('请填写 32 字以内且未使用的对象名称。')
      let i=1
      while(pool.some(o=>o.id==='draft-'+i)) i++
      to=blankObject(kind,'draft-'+i,name)
      if(kind==='skill') Object.assign(to,{trigger:name,example:'请使用'+name})
      pool.push(to)
    }
  }

  if(from.library) {
    bindResource(assistant,from,false)
    plan.reused=plan.reused.filter(r=>r.kind!==kind || r.id!==from.id)
  } else changeList(assistant,field,from.id,false)
  if(action.resourceId) {
    bindResource(assistant,to,true)
    plan.reused.push({id:to.id, kind, match:'手动选用', localId:from.library ? from.localId : from.id})
  } else changeList(assistant,field,to.id,true)
  for(const caller of callers) {
    caller.toolId=action.resourceId ? '' : to.id
    caller.libraryToolId=action.resourceId ? to.id : ''
  }
  plan.adjusted=true
  return action.resourceId ? {...to,library:true} : to
}

// 调整后按当前绑定生成可重复试跑的消息，不再带入已经替换的对象名。
export function updatedSample(plan,pool,assistant) {
  if(!plan?.adjusted || !assistant) return plan?.sample
  const selected=pool.filter(o=>assistant[o.kind+'Ids']?.includes(o.id))
  const tasks=selected.filter(o=>o.kind!=='tool' || !selected.some(parent=>parent.toolId===o.id))
  const names=tasks.map(o=>'「'+o.name+'」').join('、')
  const example=plan.sample?.match(/(?:^|[，,])([^，,]*\d[^，,]*)/)?.[1]
  return names ? '请使用'+names+(example?'，'+example:'') : ''
}
